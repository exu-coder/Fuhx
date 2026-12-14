import { lazy, Suspense, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
const Popup = lazy(() => import("./ProfileSetupPopup"));
/** Shows the one-time profile setup only for signed-in users whose profile is not set up yet. */
export function ProfileSetupGate() {
  const [need, setNeed] = useState<{ name: string } | null>(null);
  useEffect(() => {
    let alive = true;
    const check = async (tries = 0): Promise<void> => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { if (alive) setNeed(null); return; }
      if (sessionStorage.getItem("ps-done-" + session.user.id)) return;
      const { data } = await supabase.from("profiles").select("display_name,setup_done").eq("id", session.user.id).maybeSingle();
      if (!alive) return;
      if (!data) { if (tries < 4) setTimeout(() => { if (alive) void check(tries + 1); }, 1500); return; }
      if (data.setup_done) sessionStorage.setItem("ps-done-" + session.user.id, "1");
      else setNeed({ name: /^\d+$|^tg\d+$/i.test(data.display_name ?? "") ? "" : (data.display_name ?? "") });
    };
    void check();
    const { data: sub } = supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_IN" || e === "SIGNED_OUT" || e === "INITIAL_SESSION") void check(); });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);
  if (!need) return null;
  return <Suspense fallback={null}><Popup initialName={need.name} onDone={() => setNeed(null)} /></Suspense>;
}
