import { Check, ArrowUpRight, CalendarDays, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Fly, Tilt } from '@/components/Fly';
import { memo } from 'react';
import { discountPct } from '@/lib/discount';

type Props = {
  name: string; description: string; price: number | string; image?: string | null;
  id: string; membership: boolean; selected: boolean; index: number; onSelect: (id: string) => void; selectLabel?: string; compareAt?: number | undefined;
};
export const CategoryProductCard = memo(function CategoryProductCard({ id, name, description, price, image, membership, selected, index, onSelect, selectLabel, compareAt }: Props) {
  const off = compareAt ? discountPct(Number(price), compareAt) : 0;
  const Icon = membership ? CalendarDays : Layers;
  return <Fly i={index} className="h-full"><Tilt className="h-full category-product-tilt">
    <Button variant="outline" className={"product-choice collection-product" + (off ? " has-deal" : "")} aria-label={selectLabel || `Select ${name}`} aria-pressed={selected} onClick={() => onSelect(id)}>
      {off > 0 && <span className="deal-ribbon" aria-label={`${off}% off`}>-{off}%<small>OFF</small></span>}
      {image ? (
        <span className="collection-product-art" aria-hidden="true">
          <span className="collection-art-plinth" />
          <img src={image} alt="" width={220} height={220} loading="eager" draggable={false} />
          <span className="collection-product-kind"><Icon /></span>
          <span className="collection-selection">{selected ? <Check /> : <span />}</span>
        </span>
      ) : (
        <span className="flex items-center justify-between px-[13px] pt-[13px] text-muted-foreground" aria-hidden="true">
          <Icon size={18} />
          <span className="collection-selection" style={{ position: 'static' }}>{selected ? <Check /> : <span />}</span>
        </span>
      )}
      <span className="collection-product-info">
        <span className="collection-product-name">{name}</span>
        <span className="collection-product-description">{description}</span>
        <span className="collection-product-bottom"><span className="deal-price">{off > 0 && <s className="deal-was">৳{compareAt}</s>}<span className="collection-product-price">৳{price}</span></span><span className="collection-product-action">{selected ? <Check /> : <ArrowUpRight />}</span></span>
      </span>
    </Button>
  </Tilt></Fly>;
});