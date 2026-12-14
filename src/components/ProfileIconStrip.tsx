import { Check } from "lucide-react";
import { PROFILE_ICONS } from "@/lib/profile-icons";
import { cn } from "@/lib/utils";
export function ProfileIconStrip({ value, onPick, grid }: { value: string | null; onPick: (u: string) => void; grid?: boolean }) {
  return (
    <div className={cn(grid ? "grid max-h-[50vh] grid-cols-5 gap-2 overflow-y-auto p-1" : "flex snap-x gap-2 overflow-x-auto p-1 pb-2")}>
      {PROFILE_ICONS.map((u) => (
        <button key={u} type="button" onClick={() => onPick(u)} aria-label="Profile icon"
          className={cn("relative shrink-0 snap-start overflow-hidden rounded-full ring-2 transition-transform active:scale-95", grid ? "aspect-square w-full" : "h-14 w-14", value === u ? "ring-primary scale-105" : "ring-border")}>
          <img src={u} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          {value === u && <span className="absolute inset-0 flex items-center justify-center bg-primary/40"><Check className="h-5 w-5 text-primary-foreground" /></span>}
        </button>
      ))}
    </div>
  );
}
