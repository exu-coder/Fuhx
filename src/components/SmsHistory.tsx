import { isActiveStatus, pollWhileActive } from "@/lib/poll-rules";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MessageSquareText } from "lucide-react";
import { mySmsHistory } from "@/lib/sms.functions";
import { useAuth } from "@/hooks/useAuth";
import { SmsHistorySkel } from "@/components/PageSkeleton";
import { useT, type TKey } from "@/i18n";

const tone: Record<string, string> = {
  sent: "bg-success/15 text-success",
  refunded: "bg-destructive/15 text-destructive",
  charge_failed: "bg-muted text-muted-foreground",
};

export function SmsHistory() {
  const { user } = useAuth();
  const t = useT();
  const get = useServerFn(mySmsHistory);
  const { data = [], isLoading } = useQuery({ queryKey: ["my-sms", user?.id], enabled: !!user, queryFn: () => get(), refetchInterval: (q) => pollWhileActive(q.state.data, (r) => isActiveStatus(r.status)) });
  if (isLoading) return <SmsHistorySkel />;
  if (!data.length) return null;
  return (
    <section className="glass space-y-2 p-4">
      <h2 className="flex items-center gap-2 font-display font-bold"><MessageSquareText className="h-5 w-5 text-primary" /> {t("sms.history")}</h2>
      {data.map((s) => (
        <div key={s.id} className="flex items-center justify-between gap-3 border-t border-border pt-2 text-sm">
          <div className="min-w-0">
            <p className="font-mono font-semibold">{s.number}</p>
            <p className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} · ৳{s.price.toFixed(2)}</p>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${tone[s.status] ?? "bg-accent text-accent-foreground"}`}>
            {t(`sms.st.${s.status}` as TKey)}
          </span>
        </div>
      ))}
    </section>
  );
}
