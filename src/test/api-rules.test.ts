import { describe, expect, it } from "vitest";
import { API_KEY_RE, apiEligibility, hashApiKey, isServerCode, lifetimeRecharge, likeDeliveryUrl, newApiKey, rateLimited, shortfall, telegramDepositTotal } from "@/lib/api-rules";

describe("API docs eligibility", () => {
  it("keeps ৳199.99 locked with ৳0.01 remaining", () => {
    const e = apiEligibility(199.99, false);
    expect(e.eligible).toBe(false);
    expect(e.remaining).toBe(0.01);
  });
  it("unlocks at exactly ৳200", () => expect(apiEligibility(200, false).eligible).toBe(true));
  it("unlocks a reseller with ৳0 recharge", () => expect(apiEligibility(0, true).eligible).toBe(true));
});

describe("API request rules", () => {
  it("blocks the 61st request in a minute", () => {
    expect(rateLimited(59)).toBe(false);
    expect(rateLimited(60)).toBe(true);
  });
  it("reports how much balance is short", () => {
    expect(shortfall(3, 4)).toBe(1);
    expect(shortfall(5, 4)).toBe(0);
  });
  it("accepts only listed server codes", () => {
    expect(isServerCode("BD")).toBe(true);
    expect(isServerCode("XX")).toBe(false);
  });
  it("generates keys in the documented format and hashes them deterministically", async () => {
    const k = newApiKey();
    expect(API_KEY_RE.test(k)).toBe(true);
    expect(await hashApiKey(k)).toBe(await hashApiKey(k));
    expect((await hashApiKey(k)).length).toBe(64);
  });
});

describe("canonical recharge accounting", () => {
  it("sums only deposit entries in the bot transactions ledger", () => {
    expect(telegramDepositTotal({ a: { type: 'deposit', amount: 120 }, b: { type: 'deposit', amount: '80.50' }, c: { type: 'refund', amount: 50 }, d: { type: 'purchase', amount: 4 }, e: { type: 'deposit', amount: 'bad' } })).toBe(200.5);
  });
  it("unlocks Telegram users using the canonical ledger without total_deposit", () => {
    expect(apiEligibility(lifetimeRecharge(0, telegramDepositTotal([{ type: 'deposit', amount: 200 }])), false).eligible).toBe(true);
  });
  it("adds site deposits once because site credits do not write bot transactions", () => {
    expect(lifetimeRecharge(80, telegramDepositTotal({ a: { type: 'deposit', amount: 120 } }))).toBe(200);
  });
  it("uses only approved site deposits for native accounts", () => expect(lifetimeRecharge(200, null)).toBe(200));
  it("treats a missing ledger as zero", () => expect(telegramDepositTotal(null)).toBe(0));
});

describe("upstream region forwarding", () => {
  it("overrides a hardcoded BD with the API order server", () => {
    const url = new URL(likeDeliveryUrl('https://provider.example/like?uid={uid}&server_name=BD&key=test', '123456789', 200, 'IND'));
    expect(url.searchParams.get('server_name')).toBe('IND');
    expect(url.searchParams.get('uid')).toBe('123456789');
    expect(url.searchParams.get('key')).toBe('test');
  });
  it("defaults website delivery to BD", () => expect(new URL(likeDeliveryUrl('https://provider.example/like?uid={uid}', '123456789', 200)).searchParams.get('server_name')).toBe('BD'));
  it("replaces configurable region/likes placeholders", () => expect(new URL(likeDeliveryUrl('https://provider.example/{server_name}?likes={likes}', '123456789', 200, 'SG')).pathname).toBe('/SG'));
  it("rejects unlisted regions before delivery", () => expect(() => likeDeliveryUrl('https://provider.example/like', '123456789', 200, 'XX')).toThrow('Invalid delivery server'));
});
