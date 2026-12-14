import * as React from "react";
import { render } from "@react-email/render";
import { SignupEmail } from "./email-templates/signup";

/** Single sender for all OTP mail. Use onboarding@resend.dev for testing; switch to your verified domain later. */
export const OTP_FROM = "ARAFAT SHOP <onboarding@resend.dev>";

/** Sends a 6-digit signup code with the rich SignupEmail template via Resend. Never throws. */
export async function sendOtpEmail(to: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) return { ok: false, error: "ইমেইল সার্ভিস চালু নেই। একটু পর আবার চেষ্টা করুন।" };
  let html: string;
  let text: string;
  try {
    const element = React.createElement(SignupEmail, {
      siteName: "ARAFAT SHOP",
      siteUrl: "https://www.fflikesbd.shop",
      recipient: to,
      confirmationUrl: "https://www.fflikesbd.shop/auth",
      token: code,
    });
    html = await render(element);
    text = await render(element, { plainText: true });
  } catch {
    return { ok: false, error: "কোডের মেইল বানানো যায়নি। একটু পর আবার চেষ্টা করুন।" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // Resend's API sits behind Cloudflare bot protection: without a browser
      // User-Agent it answers 403 (error 1010) and the OTP never sends.
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36" },
      body: JSON.stringify({ from: OTP_FROM, to: [to], subject: "Your ARAFAT SHOP verification code", html, text }),
    });
    if (!res.ok) { console.error("resend otp send failed", res.status); return { ok: false, error: "কোড পাঠানো যায়নি। একটু পর আবার চেষ্টা করুন।" }; }
    return { ok: true };
  } catch {
    return { ok: false, error: "কোড পাঠানো যায়নি। একটু পর আবার চেষ্টা করুন।" };
  }
}
