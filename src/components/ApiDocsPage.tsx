import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Copy, Check, KeyRound, Lock, Menu, ArrowRight, Wallet, Activity, ShieldCheck, Loader2, Coins, TriangleAlert } from "lucide-react";
import { getApiDocs, createApiKey, revokeApiKey } from "@/lib/api.functions";
import type { getPublicApiDocs } from "@/lib/api-docs.functions";
import { apiKeyPanelState } from "@/lib/api-key-panel";
import { useAuth } from "@/hooks/useAuth";
import { useT, type TKey } from "@/i18n";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";

const SECTIONS = ["start", "auth", "endpoint", "params", "pricing", "membership", "sms", "refund", "rate", "responses", "errors", "code", "security"] as const;
type DocsData = Extract<Awaited<ReturnType<typeof getApiDocs>>, { locked: false }>;
type PublicDocsData = Awaited<ReturnType<typeof getPublicApiDocs>>;

function CopyBtn({ text }: { text: string }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  return <Button variant="ghost" type="button" className={`c-ghost c-copy inline-flex items-center gap-1 ${ok ? "is-copied" : ""}`} aria-live="polite" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); } catch { setOk(false); } }}>
    {ok ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {ok ? t("api.copied") : t("api.copy")}
  </Button>;
}

function CopyAiNote({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <Button type="button" className="c-btn inline-flex items-center gap-1" aria-live="polite" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); } catch { setOk(false); } }}>
    {ok ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {ok ? "Copied" : "Copy AI NOTE"}
  </Button>;
}

function CodePanel({ children, title }: { children: string; title?: string }) {
  return <div className="c-code overflow-hidden">
    <div className="flex items-center gap-1.5 border-b px-3 py-2" style={{ borderColor: "var(--c-line)" }}>
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--c-err)" }} />
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--c-warn)" }} />
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--c-ok)" }} />
      {title && <span className="c-muted ml-2 text-[11px]">{title}</span>}
      <span className="ml-auto"><CopyBtn text={children} /></span>
    </div>
    <pre className="overflow-x-auto p-3 leading-relaxed"><code>{children}</code></pre>
  </div>;
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section id={id} className="c-section scroll-mt-20 space-y-3">
    <h2 className="c-heading flex items-center gap-3 font-display text-xl font-bold"><span className="c-coin c-section-coin" aria-hidden="true">{String(SECTIONS.indexOf(id as typeof SECTIONS[number]) + 1).padStart(2, "0")}</span>{title}</h2>
    {children}
  </section>;
}

export function ApiDocsPage({ d }: { d: PublicDocsData }) {
  const t = useT();
  const qc = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const fetchPersonal = useServerFn(getApiDocs);
  const { data: personal, error: personalError } = useQuery({
    queryKey: ["api-key-panel", user?.id], enabled: !!user && !authLoading,
    queryFn: () => fetchPersonal(), staleTime: 30_000,
  });
  const panelState = apiKeyPanelState(!!user, authLoading, personal);
  const eligible = panelState === "eligible" && personal?.locked === false ? personal : null;
  const create = useServerFn(createApiKey);
  const revoke = useServerFn(revokeApiKey);
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("start");
  const consoleRef = useRef<HTMLDivElement>(null);
  const activeKey = !!eligible?.key && !eligible.key.revoked_at;
  useEffect(() => {
    const root = consoleRef.current;
    if (!root) return;
    const sections = root.querySelectorAll<HTMLElement>(".c-section");
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        reveal.unobserve(entry.target);
      }
    }, { threshold: 0.05 });
    sections.forEach(section => { section.classList.add("c-observed"); reveal.observe(section); });
    const update = () => {
      let current = "start";
      sections.forEach(section => { if (section.getBoundingClientRect().top <= 180) current = section.id; });
      setActiveSection(current);
    };
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => { reveal.disconnect(); window.removeEventListener("scroll", update); };
  }, []);
  useEffect(() => { setFresh(null); setConfirmRevoke(false); setActionError(false); }, [user?.id]);
  const [uid, setUid] = useState("");
  const [pkg, setPkg] = useState(d.packages[0]?.id ?? "");
  const [tab, setTab] = useState<"curl" | "python" | "go" | "php" | "javascript">("curl");
  const builtUrl = `${d.baseUrl}?uid=${encodeURIComponent(uid || "123456789")}&key=YOUR_API_KEY${pkg && pkg !== d.packages[0]?.id ? `&package=${pkg}` : ""}`;
  const keyAction = async (fn: "create" | "revoke") => {
    setBusy(true); setActionError(false);
    try {
      if (fn === "create") { const r = await create(); setFresh(r.key); } else { await revoke(); setFresh(null); }
      await qc.invalidateQueries({ queryKey: ["api-key-panel", user?.id] });
    } catch { setActionError(true); } finally { setBusy(false); setConfirmRevoke(false); }
  };
  const c = d.content;
  const responses = [
    { k: "api.r.ok", cls: "c-ok b-ok", body: c.responses.delivered },
    { k: "api.r.already", cls: "c-warn b-warn", body: c.responses.already },
    { k: "api.r.err", cls: "c-err b-err", body: c.responses.error },
  ] as const;
  const chip = (h: number) => h < 300 ? "c-ok" : h === 429 || h === 409 || h === 402 ? "c-warn" : "c-err";

  return <div className="api-console" ref={consoleRef}>
    <div className="mx-auto flex max-w-6xl gap-8 px-4 pb-28 pt-6">
      <aside className={`c-nav ${navOpen ? "fixed inset-x-4 top-20 z-50 block" : "hidden"} lg:sticky lg:top-20 lg:block lg:h-fit lg:w-52 lg:shrink-0`}>
        <nav className="c-card space-y-0.5 p-2">{SECTIONS.map(s => <a key={s} href={`#${s}`} onClick={() => setNavOpen(false)} aria-current={activeSection === s ? "location" : undefined} className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${activeSection === s ? "is-active" : ""}`}><span className="c-nav-number">{String(SECTIONS.indexOf(s) + 1).padStart(2, "0")}</span>{t(`api.s.${s}` as TKey)}</a>)}</nav>
      </aside>
      <main className="min-w-0 flex-1 space-y-12">
        <div className="flex items-center justify-between gap-2"><Link to="/" className="c-ghost inline-flex items-center gap-2 font-semibold">ARAFAT SHOP</Link><Button variant="ghost" type="button" className="c-ghost inline-flex items-center gap-2 lg:hidden" onClick={() => setNavOpen(v => !v)}><Menu className="h-4 w-4" /> {t("api.menu")}</Button></div>
        <header className="c-hero grid items-start gap-6 xl:grid-cols-[1fr_minmax(0,22rem)]">
          <div className="space-y-3 pt-2">
            {eligible?.reseller && <span className="gold-badge">{t("api.reseller")}</span>}
            <div className="c-coin c-hero-coin" aria-hidden="true"><Coins /></div>
            <h1 className="c-heading c-title font-display text-4xl font-black sm:text-5xl">ARAFAT Like API</h1>
            <p className="c-muted max-w-lg">{t("api.tagline")}</p>
          </div>
          <div className="c-card c-key-card space-y-4 p-5">
            <p className="c-muted flex items-center gap-2 text-xs uppercase tracking-wider"><span className="c-coin c-section-coin"><KeyRound className="h-4 w-4" /></span> {t("api.yourKey")}</p>
            {panelState === "sign-in" ? <div className="space-y-3"><p className="c-muted text-sm">{t("api.signInKey")}</p><Button asChild className="c-btn"><Link to="/auth">{t("auth.signIn")}</Link></Button></div>
              : panelState === "locked" && personal?.locked ? <div className="space-y-3">
                <Lock className="c-gold h-6 w-6" /><p className="font-semibold">{t("api.lockedTitle")}</p>
                <p className="c-muted text-sm">{t("api.lockedBody", { x: personal.recharged.toFixed(2), y: personal.remaining.toFixed(2) })}</p>
                {personal.verifyPending && <p role="status" className="c-warn text-sm">{t("api.verifyPending")}</p>}
                <div className="bar"><div style={{ width: `${personal.progress}%` }} /></div>
                <Button asChild className="c-btn"><Link to="/add-money"><Wallet />{t("api.addMoney")}</Link></Button>
              </div>
              : eligible ? <>
                {fresh ? <div className="space-y-2"><code className="c-code block break-all p-2">{fresh}</code><p className="c-warn text-xs">{t("api.keyOnce")}</p><CopyBtn text={fresh} /></div> : <code className="c-code block break-all p-2">{eligible.key?.masked ?? t("api.noKey")}</code>}
                <KeyDetails keyInfo={eligible.key ?? null} />
                <div className="flex flex-wrap gap-2">{activeKey ? <Button variant="destructive" disabled={busy} className="c-revoke" onClick={() => setConfirmRevoke(true)}><TriangleAlert />{t("api.revoke")}</Button> : <Button disabled={busy} className="c-btn" onClick={() => void keyAction("create")}><KeyRound />{eligible.key ? t("api.generateNew") : t("api.createKey")}</Button>}</div>
                {actionError && <p role="alert" className="c-err text-sm">{t("api.keyError")}</p>}
                <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm" style={{ borderColor: "var(--c-line)" }}>
                  <div><p className="c-muted text-xs">{t("api.balance")}</p><p className="font-bold">৳{Number(eligible.balance).toFixed(2)}</p></div>
                  <div><p className="c-muted flex items-center gap-1 text-xs"><Activity className="h-3 w-3" /> {t("api.usage")}</p><p className="font-bold">{eligible.usage}</p></div>
                </div>
              </> : personalError ? <p role="alert" className="c-err text-sm">{t("common.pageError")}</p> : <Loader2 className="c-gold h-6 w-6 animate-spin" />}
          </div>
        </header>
        <div className="c-card flex flex-wrap items-center gap-3 p-4"><span className="dot" /><span className="c-ok text-xs font-semibold">{t("api.operational")}</span><span className="c-muted text-xs">{t("api.baseUrl")}</span><code className="block w-full min-w-0 basis-full break-all text-sm">{d.baseUrl}</code><CopyBtn text={d.baseUrl} /></div>
        <Section id="start" title={t("api.s.start")}><p className="c-muted text-sm">{t("api.startBody")}</p></Section>
        <Section id="auth" title={t("api.s.auth")}><p className="c-muted text-sm">{t("api.authBody")}</p><CodePanel>{`GET ${d.baseUrl}?uid=123456789&key=YOUR_API_KEY`}</CodePanel></Section>
        <Section id="endpoint" title={t("api.s.endpoint")}>
          <p className="c-muted text-sm">{t("api.endpointBody")}</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="c-card space-y-3 p-4"><p className="font-semibold">{t("api.builder")}</p><p className="c-muted text-xs">{t("api.builderNote")}</p>
              <input className="c-input" inputMode="numeric" aria-label={t("api.uid")} placeholder={t("api.uid")} value={uid} onChange={e => setUid(e.target.value.replace(/\D/g, "").slice(0, 13))} />
              <div className="grid gap-2"><select className="c-input" aria-label={t("api.package")} value={pkg} onChange={e => setPkg(e.target.value)}>{d.packages.map(p => <option key={p.id} value={p.id}>{p.name} · ৳{p.price} · {p.type === "auto" ? `Auto ${p.totalLikes} (220/day)` : "Instant"}</option>)}</select></div>
              <code className="c-code block break-all p-2">{builtUrl}</code><CopyBtn text={builtUrl} />
            </div><CodePanel title={t("api.sample")}>{JSON.stringify(c.responses.delivered, null, 2)}</CodePanel>
          </div>
        </Section>
        <Section id="params" title={t("api.s.params")}><div className="c-card divide-y overflow-hidden" style={{ borderColor: "var(--c-line)" }}>{c.params.map(p => <div key={p.name} className="flex flex-wrap items-baseline gap-3 p-3 text-sm" style={{ borderColor: "var(--c-line)" }}><code className="c-gold font-bold">{p.name}</code><span className={`chip ${p.required ? "c-err" : "c-muted"}`}>{p.required ? t("api.required") : t("api.optional")}</span><span className="c-muted text-xs">{p.type}</span><span className="w-full sm:w-auto sm:flex-1">{p.desc}</span></div>)}</div></Section>
        <Section id="pricing" title={t("api.s.pricing")}><p className="c-muted text-sm">{t("api.pricingBody")}</p><div className="grid gap-3 sm:grid-cols-3">{d.packages.map(p => <div key={p.id} className="c-card space-y-1 p-4"><p className="font-semibold">{p.name}</p><p className="c-gold text-2xl font-black">৳{p.price}</p><p className="c-muted text-xs">{p.type === "auto" ? `${p.totalLikes} likes · first 220 now, then 220/day` : `${p.likes} likes · instant`}</p><span className={`chip ${p.type === "auto" ? "c-warn" : "c-ok"}`}>{p.type === "auto" ? "AUTO-LIKE" : "INSTANT"}</span><code className="c-muted block break-all text-[10px]">package={p.id}</code></div>)}</div>
          <div className="flex flex-wrap items-center gap-2 pt-2">{(["api.flow1", "api.flow2", "api.flow3", "api.flow4", "api.flow5"] as const).map((k, i) => <span key={k} className="flex items-center gap-2"><span className="c-card px-3 py-2 text-xs font-semibold"><span className="c-gold mr-1">{i + 1}</span>{t(k)}</span>{i < 4 && <ArrowRight className="c-gold h-4 w-4" />}</span>)}</div>
        </Section>
        <Section id="membership" title={t("api.s.membership")}>
          <p className="c-muted text-sm">{t("api.membershipBody")}</p>
          <div className="c-card flex flex-wrap items-center gap-3 p-4"><span className="chip c-ok">GET</span><code className="block min-w-0 flex-1 break-all text-sm">{`${c.membershipUrl}?key=YOUR_API_KEY`}</code><CopyBtn text={`${c.membershipUrl}?key=YOUR_API_KEY`} /></div>
          <div className="c-card divide-y overflow-hidden" style={{ borderColor: "var(--c-line)" }}>{c.membershipParams.map(p => <div key={p.name} className="flex flex-wrap items-baseline gap-3 p-3 text-sm" style={{ borderColor: "var(--c-line)" }}><code className="c-gold font-bold">{p.name}</code><span className={`chip ${p.required ? "c-err" : "c-muted"}`}>{p.required ? t("api.required") : t("api.optional")}</span><span className="c-muted text-xs">{p.type}</span><span className="w-full sm:w-auto sm:flex-1">{p.desc}</span></div>)}</div>
          <div className="grid gap-4 lg:grid-cols-2"><CodePanel title="status 4 · auto-like order">{JSON.stringify(c.responses.auto, null, 2)}</CodePanel><CodePanel title="/membership response">{JSON.stringify(c.responses.membership, null, 2)}</CodePanel></div>
        </Section>
        <Section id="sms" title={t("api.s.sms")}>
          <p className="c-muted text-sm">Send a custom SMS to any Bangladesh mobile number from your wallet, using the same API key. One call = one SMS.</p>
          <div className="c-card flex flex-wrap items-center gap-3 p-4"><span className="chip c-ok">GET</span><span className="chip c-ok">POST</span><code className="block min-w-0 flex-1 break-all text-sm">{c.sms.url}</code><CopyBtn text={c.sms.url} /></div>
          <ol className="c-card list-decimal space-y-1 p-4 pl-8 text-sm">{c.sms.steps.map(x => <li key={x}>{x}</li>)}</ol>
          <div className="c-card divide-y overflow-hidden" style={{ borderColor: "var(--c-line)" }}>{c.sms.params.map(p => <div key={p.name} className="flex flex-wrap items-baseline gap-3 p-3 text-sm" style={{ borderColor: "var(--c-line)" }}><code className="c-gold font-bold">{p.name}</code><span className={`chip ${p.required ? "c-err" : "c-muted"}`}>{p.required ? t("api.required") : t("api.optional")}</span><span className="c-muted text-xs">{p.type}</span><span className="w-full sm:w-auto sm:flex-1">{p.desc}</span></div>)}</div>
          <div className="grid gap-3 sm:grid-cols-2">{c.sms.pricing.map(x => <div key={x.who} className="c-card flex items-center justify-between p-3 text-sm"><span>{x.who}</span><b className="c-gold">{x.price}</b></div>)}</div>
          <div className="grid gap-4 lg:grid-cols-3"><CodePanel title="status 1 · sent">{JSON.stringify(c.sms.responses.sent, null, 2)}</CodePanel><CodePanel title="status 3 · not confirmed">{JSON.stringify(c.sms.responses.uncertain, null, 2)}</CodePanel><CodePanel title="status 0 · error">{JSON.stringify(c.sms.responses.error, null, 2)}</CodePanel></div>
          <div className="c-card divide-y overflow-hidden text-sm" style={{ borderColor: "var(--c-line)" }}>{c.sms.errors.map(e => <div key={e.code} className="flex flex-wrap items-baseline gap-3 p-3" style={{ borderColor: "var(--c-line)" }}><span className={`chip ${chip(e.http)}`}>{e.http}</span><code className="font-bold">{e.code}</code><span className="c-muted w-full sm:w-auto sm:flex-1">{e.desc}</span></div>)}</div>
          <CodePanel title="cURL">{c.sms.code.curl}</CodePanel>
          <div className="grid gap-4 lg:grid-cols-2"><CodePanel title="Python">{c.sms.code.python}</CodePanel><CodePanel title="JavaScript">{c.sms.code.javascript}</CodePanel></div>
          <CodePanel title="PHP">{c.sms.code.php}</CodePanel>
        </Section>
        <Section id="refund" title={t("api.s.refund")}>
          <p className="c-muted text-sm">Refund the undelivered likes of your own auto-like packages for one UID. The money goes back to your balance instantly, at the exact price you paid.</p>
          <div className="c-card flex flex-wrap items-center gap-3 p-4"><span className="chip c-ok">GET</span><span className="chip c-ok">POST</span><code className="block min-w-0 flex-1 break-all text-sm">{c.refund.url}</code><CopyBtn text={c.refund.url} /></div>
          <ol className="c-card list-decimal space-y-1 p-4 pl-8 text-sm">{c.refund.steps.map(x => <li key={x}>{x}</li>)}</ol>
          <div className="c-card divide-y overflow-hidden" style={{ borderColor: "var(--c-line)" }}>{c.refund.params.map(p => <div key={p.name} className="flex flex-wrap items-baseline gap-3 p-3 text-sm" style={{ borderColor: "var(--c-line)" }}><code className="c-gold font-bold">{p.name}</code><span className={`chip ${p.required ? "c-err" : "c-muted"}`}>{p.required ? t("api.required") : t("api.optional")}</span><span className="c-muted text-xs">{p.type}</span><span className="w-full sm:w-auto sm:flex-1">{p.desc}</span></div>)}</div>
          <div className="grid gap-4 lg:grid-cols-3"><CodePanel title="preview=1">{JSON.stringify(c.refund.responses.preview, null, 2)}</CodePanel><CodePanel title="status 1 · refunded">{JSON.stringify(c.refund.responses.done, null, 2)}</CodePanel><CodePanel title="status 0 · error">{JSON.stringify(c.refund.responses.error, null, 2)}</CodePanel></div>
          <div className="c-card divide-y overflow-hidden text-sm" style={{ borderColor: "var(--c-line)" }}>{c.refund.errors.map(e => <div key={e.code} className="flex flex-wrap items-baseline gap-3 p-3" style={{ borderColor: "var(--c-line)" }}><span className={`chip ${chip(e.http)}`}>{e.http}</span><code className="font-bold">{e.code}</code><span className="c-muted w-full sm:w-auto sm:flex-1">{e.desc}</span></div>)}</div>
          <CodePanel title="cURL">{c.refund.code.curl}</CodePanel>
          <div className="grid gap-4 lg:grid-cols-2"><CodePanel title="Python">{c.refund.code.python}</CodePanel><CodePanel title="JavaScript">{c.refund.code.javascript}</CodePanel></div>
          <CodePanel title="PHP">{c.refund.code.php}</CodePanel>
        </Section>
        <Section id="rate" title={t("api.s.rate")}>
          <ul className="space-y-2 text-sm">{c.rateLimit.map(x => <li key={x} className="c-card flex gap-3 p-3"><ShieldCheck className="c-gold h-5 w-5 shrink-0" /> {x}</li>)}</ul>
        </Section>
        <Section id="responses" title={t("api.s.responses")}><div className="grid gap-4 lg:grid-cols-3">{responses.map(r => <div key={r.k} className={`c-card space-y-2 border p-3 ${r.cls}`}><p className="text-sm font-bold">status {String(r.body.status)} · {t(r.k)}</p><pre className="c-code overflow-x-auto p-2 text-[11px]">{JSON.stringify(r.body, null, 2)}</pre></div>)}</div><div className="c-card space-y-2 p-3"><p className="c-muted text-sm font-semibold">status 2 · Same UID, 2nd call</p><pre className="c-code overflow-x-auto p-2 text-[11px]">{JSON.stringify(c.responses.pending, null, 2)}</pre></div></Section>
        <Section id="errors" title={t("api.s.errors")}><div className="c-card overflow-x-auto"><table className="w-full text-left text-sm"><thead className="c-muted text-xs"><tr><th className="p-3">{t("api.httpCol")}</th><th className="p-3">{t("api.codeCol")}</th><th className="p-3">{t("api.descCol")}</th></tr></thead><tbody>{c.errors.map(e => <tr key={e.code} className="border-t" style={{ borderColor: "var(--c-line)" }}><td className="p-3"><span className={`chip ${chip(e.http)}`}>{e.http}</span></td><td className="p-3"><code className="text-xs">{e.code}</code></td><td className="c-muted p-3">{e.desc}</td></tr>)}</tbody></table></div></Section>
        <Section id="code" title={t("api.s.code")}><div className="flex flex-wrap gap-1">{(["curl", "python", "go", "javascript", "php"] as const).map(k => <Button variant="ghost" key={k} type="button" onClick={() => setTab(k)} className={tab === k ? "c-btn" : "c-ghost"}>{k === "curl" ? "cURL" : k === "go" ? "Go" : k === "php" ? "PHP" : k === "javascript" ? "JavaScript" : "Python"}</Button>)}</div><CodePanel title={tab}>{c.code[tab]}</CodePanel></Section>
        <Section id="security" title={t("api.s.security")}>
          {eligible && <div className="c-card space-y-3 p-4"><p className="c-muted text-xs">{t("api.yourKey")}</p><code className="c-code block break-all p-2">{eligible.key?.masked ?? t("api.noKey")}</code><KeyDetails keyInfo={eligible.key ?? null} />{activeKey ? <Button variant="destructive" className="c-revoke" disabled={busy} onClick={() => setConfirmRevoke(true)}><TriangleAlert />{t("api.revoke")}</Button> : <Button className="c-btn" disabled={busy} onClick={() => void keyAction("create")}><KeyRound />{eligible.key ? t("api.generateNew") : t("api.createKey")}</Button>}</div>}
          <ul className="space-y-2 text-sm">{(["api.sec1", "api.sec2", "api.sec3", "api.sec4"] as const).map(k => <li key={k} className="c-card flex gap-3 p-3"><ShieldCheck className="c-gold h-5 w-5 shrink-0" /> {t(k)}</li>)}</ul>
        </Section>
        <section id="ai-note" className="scroll-mt-20 space-y-3">
          <h2 className="c-heading font-display text-xl font-bold">AI NOTE</h2>
          <CopyAiNote text={c.aiNote} />
          <pre className="c-code whitespace-pre-wrap p-4 text-xs leading-relaxed">{c.aiNote}</pre>
        </section>
      </main>
    </div>
    <AlertDialog open={!!eligible && confirmRevoke} onOpenChange={setConfirmRevoke}><AlertDialogContent className="api-console c-confirm min-h-0 w-[calc(100%_-_2rem)] rounded-lg"><AlertDialogTitle>{t("api.revoke")}</AlertDialogTitle><AlertDialogDescription className="c-muted">{t("api.revokeConfirm")}</AlertDialogDescription><AlertDialogFooter><Button variant="ghost" className="c-ghost" disabled={busy} onClick={() => setConfirmRevoke(false)}>{t("sms.cancel")}</Button><Button variant="destructive" className="c-revoke" disabled={busy} onClick={() => void keyAction("revoke")}>{busy ? <Loader2 className="animate-spin" /> : <TriangleAlert />}{t("api.confirmRevoke")}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}

function KeyDetails({ keyInfo }: { keyInfo: DocsData["key"] }) {
  const t = useT();
  return <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="c-muted">{t("api.created")} · {keyInfo ? new Date(keyInfo.created_at).toLocaleDateString() : "—"}</span><span role="status" className={`chip ${!keyInfo ? "c-muted" : keyInfo.revoked_at ? "c-err" : "c-ok"}`}>{t("api.status")} · {t(!keyInfo ? "api.noKey" : keyInfo.revoked_at ? "api.revoked" : "api.active")}</span></div>;
}