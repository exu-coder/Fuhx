/** Decorative card/receipt fonts load only when a card or receipt is used, keeping the first page light on slow networks. */
let p: Promise<unknown> | null = null;
export function loadCanvasFonts() {
  if (typeof window === "undefined") return Promise.resolve();
  return (p ??= Promise.all([
    import("@fontsource/cinzel/600.css"), import("@fontsource/cinzel/700.css"), import("@fontsource/great-vibes/400.css"),
  ]).catch(() => undefined));
}
