import { describe, it, expect } from "vitest";
import { geoVerdict } from "@/lib/geo-guard";
const base = { path: "/", host: "example.com", ua: "Mozilla/5.0" };
describe("geo guard", () => {
  it("allows Bangladesh ISP", () => expect(geoVerdict({ ...base, country: "BD", asn: 24389, org: "Grameenphone Ltd." })).toBe("allow"));
  it("blocks other countries", () => expect(geoVerdict({ ...base, country: "IN", asn: 55836, org: "Reliance Jio" })).toBe("country"));
  it("blocks VPN even with BD exit", () => expect(geoVerdict({ ...base, country: "BD", asn: 14061, org: "DigitalOcean" })).toBe("vpn"));
  it("blocks Tor", () => expect(geoVerdict({ ...base, country: "T1" })).toBe("vpn"));
  it("never blocks webhooks", () => expect(geoVerdict({ ...base, path: "/api/public/tg-log", country: "US" })).toBe("allow"));
  it("lets Googlebot crawl", () => expect(geoVerdict({ ...base, country: "US", ua: "Googlebot/2.1" })).toBe("allow"));
  it("default OFF lets everyone in", () => {
    const off = { bdOnly: false, vpnBlock: false };
    expect(geoVerdict({ ...base, country: "IN" }, off)).toBe("allow");
    expect(geoVerdict({ ...base, country: "BD", asn: 14061 }, off)).toBe("allow");
  });
  it("VPN block alone allows foreign ISPs", () => expect(geoVerdict({ ...base, country: "IN", asn: 55836, org: "Reliance Jio" }, { bdOnly: false, vpnBlock: true })).toBe("allow"));
  it("BD only alone allows BD VPN", () => expect(geoVerdict({ ...base, country: "BD", asn: 14061, org: "DigitalOcean" }, { bdOnly: true, vpnBlock: false })).toBe("allow"));
});
