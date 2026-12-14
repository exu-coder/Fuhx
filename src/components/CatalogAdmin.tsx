import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Pencil, Trash2, Save, X, ImagePlus, PackageCheck, ArrowUp, ArrowDown, Eye, EyeOff, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { isValidCatalogProduct } from "@/lib/rules";
import { finishManualOrder } from "@/lib/shop.functions";
import { ImageCropper } from "@/components/ImageCropper";
import { BannerSlider } from "@/components/BannerSlider";

/** Build a form draft from an existing row; copy=true makes a new, hidden duplicate. */
const toDraft = (row: any, copy = false): Draft => ({
  ...empty,
  ...row,
  id: copy ? undefined : row.id,
  name: copy && row.name ? `${row.name} (copy)` : row.name ?? "",
  title: copy && row.title ? `${row.title} (copy)` : row.title ?? "",
  active: copy ? false : row.active,
  image_url: row.image_url || "",
  category_id: row.category_id || "",
  link_url: row.link_url || "",
});
const slugify = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
type Mode = "categories" | "packages" | "banners";
type Draft = {
  id?: string;
  name: string;
  slug: string;
  description: string;
  artwork: string;
  image_url: string;
  active: boolean;
  sort: number;
  fulfillment: string;
  category_id: string;
  price: number;
  likes: number;
  days: number;
  kind: string;
  title: string;
  subtitle: string;
  link_url: string;
};
const empty: Draft = {
  name: "",
  slug: "",
  description: "",
  artwork: "likes",
  image_url: "",
  active: true,
  sort: 0,
  fulfillment: "manual",
  category_id: "",
  price: 0,
  likes: 0,
  days: 1,
  kind: "single",
  title: "",
  subtitle: "",
  link_url: "",
};
const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
export function CatalogAdmin() {
  const [mode, setMode] = useState<Mode>("categories");
  const [draft, setDraft] = useState<Draft | null>(null);
  const qc = useQueryClient();
  const { data: categories = [] } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("sort");
      if (error) throw error;
      return data;
    },
  });
  const { data: products = [] } = useQuery({
    queryKey: ["admin-products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("packages").select("*").order("sort");
      if (error) throw error;
      return data;
    },
  });
  const { data: banners = [] } = useQuery({
    queryKey: ["admin-banners"],
    queryFn: async () => {
      const { data, error } = await supabase.from("banners").select("*").order("sort");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["catalog"] });
    void qc.invalidateQueries({ queryKey: ["admin-categories"] });
    void qc.invalidateQueries({ queryKey: ["admin-products"] });
    void qc.invalidateQueries({ queryKey: ["admin-banners"] });
  };
  const save = useMutation({
    mutationFn: async () => {
      if (!draft) throw new Error("No changes");
      if (mode === "categories") {
        if (!draft.name || !/^[-a-z0-9]+$/.test(draft.slug))
          throw new Error("Name and a lowercase slug are required");
        const row = {
          name: draft.name,
          slug: draft.slug,
          description: draft.description,
          artwork: draft.artwork,
          image_url: draft.image_url || null,
          active: draft.active,
          sort: draft.sort,
          fulfillment: draft.fulfillment,
        };
        const { error } = draft.id
          ? await supabase.from("categories").update(row).eq("id", draft.id)
          : await supabase.from("categories").insert(row);
        if (error) throw error;
      } else if (mode === "packages") {
        if (!draft.name || !draft.category_id || draft.price <= 0)
          throw new Error("Choose category, name and a positive price");
        const category = categories.find((c) => c.id === draft.category_id);
        if (!isValidCatalogProduct(draft.price, draft.likes, category?.fulfillment || "manual"))
          throw new Error("Likes must be a positive multiple of 220");
        const row = {
          name: draft.name,
          description: draft.description,
          category_id: draft.category_id,
          price: draft.price,
          likes: draft.likes,
          days: draft.days,
          kind: draft.kind,
          active: draft.active,
          sort: draft.sort,
          image_url: draft.image_url || null,
        };
        const { error } = draft.id
          ? await supabase.from("packages").update(row).eq("id", draft.id)
          : await supabase.from("packages").insert(row);
        if (error) throw error;
      } else {
        if (!draft.title) throw new Error("Banner title required");
        const row = {
          title: draft.title,
          subtitle: draft.subtitle,
          link_url: draft.link_url.trim() || null,
          image_url: draft.image_url || null,
          category_id: draft.category_id || null,
          active: draft.active,
          sort: draft.sort,
        };
        const { error } = draft.id
          ? await supabase.from("banners").update(row).eq("id", draft.id)
          : await supabase.from("banners").insert(row);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      refresh();
      setDraft(null);
      toast.success("Saved");
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (!window.confirm("Delete this item?")) return;
      const { error } = await supabase.from(mode).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from(mode).update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  const rows = mode === "categories" ? categories : mode === "packages" ? products : banners;
  const nextSort = rows.length ? Math.max(...rows.map((r) => r.sort)) + 1 : 1;
  /** Swap a row with its neighbour and renumber sort so the order always sticks. */
  const move = useMutation({
    mutationFn: async ({ index, dir }: { index: number; dir: -1 | 1 }) => {
      const target = index + dir;
      if (target < 0 || target >= rows.length) return;
      const ordered = [...rows].sort((a, b) => a.sort - b.sort);
      const a = ordered.findIndex((r) => r.id === rows[index]!.id);
      const t = a + dir;
      [ordered[a], ordered[t]] = [ordered[t]!, ordered[a]!];
      for (let i = 0; i < ordered.length; i++) {
        const r = ordered[i]!;
        if (r.sort === i + 1) continue;
        const { error } = await supabase.from(mode).update({ sort: i + 1 }).eq("id", r.id);
        if (error) throw error;
      }
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";
  const change = (key: keyof Draft, value: string | number | boolean) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  return (
    <section className="space-y-5 border-y border-border py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Shop Manager</h2>
        <Button onClick={() => setDraft({ ...empty, sort: nextSort })}>
          <Plus />
          Add {mode === "packages" ? "product" : mode === "categories" ? "category" : "banner"}
        </Button>
      </div>
      <div className="flex gap-2" role="tablist">
        {(["categories", "packages", "banners"] as const).map((m) => (
          <Button
            role="tab"
            aria-selected={m === mode}
            key={m}
            variant={mode === m ? "secondary" : "ghost"}
            onClick={() => {
              setMode(m);
              setDraft(null);
            }}
          >
            {m === "packages" ? "Products" : m.charAt(0).toUpperCase() + m.slice(1)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Live now: <b className="text-foreground">{rows.filter((r) => r.active).length}</b> / {rows.length} {mode === "packages" ? "products" : mode}
      </p>
      {mode === "banners" && banners.some((b) => b.active && b.image_url) && (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <p className="text-xs font-semibold text-muted-foreground">Live preview (শুধু Visible ও ছবি আছে এমন ব্যানার)</p>
          <BannerSlider banners={banners.filter((b) => b.active && b.image_url)} />
        </div>
      )}
      {draft && (
        <form
          className="space-y-4 rounded-lg border border-border bg-carbon p-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {(mode === "banners"
              ? ["title", "subtitle"]
              : mode === "categories"
                ? ["name", "slug", "description"]
                : ["name", "description"]
            ).map((k) => (
              <label className="space-y-1 text-xs capitalize text-muted-foreground" key={k}>
                {k}
                <input
                  required={k === "name" || k === "title" || k === "slug"}
                  aria-label={k}
                  className={field}
                  value={String(draft[k as keyof Draft])}
                  onChange={(e) => {
                    change(k as keyof Draft, k === "slug" ? slugify(e.target.value) : e.target.value);
                    if (mode === "categories" && k === "name" && !draft.id) change("slug", slugify(e.target.value));
                  }}
                />
              </label>
            ))}
            {mode !== "categories" && (
              <label className="space-y-1 text-xs text-muted-foreground">
                Category
                <select
                  aria-label="Category"
                  className={field}
                  required={mode === "packages"}
                  value={draft.category_id}
                  onChange={(e) => change("category_id", e.target.value)}
                >
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === "categories" && (
              <>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Artwork
                  <select
                    className={field}
                    value={draft.artwork}
                    onChange={(e) => change("artwork", e.target.value)}
                  >
                    {["likes", "diamonds", "pass", "ticket", "crown", "globe"].map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Delivery
                  <select
                    className={field}
                    value={draft.fulfillment}
                    onChange={(e) => change("fulfillment", e.target.value)}
                  >
                    <option value="manual">Manual processing</option>
                    <option value="likes">Automatic likes</option>
                  </select>
                </label>
              </>
            )}
            {(mode === "categories" || mode === "packages") && (
              <ImageCropper value={draft.image_url} onChange={(url) => change("image_url", url)} />
            )}
            {mode === "banners" && (
              <label className="space-y-1 text-xs text-muted-foreground">
                Image URL
                <input
                  type="url"
                  className={field}
                  value={draft.image_url}
                  onChange={(e) => change("image_url", e.target.value)}
                  placeholder="https://"
                />
              </label>
            )}
            {mode === "banners" && (
              <label className="space-y-1 text-xs text-muted-foreground">
                Click link (optional)
                <input
                  type="url"
                  className={field}
                  value={draft.link_url}
                  onChange={(e) => change("link_url", e.target.value)}
                  placeholder="https://t.me/..."
                />
              </label>
            )}
            {mode === "banners" && draft.image_url && (
              <img src={draft.image_url} alt="Banner preview" className="h-24 w-full max-w-sm rounded-md border border-border object-cover" />
            )}
            {mode === "packages" && (
              <>
                {(["price", "likes", "days"] as const).map((k) => (
                  <label key={k} className="space-y-1 text-xs capitalize text-muted-foreground">
                    {k}
                    {k === "price" ? " (৳)" : ""}
                    <input
                      aria-label={k}
                      className={field}
                      type="number"
                      min={k === "price" ? 0.01 : k === "days" ? 1 : 0}
                      step={k === "price" ? "0.01" : 1}
                      value={draft[k]}
                      onChange={(e) => change(k, Number(e.target.value))}
                    />
                  </label>
                ))}
                <label className="space-y-1 text-xs text-muted-foreground">
                  Product type
                  <select
                    className={field}
                    value={draft.kind}
                    onChange={(e) => change("kind", e.target.value)}
                  >
                    <option value="single">Single</option>
                    <option value="membership">Membership</option>
                  </select>
                </label>
              </>
            )}
            <label className="space-y-1 text-xs text-muted-foreground">
              Sort order
              <input
                className={field}
                type="number"
                value={draft.sort}
                onChange={(e) => change("sort", Number(e.target.value))}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(e) => change("active", e.target.checked)}
              />
              Visible in shop
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              <Save />
              Save
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
              <X />
              Cancel
            </Button>
          </div>
        </form>
      )}
      <div className="divide-y divide-border">
        {rows.map((row, idx) => {
          const label = "name" in row ? row.name : row.title;
          const img = "image_url" in row ? row.image_url : null;
          const sub = mode === "packages" && "category_id" in row
            ? `${catName(row.category_id as string)} · ৳${row.price} · ${row.likes} likes`
            : mode === "banners" && "subtitle" in row ? row.subtitle : "";
          return (
            <div className="flex items-center gap-3 py-3" key={row.id}>
              {img ? (
                <img src={img} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-md object-cover" />
              ) : (
                <ImagePlus className="h-5 w-5 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{label}</p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className={row.active ? "font-semibold text-emerald-500" : ""}>{row.active ? "● Live" : "○ Hidden"}</span>
                  {" · "}sort {row.sort}{sub ? ` · ${sub}` : ""}
                </p>
              </div>
              <Button title="Move up" aria-label={`Move ${label} up`} size="icon" variant="ghost" disabled={idx === 0 || move.isPending} onClick={() => move.mutate({ index: idx, dir: -1 })}>
                <ArrowUp />
              </Button>
              <Button title="Move down" aria-label={`Move ${label} down`} size="icon" variant="ghost" disabled={idx === rows.length - 1 || move.isPending} onClick={() => move.mutate({ index: idx, dir: 1 })}>
                <ArrowDown />
              </Button>
              <Button title={row.active ? "Hide" : "Show"} aria-label={`${row.active ? "Hide" : "Show"} ${label}`} size="icon" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: row.id, active: !row.active })}>
                {row.active ? <EyeOff /> : <Eye />}
              </Button>
              <Button title="Duplicate" aria-label={`Duplicate ${label}`} size="icon" variant="ghost" onClick={() => setDraft({ ...toDraft(row, true), sort: nextSort })}>
                <Copy />
              </Button>
              <Button title="Edit" aria-label={`Edit ${label}`} size="icon" variant="ghost" onClick={() => setDraft(toDraft(row))}>
                <Pencil />
              </Button>
              <Button title="Delete" aria-label={`Delete ${label}`} variant="ghost" size="icon" disabled={remove.isPending} onClick={() => remove.mutate(row.id)}>
                <Trash2 className="text-destructive" />
              </Button>
            </div>
          );
        })}
        {!rows.length && <p className="py-5 text-sm text-muted-foreground">No items yet.</p>}
      </div>
    </section>
  );
}
export function ManualOrders() {
  const qc = useQueryClient();
  const finish = useServerFn(finishManualOrder);
  const [codes, setCodes] = useState<Record<number, string>>({});
  const { data = [] } = useQuery({
    queryKey: ["admin-manual-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("status", "processing")
        .not("category_name", "is", null)
        .neq("category_name", "FF ID Like")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const mutation = useMutation({
    mutationFn: ({ id, ok }: { id: number; ok: boolean }) =>
      finish({ data: { id, ok, code: codes[id] || "" } }),
    onSuccess: () => {
      void qc.invalidateQueries();
      toast.success("Order updated");
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className="space-y-4 border-b border-border pb-6">
      <h2 className="text-xl font-bold">Manual Fulfillment</h2>
      {!data.length && <p className="text-sm text-muted-foreground">No pending deliveries.</p>}
      {data.map((o) => (
        <div key={o.id} className="space-y-3 border-b border-border pb-4">
          <p className="font-semibold">
            #{o.id} · {o.package_name} · ৳{o.price}
          </p>
          <p className="text-sm text-muted-foreground">Player {o.player_uid}</p>
          <input
            aria-label={`Delivery code for order ${o.id}`}
            className={field}
            placeholder="Delivered code (optional)"
            value={codes[o.id] || ""}
            onChange={(e) => setCodes({ ...codes, [o.id]: e.target.value })}
          />
          <div className="flex gap-2">
            <Button
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ id: o.id, ok: true })}
            >
              <PackageCheck />
              Complete
            </Button>
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ id: o.id, ok: false })}
            >
              Refund
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
