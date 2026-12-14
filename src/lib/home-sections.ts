import { queryOptions } from "@tanstack/react-query";
import { getHomeSections } from "./home-sections.functions";

export type HomeItem = {
  id: string; section_id: string; title: string; subtitle: string; badge: string;
  image_url: string | null; accent: string; link_type: string; link_value: string; active: boolean; sort: number;
};
export type HomeSection = { id: string; title: string; subtitle: string; active: boolean; sort: number; items: HomeItem[] };

export const ACCENTS = ["teal", "violet", "amber", "rose", "emerald", "sky"] as const;

export const homeSectionsQuery = (all = false) => queryOptions({
  queryKey: ["home-sections", all],
  queryFn: async (): Promise<HomeSection[]> => {
    const r = (await getHomeSections()) as { s: unknown[]; i: unknown[] };
    const items = r.i as HomeItem[];
    return (r.s as Omit<HomeSection, "items">[])
      .filter((x) => all || x.active)
      .map((x) => ({ ...x, items: items.filter((it) => it.section_id === x.id && (all || it.active)) }));
  },
  staleTime: 60_000,
});
