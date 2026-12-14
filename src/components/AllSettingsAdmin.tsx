import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Save, Search, Plus, SlidersHorizontal } from "lucide-react";
import { listAllSettings, saveAnySetting } from "@/lib/settings-admin.functions";

function Row({ k, v, onSaved }: { k: string; v: string; onSaved: () => void }) {
  const [val, setVal] = useState(v);
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveAnySetting);
  const isBool = v === "true" || v === "false";
  const commit = async (value: string) => {
    setBusy(true);
    try { await save({ data: { key: k, value } }); setVal(value); toast.success(`${k} saved`); onSaved(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="adm-setting">
      <div className="flex items-center justify-between gap-2">
        <code className="truncate text-xs font-bold">{k}</code>
        {isBool ? (
          <button disabled={busy} onClick={() => commit(val === "true" ? "false" : "true")} className="adm-toggle" aria-pressed={val === "true"}><span /></button>
        ) : (
          <button disabled={busy || val === v} onClick={() => commit(val)} className="adm-btn"><Save className="h-4 w-4" />Save</button>
        )}
      </div>
      {!isBool && <textarea value={val} onChange={(e) => setVal(e.target.value)} rows={Math.min(8, val.split("\n").length)} className="mt-2 w-full rounded-lg border border-input bg-background/60 p-2 font-mono text-xs outline-none focus:border-primary" />}
    </div>
  );
}

export function AllSettingsAdmin() {
  const fn = useServerFn(listAllSettings);
  const save = useServerFn(saveAnySetting);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["all-settings"], queryFn: () => fn() });
  const [q, setQ] = useState(""); const [nk, setNk] = useState(""); const [nv, setNv] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["all-settings"] });
  const rows = (data ?? []).filter((r) => r.key.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="glass space-y-4 p-4">
      <div className="flex items-center gap-2"><SlidersHorizontal className="h-5 w-5 text-primary" /><h3 className="font-bold">All Site Settings</h3></div>
      <p className="text-xs text-muted-foreground">সাইটের প্রতিটা সেটিং এখানে। ON/OFF গুলো এক ট্যাপে বদলান, বাকিগুলো এডিট করে Save দিন। লেখা হলে "কোটেশন" এর ভিতরে লিখবেন।</p>
      <label className="flex items-center gap-2 rounded-lg border border-input bg-background/60 px-3"><Search className="h-4 w-4" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search setting" className="h-10 flex-1 bg-transparent outline-none" /></label>
      {isLoading ? <p className="text-sm">Loading…</p> : <div className="grid gap-3 md:grid-cols-2">{rows.map((r) => <Row key={r.key + r.value} k={r.key} v={r.value} onSaved={refresh} />)}</div>}
      <div className="adm-setting space-y-2">
        <p className="text-xs font-bold">নতুন সেটিং</p>
        <input value={nk} onChange={(e) => setNk(e.target.value)} placeholder="key" className="h-10 w-full rounded-lg border border-input bg-background/60 px-3 outline-none" />
        <input value={nv} onChange={(e) => setNv(e.target.value)} placeholder='value e.g. true or "text"' className="h-10 w-full rounded-lg border border-input bg-background/60 px-3 outline-none" />
        <button className="adm-btn" onClick={async () => { try { await save({ data: { key: nk, value: nv } }); setNk(""); setNv(""); toast.success("Added"); refresh(); } catch (e) { toast.error((e as Error).message); } }}><Plus className="h-4 w-4" />Add</button>
      </div>
    </div>
  );
}
