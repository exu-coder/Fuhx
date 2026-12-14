import { describe, it, expect } from "vitest";
import { gatewayDisplayInfo, maskSender, methodLabel, paidViaLabel } from "@/lib/payment-rules";

describe("NagorikPay receipt details", () => {
  it("masks the sender number, keeping prefix and last 2 digits", () => {
    expect(maskSender("01712345678")).toBe("017******78");
    expect(maskSender("+8801712345678")).toBe("017******78");
    expect(maskSender("123")).toBeUndefined();
  });
  it("normalises method names", () => {
    expect(methodLabel("bkash")).toBe("bKash");
    expect(methodLabel("NAGAD Personal")).toBe("Nagad");
    expect(methodLabel("")).toBeUndefined();
  });
  it("never stores the full sender number", () => {
    const info = gatewayDisplayInfo({ payment_method: "bkash", sender_number: "01712345678", fee: "2.5", charged_amount: "102.5", date: "2026-11-18 10:00:00" });
    expect(info).toMatchObject({ method: "bKash", sender: "017******78", fee: 2.5, charged: 102.5 });
    expect(JSON.stringify(info)).not.toContain("01712345678");
  });
});

describe('paidViaLabel', () => {
  it('shows only the wallet name, never NagorikPay', () => {
    expect(paidViaLabel('bKash', 'Instant Pay (NagorikPay)')).toBe('bKash');
    expect(paidViaLabel('Nagad', 'Online Payment')).toBe('Nagad');
  });
  it('falls back to Online Payment when the gateway gives no wallet', () => {
    expect(paidViaLabel(undefined, 'Instant Pay (NagorikPay)')).toBe('Online Payment');
    expect(paidViaLabel('NagorikPay', 'Online Payment')).toBe('Online Payment');
  });
  it('keeps non-gateway methods such as wallet balance', () => {
    expect(paidViaLabel(undefined, 'Wallet Balance')).toBe('Wallet Balance');
  });
});

import { verifiedPaymentSchema } from "@/lib/payment-rules";
describe("glory instant pay", () => {
  it("accepts glory payment metadata so paid glory checkouts settle", () => {
    const r = verifiedPaymentSchema.safeParse({ status: "COMPLETED", transaction_id: "T1", amount: "90", metadata: { order_id: "00000000-0000-4000-8000-000000000001", user_id: "00000000-0000-4000-8000-000000000002", type: "glory" } });
    expect(r.success).toBe(true);
  });
});
