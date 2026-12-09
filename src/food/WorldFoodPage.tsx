import { useMemo, useState } from "react";
import { WorldMapSvg } from "./components/WorldMapSvg";
import { buildCountryList, getCountryNameEn, getCountryNameZh } from "./data/world/countries";
import type { MapCountryPolygon, WorldDish } from "./foodTypes";

const DIFFICULTY_LABEL: Record<"easy" | "medium" | "hard", string> = {
  easy: "简单",
  medium: "适中",
  hard: "较复杂",
};

export function WorldDishCard({
  dish,
  saved,
  onToggleSave,
  onOpen,
}: {
  dish: WorldDish;
  saved: boolean;
  onToggleSave: () => void;
  onOpen: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(dish.image) && !imgFailed;
  const countryZh = dish.countryCode ? getCountryNameZh(dish.countryCode) : undefined;
  const cuisineLabel = dish.cuisineZh || dish.cuisine;
  const placeParts = [countryZh, cuisineLabel && cuisineLabel !== countryZh ? cuisineLabel : undefined].filter(Boolean);
  const placeText = placeParts.join(" · ");
  const displayIngredients = (dish.ingredientsZh?.length ? dish.ingredientsZh : dish.ingredients) ?? [];
  const totalTimeText =
    typeof dish.durationMinutes === "number" && dish.durationMinutes > 0
      ? dish.source === "copper"
        ? `约 ${dish.durationMinutes} 分钟`
        : dish.cookMinutes
          ? `共 ${dish.durationMinutes} 分钟（烹制 ${dish.cookMinutes} 分钟）`
          : `约 ${dish.durationMinutes} 分钟`
      : undefined;

  return (
    <article className="al-world-dish-card" data-source={dish.source}>
      <div
        className={`al-world-dish-media ${showImage ? "" : "al-world-dish-media--typographic"}`}
        role="link"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={e => e.key === "Enter" && onOpen()}
        aria-label={dish.nameZh || dish.name}
      >
        {showImage ? (
          <img
            src={dish.image}
            alt={dish.nameZh || dish.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="al-world-dish-plate" aria-hidden="true">
            {placeText && <span className="al-world-dish-plate-src">{placeText}</span>}
            <strong className="al-world-dish-plate-title">{dish.nameZh || dish.name}</strong>
            {dish.nameZh && dish.nameZh !== dish.name && (
              <span className="al-world-dish-plate-en">{dish.name}</span>
            )}
          </div>
        )}
      </div>

      <div
        className="al-card-body"
        role="link"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={e => e.key === "Enter" && onOpen()}
      >
        <h3 className="al-card-title">{dish.nameZh || dish.name}</h3>
        {dish.nameZh && dish.nameZh !== dish.name && (
          <p className="al-card-en" lang="en">{dish.name}</p>
        )}
        {placeText && <p className="al-world-dish-place">{placeText}</p>}
        {(dish.categoryZh || dish.difficulty || totalTimeText) && (
          <p className="al-world-dish-meta">
            {[
              dish.categoryZh,
              dish.difficulty ? `难度：${DIFFICULTY_LABEL[dish.difficulty]}` : undefined,
              totalTimeText,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {displayIngredients.length > 0 && (
          <p className="al-card-summary">
            主要食材：{displayIngredients.slice(0, 5).join("、")}
            {displayIngredients.length > 5 ? ` 等 ${displayIngredients.length} 项` : ""}
          </p>
        )}
      </div>

      <div className="al-world-card-actions">
        <button
          type="button"
          className={`al-world-fav-btn ${saved ? "saved" : ""}`}
          aria-label={saved ? `取消收藏 ${dish.nameZh || dish.name}` : `收藏 ${dish.nameZh || dish.name}`}
          aria-pressed={saved}
          onClick={event => {
            event.stopPropagation();
            onToggleSave();
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.8 8.5c0 4.7-8.8 10-8.8 10s-8.8-5.3-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z" />
          </svg>
          <span>{saved ? "已收藏" : "收藏"}</span>
        </button>
      </div>
    </article>
  );
}

export function WorldFoodPage({
  selectedCountryCode,
  dishes,
  byCountry,
  mapPolygons,
  mapError,
  onRetryMap,
  loading,
  error,
  onRetry,
  isSaved,
  onToggleWorldSave,
  onNavigate,
}: {
  selectedCountryCode?: string;
  dishes: WorldDish[];
  byCountry: Map<string, WorldDish[]>;
  mapPolygons: MapCountryPolygon[];
  mapError: boolean;
  onRetryMap: () => void;
  loading: boolean;
  error: string;
  onRetry: () => void;
  isSaved: (dish: WorldDish) => boolean;
  onToggleWorldSave: (dish: WorldDish) => void;
  onNavigate: (path: string) => void;
}) {
  const [countryQuery, setCountryQuery] = useState("");
  const [dishQuery, setDishQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("全部");
  const [directoryOpen, setDirectoryOpen] = useState(false);

  const activeCode = (selectedCountryCode || "CN").toUpperCase();

  const mapCodes = useMemo(() => new Set(mapPolygons.map(p => p.code)), [mapPolygons]);
  const allCountries = useMemo(
    () => buildCountryList(byCountry.keys(), mapCodes),
    [byCountry, mapCodes],
  );

  const dishCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const [code, list] of byCountry) map.set(code, list.length);
    return map;
  }, [byCountry]);

  const needle = countryQuery.trim().normalize("NFKC").toLowerCase();
  const filteredCountries = useMemo(() => {
    if (!needle) return allCountries;
    return allCountries.filter(
      c =>
        c.nameZh.toLowerCase().includes(needle) ||
        c.nameEn.toLowerCase().includes(needle) ||
        c.code.toLowerCase() === needle,
    );
  }, [allCountries, needle]);

  const rawCountryDishes = useMemo(
    () => byCountry.get(activeCode) ?? [],
    [byCountry, activeCode],
  );

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const d of rawCountryDishes) {
      if (d.categoryZh) cats.add(d.categoryZh);
    }
    return cats.size > 1 ? ["全部", ...cats] : [];
  }, [rawCountryDishes]);

  const activeCategory = availableCategories.includes(categoryFilter) ? categoryFilter : "全部";
  const dishNeedle = dishQuery.trim().normalize("NFKC").toLowerCase();

  const countryDishes = useMemo(() => {
    return rawCountryDishes.filter(d => {
      if (activeCategory !== "全部" && d.categoryZh !== activeCategory) return false;
      if (!dishNeedle) return true;
      return [
        d.nameZh,
        d.name,
        d.enTitle,
        d.zhTitle,
        d.cuisineZh,
        d.cuisine,
        d.categoryZh,
        ...(d.ingredientsZh ?? []),
        ...(d.ingredients ?? []),
      ]
        .filter(Boolean)
        .some(v => String(v).normalize("NFKC").toLowerCase().includes(dishNeedle));
    });
  }, [rawCountryDishes, activeCategory, dishNeedle]);

  const withPhotoCount = useMemo(
    () => rawCountryDishes.filter(d => Boolean(d.image)).length,
    [rawCountryDishes],
  );
  const withDetailCount = useMemo(
    () => rawCountryDishes.filter(d => d.source === "forkue").length,
    [rawCountryDishes],
  );

  const activeNameZh = getCountryNameZh(activeCode);
  const activeNameEn = getCountryNameEn(activeCode);
  const hasPolygon = mapCodes.has(activeCode);

  function selectCountry(code: string) {
    setDishQuery("");
    setCategoryFilter("全部");
    onNavigate(`food/world/${encodeURIComponent(code)}`);
  }

  return (
    <div className="al-page">
      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">世界风味</h1>
          <p className="al-page-lead">
            按国家与地区浏览世界各地的传统风味与代表菜肴，支持中文与原文菜名检索。
          </p>
          <a className="al-link-arrow" href="#/food/world/culture">饮食文化 →</a>
        </div>

        <div className="al-country-search-box">
          <input
            type="search"
            className="al-inline-search"
            placeholder="搜索国家、地区或代码（如 新加坡 / SG）"
            aria-label="搜索国家或地区"
            value={countryQuery}
            onChange={e => {
              setCountryQuery(e.target.value);
              if (!directoryOpen) setDirectoryOpen(true);
            }}
          />
          <button
            type="button"
            className="al-chip"
            aria-expanded={directoryOpen}
            onClick={() => setDirectoryOpen(prev => !prev)}
          >
            {directoryOpen ? "收起名录" : `全部国家与地区（${allCountries.length}）`}
          </button>
        </div>
      </div>

      {directoryOpen && (
        <section className="al-country-directory" aria-label="国家与地区名录">
          {filteredCountries.length > 0 ? (
            <div className="al-country-list">
              {filteredCountries.map(country => {
                const count = dishCounts.get(country.code) ?? 0;
                const active = country.code === activeCode;
                return (
                  <button
                    key={country.code}
                    type="button"
                    className={`al-country-pill ${active ? "active" : ""} ${count === 0 ? "empty" : ""}`}
                    onClick={() => {
                      selectCountry(country.code);
                      setDirectoryOpen(false);
                    }}
                  >
                    <span>{country.nameZh}</span>
                    <small>{count > 0 ? `${count}` : country.code}</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="al-muted-note">没有找到匹配「{countryQuery.trim()}」的国家或地区。</p>
          )}
        </section>
      )}

      {error && (
        <div className="al-empty-box" role="alert">
          <p>世界美食数据集暂时未能加载（{error}）。</p>
          <button type="button" className="al-btn-secondary" onClick={onRetry}>
            重新加载
          </button>
        </div>
      )}

      <div className="al-world-stage">
        <div className="al-map-box">
          <WorldMapSvg
            polygons={mapPolygons}
            selectedCode={activeCode}
            dishCounts={dishCounts}
            unavailable={mapError}
            interactive
            onSelect={selectCountry}
          />
          {mapError && <button type="button" className="al-chip" onClick={onRetryMap}>重新加载地图</button>}
          {!mapError && <div className="al-map-legend">
            <span>
              <i className="al-legend-swatch data" aria-hidden="true" /> 已收录开放菜肴
            </span>
            <span>
              <i className="al-legend-swatch empty" aria-hidden="true" /> 暂未收录数据
            </span>
            <span>
              <i className="al-legend-swatch selected" aria-hidden="true" /> 当前选中
            </span>
          </div>}
        </div>

        <aside key={activeCode} className="al-country-card" aria-label="当前国家或地区信息">
          <div>
            <div className="al-pill-row">
              <span className="al-tag-terra">ISO {activeCode}</span>
              {!hasPolygon && mapPolygons.length > 0 && (
                <span className="al-tag-neutral">地图未单独标示</span>
              )}
            </div>
            <h2>{activeNameZh}</h2>
            <p className="al-country-en">{activeNameEn}</p>
          </div>

          <div className="al-country-stats">
            <div>
              <strong>{rawCountryDishes.length}</strong>
              <span>收录菜肴</span>
            </div>
            <div>
              <strong>{withPhotoCount}</strong>
              <span>附菜肴照片</span>
            </div>
            <div>
              <strong>{withDetailCount}</strong>
              <span>附详细配比</span>
            </div>
          </div>
        </aside>
      </div>

      <section className="al-section-block">
        <div className="al-section-bar">
          <h2 className="al-section-title">{activeNameZh} · 地方风味</h2>
          {rawCountryDishes.length > 0 && (
            <div className="al-world-filter-bar">
              <input
                type="search"
                className="al-inline-search"
                placeholder="筛选中文或原文菜名、食材…"
                aria-label="筛选当前国家菜肴"
                value={dishQuery}
                onChange={e => setDishQuery(e.target.value)}
              />
              {availableCategories.length > 0 && (
                <div className="al-chip-group" role="group" aria-label="按餐别筛选">
                  {availableCategories.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      className={`al-chip ${activeCategory === cat ? "active" : ""}`}
                      onClick={() => setCategoryFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {loading && dishes.length === 0 ? (
          <div className="al-empty-box">正在加载世界风味数据…</div>
        ) : error ? null : countryDishes.length > 0 ? (
          <div className="al-recipe-grid">
            {countryDishes.map(dish => (
              <WorldDishCard
                key={dish.id}
                dish={dish}
                saved={isSaved(dish)}
                onToggleSave={() => onToggleWorldSave(dish)}
                onOpen={() => onNavigate(`food/world/dish/${encodeURIComponent(dish.id)}`)}
              />
            ))}
          </div>
        ) : (
          <div className="al-empty-box">
            {rawCountryDishes.length === 0
              ? `暂未收录「${activeNameZh}」的菜肴条目。`
              : "没有找到符合当前筛选条件的菜肴。"}
          </div>
        )}
      </section>
    </div>
  );
}
