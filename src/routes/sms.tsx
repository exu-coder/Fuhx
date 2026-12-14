import { createFileRoute } from "@tanstack/react-router";
import { SmsForm } from "@/components/CustomSms";

export const Route = createFileRoute("/sms")({
  head: () => ({
    meta: [
      { title: "Custom SMS — ARAFAT SHOP" },
      { name: "description", content: "Send a custom SMS to any Bangladeshi number from your ARAFAT SHOP wallet." },
      { property: "og:title", content: "Custom SMS — ARAFAT SHOP" },
      { property: "og:description", content: "Send a custom SMS to any Bangladeshi number from your ARAFAT SHOP wallet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staticData: { sitemap: true },
  component: () => <div className="mx-auto max-w-lg px-3 py-4"><SmsForm /></div>,
});
