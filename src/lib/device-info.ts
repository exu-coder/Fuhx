/** Pure user-agent parser for admin device info. Best effort; hints from the browser win when present. */
export type DeviceInfo = { model: string; platform: string; browser: string };

export function parseDevice(ua: string, hint?: { model?: string | undefined; platform?: string | undefined }): DeviceInfo {
  const s = ua || "";
  let platform = "Unknown", model = "";
  const android = s.match(/Android\s([\d.]+)/);
  if (android) {
    platform = `Android ${android[1]}`;
    const m = s.match(/Android[^;)]*;\s*([^;)]+?)(?:\sBuild\/|\)|;)/);
    if (m && m[1] && m[1].trim() !== "K" && !/^wv$/i.test(m[1].trim())) model = m[1].trim();
  } else if (/iPhone/.test(s)) { platform = `iOS ${(s.match(/OS ([\d_]+)/)?.[1] ?? "").replace(/_/g, ".")}`.trim(); model = "iPhone"; }
  else if (/iPad/.test(s)) { platform = "iPadOS"; model = "iPad"; }
  else if (/Windows NT/.test(s)) { platform = "Windows"; model = "PC"; }
  else if (/Mac OS X/.test(s)) { platform = "macOS"; model = "Mac"; }
  else if (/Linux/.test(s)) { platform = "Linux"; model = "PC"; }
  const browser = /EdgA?\//.test(s) ? "Edge" : /OPR\/|Opera/.test(s) ? "Opera" : /SamsungBrowser/.test(s) ? "Samsung Internet"
    : /UCBrowser/.test(s) ? "UC Browser" : /FBAN|FBAV/.test(s) ? "Facebook" : /Telegram/i.test(s) ? "Telegram"
    : /Firefox\//.test(s) ? "Firefox" : /Chrome\//.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : "Unknown";
  const hm = hint?.model?.trim();
  if (hm) model = hm;
  if (hint?.platform?.trim() && platform === "Unknown") platform = hint.platform.trim();
  return { model: (model || "Unknown").slice(0, 80), platform: platform.slice(0, 40), browser };
}
