import { FoodImage } from "./components/FoodImage";
import { useMemo, useState } from "react";
import { RecipeCover } from "./components/RecipeCover";
import { getCountryNameZh } from "./data/world/countries";
import { RecipeCard } from "./components/RecipeCard";
import { WorldMapSvg } from "./components/WorldMapSvg";
import type {
  MapCountryPolygon,
  PrivateRecipe,
  ScienceArticle,
  SpiceEntry,
  WorldDish,
} from "./foodTypes";

const WORLD_SPOTLIGHT = {
  path: "food/world/dish/forkue%3Aspicy-arrabiata-penne",
  title: "番茄辣味斜管面",
  name: "Penne all’Arrabbiata",
  summary: "蒜片和辣椒碎在橄榄油里炒香，再用番茄熬成一锅香辣酱汁，裹住有棱纹的斜管面。",
  photo: "/food/images/spotlight/penne-arrabbiata.webp",
};

export function FoodHome({
  recipes,
  spices,
  articles,
  worldDishes,
  mapPolygons,
  mapError,
  isSaved,
  onToggleRecipeSave,
  onNavigate,
  onStartCook,
}: {
  recipes: PrivateRecipe[];
  spices: SpiceEntry[];
  articles: ScienceArticle[];
  worldDishes: WorldDish[];
  mapPolygons: MapCountryPolygon[];
  mapError: boolean;
  isSaved: (kind: "recipe", source: "owner", id: string) => boolean;
  onToggleRecipeSave: (recipe: PrivateRecipe) => void;
  onNavigate: (path: string) => void;
  onStartCook: (recipeId: string, stepIdx: number) => void;
}) {
  const [heroIdx, setHeroIdx] = useState(0);
  const [activeCat, setActiveCat] = useState("全部");
  const [failedPhoto, setFailedPhoto] = useState<string>();

  const spotlight = useMemo(() => {
    const flagged = recipes.filter(r => r.featured);
    return (flagged.length ? flagged : recipes).slice(0, 4);
  }, [recipes]);

  const hero = spotlight.length ? spotlight[heroIdx % spotlight.length] : undefined;
  const title = hero ? hero.title : WORLD_SPOTLIGHT.title;
  const originalName = hero ? hero.nameEn : WORLD_SPOTLIGHT.name;
  const summary = hero ? hero.summary : WORLD_SPOTLIGHT.summary;
  const heroPath = hero ? `food/recipes/${encodeURIComponent(hero.id)}` : WORLD_SPOTLIGHT.path;
  const photo = hero ? hero.photo : WORLD_SPOTLIGHT.photo;

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const r of recipes) {
      for (const c of r.categories) unique.add(c);
    }
    return ["全部", ...unique];
  }, [recipes]);

  const filteredRecipes = useMemo(() => {
    const list =
      activeCat === "全部"
        ? recipes
        : recipes.filter(r => r.categories.includes(activeCat));
    return list.slice(0, 6);
  }, [recipes, activeCat]);

  const dishCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of worldDishes) {
      if (d.countryCode) counts.set(d.countryCode, (counts.get(d.countryCode) ?? 0) + 1);
    }
    return counts;
  }, [worldDishes]);

  return (
    <div className="al-home">
      <section className="al-hero-card">
        <div className="al-hero-content">
          <div>
            <div className="al-pill-row">
              {hero ? (
                <>
                  {(hero.region || hero.countryCode) && <span className="al-tag-terra">{hero.region || getCountryNameZh(hero.countryCode!)}</span>}
                  {hero.version && <span className="al-tag-neutral">{hero.version}</span>}
                  {(hero.minutes || hero.heat) && (
                    <span className="al-tag-neutral">
                      {[hero.minutes ? `${hero.minutes} 分钟` : undefined, hero.heat].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="al-tag-terra">世界风味</span>
                  <span className="al-tag-neutral">意大利</span>
                </>
              )}
            </div>
            <h1 className="al-hero-title">{title}</h1>
            {originalName && <p className="al-hero-en">{originalName}</p>}
            {summary && <p className="al-hero-flavor">{summary}</p>}
          </div>

          <div>
            <div className="al-hero-cta-row">
              <a className="al-btn-primary" href={`#/${heroPath}`}>
                {hero ? "查看完整做法" : "查看菜肴"} →
              </a>
              {hero?.steps.length ? (
                <button className="al-btn-secondary" type="button" onClick={() => onStartCook(hero.id, 0)}>
                  跟做模式
                </button>
              ) : !hero && (
                <a className="al-btn-secondary" href="#/food/world">浏览世界风味</a>
              )}
            </div>
            {spotlight.length > 1 && (
              <div className="al-hero-switcher" role="group" aria-label="精选菜谱切换">
                {spotlight.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`al-switch-dot ${idx === heroIdx % spotlight.length ? "active" : ""}`}
                    aria-pressed={idx === heroIdx % spotlight.length}
                    onClick={() => setHeroIdx(idx)}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <figure className={`al-hero-visual ${hero && photo ? "al-hero-visual--recipe-photo" : ""}`}>
          <a className="al-hero-image-link" href={`#/${heroPath}`} aria-label={`查看${title}`}>
            {photo && failedPhoto !== photo ? (
              <img src={photo} alt={title} fetchPriority="high" onError={() => setFailedPhoto(photo)} />
            ) : hero ? (
              <RecipeCover recipe={hero} />
            ) : (
              <div className="al-hero-placeholder"><strong>{title}</strong></div>
            )}
          </a>
          {hero && photo && failedPhoto !== photo && hero.photoAttribution && (
            <figcaption className="al-hero-photo-credit">
              {[
                hero.photoAttribution.caption || "菜品参考图",
                hero.photoAttribution.author,
                hero.photoAttribution.license,
              ].filter(Boolean).join(" · ")}
            </figcaption>
          )}
        </figure>
      </section>

      {recipes.length !== 1 && (
        <section className="al-section-block">
          <div className="al-section-bar">
            <h2 className="al-section-title">私房菜谱</h2>
            <div className="al-chip-group">
              {categories.length > 1 && categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`al-chip ${activeCat === cat ? "active" : ""}`}
                  onClick={() => setActiveCat(cat)}
                >
                  {cat}
                </button>
              ))}
              <a className="al-link-arrow" href="#/food/recipes">全部菜谱 ↗</a>
            </div>
          </div>

          {filteredRecipes.length > 0 ? (
            <div className="al-recipe-grid">
              {filteredRecipes.map(recipe => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  saved={isSaved("recipe", "owner", recipe.id)}
                  onToggleSave={() => onToggleRecipeSave(recipe)}
                  onOpen={() => onNavigate(`food/recipes/${encodeURIComponent(recipe.id)}`)}
                />
              ))}
            </div>
          ) : (
            <p className="al-muted-note">{recipes.length ? "当前分类暂无菜谱。" : "尚未收录私房菜谱。"}</p>
          )}
        </section>
      )}

      <section className="al-section-block">
        <div className="al-section-bar">
          <h2 className="al-section-title">{spices.length ? "世界风味与香料图鉴" : "世界风味"}</h2>
          <button className="al-link-arrow" type="button" onClick={() => onNavigate("food/world")}>
            展开世界风味地图 ↗
          </button>
        </div>

        <div className="al-home-world-grid">
          <div
            className="al-atlas-banner"
            role="link"
            tabIndex={0}
            onClick={() => onNavigate("food/world")}
            onKeyDown={e => e.key === "Enter" && onNavigate("food/world")}
          >
            <div>
              <span className="al-tag-terra">全球美食图谱</span>
              <h3>世界风味地图</h3>
              <p>
                {worldDishes.length > 0
                  ? `已索引 ${dishCounts.size} 个国家与地区，共收录 ${worldDishes.length} 道世界各地传统与日常菜肴。`
                  : "按国家与地区浏览世界各地的传统菜肴索引与公开文献资料。"}
              </p>
            </div>
            <WorldMapSvg polygons={mapPolygons} unavailable={mapError} dishCounts={dishCounts} interactive={false} />
          </div>

          {spices.length > 0 && (
            <div className="al-home-spice-box">
              <div className="al-pantry-mini-grid">
                {spices.slice(0, 4).map(spice => (
                  <article
                    key={spice.id}
                    className="al-pantry-tile"
                    role="link"
                    tabIndex={0}
                    onClick={() => onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
                    onKeyDown={e => e.key === "Enter" && onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
                  >
                    {spice.image ? (
                      <FoodImage src={spice.image} alt={spice.name} />
                    ) : (
                      <div className="al-pantry-tile-fallback" aria-hidden="true">
                        <span>{spice.nameEn || spice.category}</span>
                      </div>
                    )}
                    <div className="al-pantry-tile-label">
                      <h4>{spice.name}</h4>
                      <span>{spice.category}</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {articles.length > 0 && (
        <section className="al-section-block">
          <div className="al-section-bar">
            <h2 className="al-section-title">烹饪科学</h2>
            <button className="al-link-arrow" type="button" onClick={() => onNavigate("food/science")}>
              全部文章 ↗
            </button>
          </div>

          <div className="al-science-grid">
            {articles.slice(0, 3).map(article => (
              <article
                key={article.id}
                className="al-science-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(`food/science/${encodeURIComponent(article.id)}`)}
                onKeyDown={e => e.key === "Enter" && onNavigate(`food/science/${encodeURIComponent(article.id)}`)}
              >
                {article.coverImage && (
                  <div className="al-science-photo">
                    <FoodImage src={article.coverImage} alt={article.title} />
                  </div>
                )}
                <div className="al-science-body">
                  {article.categories[0] && <span className="al-tag-terra">{article.categories[0]}</span>}
                  <h3>{article.title}</h3>
                  {article.summary && <p>{article.summary}</p>}
                  <span className="al-link-arrow">阅读全文 →</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
