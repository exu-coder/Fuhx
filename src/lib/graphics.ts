export type GraphicsLevel = "low" | "high";
const KEY = "arafat-graphics";

/** Single unified light engine: every visitor gets the same balanced visuals. */
export function parseGraphics(_v?: string | null): GraphicsLevel {
  return "high";
}

export function getGraphics(): GraphicsLevel {
  try {
    return parseGraphics(localStorage.getItem(KEY));
  } catch {
    return "high";
  }
}

/** Applies the level to <html data-graphics>, and enables desktop pointer tilt in High. */
export function applyGraphics(level: GraphicsLevel = getGraphics()): () => void {
  const root = document.documentElement;
  root.dataset["graphics"] = level;
  if (level !== "high" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return () => {};
  let raf = 0;
  let target: HTMLElement | null = null;
  const reset = (el: HTMLElement | null) => el?.style.removeProperty("transform");
  const onMove = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>(".glass, .acx-card, .ro-panel, [data-tilt]") ?? null;
    if (el !== target) { reset(target); target = el; }
    if (!el || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
    });
  };
  document.addEventListener("pointermove", onMove, { passive: true });
  return () => { document.removeEventListener("pointermove", onMove); reset(target); };
}

export function setGraphics(level: GraphicsLevel) {
  try { localStorage.setItem(KEY, level); } catch { /* storage unavailable */ }
  const veil = document.createElement("div");
  veil.className = "gfx-veil";
  veil.innerHTML = `<div class="gfx-veil-ring"></div><p>${level === "high" ? "HIGH GRAPHICS ENGINE" : "SMOOTH LOW ENGINE"}</p>`;
  document.body.appendChild(veil);
  setTimeout(() => window.location.reload(), 900);
}
