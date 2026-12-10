import { useMemo, useState } from "react";
import { FoodDialog } from "./FoodDialog";
import { getCountryNameEn, getCountryNameZh } from "../data/world/countries";
import type { PrivateRecipe, ScienceArticle, SpiceEntry, WorldDish } from "../foodTypes";
import { getSpiceDisplayName, rankSpices } from "../utils/spiceSearch";

export function FoodSearch({
  recipes,
  spices,
  articles,
  cultureArticles,
  worldDishes,
  worldLoading,
  worldError,
  onNavigate,
  onClose,
}: {
  recipes: PrivateRecipe[];
  spices: SpiceEntry[];
  articles: ScienceArticle[];
  cultureArticles: ScienceArticle[];
  worldDishes: WorldDish[];
  worldLoading: boolean;
  worldError: string;
  onNavigate: (path: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().normalize("NFKC").toLowerCase();

  const matchedRecipes = useMemo(() => {
    if (!needle) return recipes.slice(0, 6);
    return recipes
      .filter(r =>
        [r.title, r.nameEn, r.countryCode ? getCountryNameZh(r.countryCode) : undefined, r.region, r.summary, ...r.categories, ...r.ingredients.map(i => i.name)]
          .filter(Boolean)
          .some(v => String(v).normalize("NFKC").toLowerCase().includes(needle)),
      )
      .slice(0, 12);
  }, [recipes, needle]);

  const matchedSpices = useMemo(() => {
    if (!needle) return spices.slice(0, 6);
    return rankSpices(spices, needle).slice(0, 12);
  }, [spices, needle]);

  const articleGroups = useMemo(() => [
    { title: "烹饪科学", path: "food/science", entries: articles },
    { title: "饮食文化", path: "food/world/culture", entries: cultureArticles },
  ].map(group => ({
    ...group,
    entries: group.entries.filter(article => !needle ||
      [article.title, article.summary, ...article.categories, ...article.tags].some(value =>
        value.normalize("NFKC").toLowerCase().includes(needle))).slice(0, needle ? 12 : 6),
  })), [articles, cultureArticles, needle]);

  const matchedWorld = useMemo(() => {
    if (!needle) return [];
    const scored: Array<{ dish: WorldDish; score: number }> = [];
    for (const d of worldDishes) {
      const nameZh = (d.nameZh || "").normalize("NFKC").toLowerCase();
      const nameEn = d.name.normalize("NFKC").toLowerCase();
      const enTitle = (d.enTitle || "").normalize("NFKC").toLowerCase();
      const zhTitle = (d.zhTitle || "").normalize("NFKC").toLowerCase();

      let score = 0;
      if (nameZh === needle || nameEn === needle || enTitle === needle || zhTitle === needle) {
        score = 100;
      } else if (
        nameZh.startsWith(needle) ||
        nameEn.startsWith(needle) ||
        enTitle.startsWith(needle) ||
        zhTitle.startsWith(needle)
      ) {
        score = 80;
      } else if (
        nameZh.includes(needle) ||
        nameEn.includes(needle) ||
        enTitle.includes(needle) ||
        zhTitle.includes(needle)
      ) {
        score = 60;
      } else {
        const countryZh = d.countryCode ? getCountryNameZh(d.countryCode) : "";
        const countryEn = d.countryCode ? getCountryNameEn(d.countryCode) : "";
        const metaHit = [d.cuisine, d.cuisineZh, d.category, d.categoryZh, countryZh, countryEn]
          .filter(Boolean)
          .some(v => String(v).normalize("NFKC").toLowerCase().includes(needle));
        if (metaHit) {
          score = 30;
        } else {
          const ingHit = [...(d.ingredientsZh ?? []), ...(d.ingredients ?? [])]
            .some(v => v.normalize("NFKC").toLowerCase().includes(needle));
          if (ingHit) score = 10;
        }
      }
      if (score > 0) scored.push({ dish: d, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 14).map(s => s.dish);
  }, [worldDishes, needle]);

  const totalMatches =
    matchedRecipes.length + matchedSpices.length + matchedWorld.length + articleGroups.reduce((sum, group) => sum + group.entries.length, 0);
  const hasAnyContent = recipes.length > 0 || spices.length > 0 || articles.length > 0 || cultureArticles.length > 0 || worldDishes.length > 0;

  return (
    <FoodDialog titleId="al-search-title" onClose={onClose}>
      <div className="al-dialog al-dialog--search">
        <div className="al-dialog-head">
          <h2 id="al-search-title">搜索 A Larder of Sorts</h2>
          <button className="al-close-x" type="button" aria-label="关闭搜索" onClick={onClose}>
            ✕
          </button>
        </div>

        <input
          data-initial-focus
          className="al-search-input"
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="搜索菜名、食材、国家或地区、香料、烹饪科学…"
          aria-label="搜索全站美食内容"
        />

        {worldLoading && <p role="status" className="al-muted-note">正在读取世界风味索引…</p>}
        {worldError && <p role="status" className="al-muted-note">{worldError}</p>}
        {!hasAnyContent && !worldLoading && !worldError && (
          <div className="al-empty-box">目前还没有收录可搜索的条目。</div>
        )}

        {hasAnyContent && needle && totalMatches === 0 && !worldLoading && (
          <div className="al-empty-box">未找到与「{query.trim()}」匹配的条目。</div>
        )}

        {!needle && hasAnyContent && (
          <p className="al-search-hint">
            输入关键词可同时检索私房菜谱、世界风味数据库（{worldDishes.length} 道菜肴）、香料图鉴与烹饪科学。
          </p>
        )}

        <div className="al-search-groups">
          {matchedRecipes.length > 0 && (
            <section className="al-search-section">
              <h3>私房菜谱</h3>
              <div className="al-search-list">
                {matchedRecipes.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="al-search-item"
                    onClick={() => {
                      onClose();
                      onNavigate(`food/recipes/${encodeURIComponent(item.id)}`);
                    }}
                  >
                    <div className="al-search-item-text">
                      <strong>{item.title}</strong>
                      <span>
                        {[item.region, ...item.categories, item.minutes ? `${item.minutes} 分钟` : undefined]
                          .filter(Boolean)
                          .join(" · ") || "私房菜谱"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchedWorld.length > 0 && (
            <section className="al-search-section">
              <h3>世界风味传统菜肴</h3>
              <div className="al-search-list">
                {matchedWorld.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="al-search-item"
                    onClick={() => {
                      onClose();
                      onNavigate(`food/world/dish/${encodeURIComponent(item.id)}`);
                    }}
                  >
                    <div className="al-search-item-text">
                      <strong>{item.nameZh || item.name}</strong>
                      <span>
                        {[
                          item.nameZh && item.nameZh !== item.name ? item.name : undefined,
                          item.countryCode ? getCountryNameZh(item.countryCode) : (item.cuisineZh || item.cuisine),
                          item.cuisineZh && item.countryCode && item.cuisineZh !== getCountryNameZh(item.countryCode)
                            ? item.cuisineZh
                            : undefined,
                          item.categoryZh,
                          item.durationMinutes ? `约 ${item.durationMinutes} 分钟` : undefined,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchedSpices.length > 0 && (
            <section className="al-search-section">
              <h3>香料图鉴</h3>
              <div className="al-search-list">
                {matchedSpices.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="al-search-item"
                    onClick={() => {
                      onClose();
                      onNavigate(`food/spices/${encodeURIComponent(item.id)}`);
                    }}
                  >
                    <div className="al-search-item-text">
                      <strong>{getSpiceDisplayName(item)}</strong>
                      <span>
                        {[
                          item.category,
                          item.nameEn,
                          item.displayMeta?.aliases?.slice(0, 2).join(" / "),
                        ].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {articleGroups.filter(group => group.entries.length > 0).map(group => (
            <section className="al-search-section" key={group.path}>
              <h3>{group.title}</h3>
              <div className="al-search-list">
                {group.entries.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="al-search-item"
                    onClick={() => {
                      onClose();
                      onNavigate(`${group.path}/${encodeURIComponent(item.id)}`);
                    }}
                  >
                    <div className="al-search-item-text">
                      <strong>{item.title}</strong>
                      <span>{[...item.categories, ...item.tags].filter(Boolean).join(" · ") || group.title}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </FoodDialog>
  );
}
