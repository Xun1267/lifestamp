import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CookingMode } from "./components/CookingMode";
import { FoodNavigation } from "./components/FoodNavigation";
import { FoodSearch } from "./components/FoodSearch";
import { Wordmark } from "./components/Wordmark";
import { CookingSciencePage } from "./CookingSciencePage";
import { SCIENCE_ARTICLES } from "./data/articles";
import { PRIVATE_RECIPES } from "./data/recipes";
import { SPICE_ENTRIES } from "./data/spices";
import { WORLD_CULTURE_ARTICLES } from "./data/culture";
import { getCountryNameZh } from "./data/world/countries";
import { loadWorldCorpus, loadWorldMapPolygons, type WorldCorpus } from "./foodCatalogApi";
import { FoodFavourites } from "./FoodFavourites";
import { FoodHome } from "./FoodHome";
import { loadFoodFavourites, makeFavouriteKey, saveFoodFavourites } from "./foodStorage";
import { getSpiceDisplayName } from "./utils/spiceSearch";
import type {
  FoodFavouriteEntry,
  FoodFavouriteKind,
  FoodSubRoute,
  MapCountryPolygon,
  PrivateRecipe,
  ScienceArticle as ScienceArticleType,
  SpiceEntry,
  WorldDish,
  WorldDishSource,
} from "./foodTypes";
import { RecipeDetail } from "./RecipeDetail";
import { RecipesPage } from "./RecipesPage";
import { ScienceArticle } from "./ScienceArticle";
import { SpiceAtlasPage } from "./SpiceAtlasPage";
import { SpiceDetail } from "./SpiceDetail";
import { WorldAttributionsPage } from "./WorldAttributionsPage";
import { WorldDishDetail } from "./WorldDishDetail";
import { WorldFoodPage } from "./WorldFoodPage";
import "./food.css";

export default function FoodPage({
  active,
  sub,
  searchOpen,
  onOpenSearch,
  onCloseSearch,
  onNavigate,
  onDetailTitleChange,
  recipes = PRIVATE_RECIPES,
  spices = SPICE_ENTRIES,
  articles = SCIENCE_ARTICLES,
  cultureArticles = WORLD_CULTURE_ARTICLES,
}: {
  active: boolean;
  sub: FoodSubRoute;
  searchOpen: boolean;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  onNavigate: (path: string) => void;
  onDetailTitleChange?: (detail?: { path: string; title: string }) => void;
  recipes?: PrivateRecipe[];
  spices?: SpiceEntry[];
  articles?: ScienceArticleType[];
  cultureArticles?: ScienceArticleType[];
}) {
  const [favourites, setFavourites] = useState<FoodFavouriteEntry[]>(loadFoodFavourites);
  const [corpus, setCorpus] = useState<WorldCorpus>();
  const [mapPolygons, setMapPolygons] = useState<MapCountryPolygon[]>([]);
  const [worldError, setWorldError] = useState("");
  const [mapError, setMapError] = useState(false);
  const [worldAttempt, setWorldAttempt] = useState(0);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [cookState, setCookState] = useState<{ recipeId: string; step: number; route: FoodSubRoute }>();
  const [toast, setToast] = useState<{ text: string; isError?: boolean }>();
  const toastTimerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(undefined), 2600);
  }, []);

  useEffect(() => {
    if (!active) {
      setToast(undefined);
      setCookState(undefined);
    }
    return () => window.clearTimeout(toastTimerRef.current);
  }, [active]);

  const needsCorpus = active && (searchOpen || sub.view === "home" || sub.view === "world"
    || sub.view === "worldDish" || sub.view === "favourites" || sub.view === "attributions");
  const needsMap = active && (sub.view === "home" || sub.view === "world");

  useEffect(() => {
    if (!needsCorpus || corpus) return;
    let current = true;
    setWorldError("");
    loadWorldCorpus()
      .then(data => { if (current) setCorpus(data); })
      .catch(() => { if (current) setWorldError("世界风味索引暂时无法加载。"); });
    return () => { current = false; };
  }, [needsCorpus, corpus, worldAttempt]);

  useEffect(() => {
    if (!needsMap || mapPolygons.length) return;
    let current = true;
    setMapError(false);
    loadWorldMapPolygons()
      .then(polygons => { if (current) setMapPolygons(polygons); })
      .catch(() => { if (current) setMapError(true); });
    return () => { current = false; };
  }, [needsMap, mapPolygons.length, mapAttempt]);

  const retryCorpus = () => setWorldAttempt(attempt => attempt + 1);
  const closeCook = useCallback(() => setCookState(undefined), []);

  useEffect(() => {
    setCookState(undefined);
  }, [sub]);

  const favKeys = useMemo(() => new Set(favourites.map(f => f.key)), [favourites]);

  const isSaved = useCallback(
    (kind: FoodFavouriteKind, source: "owner" | WorldDishSource, id: string) =>
      favKeys.has(makeFavouriteKey(kind, source, id)),
    [favKeys],
  );

  const toggleFavourite = useCallback(
    (item: Omit<FoodFavouriteEntry, "key" | "savedAt">) => {
      const key = makeFavouriteKey(item.kind, item.source, item.id);
      const exists = favourites.some(f => f.key === key);
      const next = exists
        ? favourites.filter(f => f.key !== key)
        : [
            {
              ...item,
              key,
              savedAt: new Date().toISOString(),
            },
            ...favourites,
          ];
      const result = saveFoodFavourites(next);
      if (!result.ok) {
        showToast(result.message, true);
        return;
      }
      setFavourites(next);
      showToast(exists ? "已移出收藏夹" : "已收入收藏夹");
    },
    [favourites, showToast],
  );

  const toggleRecipeSave = useCallback(
    (recipe: PrivateRecipe) => {
      toggleFavourite({
        kind: "recipe",
        source: "owner",
        id: recipe.id,
        title: recipe.title,
        subtitle: [recipe.region, ...recipe.categories].filter(Boolean).join(" · ") || "私房菜谱",
        image: recipe.photo,
        countryCode: recipe.countryCode,
      });
    },
    [toggleFavourite],
  );

  const toggleWorldSave = useCallback(
    (dish: WorldDish) => {
      toggleFavourite({
        kind: "world",
        source: dish.source,
        id: dish.id,
        title: dish.nameZh || dish.name,
        subtitle: [
          dish.countryCode ? getCountryNameZh(dish.countryCode) : (dish.cuisineZh || dish.cuisine),
          dish.cuisineZh && dish.countryCode && dish.cuisineZh !== getCountryNameZh(dish.countryCode)
            ? dish.cuisineZh
            : "世界风味",
        ]
          .filter(Boolean)
          .join(" · "),
        image: dish.image,
        countryCode: dish.countryCode,
      });
    },
    [toggleFavourite],
  );

  const toggleSpiceSave = useCallback(
    (spice: SpiceEntry) => {
      toggleFavourite({
        kind: "spice",
        source: "owner",
        id: spice.id,
        title: getSpiceDisplayName(spice),
        subtitle: [spice.category, spice.nameEn].filter(Boolean).join(" · "),
        image: spice.image,
      });
    },
    [toggleFavourite],
  );

  const toggleArticleSave = useCallback(
    (article: ScienceArticleType) => {
      toggleFavourite({
        kind: "article",
        source: "owner",
        id: article.id,
        title: article.title,
        subtitle: article.categories.join(" · ") || "烹饪科学",
        image: article.coverImage,
      });
    },
    [toggleFavourite],
  );

  const removeFavourite = useCallback(
    (entry: FoodFavouriteEntry) => {
      const next = favourites.filter(f => f.key !== entry.key);
      const result = saveFoodFavourites(next);
      if (!result.ok) {
        showToast(result.message, true);
        return;
      }
      setFavourites(next);
      showToast("已移出收藏夹");
    },
    [favourites, showToast],
  );

  const activeCookRecipe = cookState ? recipes.find(r => r.id === cookState.recipeId) : undefined;
  const activeRecipe = sub.view === "recipe" ? recipes.find(r => r.id === sub.id) : undefined;
  const activeSpice = sub.view === "spice" ? spices.find(s => s.id === sub.id) : undefined;
  const activeArticle = sub.view === "article" ? articles.find(a => a.id === sub.id) : undefined;
  const activeCultureArticle = sub.view === "cultureArticle" ? cultureArticles.find(a => a.id === sub.id) : undefined;
  const activeWorldDish = sub.view === "worldDish" ? corpus?.byId.get(sub.id) : undefined;

  let detailPath: string | undefined;
  let detailTitle: string | undefined;
  if (sub.view === "recipe") {
    detailPath = `food/recipes/${encodeURIComponent(sub.id)}`;
    detailTitle = activeRecipe?.title;
  } else if (sub.view === "worldDish") {
    detailPath = `food/world/dish/${encodeURIComponent(sub.id)}`;
    detailTitle = activeWorldDish ? (activeWorldDish.nameZh || activeWorldDish.name) : undefined;
  } else if (sub.view === "spice") {
    detailPath = `food/spices/${encodeURIComponent(sub.id)}`;
    detailTitle = activeSpice ? getSpiceDisplayName(activeSpice) : undefined;
  } else if (sub.view === "article") {
    detailPath = `food/science/${encodeURIComponent(sub.id)}`;
    detailTitle = activeArticle?.title;
  } else if (sub.view === "cultureArticle") {
    detailPath = `food/world/culture/${encodeURIComponent(sub.id)}`;
    detailTitle = activeCultureArticle?.title;
  }

  useEffect(() => {
    if (!active) return;
    onDetailTitleChange?.(detailPath && detailTitle ? { path: detailPath, title: detailTitle } : undefined);
  }, [active, detailPath, detailTitle, onDetailTitleChange]);
  const emptyByCountry = useMemo(() => new Map<string, WorldDish[]>(), []);
  const emptyById = useMemo(() => new Map<string, WorldDish>(), []);

  return (
    <div className="larder-root">
      <FoodNavigation
        active={active}
        sub={sub}
        favouritesCount={favourites.length}
        onNavigate={onNavigate}
        onOpenSearch={onOpenSearch}
      />

      <div className="al-container">
        {sub.view === "home" && (
          <FoodHome
            recipes={recipes}
            spices={spices}
            articles={articles}
            worldDishes={corpus?.dishes ?? []}
            mapPolygons={mapPolygons}
            mapError={mapError}
            isSaved={(kind, source, id) => isSaved(kind, source, id)}
            onToggleRecipeSave={toggleRecipeSave}
            onNavigate={onNavigate}
            onStartCook={(recipeId, step) => setCookState({ recipeId, step, route: sub })}
          />
        )}

        {sub.view === "recipes" && (
          <RecipesPage
            recipes={recipes}
            isSaved={(kind, source, id) => isSaved(kind, source, id)}
            onToggleRecipeSave={toggleRecipeSave}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "recipe" && (
          <RecipeDetail
            key={sub.id}
            recipe={activeRecipe}
            spices={spices}
            articles={articles}
            cultureArticles={cultureArticles}
            saved={activeRecipe ? isSaved("recipe", "owner", activeRecipe.id) : false}
            onToggleSave={toggleRecipeSave}
            onNavigate={onNavigate}
            onStartCook={(recipeId, step) => setCookState({ recipeId, step, route: sub })}
          />
        )}

        {sub.view === "world" && (
          <WorldFoodPage
            selectedCountryCode={sub.countryCode}
            dishes={corpus?.dishes ?? []}
            byCountry={corpus?.byCountry ?? emptyByCountry}
            mapPolygons={mapPolygons}
            mapError={mapError}
            loading={!corpus && !worldError}
            error={worldError}
            onRetry={retryCorpus}
            onRetryMap={() => setMapAttempt(attempt => attempt + 1)}
            isSaved={dish => isSaved("world", dish.source, dish.id)}
            onToggleWorldSave={toggleWorldSave}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "worldDish" && (
          <WorldDishDetail
            key={sub.id}
            active={active}
            dishId={sub.id}
            baseDish={corpus?.byId.get(sub.id)}
            spices={spices}
            recipes={recipes}
            cultureArticles={cultureArticles}
            loadingCorpus={!corpus && !worldError}
            corpusError={worldError}
            onRetry={retryCorpus}
            saved={(() => {
              const found = corpus?.byId.get(sub.id);
              return found ? isSaved("world", found.source, found.id) : false;
            })()}
            onToggleSave={toggleWorldSave}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "culture" && (
          <CookingSciencePage key="culture" section="culture" articles={cultureArticles} onNavigate={onNavigate} />
        )}

        {sub.view === "cultureArticle" && (
          <ScienceArticle
            key={`culture:${sub.id}`}
            section="culture"
            article={cultureArticles.find(article => article.id === sub.id)}
            recipes={recipes}
            spices={spices}
            saved={false}
            isRecipeSaved={r => isSaved("recipe", "owner", r.id)}
            onToggleRecipeSave={toggleRecipeSave}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "spices" && <SpiceAtlasPage spices={spices} onNavigate={onNavigate} />}

        {sub.view === "spice" && (
          <SpiceDetail
            key={sub.id}
            active={active}
            spice={activeSpice}
            spices={spices}
            recipes={recipes}
            saved={activeSpice ? isSaved("spice", "owner", activeSpice.id) : false}
            isRecipeSaved={r => isSaved("recipe", "owner", r.id)}
            onToggleSpiceSave={toggleSpiceSave}
            onToggleRecipeSave={toggleRecipeSave}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "science" && <CookingSciencePage articles={articles} onNavigate={onNavigate} />}

        {sub.view === "article" && (
          <ScienceArticle
            key={sub.id}
            article={activeArticle}
            recipes={recipes}
            spices={spices}
            saved={activeArticle ? isSaved("article", "owner", activeArticle.id) : false}
            isRecipeSaved={r => isSaved("recipe", "owner", r.id)}
            onToggleArticleSave={toggleArticleSave}
            onToggleRecipeSave={toggleRecipeSave}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "favourites" && (
          <FoodFavourites
            favourites={favourites}
            recipes={recipes}
            spices={spices}
            articles={articles}
            worldById={corpus?.byId ?? emptyById}
            worldLoaded={Boolean(corpus)}
            onRemove={removeFavourite}
            onNavigate={onNavigate}
          />
        )}

        {sub.view === "attributions" && (
          <WorldAttributionsPage
            active={active}
            focusedDishId={sub.dishId}
            dishes={corpus?.dishes ?? []}
            byId={corpus?.byId ?? emptyById}
            spices={spices}
            loadingCorpus={!corpus && !worldError}
            corpusError={worldError}
            onRetryCorpus={retryCorpus}
            onNavigate={onNavigate}
          />
        )}
      </div>

      <footer className="al-footer">
        <div className="al-footer-brand">
          <Wordmark compact />
          <span>私房菜谱 · 世界风味 · 香料图鉴 · 烹饪科学</span>
        </div>
        <div className="al-footer-links">
          <button type="button" onClick={() => onNavigate("food/recipes")}>私房菜谱</button>
          <button type="button" onClick={() => onNavigate("food/world")}>世界风味</button>
          <button type="button" onClick={() => onNavigate("food/spices")}>香料图鉴</button>
          <button type="button" onClick={() => onNavigate("food/science")}>烹饪科学</button>
          <button type="button" onClick={() => onNavigate("food/attributions")}>资料与授权</button>
        </div>
      </footer>

      {active && searchOpen && (
        <FoodSearch
          recipes={recipes}
          spices={spices}
          articles={articles}
          cultureArticles={cultureArticles}
          worldDishes={corpus?.dishes ?? []}
          worldLoading={!corpus && !worldError}
          worldError={worldError}
          onNavigate={onNavigate}
          onClose={onCloseSearch}
        />
      )}

      {active && !searchOpen && cookState?.route === sub && activeCookRecipe && (
        <CookingMode
          recipe={activeCookRecipe}
          initialStep={cookState.step}
          onClose={closeCook}
          onFinish={showToast}
        />
      )}

      {toast && (
        <div className={`al-toast ${toast.isError ? "error" : ""}`} role={toast.isError ? "alert" : "status"}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
