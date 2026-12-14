import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { pingLive, pingLiveUser } from "@/lib/live.functions";

let memId = "";
function visitorId() {
  try {
    let v = localStorage.getItem("fx_vid");
    if (!v || !/^[A-Za-z0-9_-]{16,64}$/.test(v)) { v = crypto.randomUUID().replace(/-/g, ""); localStorage.setItem("fx_vid", v); }
    return v;
  } catch {
    if (!memId) memId = crypto.randomUUID().replace(/-/g, "");
    return memId;
  }
}

/** Tells the admin dashboard this tab is open: once a minute while visible. Renders nothing. */
export function LiveHeartbeat() {
  const { user, loading } = useAuth();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const guest = useServerFn(pingLive), member = useServerFn(pingLiveUser);
  useEffect(() => {
    if (loading) return;
    const send = () => {
      if (document.visibilityState !== "visible") return;
      const data = { visitorId: visitorId(), path: location.pathname };
      (user ? member({ data }) : guest({ data })).catch(() => undefined);
    };
    send();
    const t = setInterval(send, 60_000);
    document.addEventListener("visibilitychange", send);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", send); };
  }, [user?.id, loading, path]);
  return null;
}
