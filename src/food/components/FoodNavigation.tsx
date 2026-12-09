import type { FoodSubRoute } from "../foodTypes";
import { Wordmark } from "./Wordmark";

const NAV_ITEMS: Array<{ view: FoodSubRoute["view"]; label: string; path: string }> = [
  { view: "home", label: "首页", path: "food" },
  { view: "recipes", label: "私房菜谱", path: "food/recipes" },
  { view: "world", label: "世界风味", path: "food/world" },
  { view: "spices", label: "香料图鉴", path: "food/spices" },
  { view: "science", label: "烹饪科学", path: "food/science" },
];

function isNavActive(itemView: FoodSubRoute["view"], sub: FoodSubRoute) {
  if (itemView === sub.view) return true;
  if (itemView === "recipes" && sub.view === "recipe") return true;
  if (itemView === "world" && (sub.view === "worldDish" || sub.view === "culture" || sub.view === "cultureArticle")) return true;
  if (itemView === "spices" && sub.view === "spice") return true;
  if (itemView === "science" && sub.view === "article") return true;
  return false;
}

export function FoodNavigation({
  sub,
  favouritesCount,
  onNavigate,
  onOpenSearch,
}: {
  active?: boolean;
  sub: FoodSubRoute;
  favouritesCount: number;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
}) {
  return (
    <header className="al-masthead">
      <div className="al-topbar">
        <button
          type="button"
          className="al-brand"
          onClick={() => onNavigate("food")}
          aria-label="A Larder of Sorts 首页"
        >
          <Wordmark />
        </button>

        <nav className="al-nav-links" aria-label="美食栏目导航">
          {NAV_ITEMS.map(item => {
            const active = isNavActive(item.view, sub);
            return (
              <button
                key={item.view}
                type="button"
                className={`al-nav-btn ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(item.path)}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="al-header-actions">
          <button
            type="button"
            className="al-action-btn"
            onClick={onOpenSearch}
            aria-label="搜索菜谱、世界风味、香料与烹饪科学"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <span className="al-action-txt">搜索</span>
          </button>

          <button
            type="button"
            className={`al-action-btn ${sub.view === "favourites" ? "active" : ""}`}
            onClick={() => onNavigate("food/favourites")}
            aria-label={`收藏夹（${favouritesCount} 项）`}
            aria-current={sub.view === "favourites" ? "page" : undefined}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20.8 8.5c0 4.7-8.8 10-8.8 10s-8.8-5.3-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z" />
            </svg>
            <span className="al-action-txt">收藏</span>
            <span className="al-badge-count">{favouritesCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
