import { useEffect, useRef, useState } from "react";
import { ImagePlus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

const RATIOS = { "1:1": 1, "4:3": 4 / 3, "16:9": 16 / 9, "3:4": 3 / 4, custom: 0 } as const;
type RatioKey = keyof typeof RATIOS;
const field = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/** Lets an admin pick, crop and position an image, then returns a compressed JPEG data URL. */
export function ImageCropper({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [ratioKey, setRatioKey] = useState<RatioKey>("1:1");
  const [cw, setCw] = useState(4);
  const [ch, setCh] = useState(3);
  const [zoom, setZoom] = useState(1);
  const [px, setPx] = useState(50);
  const [py, setPy] = useState(50);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ratio = ratioKey === "custom" ? Math.max(0.2, Math.min(5, cw / Math.max(1, ch))) : RATIOS[ratioKey];

  function draw(target: HTMLCanvasElement, maxW: number) {
    if (!img) return;
    const w = Math.round(Math.min(maxW, img.naturalWidth));
    const h = Math.round(w / ratio);
    target.width = w;
    target.height = h;
    const base = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * base;
    const dh = img.naturalHeight * base;
    const ctx = target.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, ((w - dw) * px) / 100, ((h - dh) * py) / 100, dw, dh);
  }

  useEffect(() => {
    if (canvas.current) draw(canvas.current, 480);
  });

  function pick(file?: File) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const el = new Image();
      el.onload = () => { setImg(el); setZoom(1); setPx(50); setPy(50); };
      el.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function apply() {
    const out = document.createElement("canvas");
    draw(out, 1200);
    onChange(out.toDataURL("image/jpeg", 0.88));
    setImg(null);
  }

  return (
    <div className="space-y-3 rounded-md border border-border p-3 sm:col-span-2">
      <div className="flex flex-wrap items-center gap-3">
        {value && !img && <img loading="lazy" decoding="async" src={value} alt="Current category" className="h-16 w-16 rounded-md object-cover" />}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm">
          <ImagePlus className="h-4 w-4" /> {value ? "Replace image" : "Upload image"}
          <input type="file" accept="image/*" className="sr-only" aria-label="Upload category image" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {value && !img && <button type="button" className="text-xs text-destructive" onClick={() => onChange("")}>Remove image</button>}
      </div>
      {img && (
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <canvas ref={canvas} className="w-full rounded-md border border-border bg-muted" aria-label="Crop preview" />
          <div className="space-y-2 text-xs text-muted-foreground">
            <label className="block">Aspect ratio
              <select className={field} value={ratioKey} onChange={(e) => setRatioKey(e.target.value as RatioKey)}>
                {Object.keys(RATIOS).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            {ratioKey === "custom" && (
              <div className="flex gap-2">
                <input aria-label="Ratio width" type="number" min={1} className={field} value={cw} onChange={(e) => setCw(Number(e.target.value))} />
                <input aria-label="Ratio height" type="number" min={1} className={field} value={ch} onChange={(e) => setCh(Number(e.target.value))} />
              </div>
            )}
            <label className="block">Zoom<input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" /></label>
            <label className="block">Horizontal<input type="range" min={0} max={100} value={px} onChange={(e) => setPx(Number(e.target.value))} className="w-full" /></label>
            <label className="block">Vertical<input type="range" min={0} max={100} value={py} onChange={(e) => setPy(Number(e.target.value))} className="w-full" /></label>
            <div className="flex gap-2">
              <Button type="button" size="sm" onClick={apply}><Check /> Use image</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setImg(null)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Crop, then press Save to publish the image.</p>
    </div>
  );
}
