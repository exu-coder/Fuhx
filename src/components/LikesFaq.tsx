import { ChevronDown } from "lucide-react";
import { AUTO_LIKE_DAILY_CAP, CUSTOM_MIN, INSTANT_MAX_LIKES, LIKE_STEP } from "@/lib/rules";

/** Bangla FAQ for the Free Fire likes page. Every answer mirrors a real shop rule. */
export function likesFaq(rate: number) {
  return [
    {
      q: "দিনে সর্বোচ্চ কত লাইক পাওয়া যায়?",
      a: `অটো-লাইক প্যাকেজে প্রতিটি UID দিনে সর্বোচ্চ ${AUTO_LIKE_DAILY_CAP}টি লাইক পায়। দিনের লাইক লিমিট বাংলাদেশ সময় ভোর ৪:০০টায় রিসেট হয় এবং অটো-লাইক ভোর ৪:৩০ থেকে পাঠানো শুরু হয়। কোনো দিনের লাইক না গেলে সেটি পরের দিনে যোগ হয়।`,
    },
    {
      q: "লাইক কত দামে পাওয়া যায়?",
      a: `প্রতি ${LIKE_STEP} লাইক ৳${rate}। কাস্টম অর্ডার সর্বনিম্ন ${CUSTOM_MIN} লাইক এবং ${LIKE_STEP}-এর গুণিতকে হয়।`,
    },
    {
      q: "অর্ডার দেওয়ার পর কখন লাইক পাব?",
      a: `${INSTANT_MAX_LIKES} পর্যন্ত লাইকের অর্ডার পেমেন্টের পরপরই ডেলিভারি লাইনে যায় এবং আগের অর্ডার শেষ হলেই পাঠানো হয়। এর বেশি লাইক বা মেম্বারশিপ অটো-লাইক প্যাকেজ হিসেবে প্রতিদিন ভোর ৪:৩০ থেকে পাঠানো হয়। ১৫ দিন বা তার বেশি মেয়াদের প্যাকেজে প্রথম ব্যাচ সাথে সাথেই যায়।`,
    },
    {
      q: "অর্ডার করতে কি পাসওয়ার্ড বা লগইন দিতে হবে?",
      a: "না। শুধু আপনার Free Fire UID লাগবে। পেমেন্টের আগে UID যাচাই করে আপনার নিকনেম দেখানো হয়, যাতে ভুল আইডিতে লাইক না যায়। কখনো কাউকে গেমের পাসওয়ার্ড দেবেন না।",
    },
    {
      q: "লাইক কম গেলে বা না গেলে টাকা ফেরত পাব?",
      a: "হ্যাঁ। আপনি শুধু যতগুলো লাইক আসলে পৌঁছেছে তার দাম দেন। বাকি টাকা স্বয়ংক্রিয়ভাবে আপনার ওয়ালেটে ফেরত যায়, আর একটি লাইকও না গেলে পুরো টাকা ফেরত। মেম্বারশিপ প্যাকেজে নগদ টাকা ফেরত নেই, মোট লাইক শেষ না হওয়া পর্যন্ত লাইক পাঠানো চলতে থাকে।",
    },
  ];
}

export function LikesFaq({ rate }: { rate: number }) {
  return (
    <section lang="bn" aria-labelledby="likes-faq" className="mt-10 rounded-lg border border-border bg-card/60 p-4 sm:p-6">
      <h2 id="likes-faq" className="font-display text-xl font-bold">সচরাচর জিজ্ঞাসা</h2>
      <div className="mt-4 divide-y divide-border">
        {likesFaq(rate).map((f) => (
          <details key={f.q} className="group py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
              {f.q}
              <ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
