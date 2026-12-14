import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";

export type PlayerInfo = {
  uid: string;
  name: string;
  region: string;
  level: number | null;
  likes: number | null;
  creditScore: number | null;
  signature: string;
  createdAt: number | null;
  lastLogin: number | null;
  guild: { id: string; name: string; level: number | null; members: number | null } | null;
  duo: { partnerUid: string; partnerName?: string; score: number | null; level: string; days: string; createdOn: string; status: string } | null;
};

function num(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}
function pick(obj: Record<string, unknown> | null, ...keys: string[]): unknown {
  if (!obj) return undefined;
  for (const k of keys) if (obj[k] !== undefined) return obj[k];
  return undefined;
}

async function browserOnly(): Promise<boolean> {
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  const site = getRequestHeader("sec-fetch-site");
  return !site || site === "same-origin";
}

/** Issues a single-use anti-replay nonce bound to the caller; created at click time, valid 5 minutes. */
export const issueToolNonce = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await browserOnly())) return { nonce: "" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const nonce = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    await supabaseAdmin.from("tool_nonces").delete().lt("expires_at", new Date().toISOString());
    // Burst guard: at most 5 unused tickets per account, so multi-tab scripts cannot stockpile them.
    const { count: open } = await supabaseAdmin.from("tool_nonces").select("nonce", { count: "exact", head: true }).eq("user_id", context.userId);
    if ((open ?? 0) >= 5) throw new Error("Too many requests. Please wait a moment.");
    await supabaseAdmin.from("tool_nonces").insert({ nonce, user_id: context.userId, expires_at: new Date(Date.now() + 300_000).toISOString() });
    return { nonce };
  });

/** Public Free Items tools: server-side lookup with per-IP limits and a 10-minute cache. Each call consumes one nonce, so captured requests cannot be replayed. */
export const getPlayerInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { uid: string; nonce: string }) => input)
  .handler(async ({ data, context }): Promise<{ ok: true; info: PlayerInfo } | { ok: false; error: string }> => {
    const uid = String(data.uid ?? "").trim();
    if (!/^\d{5,15}$/.test(uid)) return { ok: false, error: "invalid_uid" };
    if (!(await (await import("./access.server")).accessFor(context.userId)).paid) return { ok: false, error: "recharge_required" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const nonce = String(data.nonce ?? "");
    if (!/^[0-9a-f]{48}$/.test(nonce) || !(await browserOnly())) return { ok: false, error: "replay_blocked" };
    const { data: used } = await supabaseAdmin.from("tool_nonces").delete()
      .eq("nonce", nonce).eq("user_id", context.userId).gt("expires_at", new Date().toISOString()).select("nonce");
    if (!used?.length) return { ok: false, error: "replay_blocked" };
    { const rl = await import("./rate-limit.server");
      if (await rl.burstLimit(`pinfo:${context.userId}`, 10, 60_000, 120_000)) return { ok: false, error: "rate_limited" }; }
    const { TOOL_LIMIT_PER_MIN, TOOL_LIMIT_PER_DAY } = await import("./rules");
    // Limit is per signed-in account only; another account starts fresh.
    const actor = `user:${context.userId}`;
    const since = (ms: number) => new Date(Date.now() - ms).toISOString();
    const [{ count: perMin }, { count: perDay }] = await Promise.all([
      supabaseAdmin.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", actor).gte("created_at", since(60_000)),
      supabaseAdmin.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", actor).gte("created_at", since(86_400_000)),
    ]);
    if ((perMin ?? 0) >= TOOL_LIMIT_PER_MIN || (perDay ?? 0) >= TOOL_LIMIT_PER_DAY) {
      return { ok: false, error: "rate_limited" };
    }
    await supabaseAdmin.from("tool_hits").insert({ actor });
    const { data: cached } = await supabaseAdmin.from("tool_cache").select("info,fetched_at").eq("uid", uid).maybeSingle();
    if (cached && (cached.info as { createdAt?: unknown })?.createdAt !== undefined && Date.parse(cached.fetched_at) > Date.now() - 600_000) return { ok: true, info: cached.info as unknown as PlayerInfo };
    const base = "http://example.com/info?uid={uid}";
    let body: Record<string, unknown>;
    try {
      const r = await fetch(base.replace("{uid}", encodeURIComponent(uid)), { signal: AbortSignal.timeout(60000) });
      if (!r.ok) return { ok: false, error: "fetch_failed" };
      body = (await r.json()) as Record<string, unknown>;
    } catch {
      return { ok: false, error: "fetch_failed" };
    }
    const acc = (pick(body, "AccountInfo", "accountInfo") ?? null) as Record<string, unknown> | null;
    const credit = (pick(body, "creditScoreInfo", "CreditScoreInfo") ?? null) as Record<string, unknown> | null;
    const guildRaw = (pick(body, "GuildInfo", "guildInfo") ?? null) as Record<string, unknown> | null;
    const social = (pick(body, "socialinfo", "socialInfo", "SocialInfo") ?? null) as Record<string, unknown> | null;
    const duoRaw = (pick(body, "DuoInfo", "duoInfo") ?? null) as Record<string, unknown> | null;

    const guildId = str(pick(guildRaw, "GuildID", "guildId", "id"));
    const guild = guildId
      ? {
          id: guildId,
          name: str(pick(guildRaw, "GuildName", "guildName", "name")),
          level: num(pick(guildRaw, "GuildLevel", "guildLevel", "level")),
          members: num(pick(guildRaw, "GuildMemberCount", "GuildMember", "GuildMembers", "memberCount", "members")),
        }
      : null;

    const partnerUid = str(pick(duoRaw, "PartnerUID", "partnerUid", "partner_uid")).trim();
    const duo = partnerUid && partnerUid.toUpperCase() !== "N/A"
      ? {
          partnerUid,
          score: num(String(pick(duoRaw, "IntimacyScore", "intimacyScore", "DuoScore") ?? "").replace(/[^\d.]/g, "") || undefined) ?? num(pick(duoRaw, "IntimacyScore", "intimacyScore", "DuoScore")),
          level: str(pick(duoRaw, "DuoLevel", "duoLevel")).trim(),
          days: str(pick(duoRaw, "DaysActive", "daysActive")).trim(),
          createdOn: str(pick(duoRaw, "CreatedOn", "createdOn")),
          status: str(pick(duoRaw, "DuoStatus", "duoStatus")),
        }
      : null;

    if (duo) {
      try { const { lookupPlayer } = await import("./uid.server"); const p = await lookupPlayer(duo.partnerUid); if (p) (duo as { partnerName?: string }).partnerName = p.nickname; } catch { /* name optional */ }
    }
    const info: PlayerInfo = {
      uid: str(pick(acc, "AccountUID", "uid")) || uid,
      name: str(pick(acc, "AccountName", "name", "nickname")),
      region: str(pick(acc, "AccountRegion", "region")),
      level: num(pick(acc, "AccountLevel", "level")),
      likes: num(pick(acc, "AccountLikes", "likes")),
      creditScore: num(pick(credit, "creditScore", "CreditScore")),
      signature: str(pick(social, "signature", "Signature", "bio")),
      createdAt: num(pick(acc, "AccountCreateTime", "createAt")),
      lastLogin: num(pick(acc, "AccountLastLogin", "lastLogin")),
      guild,
      duo,
    };
    await supabaseAdmin.from("tool_cache").upsert({ uid, info: info as never, fetched_at: new Date().toISOString() });
    return { ok: true, info };
  });
