import { loadCanvasFonts } from "@/lib/canvas-fonts";
import { useEffect, useRef, useState } from "react";
import duoSong from "@/assets/duo-love.mp3";
import { KellyLoader } from "@/components/KellyLoader";
import { PlayerBanner } from "@/components/PlayerBanner";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { Heart, Shield, ScrollText, Copy, Share2, Loader2, Search, Gift, IdCard } from "lucide-react";
import { getPlayerInfo, issueToolNonce, type PlayerInfo } from "@/lib/free-tools.functions";
import { useT } from "@/i18n";
import { Link } from "@tanstack/react-router";
import { UidChecker } from "@/components/UidChecker";
import { useAuth } from "@/hooks/useAuth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/i18n/en";

type ToolId = "duo" | "guild" | "bio" | "profile";
type Key = keyof Dict;

const TOOLS: { id: ToolId; icon: typeof Heart; accent: string; glow: string; titleKey: Key; subKey: Key }[] = [
  { id: "duo", icon: Heart, accent: "text-teal-500", glow: "from-teal-500/25 via-transparent to-transparent", titleKey: "free.duo", subKey: "free.duoSub" },
  { id: "guild", icon: Shield, accent: "text-violet-500", glow: "from-violet-500/25 via-transparent to-transparent", titleKey: "free.guild", subKey: "free.guildSub" },
  { id: "bio", icon: ScrollText, accent: "text-sky-500", glow: "from-sky-500/25 via-transparent to-transparent", titleKey: "free.bio", subKey: "free.bioSub" },
  { id: "profile", icon: IdCard, accent: "text-sky-500", glow: "from-sky-500/25 via-transparent to-transparent", titleKey: "free.profile", subKey: "free.profileSub" },
];

export const TOOL_SLUGS: Record<string, ToolId> = { "duo-info": "duo", "guild-info": "guild", "bio-copy": "bio", "player-card": "profile" };
export const toolById = (id: ToolId) => TOOLS.find((t) => t.id === id)!;

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 40000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

/** Draw the share card matching the on-screen rose/gold locket design, with both banners. */
async function renderDuoCard(info: PlayerInfo): Promise<Blob | null> {
  const duo = info.duo;
  if (!duo) return null;
  const W = 900, H = 1130;
  await loadCanvasFonts();
  try { await Promise.all([document.fonts.load('64px "Great Vibes"'), document.fonts.load('700 56px "Cinzel"'), document.fonts.load('700 40px "Rajdhani"')]); } catch { /* fallback fonts */ }
  const [b1, b2] = await Promise.all([loadImg(`/api/public/banner/${info.uid}`), loadImg(`/api/public/banner/${duo.partnerUid}`)]);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const bg = ctx.createRadialGradient(W / 2, H * 0.45, 50, W / 2, H * 0.45, 900);
  bg.addColorStop(0, "#fffaf0"); bg.addColorStop(0.7, "#f6ead8"); bg.addColorStop(1, "#efdcc4");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (const [x, y] of [[0.12, 0.08], [0.92, 0.92]] as const) {
    const g = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, 380);
    g.addColorStop(0, "rgba(190,40,60,0.28)"); g.addColorStop(1, "rgba(190,40,60,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = "#be123c"; ctx.font = "900px serif"; ctx.textAlign = "center"; ctx.fillText("♥", W / 2, H * 0.8); ctx.restore();
  const gold = ctx.createLinearGradient(0, 0, W, 0);
  gold.addColorStop(0, "#b8862f"); gold.addColorStop(0.5, "#e9c46a"); gold.addColorStop(1, "#b8862f");
  ctx.strokeStyle = gold; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(20, 20, W - 40, H - 40, 40); ctx.stroke();
  ctx.strokeStyle = "rgba(184,134,47,0.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(36, 36, W - 72, H - 72, 30); ctx.stroke();
  const c = W / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = "#a87a2a"; ctx.font = "700 24px Cinzel, serif"; ctx.fillText("ARAFAT SHOP · DUO LOVE", c, 92);
  ctx.fillStyle = "#a3122f"; ctx.font = "italic 700 64px 'Great Vibes', Georgia, serif"; ctx.fillText("You have my heart", c, 160);
  const bw = 780, bh = Math.round(bw * 400 / 1633), bx = (W - bw) / 2;
  const banner = (img: HTMLImageElement | null, y: number) => {
    ctx.save(); ctx.beginPath(); ctx.roundRect(bx, y, bw, bh, 16); ctx.clip();
    if (img) ctx.drawImage(img, bx, y, bw, bh); else { ctx.fillStyle = "#3a1a1f"; ctx.fillRect(bx, y, bw, bh); }
    ctx.restore(); ctx.strokeStyle = gold; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(bx, y, bw, bh, 16); ctx.stroke();
  };
  const ink = "#5a1420";
  banner(b1, 195);
  ctx.fillStyle = ink; ctx.font = "700 32px Rajdhani, sans-serif"; ctx.fillText(`${info.name || "UID"} · ${info.uid}`, c, 195 + bh + 42);
  const my = 195 + bh + 92;
  ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(c, my, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#be123c"; ctx.font = "44px serif"; ctx.fillText("♥", c, my + 15);
  const y2 = my + 52;
  banner(b2, y2);
  ctx.fillStyle = ink; ctx.font = "700 32px Rajdhani, sans-serif"; ctx.fillText(`${duo.partnerName || "Partner"} · ${duo.partnerUid}`, c, y2 + bh + 42);
  const sy = y2 + bh + 88;
  ctx.fillStyle = "#8a6a3a"; ctx.font = "700 22px Rajdhani, sans-serif"; ctx.fillText("D U O   S C O R E", c, sy);
  ctx.fillStyle = "#a3122f"; ctx.font = "700 80px Rajdhani, sans-serif"; ctx.fillText(duo.score != null ? duo.score.toLocaleString("en-US") : "—", c, sy + 74);
  const stats: [string, string][] = [["DUO LEVEL", duo.level || "—"], ["DAYS ACTIVE", duo.days || "—"], ["DUO SINCE", duo.createdOn || "—"]];
  const boxW = 250, gap = 16, sx = c - (boxW * 3 + gap * 2) / 2, by = sy + 104;
  stats.forEach(([label, value], i) => {
    const x = sx + i * (boxW + gap);
    ctx.fillStyle = "#fffaf2"; ctx.beginPath(); ctx.roundRect(x, by, boxW, 104, 18); ctx.fill();
    ctx.strokeStyle = "#d9b26a"; ctx.lineWidth = 2; ctx.stroke();
    let fs = 34; ctx.font = `700 ${fs}px Rajdhani, sans-serif`;
    while (ctx.measureText(value).width > boxW - 20 && fs > 16) { fs -= 2; ctx.font = `700 ${fs}px Rajdhani, sans-serif`; }
    ctx.fillStyle = ink; ctx.fillText(value, x + boxW / 2, by + 52);
    ctx.fillStyle = "#8a6a3a"; ctx.font = "700 18px Rajdhani, sans-serif"; ctx.fillText(label, x + boxW / 2, by + 84);
  });
  ctx.fillStyle = "#7a3a40"; ctx.font = "700 24px Rajdhani, sans-serif"; ctx.fillText("Check your duo free at example.com", c, H - 56);
  try { return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png")); } catch { return null; }
}

function fmtTs(ts: number | null | undefined): string {
  if (!ts) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(ts * 1000));
}

/** Premium black/gold player card for sharing: banner, name, stats, guild, dates and bio. */
async function renderPlayerCard(info: PlayerInfo): Promise<Blob | null> {
  const W = 900, H = 1180;
  await loadCanvasFonts();
  try { await Promise.all([document.fonts.load('700 56px "Cinzel"'), document.fonts.load('700 40px "Rajdhani"')]); } catch { /* fallback fonts */ }
  const banner = await loadImg(`/api/public/banner/${info.uid}`);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#1a1410"); bg.addColorStop(0.5, "#2a1f17"); bg.addColorStop(1, "#120d0a");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 160, 20, W / 2, 160, 620);
  glow.addColorStop(0, "rgba(232,190,110,0.28)"); glow.addColorStop(1, "rgba(232,190,110,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  const gold = ctx.createLinearGradient(0, 0, W, 0);
  gold.addColorStop(0, "#a8772e"); gold.addColorStop(0.5, "#f6dc9a"); gold.addColorStop(1, "#a8772e");
  ctx.strokeStyle = gold; ctx.lineWidth = 6; ctx.strokeRect(22, 22, W - 44, H - 44);
  ctx.lineWidth = 1.5; ctx.strokeRect(38, 38, W - 76, H - 76);
  const c = W / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = "#e8c879"; ctx.font = "700 24px Cinzel, serif"; ctx.fillText("ARAFAT SHOP · PLAYER CARD", c, 96);
  const bx = 70, bw = W - 140, bh = Math.round(bw * 400 / 2707) + 20, by = 124;
  ctx.save(); ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 16); ctx.clip();
  ctx.fillStyle = "#000"; ctx.fillRect(bx, by, bw, bh);
  if (banner) {
    ctx.filter = "blur(18px)"; ctx.globalAlpha = 0.6; ctx.drawImage(banner, bx - 40, by - 40, bw + 80, bh + 80);
    ctx.filter = "none"; ctx.globalAlpha = 1;
    const s = Math.min(bw / banner.width, bh / banner.height);
    const iw = banner.width * s, ih = banner.height * s;
    ctx.drawImage(banner, bx + (bw - iw) / 2, by + (bh - ih) / 2, iw, ih);
  }
  ctx.restore();
  ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 16); ctx.stroke();
  let y = by + bh + 82;
  ctx.fillStyle = gold; ctx.font = "700 54px Cinzel, serif"; ctx.fillText(info.name || `UID ${info.uid}`, c, y, W - 120);
  y += 44; ctx.fillStyle = "#cbb79a"; ctx.font = "700 28px Rajdhani, sans-serif";
  ctx.fillText(`UID ${info.uid}${info.region ? "  ·  " + info.region : ""}`, c, y);
  const stats: [string, string][] = [
    ["LEVEL", info.level != null ? String(info.level) : "—"],
    ["LIKES", info.likes != null ? info.likes.toLocaleString("en-US") : "—"],
    ["CREDIT", info.creditScore != null ? String(info.creditScore) : "—"],
  ];
  y += 40; const sw = (W - 140 - 40) / 3;
  stats.forEach(([l, v], i) => {
    const x = 70 + i * (sw + 20);
    ctx.fillStyle = "rgba(246,220,154,0.08)"; ctx.beginPath(); ctx.roundRect(x, y, sw, 120, 16); ctx.fill();
    ctx.strokeStyle = "rgba(246,220,154,0.5)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#f6dc9a"; ctx.font = "700 44px Rajdhani, sans-serif"; ctx.fillText(v, x + sw / 2, y + 62, sw - 16);
    ctx.fillStyle = "#a89377"; ctx.font = "700 20px Rajdhani, sans-serif"; ctx.fillText(l, x + sw / 2, y + 96);
  });
  y += 160;
  const rows: [string, string][] = [
    ["GUILD", info.guild ? `${info.guild.name || "—"}${info.guild.level != null ? "  ·  Lv " + info.guild.level : ""}` : "No guild"],
    ["ACCOUNT CREATED", fmtTs(info.createdAt)],
    ["LAST LOGIN", fmtTs(info.lastLogin)],
  ];
  rows.forEach(([l, v]) => {
    ctx.textAlign = "left"; ctx.fillStyle = "#a89377"; ctx.font = "700 22px Rajdhani, sans-serif"; ctx.fillText(l, 90, y);
    ctx.textAlign = "right"; ctx.fillStyle = "#f3e6cc"; ctx.font = "700 28px Rajdhani, sans-serif"; ctx.fillText(v, W - 90, y, 520);
    ctx.strokeStyle = "rgba(246,220,154,0.18)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(90, y + 22); ctx.lineTo(W - 90, y + 22); ctx.stroke();
    y += 66;
  });
  ctx.textAlign = "center";
  if (info.signature) {
    y += 10; ctx.fillStyle = "#a89377"; ctx.font = "700 22px Rajdhani, sans-serif"; ctx.fillText("BIO", c, y);
    ctx.fillStyle = "#f3e6cc"; ctx.font = "600 26px Rajdhani, sans-serif";
    const clean = info.signature.replace(/\[[^\]]*\]/g, "").trim();
    const words = clean.split(/\s+/); let line = ""; let lines = 0; y += 40;
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > W - 200 && line) { ctx.fillText(line, c, y); y += 36; line = w; if (++lines >= 2) break; } else line = t;
    }
    if (lines < 3 && line) ctx.fillText(line, c, y);
  }
  ctx.fillStyle = gold; ctx.font = "700 30px Cinzel, serif"; ctx.fillText("example.com", c, H - 92);
  ctx.fillStyle = "#a89377"; ctx.font = "700 22px Rajdhani, sans-serif"; ctx.fillText("Make your player card free", c, H - 60);
  try { return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png")); } catch { return null; }
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-background/50 px-3 py-2 text-center">
      <p className="text-base font-bold">{value}</p>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
    </div>
  );
}

function GoldStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border duo-rose-stat px-1 py-1 text-center">
      <p className="duo-num whitespace-normal break-words text-[12px] font-bold leading-tight text-amber-50">{value}</p>
      <p className="duo-label text-amber-200/60">{label}</p>
    </div>
  );
}

export function ToolCard({ tool }: { tool: (typeof TOOLS)[number] }) {
  useEffect(() => { void loadCanvasFonts(); }, []);
  const t = useT();
  const fetchInfo = useServerFn(getPlayerInfo);
  const issueNonce = useServerFn(issueToolNonce);
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [info, setInfo] = useState<PlayerInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { audioRef.current?.pause(); audioRef.current = null; }, []);
  const Icon = tool.icon;
  const { user, loading } = useAuth();
  const [askLogin, setAskLogin] = useState(false);
  const guard = () => { if (!loading && !user) { setAskLogin(true); return true; } return false; };

  async function run(v = uid): Promise<void> {
    if (guard()) return;
    const uid = v;
    if (!/^\d{5,15}$/.test(uid.trim())) { toast.error(t("free.badUid")); return; }
    if (tool.id === "duo") {
      // Started inside the click gesture so mobile browsers allow sound. Plays once, 45% volume.
      audioRef.current?.pause();
      const a = new Audio(duoSong);
      a.volume = 0.45; a.loop = false;
      audioRef.current = a;
      void a.play().catch(() => {});
    }
    setBusy(true); setFailed(false); setInfo(null);
    try {
      const { nonce } = await issueNonce();
      const r = await fetchInfo({ data: { uid: uid.trim(), nonce } });
      if (r.ok) setInfo(r.info); else if (r.error === "rate_limited") toast.error(t("free.rateLimited")); else setFailed(true);
    } catch { setFailed(true); }
    setBusy(false);
  }

  async function share(): Promise<void> {
    if (!info || (tool.id === "duo" && !info.duo)) return;
    setSharing(true);
    try {
      const isDuo = tool.id === "duo";
      const blob = isDuo ? await renderDuoCard(info) : await renderPlayerCard(info);
      if (!blob) throw new Error("render");
      const file = new File([blob], `arafat-${isDuo ? "duo" : "player"}-${info.uid}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: isDuo ? "ARAFAT SHOP Duo" : "ARAFAT SHOP Player Card" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = file.name; a.click();
        URL.revokeObjectURL(url);
        toast.success(t("free.downloaded"));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error(t("free.shareFail"));
    }
    setSharing(false);
  }

  async function copyBio(): Promise<void> {
    if (!info?.signature) return;
    await navigator.clipboard.writeText(info.signature);
    toast.success(t("free.copied"));
  }

  return (
    <div onFocusCapture={() => { guard(); }} className="gold-tool relative rounded-2xl border-2 border-gold p-5">
      <Dialog open={askLogin} onOpenChange={setAskLogin}>
        <DialogContent style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "calc(100% - 2rem)", maxWidth: "26rem" }}>
          <DialogHeader>
            <DialogTitle>{t("free.loginTitle")}</DialogTitle>
            <DialogDescription>{t("free.loginBody")}</DialogDescription>
          </DialogHeader>
          <Button asChild className="h-11 w-full font-bold"><Link to="/auth">{t("free.loginBtn")}</Link></Button>
        </DialogContent>
      </Dialog>
      <div className="mb-4 flex items-center gap-3">
        <span className="gold-tool-icon flex h-11 w-11 items-center justify-center rounded-xl border border-gold">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h3 className="gold-tool-title font-display text-lg font-bold tracking-wide">{t(tool.titleKey)}</h3>
          <p className="gold-tool-sub text-xs">{t(tool.subKey)}</p>
        </div>
      </div>
      <UidChecker onVerified={() => {}} onUid={setUid} onCheck={(v) => { setUid(v); void run(v); }} checkLabel={t("free.check")} />

      {busy && tool.id === "duo" && <KellyLoader label="Duo info loading" />}
      {busy && (
        <div className="mt-4 space-y-3 rounded-2xl border border-gold p-4" aria-live="polite">
          <div className="w-full sk rounded-xl" style={{ aspectRatio: "1633 / 400" }} />
          {tool.id === "duo" && <div className="flex justify-center"><Heart className="h-8 w-8 animate-pulse fill-current text-[var(--primary)]" /></div>}
          <div className="sk h-4 w-2/3 rounded" />
          <div className="sk h-4 w-1/2 rounded" />
        </div>
      )}

      {failed && <p className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{t("free.failed")}</p>}

      {info && tool.id === "duo" && (
        <div className="duo-gold duo-locket mt-3 space-y-1.5 p-2.5">
          <Heart aria-hidden className="duo-heart-bg fill-current" strokeWidth={0} />
          {info.duo ? (
            <>
              <div className="relative text-center">
                <p className="duo-gold-eyebrow duo-serif">ARAFAT SHOP · DUO LOVE</p>
                <p className="duo-script text-xl leading-tight">You have my heart</p>
                <div className="mt-1 space-y-0.5">
                  <div className="duo-banner"><PlayerBanner uid={info.uid} /></div>
                  <p className="duo-serif text-sm font-bold text-amber-50">{info.name || `UID ${info.uid}`} <span className="text-amber-200/70">· {info.uid}</span></p>
                </div>
                <div className="my-0.5 flex items-center justify-center gap-2 text-[var(--primary)]">
                  <Heart className="h-3 w-3 fill-current" />
                  <span className="duo-gold-x h-6 w-6"><Heart className="h-3 w-3 fill-current text-[var(--primary)]" /></span>
                  <Heart className="h-3 w-3 fill-current" />
                </div>
                <div className="space-y-0.5">
                  <div className="duo-banner"><PlayerBanner uid={info.duo.partnerUid} /></div>
                  <p className="duo-num text-sm font-bold text-amber-50">{info.duo.partnerName || "Partner"} · {info.duo.partnerUid}</p>
                </div>
              </div>
              <div className="relative text-center">
                <p className="duo-label text-amber-200/70">{t("free.duoScore")}</p>
                <p className="duo-gold-text duo-num text-2xl font-bold leading-none">{info.duo.score != null ? info.duo.score.toLocaleString("en-US") : "—"}</p>
                {info.duo.status && <span className="mt-1 inline-block rounded-full border border-amber-300/50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">{info.duo.status}</span>}
              </div>
              <div className="relative grid grid-cols-3 gap-1.5">
                <GoldStat label={t("free.duoLevel")} value={info.duo.level || "—"} />
                <GoldStat label={t("free.duoDays")} value={info.duo.days || "—"} />
                <GoldStat label={t("free.duoSince")} value={info.duo.createdOn || "—"} />
              </div>
              <button onClick={share} disabled={sharing} className="duo-gold-btn relative flex h-10 w-full items-center justify-center gap-2 rounded-xl font-bold disabled:opacity-60">
                {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                {t("free.share")}
              </button>
              <AnimatedDownloadButton className="w-full" filename={`arafat-${tool.id === "duo" ? "duo" : "player"}-${info.uid}.png`} make={() => tool.id === "duo" ? renderDuoCard(info) : renderPlayerCard(info)} />
              <p className="relative text-center text-[11px] text-amber-200/80">Likes, TCP bot & more at low price — <span className="font-bold text-amber-100">example.com</span></p>
            </>
          ) : (
            <p className="p-2 text-center text-sm text-amber-100/80">{t("free.noDuo")}</p>
          )}
        </div>
      )}

      {info && tool.id === "guild" && (
        <div className="mt-4 space-y-3 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/15 via-background/60 to-background/80 p-4">
          {info.guild ? (
            <>
              <div className="text-center">
                <p className="font-display text-xl font-bold text-violet-500">{info.guild.name || "—"}</p>
                <p className="text-xs text-muted-foreground">ID {info.guild.id}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Stat label={t("free.guildLevel")} value={info.guild.level != null ? String(info.guild.level) : "—"} />
                <Stat label={t("free.guildMembers")} value={info.guild.members != null ? String(info.guild.members) : "—"} />
              </div>
            </>
          ) : (
            <p className="p-2 text-center text-sm text-muted-foreground">{t("free.noGuild")}</p>
          )}
        </div>
      )}

      {info && tool.id === "bio" && (
        <div className="mt-4 space-y-3 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-background/60 to-background/80 p-4">
          <PlayerBanner uid={info.uid} />
          <div className="text-center">
            <p className="font-display text-xl font-bold text-amber-500">{info.name || `UID ${info.uid}`}</p>
            <p className="text-xs text-muted-foreground">UID {info.uid}{info.region ? ` · ${info.region}` : ""}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Account Created" value={fmtTs(info.createdAt)} />
            <Stat label="Last Login" value={fmtTs(info.lastLogin)} />
          </div>
          {info.signature ? (
            <>
              <p className="rounded-xl border border-border/60 bg-background/50 p-3 text-center text-sm">{info.signature}</p>
              <button onClick={copyBio}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 font-bold text-white">
                <Copy className="h-4 w-4" /> {t("free.copyBio")}
              </button>
            </>
          ) : (
            <p className="p-2 text-center text-sm text-muted-foreground">{t("free.noBio")}</p>
          )}
        </div>
      )}
      {info && tool.id === "profile" && (
        <div className="duo-gold mt-3 space-y-3 rounded-2xl p-3">
          <p className="duo-gold-eyebrow duo-serif text-center">ARAFAT SHOP · PLAYER CARD</p>
          <div className="duo-banner"><PlayerBanner uid={info.uid} /></div>
          <div className="text-center">
            <p className="duo-gold-text duo-serif text-2xl font-bold leading-tight">{info.name || `UID ${info.uid}`}</p>
            <p className="duo-num text-xs text-amber-200/70">UID {info.uid}{info.region ? ` · ${info.region}` : ""}</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <GoldStat label="Level" value={info.level != null ? String(info.level) : "—"} />
            <GoldStat label="Likes" value={info.likes != null ? info.likes.toLocaleString("en-US") : "—"} />
            <GoldStat label="Credit" value={info.creditScore != null ? String(info.creditScore) : "—"} />
          </div>
          <div className="space-y-1.5 rounded-xl border border-amber-300/30 p-2.5 text-sm">
            {([["Guild", info.guild ? `${info.guild.name || "—"}${info.guild.level != null ? ` · Lv ${info.guild.level}` : ""}` : "No guild"], ["Account Created", fmtTs(info.createdAt)], ["Last Login", fmtTs(info.lastLogin)]] as const).map(([l, v]) => (
              <div key={l} className="flex items-center justify-between gap-3">
                <span className="duo-label shrink-0 text-amber-200/60">{l}</span>
                <span className="duo-num text-right text-[13px] font-bold leading-tight text-amber-50">{v}</span>
              </div>
            ))}
          </div>
          {info.signature && <p className="rounded-xl border border-amber-300/30 p-2.5 text-center text-sm text-amber-50/90">{info.signature.replace(/\[[^\]]*\]/g, "").trim()}</p>}
          <button onClick={share} disabled={sharing} className="duo-gold-btn flex h-11 w-full items-center justify-center gap-2 rounded-xl font-bold disabled:opacity-60">
            {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            {t("free.share")}
          </button>
              <AnimatedDownloadButton className="w-full" filename={`arafat-${"player"}-${info.uid}.png`} make={() => renderPlayerCard(info)} />
        </div>
      )}
    </div>
  );
}

export function FreeTools() {
  useEffect(() => { void loadCanvasFonts(); }, []);
  const t = useT();
  return (
    <section id="free-items" className="mt-10">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-xs uppercase tracking-widest text-muted-foreground">{t("free.eyebrow")}</p>
          <h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            <Gift className="h-6 w-6 text-primary" /> {t("free.title")}
          </h2>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground sm:text-sm">{t("free.tag")}</span>
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {TOOLS.map((tool) => <ToolCard key={tool.id} tool={tool} />)}
      </div>
    </section>
  );
}
