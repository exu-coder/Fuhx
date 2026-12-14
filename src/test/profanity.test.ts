import { describe, it, expect } from "vitest";
import { containsProfanity } from "@/lib/profanity";
import { isValidRedirect, DEFAULT_BAN_REDIRECT } from "@/lib/ban-rules";

describe("chat abuse filter", () => {
  it.each([
    "Madarcod", "kankir pola", "khankir pola", "tor maira", "bokacoda", "magir pola", "noder pola", "kutter bacha",
    "fuck you", "f u c k", "fuuuuck", "f4ck you bitch", "son of a bitch", "tor mar khali gor", "amr bal korbe",
    "chutmarani", "bhenchod", "chutiya", "মাদারচোদ", "খানকির পোলা", "কুত্তার বাচ্চা", "তোর মার খালি ঘর", "আমার বাল",
    "मादरचोद", "tui ekta magi", "MaDaR cHoD", "চুদী", "চু দী", "চু,দী", "চু.দি", "fu ck", "f cuk", "fcuk", "f.u.c.k", "f*ck", "খান কি", "মা গী", "bo ka cho da", "tor mare chudi", "চুদমু", "b!tch",
  ])("bans %s", (t) => expect(containsProfanity(t)).toBe(true));

  it.each([
    "hello bhai 1600 likes kobe asbe", "my balance is low", "a bit chatty today", "class", "assistant", "Scunthorpe",
    "psychodrama", "amr balance koto", "node js", "আমার বালিশ কোথায়", "ধন্যবাদ ভাই", "cockpit", "gud morning", "ধন সম্পদ", "চুল কাটবো", "pod cast", "চাঁদ",
  ])("allows %s", (t) => expect(containsProfanity(t)).toBe(false));
});

describe("ban redirect", () => {
  it("default is the owner page", () => expect(DEFAULT_BAN_REDIRECT).toBe("https://fflikesbd.shop/banned"));
  it("only http(s) links", () => {
    expect(isValidRedirect("https://fflikesbd.shop/banned")).toBe(true);
    expect(isValidRedirect("javascript:alert(1)")).toBe(false);
  });
});
