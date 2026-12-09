import { getCountryNameZh } from "../data/world/countries";
import type { PrivateRecipe, ScienceArticle, SpiceEntry, WorldDish } from "../foodTypes";

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchSpiceToken(text: string, token: string): boolean {
  const clean = token.trim().toLowerCase();
  if (!clean) return false;
  if (/^[a-z0-9\s'-]+$/.test(clean)) {
    const re = new RegExp(`\\b${escapeRegExp(clean)}s?\\b`, "i");
    return re.test(text);
  }
  return text.toLowerCase().includes(clean);
}

/**
 * Match verified Spice Atlas entries to a World Dish using explicit overrides
 * and exact culinary token matching against its ingredient list.
 */
export function matchSpicesForWorldDish(dish: WorldDish, spices: SpiceEntry[]): SpiceEntry[] {
  const explicit = new Set(dish.spiceIds ?? []);
  const enText = (dish.ingredients ?? []).join(" ; ").toLowerCase();
  const zhText = (dish.ingredientsZh ?? []).join(" ; ");
  const matched: SpiceEntry[] = [];
  const seen = new Set<string>();

  for (const spice of spices) {
    if (explicit.has(spice.id)) {
      matched.push(spice);
      seen.add(spice.id);
    }
  }

  for (const spice of spices) {
    if (seen.has(spice.id)) continue;
    const candidatesEn = [
      spice.nameEn,
      ...(spice.nameEn?.split(/[\/,(]/).map(s => s.trim()).filter(s => s.length >= 4) ?? []),
    ].filter(Boolean) as string[];
    const candidatesZh = [
      spice.name,
      spice.zhTitle,
    ].filter((s): s is string => Boolean(s));

    const hitEn = enText ? candidatesEn.some(tok => matchSpiceToken(enText, tok)) : false;
    const hitZh = zhText ? candidatesZh.some(tok => tok.length >= 2 && zhText.includes(tok)) : false;
    if (hitEn || hitZh) {
      matched.push(spice);
      seen.add(spice.id);
    }
  }

  return matched.slice(0, 8);
}

/**
 * Match related Private Recipes created by the site owner.
 */
export function matchRecipesForWorldDish(dish: WorldDish, recipes: PrivateRecipe[]): PrivateRecipe[] {
  const explicit = new Set(dish.recipeIds ?? []);
  const dishNameLower = dish.name.toLowerCase();
  const dishZh = dish.nameZh || "";
  const results: PrivateRecipe[] = [];
  const seen = new Set<string>();

  for (const recipe of recipes) {
    if (explicit.has(recipe.id)) {
      results.push(recipe);
      seen.add(recipe.id);
    }
  }

  for (const recipe of recipes) {
    if (seen.has(recipe.id)) continue;
    const sameCountry = Boolean(dish.countryCode && recipe.countryCode && dish.countryCode === recipe.countryCode);
    const sameTitle =
      (recipe.nameEn && (dishNameLower.includes(recipe.nameEn.toLowerCase()) || recipe.nameEn.toLowerCase().includes(dishNameLower))) ||
      (dishZh && (dishZh.includes(recipe.title) || recipe.title.includes(dishZh)));
    if (sameTitle || sameCountry) {
      results.push(recipe);
      seen.add(recipe.id);
    }
  }

  return results.slice(0, 4);
}

/**
 * Match related food culture / origin articles when present.
 */
export function matchCultureArticlesForWorldDish(
  dish: WorldDish,
  cultureArticles: ScienceArticle[],
): ScienceArticle[] {
  if (!cultureArticles.length) return [];
  const explicit = new Set(dish.cultureArticleIds ?? []);
  const countryZh = dish.countryCode ? getCountryNameZh(dish.countryCode) : "";
  return cultureArticles.filter(article => {
    if (explicit.has(article.id)) return true;
    const hay = `${article.title} ${article.summary} ${article.tags.join(" ")}`.toLowerCase();
    if (dish.name && hay.includes(dish.name.toLowerCase())) return true;
    if (dish.nameZh && hay.includes(dish.nameZh.toLowerCase())) return true;
    if (countryZh && article.tags.includes(countryZh)) return true;
    return false;
  }).slice(0, 4);
}
