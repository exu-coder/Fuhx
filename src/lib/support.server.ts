/** Admin → user support messages (web panel and Telegram bot share this). Callers must verify the admin first. */
export async function adminMessageUser(userId: string, body: string, imageUrl: string | null = null, via: "web" | "telegram" = "web", adminId: string | null = null) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const text = body.trim().slice(0, 1000);
  if (!text && !imageUrl) throw new Error("Empty message");
  let { data: t } = await db.from("support_threads").select("id,user_unread").eq("user_id", userId).maybeSingle();
  if (!t) {
    const [{ data: p }, { data: u }] = await Promise.all([
      db.from("profiles").select("display_name,phone").eq("id", userId).maybeSingle(),
      db.auth.admin.getUserById(userId),
    ]);
    if (!p) throw new Error("User not found");
    const email = u.user?.email ?? "";
    const name = (p.display_name || email.split("@")[0] || "Player").slice(0, 60);
    const { data: created, error } = await db.from("support_threads")
      .insert({ user_id: userId, name, phone: p.phone || email || "-", device: "", ip: "" })
      .select("id,user_unread").single();
    if (error || !created) throw new Error("Could not open chat");
    t = created;
  }
  await db.from("support_messages").insert({ thread_id: t.id, user_id: userId, from_admin: true, body: text || "[Photo]", image_url: imageUrl });
  await db.from("support_threads").update({ user_unread: t.user_unread + 1, admin_unread: 0, last_at: new Date().toISOString() }).eq("id", t.id);
  await db.from("admin_audit_log").insert({ admin_id: adminId, action: "support_message", target: userId, details: { via, length: text.length } as never, ip: via });
  return { threadId: t.id as string };
}
