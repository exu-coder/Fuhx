import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { WifiOff, Wifi, RotateCw } from "lucide-react";
import { useT } from "@/i18n";
import { checkConnection, startNetworkWatch, useNetwork } from "@/lib/network";

/** Top banner while offline, and a short "back online" toast-card when the server is reachable again. */
export function NetworkStatus() {
  const { online, checking } = useNetwork();
  const t = useT();
  const qc = useQueryClient();
  const was = useRef(true);
  const [back, setBack] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); startNetworkWatch(); }, []);
  useEffect(() => {
    if (online && !was.current) {
      setBack(true); void qc.invalidateQueries();
      const id = setTimeout(() => setBack(false), 3200);
      was.current = online; return () => clearTimeout(id);
    }
    was.current = online;
    return undefined;
  }, [online, qc]);
  if (!mounted) return null;
  return createPortal(
    <div className="net-layer" aria-live="polite">
      {!online && (
        <div className="net-card net-off" role="status">
          <span className="net-ico"><WifiOff className="h-4 w-4" /></span>
          <span className="net-txt"><b>{t("net.offTitle")}</b><small>{t("net.offSub")}</small></span>
          <button type="button" className="net-retry" onClick={() => void checkConnection()} disabled={checking} aria-label={t("net.retry")}>
            <RotateCw className={"h-4 w-4" + (checking ? " animate-spin" : "")} />
          </button>
        </div>
      )}
      {online && back && (
        <div className="net-card net-on" role="status">
          <span className="net-ico"><Wifi className="h-4 w-4" /></span>
          <span className="net-txt"><b>{t("net.onTitle")}</b><small>{t("net.onSub")}</small></span>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Large offline pill shown beside the balance in the header. */
export function OfflinePill() {
  const { online, checking } = useNetwork();
  const t = useT();
  if (online) return null;
  return (
    <button type="button" onClick={() => void checkConnection()} className="net-pill" aria-label={t("net.retry")}>
      <span className="net-dot" /> <WifiOff className={"h-4 w-4" + (checking ? " net-spin" : "")} /> {t("net.pill")}
    </button>
  );
}
