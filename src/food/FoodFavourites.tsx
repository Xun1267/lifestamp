import { getCountryNameZh } from "./data/world/countries";
import type {
  FoodFavouriteEntry,
  PrivateRecipe,
  ScienceArticle,
  SpiceEntry,
  WorldDish,
} from "./foodTypes";

const KIND_LABELS: Record<FoodFavouriteEntry["kind"], string> = {
  recipe: "私房菜谱",
  world: "世界风味",
  spice: "香料图鉴",
  article: "烹饪科学",
};

export function FoodFavourites({
  favourites,
  recipes,
  spices,
  articles,
  worldById,
  worldLoaded,
  onRemove,
  onNavigate,
}: {
  favourites: FoodFavouriteEntry[];
  recipes: PrivateRecipe[];
  spices: SpiceEntry[];
  articles: ScienceArticle[];
  worldById: Map<string, WorldDish>;
  worldLoaded: boolean;
  onRemove: (entry: FoodFavouriteEntry) => void;
  onNavigate: (path: string) => void;
}) {
  const recipeMap = new Map(recipes.map(r => [r.id, r]));
  const spiceMap = new Map(spices.map(s => [s.id, s]));
  const articleMap = new Map(articles.map(a => [a.id, a]));

  // Filter out stale entries if an owner-maintained item was removed from source files.
  const validItems = favourites.filter(item => {
    if (item.kind === "recipe") return recipeMap.has(item.id);
    if (item.kind === "spice") return spiceMap.has(item.id);
    if (item.kind === "article") return articleMap.has(item.id);
    if (item.kind === "world" && worldLoaded) return worldById.has(item.id);
    return true;
  });

  function routeOf(item: FoodFavouriteEntry) {
    if (item.kind === "recipe") return `food/recipes/${encodeURIComponent(item.id)}`;
    if (item.kind === "spice") return `food/spices/${encodeURIComponent(item.id)}`;
    if (item.kind === "article") return `food/science/${encodeURIComponent(item.id)}`;
    return `food/world/dish/${encodeURIComponent(item.id)}`;
  }

  return (
    <div className="al-page">
      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">收藏夹</h1>
          <p className="al-page-lead">收藏记录仅保存于当前浏览器本地，不参与云同步。</p>
        </div>
      </div>

      {validItems.length === 0 ? (
        <div className="al-empty-box">
          <p>还没有收藏任何菜谱、世界菜肴、香料或文章。</p>
          <div className="al-hero-cta-row" style={{ justifyContent: "center", marginTop: 18 }}>
            <button className="al-btn-primary" type="button" onClick={() => onNavigate("food/world")}>
              浏览世界风味 →
            </button>
            <button className="al-btn-secondary" type="button" onClick={() => onNavigate("food/recipes")}>
              查看私房菜谱
            </button>
          </div>
        </div>
      ) : (
        <div className="al-fav-list">
          {validItems.map(item => {
            const liveWorld = item.kind === "world" ? worldById.get(item.id) : undefined;
            const title = liveWorld?.nameZh || item.title;
            const subtitle =
              (liveWorld
                ? [
                    liveWorld.nameZh && liveWorld.nameZh !== liveWorld.name ? liveWorld.name : undefined,
                    liveWorld.countryCode ? getCountryNameZh(liveWorld.countryCode) : (liveWorld.cuisineZh || liveWorld.cuisine),
                    liveWorld.cuisineZh && liveWorld.countryCode && liveWorld.cuisineZh !== getCountryNameZh(liveWorld.countryCode)
                      ? liveWorld.cuisineZh
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : item.subtitle) ||
              (item.countryCode ? getCountryNameZh(item.countryCode) : undefined) ||
              KIND_LABELS[item.kind];
            return (
              <article key={item.key} className="al-fav-item">
                <div
                  className="al-fav-item-main"
                  role="link"
                  tabIndex={0}
                  onClick={() => onNavigate(routeOf(item))}
                  onKeyDown={e => e.key === "Enter" && onNavigate(routeOf(item))}
                >
                  <span className="al-tag-terra">{KIND_LABELS[item.kind]}</span>
                  <h3>{title}</h3>
                  {subtitle && <p>{subtitle}</p>}
                </div>
                <button
                  type="button"
                  className="al-chip"
                  onClick={() => onRemove(item)}
                  aria-label={`移出收藏 ${title}`}
                >
                  移出收藏
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
