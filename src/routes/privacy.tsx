import { createFileRoute } from "@tanstack/react-router";

const TITLE = "গোপনীয়তা নীতি — ARAFAT SHOP";
const DESC = "ARAFAT SHOP-এর গোপনীয়তা নীতি — আমরা কী তথ্য সংগ্রহ করি, কীভাবে ব্যবহার করি।";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://fflikesbd.shop/privacy" }],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold sm:text-3xl">গোপনীয়তা নীতি</h1>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">১. কী তথ্য সংগ্রহ করি</h2>
        <p className="text-sm leading-6 text-muted-foreground">অর্ডার দিতে ও সাপোর্ট দিতে যতটুকু দরকার, শুধু ততটুকুই — ইমেইল বা Telegram ID, Player UID, অর্ডার ও পেমেন্টের রেকর্ড, এবং অপব্যবহার রোধে ডিভাইস শনাক্তকারী।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">২. কীভাবে ব্যবহার করি</h2>
        <p className="text-sm leading-6 text-muted-foreground">তথ্য শুধু অর্ডার ডেলিভারি, ব্যালেন্স ও সাপোর্টের কাজে ব্যবহার হয়। পেমেন্ট যাচাইয়ের জন্য পেমেন্ট গেটওয়ের সাথে প্রয়োজনীয় তথ্য শেয়ার হতে পারে।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৩. কী শেয়ার করি না</h2>
        <p className="text-sm leading-6 text-muted-foreground">আপনার তথ্য আমরা বিক্রি করি না, বিজ্ঞাপনদাতার সাথে শেয়ার করি না। আইনি বাধ্যবাধকতা ছাড়া তৃতীয় পক্ষকে তথ্য দেওয়া হয় না।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৪. আপনার অধিকার</h2>
        <p className="text-sm leading-6 text-muted-foreground">নিজের তথ্য দেখতে, ভুল সংশোধন করতে বা অ্যাকাউন্ট মুছতে চাইলে Telegram @arafat_contact-এ যোগাযোগ করুন।</p>
      </section>
      <p className="text-xs text-muted-foreground">এই নীতি যেকোনো সময় আপডেট হতে পারে।</p>
    </article>
  );
}
