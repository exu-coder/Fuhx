import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: any; userId: string };
const gate = async (context: Ctx) => (await import("./admin.server")).requireAdminGate(context);

/** Every banned account with ban time, reason and how many browsers are locked. Unban uses setBanned. */
export const listBannedUsers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await import("./admin-insights.server")).bannedUsers(await gate(context)));

/** API key owners with usage, spend and live lock state. */
export const listApiUsers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await import("./admin-insights.server")).apiUsers(await gate(context)));

/** Full API timeline for one user: calls, orders, no-balance hits, locks, key changes, alerts. */
export const getApiUserActivity = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => (await import("./admin-insights.server")).apiUserActivity(await gate(context), data.userId));

/** Top spenders across likes, memberships, Glory, TCP and SMS for a period. */
export const getTopSpenders = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ period: z.enum(["all", "30d", "7d", "today"]), limit: z.number().int().min(1).max(100).default(50) }).parse(d))
  .handler(async ({ data, context }) => (await import("./admin-insights.server")).topSpenders(await gate(context), data.period, data.limit));
