import type { PrivateRecipe } from "../foodTypes";
import { getCountryNameZh } from "../data/world/countries";

export function RecipeCover({ recipe }: { recipe: PrivateRecipe }) {
  return (
    <div className="al-recipe-cover" aria-hidden="true">
      <span className="al-cover-country">{recipe.countryCode ? getCountryNameZh(recipe.countryCode) : "私房菜谱"}</span>
      <strong>{recipe.nameEn || recipe.title}</strong>
      {recipe.version && <span className="al-cover-version">{recipe.version}</span>}
    </div>
  );
}
