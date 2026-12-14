import { describe, expect, it } from "vitest";
import { pickPopup, type TimedPopup } from "@/lib/popup-rules";

const old = { active: true, image_url: "", title: "GLORY CREDIT UPDATE", text: "x", btn_text: "", btn_url: "", version: 6 };
const start = Date.parse("2026-11-20T04:31:00Z");
const offer: TimedPopup = { active: true, image_url: "", title: "শুক্রবার মানেই অফার!", text: "y", btn_text: "Add Money", btn_url: "/add-money", version: 5,
  ends_at: new Date(start + 48 * 3600_000).toISOString(), after: old };

describe("timed entry popup", () => {
  it("shows the offer popup within 48 hours", () => {
    expect(pickPopup(offer, start + 47 * 3600_000)?.title).toBe("শুক্রবার মানেই অফার!");
  });
  it("brings back the queued popup after 48 hours", () => {
    expect(pickPopup(offer, start + 48 * 3600_000)?.title).toBe("GLORY CREDIT UPDATE");
  });
  it("shows nothing after expiry when the queued popup is off", () => {
    expect(pickPopup({ ...offer, after: { ...old, active: false } }, start + 49 * 3600_000)).toBeNull();
  });
  it("keeps an untimed popup as before", () => {
    expect(pickPopup(old)?.title).toBe("GLORY CREDIT UPDATE");
  });
});
