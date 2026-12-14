/** Bangladesh-only + VPN/hosting block, decided from edge (Vercel or Cloudflare) request data. On Vercel only `country` exists (no ASN/org), so the VPN check is a no-op there. Pure so it is testable. */

export const ALLOWED_COUNTRY = "BD";

// Datacenter / VPN providers. Real BD mobile & broadband ISPs never match these.
const VPN_ORG = /(amazon|aws|google cloud|digitalocean|ovh|hetzner|linode|akamai|vultr|choopa|m247|datacamp|cdn77|leaseweb|contabo|oracle|microsoft|azure|alibaba|tencent|packethub|nord|express ?vpn|proton|surfshark|mullvad|private internet|cyberghost|hide\.?me|windscribe|hostinger|scaleway|ionos|psychz|quadranet|tzulo|zenlayer|cloudflare|warp|hosting|datacenter|data center|vpn|proxy)/i;
const VPN_ASN = new Set([13335, 209242, 16509, 14618, 15169, 396982, 14061, 16276, 24940, 63949, 20473, 9009, 60068, 212238, 8075, 31898, 45102, 51167, 136787, 202425, 62240, 39351]);

// Search engines / link previews keep SEO and shares working.
const BOT_UA = /(googlebot|google-inspectiontool|bingbot|duckduckbot|yandex|facebookexternalhit|facebot|twitterbot|telegrambot|whatsapp|discordbot|applebot|slurp)/i;

export type GeoInput = { path: string; host: string; country?: string | null | undefined; asn?: number | null | undefined; org?: string | null | undefined; ua?: string | null | undefined };
export type GeoVerdict = "allow" | "country" | "vpn";

export type GeoFlags = { bdOnly: boolean; vpnBlock: boolean };

export function geoVerdict(i: GeoInput, flags: GeoFlags = { bdOnly: true, vpnBlock: true }): GeoVerdict {
  if (!flags.bdOnly && !flags.vpnBlock) return "allow";
  const h = i.host.toLowerCase();
  // Dev/editor preview and server-to-server endpoints (webhooks, cron, payment callbacks) are never blocked.
  if (h.startsWith("localhost") || h.startsWith("127.") || h.startsWith("id-preview--") || h.endsWith(".lovableproject.com")) return "allow";
  if (i.path.startsWith("/api/") || i.path.startsWith("/api-docs") || i.path.startsWith("/lovable/") || i.path.startsWith("/_serverFn") || i.path.startsWith("/kkwoaiuayll")) return "allow";
  if (i.ua && BOT_UA.test(i.ua)) return "allow";
  if (!i.country) return "allow"; // no edge data: fail open rather than lock out customers
  if (flags.vpnBlock) {
    if (i.country === "T1") return "vpn"; // Tor
    if ((i.asn && VPN_ASN.has(i.asn)) || (i.org && VPN_ORG.test(i.org))) return "vpn";
  }
  if (flags.bdOnly && i.country.toUpperCase() !== ALLOWED_COUNTRY && i.country !== "T1") return "country";
  return "allow";
}

export function blockPage(kind: Exclude<GeoVerdict, "allow">): string {
  const title = kind === "vpn" ? "VPN বন্ধ করুন" : "এই সাইট শুধু বাংলাদেশে";
  const body = kind === "vpn"
    ? "WEBSITE এ ঢুকার আগে VPN / Proxy বন্ধ করুন, তারপর পেজটি আবার লোড করুন।"
    : "ARAFAT SHOP শুধুমাত্র বাংলাদেশ থেকে ব্যবহার করা যায়। বাংলাদেশের ইন্টারনেট দিয়ে আবার চেষ্টা করুন।";
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} - ARAFAT SHOP</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#EFE9E1;color:#322D29;font-family:system-ui,sans-serif;padding:24px}
.c{max-width:420px;text-align:center;background:#fff;border:1px solid #AC9C8D;border-radius:20px;padding:32px 24px;box-shadow:0 20px 50px -20px #72383D55}
h1{color:#72383D;font-size:22px;margin:16px 0 8px}p{line-height:1.6;margin:0 0 20px}a{display:inline-block;background:#72383D;color:#fff;text-decoration:none;padding:12px 24px;border-radius:12px;font-weight:700}</style></head>
<body><div class="c"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#72383D" stroke-width="2"><path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/></svg>
<h1>${title}</h1><p>${body}</p><a href="/">আবার চেষ্টা করুন</a></div></body></html>`;
}
