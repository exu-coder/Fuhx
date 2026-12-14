import { createHash } from "node:crypto";
import { useSession, getRequestHeader } from "@tanstack/react-start/server";
import { passwordMatches as verifyAdminPassword } from "./admin-crypto";
import { ipFromHeaders } from "./edge-headers";

const OWNER_EMAIL = "owner@example.com";
export const ownerEmailOk = (email?: string | null) => !!email && email.toLowerCase() === OWNER_EMAIL;

type AdminSession = { uid?: string; dh?: string };
export function sessionConfig() {
  return {
    password: process.env["ADMIN_SESSION_SECRET"]!,
    name: "arafat-admin",
    maxAge: 60 * 60 * 12,
    cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
  };
}
export const adminSession = () => useSession<AdminSession>(sessionConfig());
export const hashDevice = (key: string) => createHash("sha256").update("arafat-device:" + key).digest("hex");
export const passwordMatches = verifyAdminPassword;
export function clientIp() {
  return ipFromHeaders({ get: (n) => getRequestHeader(n) ?? null }) ?? "unknown";
}

/** Throws unless caller is an admin with a live session bound to a still-approved device. */
export async function requireAdminGate(context: { supabase: any; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!isAdmin) throw new Error("FORBIDDEN");
  const s = await adminSession();
  if (s.data.uid !== context.userId || !s.data.dh) throw new Error("FORBIDDEN");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: dev } = await supabaseAdmin.from("admin_devices").select("id,status").eq("device_hash", s.data.dh).maybeSingle();
  if (!dev || dev.status !== "approved") { await s.clear(); throw new Error("FORBIDDEN"); }
  return supabaseAdmin;
}
