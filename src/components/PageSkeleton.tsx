/** Loading placeholders that reuse the real page classes so every block sits exactly where its content will appear. */
const b = "sk rounded-2xl";
const s = "sk rounded-full";

export function ShimmerText({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  const w = ["w-full", "w-11/12", "w-3/4", "w-1/2"];
  return <div className={"space-y-2 " + className}>{Array.from({ length: lines }, (_, i) => <div key={i} className={s + " h-3 " + (i === lines - 1 ? "w-1/2" : w[i % 3])} />)}</div>;
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="glass flex items-center gap-3 p-4">
          <div className="sk h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2"><div className={s + " h-4 w-1/2"} /><div className={s + " h-3 w-3/4"} /><div className={s + " h-3 w-1/3"} /></div>
          <div className="flex shrink-0 flex-col items-end gap-2"><div className={s + " h-6 w-16"} /><div className={s + " h-3 w-10"} /></div>
        </div>
      ))}
    </div>
  );
}

/** Same frame as HangingCategoryGrid / HomeSections / CustomSms cards. */
function CardSkel() {
  return (
    <div className="shop-card h-full overflow-hidden" aria-hidden>
      <div className="sk aspect-[1.18] rounded-none" />
      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-3 sm:px-4 sm:py-4">
        <div className="min-w-0 flex-1 space-y-1.5"><div className={s + " h-3.5 w-3/4"} /><div className={s + " h-2.5 w-1/2"} /></div>
        <div className={s + " h-4 w-4 shrink-0"} />
      </div>
    </div>
  );
}

function SectionSkel({ cards }: { cards: number }) {
  return (
    <section className="category-section" aria-hidden>
      <div className="section-title"><div className={s + " h-6 w-44"} /></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">{Array.from({ length: cards }, (_, i) => <CardSkel key={i} />)}</div>
    </section>
  );
}

/** Mirrors RecentOrders: header (bag, title, Live, refresh) + 5 rows. */
export function RecentOrdersSkel() {
  return (
    <section className="ro-panel" aria-hidden>
      <header className="ro-head">
        <span className="ro-bag sk" />
        <div className="flex-1 space-y-2"><div className={s + " h-5 w-36"} /><div className={s + " h-3 w-16"} /></div>
        <span className="ro-refresh sk" />
      </header>
      <ul>{Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="ro-row">
          <span className="ro-ava ro-skel" />
          <div className="min-w-0 flex-1 space-y-2"><span className="ro-skel block h-3.5 w-2/5 rounded-full" /><span className="ro-skel block h-3 w-3/5 rounded-full" /></div>
          <span className="ro-skel block h-7 w-16 rounded-full" />
        </li>
      ))}</ul>
    </section>
  );
}

function HomeSkel() {
  return (
    <div className="storefront space-y-6 sm:space-y-10" aria-busy="true">
      <div className={b + " aspect-[2.4] w-full"} />
      <SectionSkel cards={4} />
      <SectionSkel cards={4} />
      <SectionSkel cards={1} />
      <RecentOrdersSkel />
    </div>
  );
}

/** Mirrors category.$slug: breadcrumb pill, title card, Step 01 packages, Step 02 UID + payment. */
function CategorySkel() {
  return (
    <div className="category-collection" aria-busy="true">
      <nav className="collection-breadcrumb" aria-hidden><div className={s + " h-8 w-20"} /><div className={s + " h-3 w-24"} /></nav>
      <header className="category-title-card" aria-hidden>
        <div className="flex flex-col items-center gap-3 py-4"><div className="sk h-24 w-24 rounded-full" /><div className={s + " h-6 w-48"} /></div>
      </header>
      <div className="collection-layout">
        <section>
          <div className="collection-section-heading"><div className="space-y-2"><div className={s + " h-2.5 w-16"} /><div className={s + " h-6 w-40"} /></div><div className={s + " h-8 w-10"} /></div>
          <div className="collection-product-grid is-likes">{Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="glass space-y-2 p-4"><div className="flex justify-between"><div className={s + " h-3 w-1/2"} /><div className={s + " h-4 w-10"} /></div><div className={s + " h-6 w-3/4"} /><div className={s + " h-4 w-1/3"} /><div className={b + " h-9 w-full"} /></div>
          ))}</div>
          <div className="glass mt-4 space-y-3 p-4"><div className={s + " h-4 w-1/3"} /><div className={b + " h-12"} /><div className={s + " h-3 w-2/3"} /></div>
        </section>
        <section className="collection-checkout space-y-6">
          <div className="checkout-hero-card"><div className="sk h-10 w-10 rounded-xl" /><div className="min-w-0 flex-1 space-y-2"><div className={s + " h-2.5 w-16"} /><div className={s + " h-5 w-40"} /></div><div className="sk h-9 w-9 rounded-full" /></div>
          <div className="glass space-y-3 p-4"><div className={s + " h-4 w-1/3"} /><div className="flex gap-2"><div className={b + " h-12 flex-1"} /><div className={b + " h-12 w-24"} /></div></div>
          <div className="space-y-3 border-t border-border pt-5"><div className="grid grid-cols-2 gap-3"><div className={b + " h-16"} /><div className={b + " h-16"} /></div><div className={b + " h-14"} /><div className={s + " mx-auto h-3 w-2/3"} /></div>
        </section>
      </div>
    </div>
  );
}

/** Mirrors an Orders receipt card. */
export function OrderCardSkel() {
  return (
    <div className="glass space-y-3 p-4 sm:p-5" aria-hidden>
      <div className="flex items-center justify-between"><div className={s + " h-6 w-32"} /><div className={s + " h-7 w-24"} /></div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-xl border border-border bg-card/60 p-3">
        {Array.from({ length: 10 }, (_, i) => <div key={i} className={s + " h-3.5 " + (i % 2 ? "ml-auto w-24" : "w-20")} />)}
      </div>
      <div className={b + " h-12 w-full"} />
    </div>
  );
}

function OrdersSkel() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className={s + " h-8 w-40"} />
      <div className="glass grid grid-cols-3 gap-1 p-1">{[0, 1, 2].map((i) => <div key={i} className="sk min-h-11 rounded-md" />)}</div>
      <div className={s + " h-5 w-28"} />
      {[0, 1, 2].map((i) => <OrderCardSkel key={i} />)}
    </div>
  );
}

function MembershipsSkel() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2"><div className={s + " h-3 w-24"} /><div className={s + " h-8 w-56"} /></div>
      {[0, 1].map((i) => (
        <article key={i} className="mem-card" aria-hidden>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1 space-y-2"><div className={s + " h-5 w-2/3"} /><div className={s + " h-3 w-1/2"} /></div><div className={s + " h-7 w-20"} /></div>
          <div className="mt-4 flex items-baseline justify-between"><div className={s + " h-7 w-32"} /><div className={s + " h-3 w-10"} /></div>
          <div className={s + " mt-2 h-2 w-full"} />
          <div className="mt-3 flex gap-4"><div className={s + " h-3 w-28"} /><div className={s + " h-3 w-16"} /></div>
          <div className={b + " mt-3 h-10 w-full"} />
        </article>
      ))}
    </div>
  );
}

function AddMoneySkel() {
  return (
    <div className="space-y-5" aria-busy="true">
      <section className="am-hero" aria-hidden><div className="relative z-10 min-w-0 flex-1 space-y-3"><div className={s + " h-6 w-28"} /><div className={s + " h-7 w-3/4"} /><div className={s + " h-3 w-2/3"} /></div><div className="sk h-20 w-20 shrink-0 rounded-3xl" /></section>
      <section className="am-form" aria-hidden>
        <div className="flex items-center gap-3"><div className="sk h-10 w-10 rounded-xl" /><div className={s + " h-5 w-40"} /></div>
        <div className={b + " h-14"} />
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">{[0, 1, 2, 3, 4].map((i) => <div key={i} className={b + " h-10"} />)}</div>
        <div className={b + " h-14"} />
        <div className="flex justify-center gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className={b + " h-10 w-16"} />)}</div>
        <ShimmerText lines={2} />
      </section>
      <div className={b + " aspect-[900/506] w-full"} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3">{[0, 1, 2].map((i) => <div key={i} className={b + " h-24"} />)}</div>
      <div className={b + " h-24"} />
    </div>
  );
}

/** Mirrors the centered My Account profile, rank card, 4 stats and menu cards. */
export function AccountSkel() {
  return (
    <div className="acx mx-auto max-w-3xl space-y-4 sm:space-y-6" aria-busy="true">
      <section className="acx-glass acx-profile p-5 text-center" aria-hidden>
        <div className="sk mx-auto h-24 w-24 rounded-full" />
        <div className={s + " mx-auto mt-3 h-6 w-28"} />
        <div className="mt-3 flex items-center justify-center gap-2"><div className={s + " h-7 w-36"} /><div className={s + " h-5 w-16"} /></div>
        <div className={s + " mx-auto mt-3 h-3 w-48"} />
        <div className={s + " mx-auto mt-4 h-10 w-44"} />
        <div className="acx-glass mt-4 space-y-3 p-4 text-left"><div className="flex justify-between"><div className={s + " h-4 w-28"} /><div className="sk h-8 w-8 rounded-full" /></div><div className={s + " h-9 w-36"} /><div className={b + " h-11"} /></div>
      </section>
      <section className="acx-glass space-y-3 p-6" aria-hidden>
        <div className="flex items-center justify-center gap-3"><div className="sk h-16 w-16 rounded-full" /><div className={s + " h-3 w-20"} /></div>
        <div className={s + " mx-auto h-8 w-32"} /><div className={s + " mx-auto h-3 w-40"} />
        <div className="flex justify-between pt-2"><div className={s + " h-3 w-16"} /><div className={s + " h-3 w-8"} /></div>
        <div className={s + " h-3 w-full"} /><div className={s + " mx-auto h-3 w-3/4"} /><div className={b + " h-14"} />
      </section>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="acx-glass space-y-2 p-4"><div className="sk h-8 w-8 rounded-xl" /><div className={s + " h-5 w-16"} /><div className={s + " h-3 w-20"} /></div>)}</section>
      <section className="acx-glass space-y-3 p-4 sm:p-5"><div className={s + " h-5 w-40"} />{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-3"><div className="sk h-10 w-10 rounded-full" /><div className="flex-1"><ShimmerText lines={2} /></div></div>)}</section>
    </div>
  );
}

export type SkeletonVariant = "home" | "category" | "list" | "orders" | "memberships" | "add-money" | "account";

export function PageSkeleton({ variant = "list" }: { variant?: SkeletonVariant }) {
  if (variant === "home") return <HomeSkel />;
  if (variant === "category") return <CategorySkel />;
  if (variant === "orders") return <OrdersSkel />;
  if (variant === "memberships") return <MembershipsSkel />;
  if (variant === "add-money") return <AddMoneySkel />;
  if (variant === "account") return <AccountSkel />;
  return (
    <div className="space-y-4 pb-28" aria-busy="true">
      <div className={s + " h-8 w-1/2"} />
      <ListSkeleton />
    </div>
  );
}

/** Mirrors Add Money "Recent deposits" rows: method/amount left, status + Slip right. */
export function DepositRowsSkel({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between border-b border-border py-2" aria-hidden>
          <div className={s + " h-4 w-32"} />
          <div className="flex items-center gap-2"><div className={s + " h-4 w-16"} /><div className={b + " h-8 w-24 rounded-full"} /></div>
        </div>
      ))}
    </div>
  );
}

/** Mirrors TcpOrders cards: name/status, token, details, expiry, friends, 5 control buttons. */
export function TcpOrdersSkel({ rows = 2 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <article key={i} className="glass space-y-3 p-4" aria-hidden>
          <div className="flex justify-between gap-2"><div className={s + " h-5 w-28"} /><div className={s + " h-5 w-16"} /></div>
          <div className={s + " h-4 w-full"} />
          <div className={s + " h-3 w-2/3"} />
          <div className={s + " h-3 w-1/2"} />
          <div className={s + " h-3 w-3/4"} />
          <div className="flex flex-wrap gap-2">{[20, 24, 20, 24, 24].map((w, j) => <div key={j} className={"sk h-9 rounded-md w-" + w} />)}</div>
        </article>
      ))}
    </div>
  );
}

/** Mirrors GloryOrders: heading, ticket ref + status, 2-col details grid, receipt button. */
export function GloryOrdersSkel({ rows = 2 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className={s + " h-6 w-40"} />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="glass space-y-3 p-4 sm:p-5" aria-hidden>
          <div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="sk h-5 w-5 rounded-md" /><div className={s + " h-6 w-28"} /></div><div className={s + " h-7 w-20"} /></div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-border bg-card/60 p-3">
            {[0, 1, 2, 3].map((j) => [<div key={j + "a"} className={s + " h-4 w-16"} />, <div key={j + "b"} className={s + " ml-auto h-4 w-20"} />])}
          </div>
          <div className={b + " h-11 w-full"} />
        </div>
      ))}
    </div>
  );
}

/** Mirrors SmsHistory: title, number + date/price rows, status pill. */
export function SmsHistorySkel({ rows = 2 }: { rows?: number }) {
  return (
    <section className="glass space-y-2 p-4" aria-busy="true">
      <div className="flex items-center gap-2"><div className="sk h-5 w-5 rounded-md" /><div className={s + " h-5 w-32"} /></div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-3 border-t border-border pt-2" aria-hidden>
          <div className="space-y-1.5"><div className={s + " h-4 w-28"} /><div className={s + " h-3 w-40"} /></div>
          <div className={s + " h-6 w-16"} />
        </div>
      ))}
    </section>
  );
}
