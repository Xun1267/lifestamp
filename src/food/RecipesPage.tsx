import { useMemo, useState } from "react";
import { RecipeCard } from "./components/RecipeCard";
import type { PrivateRecipe } from "./foodTypes";

export function RecipesPage({
  recipes,
  isSaved,
  onToggleRecipeSave,
  onNavigate,
}: {
  recipes: PrivateRecipe[];
  isSaved: (kind: "recipe", source: "owner", id: string) => boolean;
  onToggleRecipeSave: (recipe: PrivateRecipe) => void;
  onNavigate: (path: string) => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState("全部");
  const [speed, setSpeed] = useState<"all" | "quick" | "slow">("all");
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of recipes) {
      for (const c of r.categories) set.add(c);
    }
    return ["全部", ...set];
  }, [recipes]);

  const hasDuration = useMemo(() => recipes.some(r => typeof r.minutes === "number"), [recipes]);
  const needle = query.trim().normalize("NFKC").toLowerCase();

  const filtered = useMemo(() => {
    return recipes.filter(r => {
      if (selectedCategory !== "全部" && !r.categories.includes(selectedCategory)) return false;
      if (speed === "quick" && (!r.minutes || r.minutes > 30)) return false;
      if (speed === "slow" && (!r.minutes || r.minutes <= 30)) return false;
      if (!needle) return true;
      return [r.title, r.nameEn, r.region, r.summary, ...r.categories, ...r.ingredients.map(i => i.name)]
        .filter(Boolean)
        .some(v => String(v).normalize("NFKC").toLowerCase().includes(needle));
    });
  }, [recipes, selectedCategory, speed, needle]);

  return (
    <div className="al-page">
      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">私房菜谱</h1>
          <p className="al-page-lead">站主亲手整理并记录的日常料理与厨房做法。</p>
        </div>
        {recipes.length > 0 && (
          <input
            type="search"
            className="al-inline-search"
            placeholder="筛选菜名、食材或菜系"
            aria-label="筛选私房菜谱"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        )}
      </div>

      {recipes.length > 0 && (categories.length > 1 || hasDuration) && (
        <div className="al-filter-bar">
          {categories.length > 1 && (
            <div className="al-chip-group" role="group" aria-label="菜谱分类筛选">
              {categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`al-chip ${selectedCategory === cat ? "active" : ""}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {hasDuration && (
            <div className="al-chip-group" role="group" aria-label="耗时筛选">
              <button
                type="button"
                className={`al-chip ${speed === "all" ? "active" : ""}`}
                onClick={() => setSpeed("all")}
              >
                全部时长
              </button>
              <button
                type="button"
                className={`al-chip ${speed === "quick" ? "active" : ""}`}
                onClick={() => setSpeed("quick")}
              >
                30 分钟内
              </button>
              <button
                type="button"
                className={`al-chip ${speed === "slow" ? "active" : ""}`}
                onClick={() => setSpeed("slow")}
              >
                30 分钟以上
              </button>
            </div>
          )}
        </div>
      )}

      {recipes.length === 0 ? (
        <div className="al-empty-box">
          私房菜谱暂未收录任何菜品。
        </div>
      ) : filtered.length === 0 ? (
        <div className="al-empty-box">
          当前筛选条件下没有匹配的菜谱，可以清空关键词或切换分类。
        </div>
      ) : (
        <div className="al-recipe-grid">
          {filtered.map(recipe => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              saved={isSaved("recipe", "owner", recipe.id)}
              onToggleSave={() => onToggleRecipeSave(recipe)}
              onOpen={() => onNavigate(`food/recipes/${encodeURIComponent(recipe.id)}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
