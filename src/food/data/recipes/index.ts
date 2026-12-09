import type { PrivateRecipe } from "../../foodTypes";

const recipes = import.meta.glob<PrivateRecipe | undefined>("./*/recipe.md", {
  eager: true,
  query: "?recipe",
  import: "default",
});

export const PRIVATE_RECIPES = Object.values(recipes).filter(recipe => recipe !== undefined);
