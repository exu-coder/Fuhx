import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Eye, EyeOff, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { homeSectionsQuery, ACCENTS, type HomeItem } from "@/lib/home-sections";

const field = "h-10 rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary";
const TOOLS = ["duo-info", "guild-info", "bio-copy", "player-card"];

async function toDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 640 / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

function ItemRow({ item, onDone }: { item: HomeItem; onDone: () => void }) {
  const [f, setF] = useState(item);
  const set = (k: keyof HomeItem, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  async function save() {
    const { id, section_id, ...rest } = f; void section_id;
    const { error } = await supabase.from("home_items").update(rest).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Saved"); onDone(); }
  }
  async function del() {
    if (!confirm("Delete item?")) return;
    await supabase.from("home_items").delete().eq("id", item.id); onDone();
  }
  return (
    <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
      <input className={field} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Title" />
      <input className={field} value={f.subtitle} onChange={(e) => set("subtitle", e.target.value)} placeholder="Subtitle" />
      <input className={field} value={f.badge} onChange={(e) => set("badge", e.target.value)} placeholder="Badge (FREE / NEW)" />
      <div className="flex gap-2">
        <input className={`${field} min-w-0 flex-1`} value={f.image_url?.startsWith("data:") ? "(uploaded image)" : f.image_url ?? ""} onChange={(e) => set("image_url", e.target.value || null)} placeholder="Image URL (optional)" />
        <label className="flex cursor-pointer items-center rounded-lg border border-border px-3 text-sm">Upload<input type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files?.[0]; if (file) set("image_url", await toDataUrl(file)); }} /></label>
        {f.image_url && <img loading="lazy" decoding="async" src={f.image_url} alt="" className="h-10 w-14 rounded object-cover" />}
      </div>
      <select className={field} value={f.link_type} onChange={(e) => set("link_type", e.target.value)}>
        <option value="tool">Free tool page</option><option value="category">Paid category page</option><option value="url">External link</option>
      </select>
      {f.link_type === "tool"
        ? <select className={field} value={f.link_value} onChange={(e) => set("link_value", e.target.value)}>{TOOLS.map((t) => <option key={t}>{t}</option>)}</select>
        : <input className={field} value={f.link_value} onChange={(e) => set("link_value", e.target.value)} placeholder={f.link_type === "url" ? "https://..." : "category slug"} />}
      <select className={field} value={f.accent} onChange={(e) => set("accent", e.target.value)}>{ACCENTS.map((a) => <option key={a}>{a}</option>)}</select>
      <input className={field} type="number" value={f.sort} onChange={(e) => set("sort", Number(e.target.value))} placeholder="Order" />
      <div className="flex gap-2 sm:col-span-2">
        <button onClick={() => set("active", !f.active)} className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm">{f.active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}{f.active ? "Visible" : "Hidden"}</button>
        <button onClick={save} className="flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"><Save className="h-4 w-4" />Save</button>
        <button onClick={del} className="ml-auto rounded-lg border border-destructive/50 px-3 py-2 text-destructive"><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function SectionsAdmin() {
  const qc = useQueryClient();
  const { data = [] } = useQuery(homeSectionsQuery(true));
  const [title, setTitle] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["home-sections"] }); };

  async function addSection() {
    if (!title.trim()) return;
    const { error } = await supabase.from("home_sections").insert({ title: title.trim(), sort: data.length });
    if (error) toast.error(error.message); else { setTitle(""); refresh(); }
  }
  async function updSection(id: string, patch: { title?: string; subtitle?: string; sort?: number; active?: boolean }) {
    const { error } = await supabase.from("home_sections").update(patch).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }
  async function delSection(id: string) {
    if (!confirm("Delete section and all its items?")) return;
    await supabase.from("home_sections").delete().eq("id", id); refresh();
  }
  async function addItem(section_id: string, n: number) {
    const { error } = await supabase.from("home_items").insert({ section_id, title: "New item", link_type: "tool", link_value: "duo-info", sort: n });
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border p-4">
        <h3 className="mb-1 font-bold">Home Sections & Pages</h3>
        <p className="mb-3 text-xs text-muted-foreground">Homepage sections below "Shop by Category". Each item opens a free tool page, a paid category page, or an external link. Independent from paid catalog.</p>
        <div className="flex gap-2">
          <input className={`${field} flex-1`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New section title" />
          <button onClick={addSection} className="flex items-center gap-1 rounded-lg bg-primary px-3 text-primary-foreground"><Plus className="h-4 w-4" />Add</button>
        </div>
      </div>
      {data.map((s) => (
        <div key={s.id} className="space-y-3 rounded-2xl border border-border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input className={`${field} flex-1`} defaultValue={s.title} onBlur={(e) => e.target.value !== s.title && updSection(s.id, { title: e.target.value })} />
            <input className={`${field} flex-1`} defaultValue={s.subtitle} placeholder="Subtitle" onBlur={(e) => e.target.value !== s.subtitle && updSection(s.id, { subtitle: e.target.value })} />
            <input className={`${field} w-20`} type="number" defaultValue={s.sort} onBlur={(e) => updSection(s.id, { sort: Number(e.target.value) })} />
            <button onClick={() => updSection(s.id, { active: !s.active })} className="rounded-lg border border-border px-3 py-2 text-sm">{s.active ? "Visible" : "Hidden"}</button>
            <button onClick={() => delSection(s.id)} className="rounded-lg border border-destructive/50 px-3 py-2 text-destructive"><Trash2 className="h-4 w-4" /></button>
          </div>
          {s.items.map((it) => <ItemRow key={it.id + it.sort} item={it} onDone={refresh} />)}
          <button onClick={() => addItem(s.id, s.items.length)} className="flex items-center gap-1 rounded-lg border border-dashed border-border px-3 py-2 text-sm"><Plus className="h-4 w-4" />Add item</button>
        </div>
      ))}
    </div>
  );
}
