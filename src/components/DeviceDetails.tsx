import { Fragment } from "react";
import { Smartphone } from "lucide-react";

/** Same categorized device view as the support inbox (SupportInbox). The device
 * string is the `|`-separated snapshot from liveDevice() (live-device.ts). */
const GROUPS: [string, string[]][] = [
  ["Phone & Hardware", ["Phone", "OS", "Browser", "RAM", "CPU cores", "GPU", "Storage"]],
  ["Battery & Screen", ["Battery", "Screen", "Display", "Touch points"]],
  ["Network & Location", ["Net", "Online", "Lang"]],
];

export function deviceGroups(device: string | null, phone: string, ip: string, last: string) {
  const map = new Map<string, string>();
  for (const part of (device || "").split(" | ")) { const i = part.indexOf(": "); if (i > 0) map.set(part.slice(0, i), part.slice(i + 2)); }
  const used = new Set<string>();
  const out = GROUPS.map(([title, keys]) => ({ title, rows: keys.filter((k) => map.has(k)).map((k) => { used.add(k); return [k, map.get(k)!] as [string, string]; }) }));
  out[2]!.rows.unshift(["IP", ip || "-"]);
  const extra = [...map].filter(([k]) => !used.has(k));
  out.push({ title: "Contact & Activity", rows: [["Contact", phone || "-"], ["Last active", last], ...extra] });
  return out.filter((g) => g.rows.length);
}

export function DeviceDetails({ device, phone, ip, last }: { device: string | null; phone: string; ip: string; last: string }) {
  return (<>
    {deviceGroups(device, phone, ip, last).map((g) => (
      <div key={g.title} className="rounded-lg border border-border bg-muted/40 p-3">
        <p className="mb-2 flex items-center gap-2 text-sm font-bold"><Smartphone className="h-4 w-4 text-primary" />{g.title}</p>
        <dl className="grid grid-cols-[minmax(0,40%)_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          {g.rows.map(([k, v]) => <Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd className="break-all font-semibold">{v}</dd></Fragment>)}
        </dl>
      </div>
    ))}
  </>);
}
