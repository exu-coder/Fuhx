import { Check, Info, RotateCw, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import { PAY_LOGOS } from "@/lib/pay-logos";
import { paymentLinkAllowed } from "@/lib/payment-rules";

type Props = {
  payment: string;
  setPayment: (p: "wallet" | "instant") => void;
  locked: boolean;
  balance: number;
  bonus?: number;
  bonusUsable?: boolean;
  price: number;
  onRefresh: () => void;
  refreshing?: boolean;
};

function WalletArt() {
  return (
    <div className="pay-wallet-art" aria-hidden>
      <svg viewBox="0 0 64 52" className="h-12 w-14">
        <rect x="10" y="2" width="30" height="20" rx="3" transform="rotate(-14 25 12)" fill="var(--pay-card-blue)" />
        <rect x="20" y="1" width="30" height="20" rx="3" transform="rotate(8 35 11)" fill="var(--pay-card-yellow)" />
        <rect x="2" y="12" width="56" height="38" rx="8" fill="var(--pay-wallet)" stroke="var(--pay-ink)" strokeWidth="2.5" />
        <rect x="38" y="24" width="24" height="14" rx="6" fill="var(--pay-wallet-dark)" stroke="var(--pay-ink)" strokeWidth="2.5" />
        <circle cx="46" cy="31" r="3" fill="var(--pay-ink)" />
      </svg>
      <div className="leading-none">
        <span className="pay-brand-top">ARAFAT SHOP</span>
        <span className="pay-brand-bn">ওয়ালেট</span>
      </div>
    </div>
  );
}

export function PaymentPicker({ payment, setPayment, locked, balance, bonus = 0, bonusUsable = false, price, onRefresh, refreshing }: Props) {
  const t = useT();
  const opts = [
    { id: "wallet" as const, label: t("cat.wallet"), art: <WalletArt /> },
    {
      id: "instant" as const,
      label: t("cat.instant"),
      art: (
        <div className="flex flex-col items-center gap-2">
          <div className="pay-logo-row">
            {PAY_LOGOS.map((b) => <span key={b.name} className="pay-logo uv-btn uv-sm"><span className="uv-glass"><img src={b.src} alt={b.name} loading="eager" decoding="async" /></span><span className="uv-bg" /></span>)}
          </div>
          <span className="pay-instant-pill">INSTANT PAY</span>
        </div>
      ),
    },
  ];
  return (
    <div className="pay-picker">
      <div className="pay-head"><span className="pay-step">3</span><h2>{t("pay.select")}</h2></div>
      <div className="grid grid-cols-2 gap-3 p-3 sm:gap-4 sm:p-4">
        {opts.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={locked || (o.id === "instant" && !paymentLinkAllowed(price))}
            aria-pressed={payment === o.id}
            onClick={() => setPayment(o.id)}
            className={cn("pay-option tactile", payment === o.id && "is-on")}
          >
            {payment === o.id && <span className="pay-check"><Check className="h-3.5 w-3.5" /></span>}
            <span className="pay-art">{o.art}</span>
            <span className="pay-label">{o.label}</span>
          </button>
        ))}
      </div>
      {locked && <p className="flex items-center gap-1 px-4 text-xs text-muted-foreground"><Lock className="h-3 w-3" /> {t("cat.checkFirst")}</p>}
      {!paymentLinkAllowed(price) && <p className="flex items-center gap-1 px-4 text-xs text-muted-foreground"><Lock className="h-3 w-3 shrink-0" /> {t("pay.minimum")}</p>}
      <div className="space-y-3 px-4 pb-1 pt-2 text-sm">
        <p className="pay-info"><Info className="h-5 w-5 shrink-0" /> {t("pay.balance")} <b>৳ {balance.toFixed(2)}</b>
          <button type="button" aria-label={t("pay.refresh")} onClick={onRefresh} className="pay-refresh"><RotateCw className={cn("h-4 w-4", refreshing && "animate-spin")} /></button>
        </p>
        {bonus > 0 && <p className="pay-info"><Info className="h-5 w-5 shrink-0" /> {t("pay.bonus")} <b>৳ {bonus.toFixed(2)}</b> <span className="text-xs text-muted-foreground">{bonusUsable ? t("pay.bonusUse", { n: Math.min(bonus, Math.max(0, price - Math.max(0, balance ?? 0))).toFixed(2) }) : t("pay.bonusLocked")}</span></p>}
        {price > 0 && <p className="pay-info"><Info className="h-5 w-5 shrink-0" /> {t("pay.need")} <b>৳ {Math.max(0, price - Math.max(0, balance ?? 0) - (bonusUsable ? Math.max(0, bonus ?? 0) : 0)).toFixed(2)}</b> ।</p>}
      </div>
    </div>
  );
}
