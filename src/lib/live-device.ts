/** Browser-side snapshot of the visitor's phone for support chat (model, OS, battery, screen). Call only in effects/handlers. */
export async function liveDevice(): Promise<string> {
  const n = navigator as Navigator & {
    userAgentData?: { brands?: { brand: string }[]; mobile?: boolean; platform?: string; getHighEntropyValues?: (h: string[]) => Promise<Record<string, string>> };
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
    deviceMemory?: number; hardwareConcurrency?: number; maxTouchPoints?: number;
    connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string };
    storage?: { estimate?: () => Promise<{ quota?: number; usage?: number }> };
  };
  const parts: string[] = [];
  let model = "", os = "";
  try {
    const h = await n.userAgentData?.getHighEntropyValues?.(["model", "platformVersion"]);
    model = h?.["model"] ?? ""; if (n.userAgentData?.platform) os = `${n.userAgentData.platform} ${h?.["platformVersion"] ?? ""}`.trim();
  } catch { /* ignore */ }
  const ua = n.userAgent;
  if (!model) model = ua.match(/;\s*([^;()]+?)\s+Build\//)?.[1] ?? ua.match(/\((iPhone|iPad)/)?.[1] ?? "";
  if (!os) os = ua.match(/Android [\d.]+|iPhone OS [\d_]+|Windows NT [\d.]+|Mac OS X [\d_]+/)?.[0]?.replace(/_/g, ".") ?? "";
  const browser = ua.match(/(EdgA?|OPR|SamsungBrowser|Firefox|Chrome|Version)\/[\d]+/)?.[0]?.replace("Version", "Safari") ?? "";
  if (model) parts.push(`Phone: ${model}`);
  if (os) parts.push(`OS: ${os}`);
  if (browser) parts.push(`Browser: ${browser}`);
  try { const b = await n.getBattery?.(); if (b) parts.push(`Battery: ${Math.round(b.level * 100)}%${b.charging ? " (charging)" : ""}`); } catch { /* ignore */ }
  parts.push(`Screen: ${screen.width}x${screen.height}`);
  if (n.deviceMemory) parts.push(`RAM: ${n.deviceMemory}GB${n.deviceMemory >= 8 ? "+" : ""}`);
  if (n.hardwareConcurrency) parts.push(`CPU cores: ${n.hardwareConcurrency}`);
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl") || c.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    if (gl && ext) parts.push(`GPU: ${String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 80)}`);
  } catch { /* ignore */ }
  try {
    const e = await n.storage?.estimate?.();
    if (e?.quota) parts.push(`Storage: ${(((e.usage ?? 0)) / 1e9).toFixed(2)}GB used / ${(e.quota / 1e9).toFixed(1)}GB quota`);
  } catch { /* ignore */ }
  const cn = n.connection;
  if (cn?.effectiveType) parts.push(`Net: ${cn.effectiveType}${cn.type ? ` (${cn.type})` : ""}${cn.downlink ? `, ${cn.downlink}Mbps` : ""}${cn.rtt ? `, ${cn.rtt}ms ping` : ""}${cn.saveData ? ", data-saver" : ""}`);
  parts.push(`Display: ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x, ${screen.colorDepth}-bit, ${window.matchMedia("(orientation: portrait)").matches ? "portrait" : "landscape"}`);
  if (n.maxTouchPoints) parts.push(`Touch points: ${n.maxTouchPoints}`);
  parts.push(`Lang: ${navigator.language}, TZ: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`);
  parts.push(`Online: ${navigator.onLine ? "yes" : "no"}, Theme: ${window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"}`);
  parts.push(`At: ${new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit" })}`);
  return parts.join(" | ").slice(0, 1500);
}
