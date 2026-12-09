import type { FoodFavouriteEntry, FoodFavouriteKind, WorldDishSource } from "./foodTypes";

export const FOOD_PREFERENCES_KEY = "lifestamp-food-preferences-v1";

type FoodPreferencesPayload = {
  version: 1;
  favourites: FoodFavouriteEntry[];
};

export function makeFavouriteKey(kind: FoodFavouriteKind, source: "owner" | WorldDishSource, id: string) {
  return `${kind}:${source}:${id}`;
}

function sanitizeFavourite(raw: unknown): FoodFavouriteEntry | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as Record<string, unknown>;
  const kind = row.kind;
  const source = row.source;
  const id = row.id;
  const title = row.title;
  if (
    (kind !== "recipe" && kind !== "world" && kind !== "spice" && kind !== "article") ||
    (source !== "owner" && source !== "copper" && source !== "forkue" && source !== "themealdb") ||
    typeof id !== "string" || !id.trim() ||
    typeof title !== "string" || !title.trim()
  ) {
    return undefined;
  }
  const key = makeFavouriteKey(kind, source, id);
  return {
    key,
    kind,
    source,
    id,
    title: title.trim(),
    subtitle: typeof row.subtitle === "string" ? row.subtitle : undefined,
    image: typeof row.image === "string" ? row.image : undefined,
    countryCode: typeof row.countryCode === "string" ? row.countryCode : undefined,
    savedAt: typeof row.savedAt === "string" ? row.savedAt : new Date().toISOString(),
  };
}

export function loadFoodFavourites(): FoodFavouriteEntry[] {
  try {
    const raw = localStorage.getItem(FOOD_PREFERENCES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<FoodPreferencesPayload>;
    if (!parsed || !Array.isArray(parsed.favourites)) return [];
    const seen = new Set<string>();
    const clean: FoodFavouriteEntry[] = [];
    for (const item of parsed.favourites) {
      const entry = sanitizeFavourite(item);
      if (entry && !seen.has(entry.key)) {
        seen.add(entry.key);
        clean.push(entry);
      }
    }
    return clean;
  } catch {
    return [];
  }
}

export function saveFoodFavourites(favourites: FoodFavouriteEntry[]): { ok: true } | { ok: false; message: string } {
  const payload: FoodPreferencesPayload = {
    version: 1,
    favourites,
  };
  try {
    localStorage.setItem(FOOD_PREFERENCES_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "浏览器存储空间不足或当前不可写入，收藏未能保存。",
    };
  }
}

type RecipePrep = { servings?: number; checked: string[] };

const recipePrepKey = (id: string) => `lifestamp-food-prep-v1:${id}`;

export function loadRecipePrep(id: string): RecipePrep {
  try {
    const item = JSON.parse(localStorage.getItem(recipePrepKey(id)) || "null") as Partial<RecipePrep> | null;
    const servings = item?.servings;
    return {
      servings: typeof servings === "number" && Number.isInteger(servings) && servings > 0 ? servings : undefined,
      checked: Array.isArray(item?.checked) ? item.checked.filter(key => typeof key === "string") : [],
    };
  } catch {
    return { checked: [] };
  }
}

export function saveRecipePrep(id: string, prep: RecipePrep) {
  try {
    localStorage.setItem(recipePrepKey(id), JSON.stringify(prep));
  } catch {
    // Preparation marks and portions are still available in the open recipe.
  }
}
