import { createPortal } from "react-dom";
import { sfx } from "@/lib/sfx";
import { useEffect, useRef, useState } from "react";
import { PlayerBanner } from "@/components/PlayerBanner";
import { useServerFn } from "@tanstack/react-start";
import { Copy, BadgeCheck, ScanLine, ChevronDown, ImageUp, X, UserRound, ChevronsRight, ChevronsLeft } from "lucide-react";
import { toast } from "sonner";
import { checkUid } from "@/lib/shop.functions";
import { supabase } from "@/integrations/supabase/client";
import { extractUid, findCachedCheck, mergeSaved, ORDER_TTL_MS, type SavedUid } from "@/lib/uid-rules";
import { KellyLoader } from "./KellyLoader";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { useT } from "@/i18n";
import { Link } from "@tanstack/react-router";
import { useAuth, useAccessStatus } from "@/hooks/useAuth";
import { Lock } from "lucide-react";

export type Player = { nickname: string; uid: string; openId: string };
const KEY = "arafat.uid.recent";

function readLocal(): SavedUid[] {
  try { return mergeSaved((JSON.parse(localStorage.getItem(KEY) || "[]") as SavedUid[]).map((i) => ({ ...i, source: "check" as const }))); } catch { return []; }
}
function writeLocal(items: SavedUid[]) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage full */ } }

/** Keep only bright (white) pixels, enlarged: the in-game "UID:" text is white on a dark card. Stays in the browser. */
let ocrWorker: Promise<import("tesseract.js").Worker> | null = null;
/** One shared, pre-warmed OCR worker so a scan never pays the cold start. */
function getOcrWorker() {
  if (!ocrWorker) ocrWorker = import("tesseract.js").then((m) => m.createWorker("eng")).catch((e) => { ocrWorker = null; throw e; });
  return ocrWorker;
}
type Variant = { c: HTMLCanvasElement; toFrac: (x: number, y: number) => [number, number] };
function whiteMask(bmp: ImageBitmap, sx: number, sy: number, sw: number, sh: number, deg = 0, mask = true): Variant {
  const scale = Math.min(1.5, 1200 / Math.max(sw, sh));
  const w = Math.round(sw * scale), h = Math.round(sh * scale), side = deg % 180 !== 0;
  const c = document.createElement("canvas");
  c.width = side ? h : w; c.height = side ? w : h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180);
  g.drawImage(bmp, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
  if (mask) {
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  // Adaptive cut: keep the brightest pixels relative to this picture, so dark screenshots keep their text.
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 16) { const l = Math.min(d[i]!, d[i + 1]!, d[i + 2]!); if (l < lo) lo = l; if (l > hi) hi = l; }
  const cut = Math.max(110, Math.min(180, lo + (hi - lo) * 0.7));
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i]! > cut && d[i + 1]! > cut && d[i + 2]! > cut ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  }
  const r = (-deg * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const toFrac = (x: number, y: number): [number, number] => {
    const px = x - c.width / 2, py = y - c.height / 2;
    const lx = px * cos - py * sin + w / 2, ly = px * sin + py * cos + h / 2;
    return [(sx + lx / scale) / bmp.width, (sy + ly / scale) / bmp.height];
  };
  return { c, toFrac };
}

type Box = { x0: number; y0: number; x1: number; y1: number };
/** Locate the OCR word(s) holding the UID and return their centre as image fractions. */
function locate(data: { blocks?: { paragraphs: { lines: { words: { text: string; bbox: Box }[] }[] }[] }[] | null }, uid: string, v: Variant): [number, number] | null {
  const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  const tail = uid.slice(-4);
  const hit = words.find((w) => w.text.replace(/\D/g, "").includes(tail)) ?? words.find((w) => /uid/i.test(w.text));
  if (!hit) return null;
  const [fx, fy] = v.toFrac((hit.bbox.x0 + hit.bbox.x1) / 2, (hit.bbox.y0 + hit.bbox.y1) / 2);
  const clamp = (n: number) => Math.min(0.95, Math.max(0.05, n));
  return [clamp(fx), clamp(fy)];
}

/** Cheapest first: profile card crop (top-right), then whole picture, then rotated copies. */
function* variants(bmp: ImageBitmap): Generator<Variant> {
  const W = bmp.width, H = bmp.height;
  if (W >= H) yield whiteMask(bmp, W * 0.6, H * 0.05, W * 0.4, H * 0.45, 0, false);
  if (W >= H) yield whiteMask(bmp, W * 0.6, H * 0.05, W * 0.4, H * 0.45);
  if (W < H) { yield whiteMask(bmp, 0, 0, W, H * 0.5, 0, false); yield whiteMask(bmp, 0, 0, W, H * 0.5); }
  yield whiteMask(bmp, 0, 0, W, H, 0, false);
  yield whiteMask(bmp, 0, 0, W, H);
  for (const deg of [90, 270, 180]) yield whiteMask(bmp, 0, 0, W, H, deg);
}

export function UidChecker({ onVerified, onUid, onCheck, checkLabel }: { onVerified: (p: Player | null) => void; onUid?: (uid: string) => void; onCheck?: (uid: string) => void; checkLabel?: string }) {
  const check = useServerFn(checkUid);
  const t = useT();
  const { user, loading: authLoading } = useAuth();
  const access = useAccessStatus(user?.id);
  // Recharge gate: guests and never-funded accounts cannot check UIDs (the server enforces the same rule).
  const gateShown = !authLoading && (!user || (access.isSuccess && !access.data.paid));
  const gated = authLoading || (!!user && !access.isSuccess && !access.isError) || gateShown;
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const [open, setOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [saved, setSaved] = useState<SavedUid[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [stage, setStage] = useState(0);
  const [foundUid, setFoundUid] = useState<string | null>(null);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const [shown, setShown] = useState("");
  const [locked, setLocked] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  async function loadSaved() {
    const local = readLocal();
    let orders: SavedUid[] = [];
    try {
      const { data: u } = await supabase.auth.getUser();
      if (u.user) {
        const { data } = await supabase.from("orders").select("player_uid,nickname,created_at")
          .eq("user_id", u.user.id).gte("created_at", new Date(Date.now() - ORDER_TTL_MS).toISOString())
          .order("created_at", { ascending: false }).limit(30);
        orders = (data ?? []).map((o) => ({ uid: o.player_uid, nickname: o.nickname || "", at: new Date(o.created_at).getTime(), source: "order" as const }));
      }
    } catch { /* offline: local only */ }
    setSaved(mergeSaved([...local, ...orders]));
  }

  useEffect(() => {
    if (!open) return;
    void loadSaved();
    const close = (e: PointerEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function setValue(v: string) { setUid(v); onUid?.(v); setPlayer(null); onVerified(null); }

  async function run(value = uid) {
    if (gated) return;
    if (onCheck) { onCheck(value); return; }
    if (!/^\d{5,16}$/.test(value)) { toast.error(t("uid.invalid")); return; }
    const hit = findCachedCheck(readLocal(), value);
    if (hit) { const p = { nickname: hit.nickname, uid: hit.uid, openId: "" }; setPlayer(p); onVerified(p); return; }
    setBusy(true);
    try {
      const r = await check({ data: { uid: value } });
      if (r.ok) {
        setPlayer(r.player); onVerified(r.player);
        writeLocal(mergeSaved([{ uid: r.player.uid, nickname: r.player.nickname, at: Date.now(), source: "check" }, ...readLocal()]));
      } else { setPlayer(null); onVerified(null); toast.error(r.error); }
    } catch {
      toast.error(t("uid.unavailable"));
    } finally { setBusy(false); }
  }

  async function scan(file: File) {
    if (!/^image\//.test(file.type) || file.size > 15 * 1024 * 1024) { toast.error(t("uid.scanFail")); return; }
    const url = URL.createObjectURL(file);
    setPreview(url); setStage(0); setFoundUid(null); setFocus(null); setShown(""); setLocked(0); setScanning(true);
    const t0 = Date.now();
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    try {
      const bmp = await createImageBitmap(file);
      setStage(1);
      const worker = await getOcrWorker();
      setStage(2);
      let found: string | null = null;
      try {
        const deadline = Date.now() + 14000;
        for (const v of variants(bmp)) {
          if (Date.now() > deadline) break;
          const { data } = await Promise.race([worker.recognize(v.c, {}, { blocks: true, text: true }), wait(Math.max(1000, deadline - Date.now())).then(() => { throw new Error("timeout"); })]);
          found = extractUid(data.text);
          if (found) { setFocus(locate(data as never, found, v) ?? [0.5, 0.4]); break; }
        }
      } catch (e) { console.warn("uid ocr", e); }
      if (!found) { toast.error(t("uid.scanFail")); return; }
      const left = 3000 - (Date.now() - t0);
      if (left > 0) await wait(left);
      setFoundUid(found); setStage(3);
      // Decryptor: all digits scramble, then lock one by one left to right.
      const n = found.length, start = Date.now(), SPIN = 900, STEP = 1100 / n;
      await new Promise<void>((done) => {
        const tick = () => {
          const el = Date.now() - start, k = Math.max(0, Math.min(n, Math.floor((el - SPIN) / STEP) + 1));
          setLocked((prev) => { if (k > prev) sfx.tick(); return k; });
          setShown(found!.split("").map((d, i) => (i < k ? d : String(Math.floor(Math.random() * 10)))).join(""));
          if (k >= n) done(); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await wait(250);
      sfx.lock(); setStage(4);
      await wait(1000);
      setScanOpen(false); setValue(found); void run(found);
    } catch {
      toast.error(t("uid.scanFail"));
    } finally {
      setScanning(false); setPreview(null); URL.revokeObjectURL(url);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      {busy && <KellyLoader label={t("uid.checking")} />}
      <div ref={boxRef} className="relative mt-9">
        {uid && (
          <div key={uid.length} className="uid-pop pointer-events-none absolute -top-9 left-2 z-20 flex items-center gap-2 rounded-full border border-primary/40 bg-card/90 px-3 py-1 shadow-[0_6px_20px_-6px_var(--primary)] backdrop-blur">
            <span className="font-display text-sm font-bold tracking-[0.18em] text-primary">{uid.replace(/(\d{3})(?=\d)/g, "$1 ")}</span>
            <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-bold text-primary">{uid.length}</span>
          </div>
        )}
        <div className="flex gap-2">
          <input
            value={uid}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            placeholder={t("uid.example")}
            aria-label={t("uid.label")}
            className="uid-input h-12 w-0 min-w-0 flex-1 rounded-2xl border border-primary/25 bg-card/60 px-4 font-display text-lg tracking-[0.12em] shadow-[inset_0_2px_6px_-2px_var(--border),0_4px_18px_-10px_var(--primary)] outline-none backdrop-blur transition focus:border-primary focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_22%,transparent),0_8px_26px_-10px_var(--primary)]"
          />
          <button type="button" disabled={gated} aria-label={t("uid.scan")} onClick={() => { setScanOpen(true); void getOcrWorker().catch(() => {}); }}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border-2 border-primary/40 bg-primary/10 text-primary transition active:scale-95 disabled:opacity-50">
            <ScanLine className="h-5 w-5" />
          </button>
          <button type="button" aria-label={t("uid.saved")} aria-expanded={open} onClick={() => setOpen((o) => !o)}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-border bg-card text-foreground transition active:scale-95">
            <ChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
        {open && typeof document !== "undefined" && createPortal(
          <>
          <div className="fixed inset-0 z-[60] bg-background/60 backdrop-blur-sm sm:hidden" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-0 bottom-0 z-[61] mx-auto max-h-[75vh] max-w-lg overflow-auto rounded-t-3xl border border-border bg-card p-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl sm:bottom-6 sm:rounded-2xl">
            <div className="mx-auto mb-1 mt-1 h-1.5 w-12 rounded-full bg-muted-foreground/30" />
            <div className="flex items-center justify-between"><p className="px-3 py-2 font-display text-xs uppercase tracking-widest text-muted-foreground">{t("uid.saved")}</p>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground active:bg-muted"><X className="h-5 w-5" /></button></div>
            {saved.length === 0 && <p className="px-3 pb-3 text-sm text-muted-foreground">{t("uid.noSaved")}</p>}
            {saved.map((s) => (
              <div key={s.uid} className="flex min-h-14 items-center gap-2 rounded-xl px-2 hover:bg-primary/10 active:bg-primary/15">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
                  onClick={() => { setValue(s.uid); setOpen(false); }}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><UserRound className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <span className="block truncate font-display font-bold">{s.nickname || "—"}</span>
                    <span className="block truncate text-xs text-muted-foreground">{s.uid}</span>
                  </span>
                </button>
                {s.source === "check" && (
                  <button type="button" aria-label="Remove" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted-foreground active:bg-destructive/10"
                    onClick={() => { writeLocal(readLocal().filter((i) => i.uid !== s.uid)); setSaved((x) => x.filter((i) => i.uid !== s.uid || i.source !== "check")); }}>
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          </>, document.body
        )}
      </div>
      <button type="button" disabled={busy || gated} onClick={() => run()}
        className="flex h-13 w-full items-center justify-center gap-3 rounded-xl bg-blood py-3.5 font-display text-base font-bold uppercase tracking-wider text-primary-foreground shadow-[0_8px_28px_-6px_var(--primary)] transition active:scale-[0.98] disabled:opacity-60">
        <ChevronsRight className="h-5 w-5 opacity-70" /> {checkLabel ?? t("uid.check")} <ChevronsLeft className="h-5 w-5 opacity-70" />
      </button>

      {gateShown && (
        <div role="note" className="flex items-start gap-3 rounded-2xl border border-gold bg-card/70 p-4 text-sm">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 space-y-2">
            <p className="font-semibold">{user ? (onCheck ? t("gate.toolBody") : t("gate.uidBody")) : t("gate.signInBody")}</p>
            <Link to={user ? "/add-money" : "/auth"} className="inline-flex h-10 items-center rounded-xl bg-primary px-4 font-bold text-primary-foreground">{user ? t("gate.addMoney") : t("gate.signIn")}</Link>
          </div>
        </div>
      )}

      {player && (
        <div className="glass relative overflow-hidden rounded-2xl border border-primary/30 p-4 shadow-[0_10px_40px_-12px_var(--primary)]">
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/20 blur-2xl" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary/30 to-primary/5 ring-2 ring-primary/40">
              <BadgeCheck className="h-6 w-6 text-success" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-bold sm:text-xl">{player.nickname}</p>
              <p className="truncate text-xs text-muted-foreground">UID {player.uid}</p>
            </div>
            <button type="button" aria-label={t("uid.copy")}
              onClick={() => { navigator.clipboard.writeText(`${player.nickname} | ${player.uid}`); toast.success(t("common.copied")); }}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-primary active:scale-95">
              <Copy className="h-4 w-4" />
            </button>
          </div>
          <PlayerBanner uid={player.uid} className="relative mt-3" />
        </div>
      )}

      <Dialog open={scanOpen} onOpenChange={(o) => !scanning && setScanOpen(o)}>
        <DialogContent className="max-w-sm rounded-2xl text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border-2 border-primary/30 bg-primary/10 text-primary"><ScanLine className="h-7 w-7" /></span>
          <DialogTitle className="font-display text-2xl">{t("uid.scanTitle")}</DialogTitle>
          <DialogDescription>{t("uid.scanDesc")}</DialogDescription>
          {preview ? (
            <div className="mt-2">
              <div className={`uid-scan-frame s${stage} ${stage === 3 ? "is-found" : ""} ${stage === 4 ? "is-done" : ""}`}>
                <div className={`uid-scan-zoom ${focus && stage >= 3 ? "is-aimed" : ""}`} style={focus ? { transformOrigin: `${focus[0] * 100}% ${focus[1] * 100}%` } : undefined}><img src={preview} alt="" className="block max-h-64 w-full object-contain" /></div>
                <span className="uid-scan-grid" aria-hidden />
                <span className="uid-scan-vignette" aria-hidden />
                <span className="uid-scan-laser" aria-hidden />
                <span className="uid-scan-vlaser" aria-hidden />
                <span className="uid-scan-sweep" aria-hidden />
                <span className="uid-scan-target" aria-hidden style={focus && stage >= 3 ? { left: `${focus[0] * 100}%`, top: `${focus[1] * 100}%` } : undefined}><i /></span>
                <span className="uid-scan-hud tl" aria-hidden>AI-SCAN</span>
                <span className="uid-scan-hud br" aria-hidden>{[15, 40, 75, 92, 100][stage]}%</span>
                <span className="uid-scan-flash" aria-hidden />
                {foundUid && stage >= 3 && (
                  <span className="uid-scan-result" aria-hidden>
                    <b>{stage === 4 ? "LOCK CONFIRMED" : "TARGET UID FOUND"}</b>
                    <span className="uid-decrypt">{(shown || foundUid).split("").map((d, i) => (
                      <i key={i} className={i < locked || stage === 4 ? "on" : ""}>{d}</i>
                    ))}</span>
                  </span>
                )}
                <span className="uid-scan-corner tl" aria-hidden /><span className="uid-scan-corner tr" aria-hidden />
                <span className="uid-scan-corner bl" aria-hidden /><span className="uid-scan-corner br" aria-hidden />
              </div>
              <p role="status" aria-live="polite" className="mt-3 font-display text-sm font-bold uppercase tracking-widest text-primary">
                {t((["uid.stage0", "uid.stage1", "uid.stage2", "uid.stage3", "uid.stage4"] as const)[stage]!)}<span className="uid-scan-dots" />
              </p>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                <div className="kelly-bar h-full transition-[width] duration-500" style={{ width: `${[15, 40, 75, 92, 100][stage]}%` }} />
              </div>
            </div>
          ) : (
          <button type="button" disabled={scanning} onClick={() => fileRef.current?.click()}
            className="mt-2 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 px-4 py-6">
            <ImageUp className="h-9 w-9 text-primary" />
            <span className="font-display font-bold">{t("uid.scanPick")}</span>
            <span className="text-xs text-muted-foreground">{t("uid.scanTap")}</span>
          </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void scan(f); }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
