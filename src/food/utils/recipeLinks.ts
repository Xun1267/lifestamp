import type { PrivateRecipe } from "../foodTypes";

export function recipeSpiceIds(recipe: PrivateRecipe) {
  return new Set([...(recipe.spiceIds ?? []), ...recipe.ingredients.flatMap(ingredient => ingredient.spiceIds ?? [])]);
}

export function recipeScienceIds(recipe: PrivateRecipe) {
  return new Set([...(recipe.scienceIds ?? []), ...recipe.steps.flatMap(step => step.scienceIds ?? [])]);
}
