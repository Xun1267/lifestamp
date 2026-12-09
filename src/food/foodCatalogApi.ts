import { resolveCategoryZh, resolveCuisineZh } from "./data/translations/cuisinesZh";
import { resolveDishNameZh } from "./data/translations/dishNames";
import { translateCopperIngredient, translateIngredientLine } from "./data/translations/ingredientsZh";
import type { MapCountryPolygon, WorldAttributionsPayload, WorldDish, WorldWikiArticle } from "./foodTypes";

type RawWorldPayload = {
  generatedAt: string;
  sources: {
    copper: { name: string; version?: string; updated?: string; count: number; license: string; attribution?: string; url: string };
    forkue: { name: string; built?: string; count: number; license: string; attribution?: string; url: string };
  };
  count: number;
  dishes: Array<
    Omit<WorldDish, "license" | "attribution"> & {
      license?: string;
      attribution?: string;
    }
  >;
};

export type WorldCorpus = {
  generatedAt: string;
  sources: RawWorldPayload["sources"];
  dishes: WorldDish[];
  byId: Map<string, WorldDish>;
  byCountry: Map<string, WorldDish[]>;
};

let corpusPromise: Promise<WorldCorpus> | undefined;
let mapPromise: Promise<MapCountryPolygon[]> | undefined;
let attributionsPromise: Promise<WorldAttributionsPayload> | undefined;
const forkueDetailCache = new Map<string, WorldDish>();
const forkueShardCache = new Map<string, Promise<Record<string, ForkueStaticDetail>>>();
const worldWikiCache = new Map<string, WorldWikiArticle>();

type ForkueStaticDetail = {
  description?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  servings?: number;
  difficulty?: "easy" | "medium" | "hard";
  ingredients?: string[];
  ingredientsZh?: string[];
  nutrition?: WorldDish["nutrition"];
};

function forkueShardKey(sourceId: string): string {
  const ch = sourceId.trim().toLowerCase().charAt(0);
  return /^[0-9a-z]$/.test(ch) ? ch : "misc";
}

function loadForkueShard(shard: string): Promise<Record<string, ForkueStaticDetail>> {
  const existing = forkueShardCache.get(shard);
  if (existing) return existing;
  const p = fetch(`/food/world/forkue/${shard}.json`)
    .then(async res => {
      if (!res.ok) return {};
      return (await res.json()) as Record<string, ForkueStaticDetail>;
    })
    .catch(() => ({}));
  forkueShardCache.set(shard, p);
  return p;
}

function hydrateDish(raw: RawWorldPayload["dishes"][number], sources: RawWorldPayload["sources"]): WorldDish {
  const isCopper = raw.source === "copper";
  const ingredients = raw.ingredients;
  let ingredientsZh = raw.ingredientsZh;
  if (!ingredientsZh && ingredients?.length) {
    ingredientsZh = ingredients.map(item =>
      isCopper
        ? translateCopperIngredient(item) || item
        : translateIngredientLine(item) || item,
    );
  }
  return {
    ...raw,
    nameZh: raw.nameZh ?? resolveDishNameZh(raw.name, raw.id) ?? (raw.zhTitle || undefined),
    cuisineZh: raw.cuisineZh ?? resolveCuisineZh(raw.cuisine),
    categoryZh: raw.categoryZh ?? resolveCategoryZh(raw.category),
    ingredientsZh,
    durationIsTotal: raw.durationIsTotal ?? (raw.durationMinutes !== undefined ? true : undefined),
    license: raw.license ?? (isCopper ? sources.copper.license : sources.forkue.license),
    attribution:
      raw.attribution ??
      (isCopper ? `Copper Open Data · ${sources.copper.url}` : `Forkue Open Data · ${raw.sourceUrl}`),
  };
}

export function loadWorldCorpus(): Promise<WorldCorpus> {
  if (corpusPromise) return corpusPromise;
  corpusPromise = fetch("/food/world/world-dishes.json")
    .then(async response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as RawWorldPayload;
      const byId = new Map<string, WorldDish>();
      const byCountry = new Map<string, WorldDish[]>();
      const dishes: WorldDish[] = [];
      for (const raw of payload.dishes) {
        const dish = hydrateDish(raw, payload.sources);
        dishes.push(dish);
        byId.set(dish.id, dish);
        if (dish.countryCode) {
          const list = byCountry.get(dish.countryCode);
          if (list) list.push(dish);
          else byCountry.set(dish.countryCode, [dish]);
        }
      }
      return {
        generatedAt: payload.generatedAt,
        sources: payload.sources,
        dishes,
        byId,
        byCountry,
      };
    })
    .catch(error => {
      corpusPromise = undefined;
      throw error;
    });
  return corpusPromise;
}

export function loadWorldMapPolygons(): Promise<MapCountryPolygon[]> {
  if (mapPromise) return mapPromise;
  mapPromise = fetch("/food/maps/world-map.json")
    .then(async response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()) as MapCountryPolygon[];
    })
    .catch(error => {
      mapPromise = undefined;
      throw error;
    });
  return mapPromise;
}

export function loadWorldAttributions(): Promise<WorldAttributionsPayload> {
  if (attributionsPromise) return attributionsPromise;
  attributionsPromise = fetch("/food/world/attributions.json")
    .then(async response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()) as WorldAttributionsPayload;
    })
    .catch(error => {
      attributionsPromise = undefined;
      throw error;
    });
  return attributionsPromise;
}

type ForkueRecipeDetail = {
  id: string;
  name: string;
  description?: string;
  cuisine?: string;
  course?: string;
  minutes?: { prep?: number; cook?: number; total?: number };
  servings?: number;
  difficulty?: "easy" | "medium" | "hard";
  ingredients?: string[];
  nutrition?: { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number };
  image?: { url?: string; thumb?: string; credit?: string; license?: string };
  url: string;
  license?: string;
  attribution?: string;
};

export async function fetchForkueDishDetail(base: WorldDish, signal: AbortSignal): Promise<WorldDish> {
  if (base.source !== "forkue") return base;
  const cached = forkueDetailCache.get(base.id);
  if (cached) return cached;

  // Prefer static offline shard first; fall back to remote Forkue JSON if absent.
  const shard = forkueShardKey(base.sourceId);
  const shardData = await loadForkueShard(shard);
  const staticEntry = shardData[base.sourceId];
  if (staticEntry) {
    const ingredients = staticEntry.ingredients ?? base.ingredients;
    const staticIngredientsZh =
      Array.isArray(staticEntry.ingredientsZh) &&
      (!ingredients || staticEntry.ingredientsZh.length === ingredients.length)
        ? staticEntry.ingredientsZh
        : undefined;
    const merged: WorldDish = {
      ...base,
      description: staticEntry.description || base.description,
      prepMinutes: staticEntry.prepMinutes ?? base.prepMinutes,
      cookMinutes: staticEntry.cookMinutes ?? base.cookMinutes,
      servings: staticEntry.servings ?? base.servings,
      difficulty: staticEntry.difficulty ?? base.difficulty,
      ingredients,
      ingredientsZh:
        staticIngredientsZh ??
        base.ingredientsZh ??
        ingredients?.map(item => translateIngredientLine(item) || item),
      nutrition: staticEntry.nutrition ?? base.nutrition,
    };
    forkueDetailCache.set(base.id, merged);
    return merged;
  }

  if (!base.detailUrl) return base;
  const response = await fetch(base.detailUrl, { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
  if (!response.ok) throw new Error(`Forkue detail HTTP ${response.status}`);
  const detail = (await response.json()) as ForkueRecipeDetail;
  const ingredients = Array.isArray(detail.ingredients) ? detail.ingredients : base.ingredients;
  const merged: WorldDish = {
    ...base,
    description: detail.description?.trim() || base.description,
    servings: typeof detail.servings === "number" ? detail.servings : base.servings,
    prepMinutes: typeof detail.minutes?.prep === "number" ? detail.minutes.prep : base.prepMinutes,
    cookMinutes: typeof detail.minutes?.cook === "number" ? detail.minutes.cook : base.cookMinutes,
    durationMinutes: detail.minutes?.total ?? base.durationMinutes,
    difficulty: detail.difficulty ?? base.difficulty,
    ingredients,
    ingredientsZh:
      base.ingredientsZh ??
      ingredients?.map(item => translateIngredientLine(item) || item),
    nutrition: detail.nutrition
      ? {
          calories: detail.nutrition.calories,
          protein_g: detail.nutrition.protein_g,
          carbs_g: detail.nutrition.carbs_g,
          fat_g: detail.nutrition.fat_g,
        }
      : base.nutrition,
    attribution: detail.attribution || base.attribution,
    license: detail.license || base.license,
  };
  forkueDetailCache.set(base.id, merged);
  return merged;
}

export async function loadWorldWikiArticle(
  dish: Pick<WorldDish, "wikiKey" | "wikidataId">,
  signal?: AbortSignal,
): Promise<WorldWikiArticle | undefined> {
  const key = dish.wikiKey || dish.wikidataId;
  if (!key) return undefined;
  const cached = worldWikiCache.get(key);
  if (cached) return cached;

  try {
    const staticRes = await fetch(`/food/world/wiki/${encodeURIComponent(key)}.json`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
    });
    if (staticRes.ok) {
      const article = (await staticRes.json()) as WorldWikiArticle;
      worldWikiCache.set(key, article);
      return article;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
  }

  if (!dish.wikidataId) return undefined;
  const proxyRes = await fetch(`/.netlify/functions/food-world-wiki?qid=${encodeURIComponent(dish.wikidataId)}`, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });
  if (!proxyRes.ok) return undefined;
  const article = (await proxyRes.json()) as WorldWikiArticle;
  worldWikiCache.set(key, article);
  return article;
}

export async function queryTheMealDb(
  params: { action: "search" | "area" | "lookup"; q: string },
  signal: AbortSignal,
): Promise<{ configured: boolean; rows: WorldDish[] }> {
  const search = new URLSearchParams({ provider: "themealdb", action: params.action, q: params.q });
  const response = await fetch(`/.netlify/functions/food-catalog?${search}`, { signal });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    return { configured: false, rows: [] };
  }
  const data = (await response.json()) as { configured?: boolean; rows?: WorldDish[] };
  if (!response.ok) return { configured: Boolean(data.configured), rows: [] };
  return { configured: Boolean(data.configured), rows: data.rows ?? [] };
}
