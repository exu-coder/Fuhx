import { useEffect, useRef, useState } from "react";

type Banner = { id: string; title: string; image_url: string | null; link_url?: string | null };

/** Auto-sliding promo banners for signed-in users; tapping opens the admin-set link. */
export function BannerSlider({ banners }: { banners: Banner[] }) {
  const [i, setI] = useState(0);
  const touch = useRef<number | null>(null);
  const n = banners.length;
  useEffect(() => {
    if (n < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), 4000);
    return () => clearInterval(t);
  }, [n, i]);
  const go = (d: number) => setI((v) => (v + d + n) % n);
  return (
    <section
      className="promo-slider"
      aria-roledescription="carousel"
      onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = (e.changedTouches[0]?.clientX ?? touch.current) - touch.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      <div className="promo-track" style={{ transform: `translate3d(-${i * 100}%,0,0)` }}>
        {banners.map((b, k) => {
          const img = <img src={b.image_url!} alt={b.title} loading="eager" draggable={false} />;
          const ext = !!b.link_url && /^https?:\/\//i.test(b.link_url);
          const safe = b.link_url && (ext || /^\/(?!\/)/.test(b.link_url)) ? b.link_url : null;
          return (
            <div className={`promo-slide${k === i ? " is-on" : ""}`} key={b.id} aria-hidden={k !== i}>
              {safe ? <a href={safe} target={ext ? "_blank" : undefined} rel={ext ? "noopener noreferrer" : undefined} tabIndex={k === i ? 0 : -1}>{img}</a> : img}
            </div>
          );
        })}
      </div>
      {n > 1 && (
        <div className="promo-dots">
          {banners.map((b, k) => (
            <button key={b.id} type="button" aria-label={`Banner ${k + 1}`} aria-pressed={k === i} className={k === i ? "active" : ""} onClick={() => setI(k)} />
          ))}
        </div>
      )}
    </section>
  );
}
