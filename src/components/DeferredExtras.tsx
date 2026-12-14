import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";

// Overlays nobody needs in the first second: their code downloads after the page is already on screen.
const SupportChat = lazy(() => import("./SupportChat").then((m) => ({ default: m.SupportChat })));
const WelcomePopup = lazy(() => import("./WelcomePopup").then((m) => ({ default: m.WelcomePopup })));
const TransactionSuccessModal = lazy(() => import("./TransactionSuccessModal").then((m) => ({ default: m.TransactionSuccessModal })));

/** A failed download (flaky network, stale deploy) hides the extra instead of breaking the page. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? null : this.props.children; }
}

export function DeferredExtras() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const go = () => setReady(true);
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(go, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(go, 500);
    return () => window.clearTimeout(t);
  }, []);
  if (!ready) return null;
  return (
    <>
      <Quiet><Suspense fallback={null}><TransactionSuccessModal /></Suspense></Quiet>
      <Quiet><Suspense fallback={null}><SupportChat /></Suspense></Quiet>
      <Quiet><Suspense fallback={null}><WelcomePopup /></Suspense></Quiet>
    </>
  );
}
