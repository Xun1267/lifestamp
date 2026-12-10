import type { SpiceEntry } from "../foodTypes";

export type SpiceSortMode = "popular" | "name" | "category";

export function getSpiceDisplayName(spice: SpiceEntry): string {
  return spice.displayMeta?.displayName || spice.name;
}

export function normalizeSpiceQuery(value: string): string {
  return value.trim().normalize("NFKC").toLowerCase();
}

export function compareSpiceByDefaultOrder(a: SpiceEntry, b: SpiceEntry): number {
  const orderA = a.displayMeta?.sortOrder ?? Number.MAX_SAFE_INTEGER;
  const orderB = b.displayMeta?.sortOrder ?? Number.MAX_SAFE_INTEGER;
  if (orderA !== orderB) return orderA - orderB;
  return a.id.localeCompare(b.id);
}

export function sortSpices(
  spices: SpiceEntry[],
  mode: SpiceSortMode,
  categoryOrder: readonly string[],
): SpiceEntry[] {
  const copy = [...spices];
  if (mode === "name") {
    return copy.sort((a, b) => {
      const cmp = getSpiceDisplayName(a).localeCompare(getSpiceDisplayName(b), "zh-Hans-CN");
      return cmp !== 0 ? cmp : compareSpiceByDefaultOrder(a, b);
    });
  }
  if (mode === "category") {
    const rank = new Map(categoryOrder.map((c, idx) => [c, idx]));
    return copy.sort((a, b) => {
      const ra = rank.get(a.category) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.category) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      const catCmp = a.category.localeCompare(b.category, "zh-Hans-CN");
      return catCmp !== 0 ? catCmp : compareSpiceByDefaultOrder(a, b);
    });
  }
  return copy.sort(compareSpiceByDefaultOrder);
}

function collectCulinaryTexts(spice: SpiceEntry): string[] {
  const c = spice.culinary;
  const out: string[] = [];
  if (spice.origin) out.push(spice.origin);
  if (spice.flavorProfile) out.push(spice.flavorProfile);
  if (spice.pairings) out.push(...spice.pairings);
  if (!c) return out;
  if (c.flavorTags) out.push(...c.flavorTags);
  if (c.flavorSummary) out.push(c.flavorSummary);
  if (c.flavorNotes) out.push(c.flavorNotes);
  if (c.aroma) out.push(c.aroma);
  if (c.taste) out.push(c.taste);
  if (c.forms) {
    for (const f of c.forms) {
      out.push(f.label);
      if (f.usageNote) out.push(f.usageNote);
    }
  }
  if (c.suitableDishes) {
    for (const d of c.suitableDishes) {
      out.push(d.name);
      if (d.cuisine) out.push(d.cuisine);
    }
  }
  if (c.ingredientPairings) {
    for (const g of c.ingredientPairings) {
      out.push(g.group, ...g.items);
    }
  }
  if (c.cookingTiming) {
    if (Array.isArray(c.cookingTiming)) out.push(...c.cookingTiming);
    else out.push(c.cookingTiming);
  }
  return out;
}

export function scoreSpiceMatch(spice: SpiceEntry, normalizedNeedle: string): number {
  if (!normalizedNeedle) return 1;

  const displayName = normalizeSpiceQuery(getSpiceDisplayName(spice));
  const rawName = normalizeSpiceQuery(spice.name);
  const nameEn = spice.nameEn ? normalizeSpiceQuery(spice.nameEn) : "";
  const aliases = (spice.displayMeta?.aliases ?? []).map(normalizeSpiceQuery);
  const searchTerms = (spice.displayMeta?.searchTerms ?? []).map(normalizeSpiceQuery);
  const scientific = spice.scientificName ? normalizeSpiceQuery(spice.scientificName) : "";

  if (displayName === normalizedNeedle) return 100;
  if (rawName === normalizedNeedle || nameEn === normalizedNeedle) return 95;
  if (aliases.some(a => a === normalizedNeedle)) return 90;

  if (displayName.startsWith(normalizedNeedle)) return 70;
  if (rawName.startsWith(normalizedNeedle) || nameEn.startsWith(normalizedNeedle)) return 68;
  if (aliases.some(a => a.startsWith(normalizedNeedle))) return 65;
  if (searchTerms.some(t => t === normalizedNeedle)) return 60;
  if (scientific === normalizedNeedle) return 58;
  if (searchTerms.some(t => t.startsWith(normalizedNeedle))) return 55;

  if (displayName.includes(normalizedNeedle)) return 50;
  if (rawName.includes(normalizedNeedle) || nameEn.includes(normalizedNeedle)) return 48;
  if (aliases.some(a => a.includes(normalizedNeedle))) return 45;
  if (searchTerms.some(t => t.includes(normalizedNeedle))) return 40;
  if (scientific.includes(normalizedNeedle)) return 35;

  const culinaryTexts = collectCulinaryTexts(spice).map(normalizeSpiceQuery);
  if (culinaryTexts.some(t => t.includes(normalizedNeedle))) return 20;

  return 0;
}

export function rankSpices(
  spices: SpiceEntry[],
  query: string,
  sortMode: SpiceSortMode = "popular",
  categoryOrder: readonly string[] = [],
): SpiceEntry[] {
  const needle = normalizeSpiceQuery(query);
  if (!needle) return sortSpices(spices, sortMode, categoryOrder);

  const scored: Array<{ spice: SpiceEntry; score: number }> = [];
  for (const spice of spices) {
    const score = scoreSpiceMatch(spice, needle);
    if (score > 0) scored.push({ spice, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return compareSpiceByDefaultOrder(a.spice, b.spice);
  });

  return scored.map(item => item.spice);
}
