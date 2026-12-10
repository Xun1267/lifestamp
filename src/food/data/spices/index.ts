import type { SpiceCulinaryKnowledge, SpiceDisplayMeta, SpiceEntry } from "../../foodTypes";
import snapshots from "../wiki/spices.json";
import culinaryData from "./culinary.json";
import displayMetaData from "./display-meta.json";
import { parseScienceMarkdown } from "../articles";
import { compareSpiceByDefaultOrder } from "../../utils/spiceSearch";

const originals = import.meta.glob<string>("./articles/*.md", { query: "?raw", import: "default", eager: true });
const culinaryById = culinaryData as Record<string, SpiceCulinaryKnowledge>;
const displayMetaById = displayMetaData as Record<string, SpiceDisplayMeta>;

export const SPICE_ENTRIES: SpiceEntry[] = (snapshots as SpiceEntry[])
  .map(({ wiki, ...entry }) => {
    const raw = originals[`./articles/${entry.id}.md`];
    const original = raw ? parseScienceMarkdown(entry.id, raw) : undefined;
    const culinary = culinaryById[entry.id] ?? entry.culinary;
    const displayMeta = displayMetaById[entry.id] ?? entry.displayMeta;
    const primaryImage = entry.images?.find(img => img.role === "culinary")
      ?? entry.images?.[0];
    const relatedIds = [...new Set([
      ...(entry.relatedRecipeIds ?? []),
      ...(culinary?.relatedRecipeIds ?? []),
    ])];

    return {
      ...entry,
      image: primaryImage?.src ?? entry.image,
      imageAttribution: primaryImage?.attribution ?? entry.imageAttribution,
      culinary,
      displayMeta,
      relatedRecipeIds: relatedIds.length ? relatedIds : undefined,
      wiki: wiki ? { ...wiki, blocks: wiki.intro } : undefined,
      originalArticle: original?.publishedAt ? { title: original.title, body: original.body } : undefined,
    };
  })
  .sort(compareSpiceByDefaultOrder);
