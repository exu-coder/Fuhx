/** FFGlory reseller API (server only). The shared master header is public in their docs; the account api_key is owner-entered and never leaves the server. */
const BASE = "https://ffglory.pro";
const MASTER = "22e15fc938aef0cf08bff1a4dd7a4aaa";
export type GloryConfig = { enabled: boolean; api_key: string; price: number };
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
export async function gloryConfig(): Promise<GloryConfig> {
  const { data } = await (await admin()).from("settings").select("value").eq("key", "glory_config").maybeSingle();
  const v = (data?.value ?? {}) as Partial<GloryConfig>;
  return { enabled: v.enabled !== false, api_key: String(v.api_key ?? ""), price: Number(v.price) > 0 ? Number(v.price) : 85 };
}
async function call(key: string, method: "GET" | "POST", path: string, body?: unknown) {
  const r = await fetch(`${BASE}${path}?api_key=${encodeURIComponent(key)}`, {
    method, headers: { "x-api-key": MASTER, "content-type": "application/json", accept: "application/json" },
    body: body ? JSON.stringify(body) : null, signal: AbortSignal.timeout(20_000),
  });
  const json = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, json: json as any };
}
let cache: { at: number; key: string; stock: number } | null = null;
const HOUR = 3_600_000;
/** Shared stock snapshot saved in settings.glory_stock so every visitor reads it without hitting the provider. */
export async function gloryStoredStock(): Promise<{ stock: number; at: number } | null> {
  const { data } = await (await admin()).from("settings").select("value").eq("key", "glory_stock").maybeSingle();
  const v = data?.value as { stock?: number; at?: number } | null;
  return v && typeof v.stock === "number" ? { stock: v.stock, at: Number(v.at ?? 0) } : null;
}
export async function saveStock(stock: number) {
  const at = Date.now();
  await (await admin()).from("settings").upsert({ key: "glory_stock", value: { stock, at } as never }, { onConflict: "key" });
  return { stock, at };
}
/** Fresh provider read saved for everyone. */
export async function gloryRecheck(key: string) { return saveStock(await gloryStock(key, true)); }
/** Stored stock, refreshed from the provider when older than one hour. */
export async function gloryCachedStock(key: string) {
  const s = await gloryStoredStock();
  if (s && Date.now() - s.at < HOUR) return s;
  return gloryRecheck(key).catch(() => s ?? { stock: 0, at: 0 });
}
/** Live basic-credit stock, cached 30s per worker so many viewers don't hammer the provider. */
export async function gloryStock(key: string, fresh = false): Promise<number> {
  if (!fresh && cache && cache.key === key && Date.now() - cache.at < 30_000) return cache.stock;
  const r = await call(key, "GET", "/api/auth/me");
  if (!r.ok || typeof r.json?.basic_credits !== "number") throw new Error(`stock ${r.status}`);
  cache = { at: Date.now(), key, stock: Math.max(0, Math.floor(r.json.basic_credits)) };
  if (fresh) await saveStock(cache.stock).catch(() => undefined);
  return cache.stock;
}
export async function gloryCreateCoupon(key: string, credits: number): Promise<{ code: string } | null> {
  cache = null;
  try {
    const r = await call(key, "POST", "/api/client/create-coupon", { basic_credits: credits, premium_credits: 0 });
    const code = r.json?.coupon?.code;
    if (r.ok && typeof code === "string" && code) return { code };
    return null;
  } catch { return null; }
}
/** After an ambiguous failure, find an active coupon with these credits created since `since` and not yet handed out. */
export async function gloryFindCoupon(key: string, credits: number, since: number, taken: Set<string>) {
  try {
    const r = await call(key, "GET", "/api/client/my-coupons");
    if (!r.ok || !Array.isArray(r.json)) return null;
    const c = r.json.find((x: any) => x?.status === "active" && Number(x?.basic_credits) === credits && !taken.has(x.code) && Date.parse(x.created_at) >= since - 10_000);
    return c ? { code: String(c.code) } : null;
  } catch { return null; }
}
/** Redeem a FFGlory coupon into the shop's own account (adds provider stock). */
export async function gloryRedeemCoupon(key: string, code: string): Promise<{ ok: true; basic: number; premium: number; stock: number | null } | { ok: false; error: string }> {
  cache = null;
  try {
    const r = await call(key, "POST", "/api/client/redeem-coupon", { code });
    if (!r.ok) return { ok: false, error: r.status === 429 ? "Rate limited: 5 tries per minute, wait a bit." : String(r.json?.detail ?? r.json?.error ?? r.json?.message ?? `Failed (${r.status})`).slice(0, 200) };
    const stock = await gloryStock(key, true).catch(() => null);
    return { ok: true, basic: Number(r.json?.basic_credits ?? 0), premium: Number(r.json?.premium_credits ?? 0), stock };
  } catch { return { ok: false, error: "Provider not reachable" }; }
}

/** Create the coupon for a paid (processing) order, reconcile ambiguous failures, settle once and refund the rest. */
export async function fulfillGlory(id: string) {
  const db = await admin();
  const { gloryRefund } = await import("./glory-rules");
  const { data: row } = await db.from("glory_orders").select("*").eq("id", id).maybeSingle();
  const o = row as any;
  if (!o) throw new Error("Order not found");
  if (o.status !== "processing") return { id, status: String(o.status), code: (o.code as string | null) ?? null, credits: Number(o.credits), delivered: Number(o.delivered_credits), refunded: Number(o.refunded) };
  const c = await gloryConfig();
  const price = Number(o.price), since = Date.parse(o.created_at);
    // 2) Create the coupon; on failure reconcile, then deliver whatever stock remains.
    let delivered = o.credits, note = "";
    let coupon = await gloryCreateCoupon(c.api_key, o.credits);
    if (!coupon) {
      const { data: used } = await db.from("glory_orders").select("code").not("code", "is", null).gte("created_at", new Date(since - 60_000).toISOString());
      coupon = await gloryFindCoupon(c.api_key, o.credits, since, new Set(((used ?? []) as any[]).map((u) => u.code)));
    }
    if (!coupon) {
      const left = await gloryStock(c.api_key, true).catch(() => 0);
      delivered = Math.min(left, o.credits - 1);
      coupon = delivered > 0 ? await gloryCreateCoupon(c.api_key, delivered) : null;
      if (!coupon) delivered = 0;
      note = delivered ? `partial: ${delivered}/${o.credits}` : "provider failed";
    }
    const refund = gloryRefund(price, o.credits, delivered);
    const { data: s } = await db.rpc("glory_settle" as never, { _id: id, _delivered: delivered, _code: coupon?.code ?? "", _refund: refund, _note: note } as never);
    const settled = (s ?? {}) as { status?: string; refund?: number };
    if (o.telegram_id && refund > 0) {
      const { fbCreditBalance } = await import("./firebase.server");
      let ok = false; for (let i = 0; i < 3 && !ok; i++) ok = (await fbCreditBalance(o.telegram_id, refund, `glory-refund-${id}`).catch(() => ({ ok: false }))).ok;
      if (!ok) { const { logAlert } = await import("./alerts.server"); await logAlert(o.user_id, "firebase_credit_failed", { amount: refund, key: `glory-refund-${id}` }).catch(() => undefined); }
    }
    const { tgLog } = await import("./tg-log.server");
    await tgLog(delivered === o.credits ? "New FFGlory order" : "FFGlory order short / failed", { Credits: `${delivered}/${o.credits}`, Price: `৳${price}`, Refunded: `৳${refund}`, Status: settled.status ?? "" }, o.user_id).catch(() => undefined);
    return { id, status: settled.status ?? (delivered ? "delivered" : "refunded"), code: coupon?.code ?? null, credits: Number(o.credits), delivered, refunded: refund };
}

/** Owner Telegram bot order: the owner's own FFGlory stock, so nothing is charged (paid 0 = no refund can ever credit a balance). */
export async function adminGloryOrder(userId: string, credits: number) {
  const { GLORY_MAX_CREDITS, gloryPrice } = await import("./glory-rules");
  if (!Number.isInteger(credits) || credits < 1 || credits > GLORY_MAX_CREDITS) throw new Error(`Send 1 to ${GLORY_MAX_CREDITS} credits.`);
  const c = await gloryConfig();
  if (!c.api_key) throw new Error("FFGlory API key not set");
  const stock = await gloryStock(c.api_key, true).catch(() => -1);
  if (stock < 0) throw new Error("Stock check failed, try again.");
  if (stock < credits) throw new Error(stock ? `Only ${stock} credit in stock.` : "Out of stock.");
  const db = await admin();
  const { data: ins, error } = await db.from("glory_orders").insert({ user_id: userId, request_key: `tg-admin-${crypto.randomUUID()}`, credits, price: gloryPrice(credits, c.price), paid: 0, status: "processing", telegram_id: null, note: "telegram admin order" } as never).select("id").single();
  if (error || !ins) throw new Error("Order could not be created");
  const r = await fulfillGlory(String((ins as { id: string }).id));
  return { ...r, stockBefore: stock };
}
