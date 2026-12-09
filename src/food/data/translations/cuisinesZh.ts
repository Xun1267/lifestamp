import data from "./cuisinesZh.json";

const cuisineMap: Record<string, string> = data.cuisines;
const categoryMap: Record<string, string> = data.categories;

export function resolveCuisineZh(cuisine?: string): string | undefined {
  if (!cuisine) return undefined;
  return cuisineMap[cuisine] ?? cuisineMap[cuisine.trim()];
}

export function resolveCategoryZh(category?: string): string | undefined {
  if (!category) return undefined;
  return categoryMap[category] ?? categoryMap[category.trim()];
}
