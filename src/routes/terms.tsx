import { createFileRoute } from "@tanstack/react-router";

const TITLE = "শর্তাবলী — ARAFAT SHOP";
const DESC = "ARAFAT SHOP ব্যবহারের শর্তাবলী — পেমেন্ট, ওয়ালেট ব্যালেন্স, ডেলিভারি, রিফান্ড ও অ্যাকাউন্টের নিয়ম।";

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://fflikesbd.shop/terms" }],
  }),
  component: Terms,
});

function Terms() {
  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold sm:text-3xl">শর্তাবলী</h1>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">১. সার্ভিস</h2>
        <p className="text-sm leading-6 text-muted-foreground">ARAFAT SHOP থেকে Free Fire লাইক, TCP বট ও Glory ক্রেডিট কেনা যায়। অর্ডার করার সময় সঠিক Player UID / গিল্ড তথ্য দেওয়া আপনার দায়িত্ব — ভুল UID-তে পাঠানো লাইকের দায় আমরা নেব না।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">২. পেমেন্ট</h2>
        <p className="text-sm leading-6 text-muted-foreground">পেমেন্ট আগে, ডেলিভারি পরে। bKash, Nagad, Rocket, Upay ও Binance দিয়ে পেমেন্ট করা যায়। পেমেন্ট সফল না হলে অর্ডার শুরু হবে না।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৩. ডেলিভারি</h2>
        <p className="text-sm leading-6 text-muted-foreground">ইনস্ট্যান্ট লাইক সাধারণত কয়েক মিনিটের মধ্যে পৌঁছায়। মেম্বারশিপ প্যাকেজের দৈনিক লাইক প্রতিদিন ভোর ৪:৩০-এ (বাংলাদেশ সময়) পাঠানো হয়। TCP বট ম্যানুয়ালি সেটআপ করা হয়, তাই কিছু সময় লাগতে পারে।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৪. রিফান্ড</h2>
        <p className="text-sm leading-6 text-muted-foreground">আংশিক ডেলিভারি হলে না-পৌঁছানো অংশের টাকা ব্যালেন্সে ফেরত দেওয়া হয়। সম্পূর্ণ ব্যর্থ অর্ডারের পুরো টাকা ফেরত দেওয়া হয়। সফলভাবে ডেলিভারি হওয়া অর্ডারের রিফান্ড হয় না।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৫. অ্যাকাউন্ট</h2>
        <p className="text-sm leading-6 text-muted-foreground">নিজের লগইন তথ্য অন্যের সাথে শেয়ার করবেন না। প্রতারণা, ভুয়া পেমেন্ট বা সিস্টেমের অপব্যবহার করলে অ্যাকাউন্ট বন্ধ করা হতে পারে।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৬. ওয়ালেট ব্যালেন্স</h2>
        <p className="text-sm leading-6 text-muted-foreground">Add Money দিয়ে একবার টাকা ঢুকালে সেটা আর বের করা যাবে না — ক্যাশ আউট, ট্রান্সফার বা পেমেন্ট মাধ্যমে ফেরতের কোনো অপশন নেই। ব্যালেন্স শুধু ARAFAT SHOP-এ সার্ভিস কিনতেই ব্যবহার করা যাবে। রিফান্ডও ব্যালেন্সেই ফেরত আসে, বিকাশ/নগদে নয়।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৭. দাম ও সার্ভিস পরিবর্তন</h2>
        <p className="text-sm leading-6 text-muted-foreground">প্যাকেজের দাম, অফার ও সার্ভিস যেকোনো সময় পরিবর্তন হতে পারে — আগে না জানিয়েও। তবে অর্ডার করার সময় যে দাম দেখেছেন, সেই দামেই আপনার অর্ডার হবে।</p>
      </section>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">৮. প্রতারণা ও ব্যালেন্স</h2>
        <p className="text-sm leading-6 text-muted-foreground">প্রতারণা, ভুয়া পেমেন্ট বা সাইটের ক্ষতি ধরা পড়লে অ্যাকাউন্ট বন্ধ বা BAN করে দেওয়া হবে। বাকি ব্যালেন্স ফেরত বা ব্যবহার করা যাবে না।</p>
      </section>
      <p className="text-xs text-muted-foreground">শর্তাবলী যেকোনো সময় আপডেট হতে পারে। প্রশ্ন থাকলে Telegram @arafat_contact-এ যোগাযোগ করুন।</p>
    </article>
  );
}
