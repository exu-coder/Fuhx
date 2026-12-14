import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import logo from "@/assets/arafat-logo.webp";

export const Route = createFileRoute("/email-verified")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Email verified - ARAFAT SHOP" },
    { name: "description", content: "Your ARAFAT SHOP email verification result." },
    { property: "og:title", content: "Email verified - ARAFAT SHOP" },
    { property: "og:description", content: "Your ARAFAT SHOP email verification result." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: VerifiedPage,
});

function VerifiedPage() {
  const [failed, setFailed] = useState<boolean | null>(null);
  useEffect(() => {
    const h = window.location.hash + window.location.search;
    setFailed(/error/i.test(h));
  }, []);
  if (failed === null) return null;
  return (
    <div className="mx-auto max-w-md">
      <div className="dx-form space-y-4 text-center">
        <img src={logo} alt="" className="mx-auto h-16 w-16 rounded-2xl object-cover glow" />
        {failed ? <XCircle className="mx-auto h-12 w-12 text-destructive" /> : <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />}
        <h1 className="text-2xl font-bold">{failed ? "লিংকের মেয়াদ শেষ" : "ইমেইল ভেরিফাই সফল"}</h1>
        <p className="text-sm text-muted-foreground">
          {failed ? "এই লিংকটি আগেই ব্যবহার হয়েছে বা মেয়াদ শেষ। কোড স্ক্রিন থেকে নতুন কোড পাঠান।"
            : "যে ফোন বা ট্যাবে কোড স্ক্রিন খোলা আছে, সেখানে নিজে থেকেই লগইন হয়ে যাবে। এই ট্যাবটি বন্ধ করতে পারেন।"}
        </p>
        <Link to={failed ? "/auth" : "/account"} className="dx-btn dx-primary inline-flex justify-center">{failed ? "Sign in" : "My Account"}</Link>
      </div>
    </div>
  );
}
