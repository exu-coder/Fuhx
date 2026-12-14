import { useEffect } from "react";

// Deterrent only: blocks casual view-source/inspect/copy on the live site.
export function CopyGuard() {
  useEffect(() => {
    const h = location.hostname;
    const live = window.self === window.top && !h.includes("lovable") && h !== "localhost";
    if (!live) return;
    const editable = (t: EventTarget | null) =>
      t instanceof HTMLElement && !!t.closest("input,textarea,[contenteditable='true'],.allow-copy");
    const ctx = (e: MouseEvent) => { if (!editable(e.target)) e.preventDefault(); };
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const m = e.ctrlKey || e.metaKey;
      if (k === "f12" || (m && ["u", "s"].includes(k)) || (m && e.shiftKey && ["i", "j", "c"].includes(k)) || (e.metaKey && e.altKey && ["i", "j", "c", "u"].includes(k))) {
        e.preventDefault(); e.stopPropagation();
      }
    };
    const copy = (e: ClipboardEvent) => { if (!editable(e.target) && !editable(document.activeElement)) e.preventDefault(); };
    const drag = (e: DragEvent) => { if (e.target instanceof HTMLImageElement) e.preventDefault(); };
    document.addEventListener("contextmenu", ctx);
    document.addEventListener("keydown", key, true);
    document.addEventListener("copy", copy);
    document.addEventListener("dragstart", drag);
    document.documentElement.classList.add("copy-guard");
    // DevTools trap (desktop): pauses inspector while it is open.
    const desktop = matchMedia("(pointer:fine)").matches;
    const id = desktop ? window.setInterval(() => {
      const t = performance.now();
      // eslint-disable-next-line no-debugger
      debugger;
      if (performance.now() - t > 200) location.replace("/");
    }, 1500) : 0;
    return () => {
      document.removeEventListener("contextmenu", ctx);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("copy", copy);
      document.removeEventListener("dragstart", drag);
      if (id) clearInterval(id);
    };
  }, []);
  return null;
}
