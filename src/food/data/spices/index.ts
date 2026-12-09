import type { SpiceEntry } from "../../foodTypes";
import snapshots from "../wiki/spices.json";
import { parseScienceMarkdown } from "../articles";

const originals = import.meta.glob<string>("./articles/*.md", { query: "?raw", import: "default", eager: true });
export const SPICE_ENTRIES: SpiceEntry[] = (snapshots as SpiceEntry[]).map(({ wiki, ...entry }) => {
  const raw = originals[`./articles/${entry.id}.md`];
  const original = raw ? parseScienceMarkdown(entry.id, raw) : undefined;
  return {
    ...entry,
    wiki: wiki ? { ...wiki, blocks: wiki.intro } : undefined,
    originalArticle: original?.publishedAt ? { title: original.title, body: original.body } : undefined,
  };
});
