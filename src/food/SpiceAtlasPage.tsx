import { useMemo, useState } from "react";
import type { SpiceEntry } from "./foodTypes";
import { getSpiceDisplayName, rankSpices, sortSpices, type SpiceSortMode } from "./utils/spiceSearch";

const SPICE_CATEGORIES = ["全部", "植物香料", "新鲜香草", "辣椒", "复合香料", "酱料", "发酵调味品", "其他调味料"];

const SORT_OPTIONS: Array<{ value: SpiceSortMode; label: string }> = [
  { value: "popular", label: "常用程度" },
  { value: "name", label: "中文名称" },
  { value: "category", label: "类别" },
];

export function SpiceAtlasPage({
  spices,
  onNavigate,
}: {
  spices: SpiceEntry[];
  onNavigate: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("全部");
  const [sortMode, setSortMode] = useState<SpiceSortMode>("popular");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const categories = useMemo(() => {
    const present = new Set(spices.map(s => s.category).filter(Boolean));
    if (!present.size) return SPICE_CATEGORIES;
    return ["全部", ...new Set([...SPICE_CATEGORIES.slice(1), ...present])].filter(
      cat => cat === "全部" || present.has(cat),
    );
  }, [spices]);

  const filtered = useMemo(() => {
    const byCategory = selectedCat === "全部"
      ? spices
      : spices.filter(spice => spice.category === selectedCat);
    if (!query.trim()) {
      return sortSpices(byCategory, sortMode, SPICE_CATEGORIES.slice(1));
    }
    return rankSpices(byCategory, query, sortMode, SPICE_CATEGORIES.slice(1));
  }, [spices, selectedCat, query, sortMode]);

  return (
    <div className="al-page">
      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">香料图鉴</h1>
          <p className="al-page-lead">面向家庭厨房的香料、香草、复合香料与调味料实用检索手册。</p>
        </div>

        {spices.length > 0 && categories.length > 1 && (
          <div className="al-chip-group" role="group" aria-label="香料类别筛选">
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                className={`al-chip ${selectedCat === cat ? "active" : ""}`}
                onClick={() => setSelectedCat(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {spices.length > 0 && (
        <div className="al-spice-toolbar">
          <input
            className="al-inline-search"
            type="search"
            aria-label="搜索香料图鉴"
            placeholder="搜索名称、常用别名、英文名、学名或风味用途"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
          <div className="al-spice-sort" role="group" aria-label="香料排序方式">
            <span className="al-spice-sort-label">排序</span>
            <div className="al-chip-group">
              {SORT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  className={`al-chip ${sortMode === opt.value ? "active" : ""}`}
                  aria-pressed={sortMode === opt.value}
                  onClick={() => setSortMode(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {spices.length === 0 ? (
        <div className="al-empty-box">图鉴尚未收录词条。</div>
      ) : filtered.length === 0 ? (
        <div className="al-empty-box">未找到匹配的香料词条。</div>
      ) : (
        <div className="al-pantry-grid">
          {filtered.map(spice => {
            const displayName = getSpiceDisplayName(spice);
            const primaryAsset = spice.images?.find(img => img.role === "culinary") ?? spice.images?.[0];
            const imgSrc = primaryAsset?.src ?? spice.image;
            const isIllustration = primaryAsset?.role === "illustration";
            const showImage = Boolean(imgSrc) && !failedImages[spice.id];
            const aliases = (spice.displayMeta?.aliases ?? []).slice(0, 2);
            const summary = spice.culinary?.flavorSummary || spice.flavorProfile;
            const flavorTags = spice.culinary?.flavorTags?.slice(0, 3) ?? [];

            return (
              <article
                key={spice.id}
                className="al-spice-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
                onKeyDown={e => e.key === "Enter" && onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
              >
                <div className={`al-spice-photo ${isIllustration ? "al-spice-photo--contain" : ""}`}>
                  {showImage ? (
                    <img
                      src={imgSrc}
                      alt={displayName}
                      loading="lazy"
                      onError={() => setFailedImages(prev => ({ ...prev, [spice.id]: true }))}
                    />
                  ) : (
                    <div className="al-spice-placeholder" aria-hidden="true">
                      <span>{spice.nameEn || spice.category}</span>
                    </div>
                  )}
                </div>
                <div className="al-spice-info">
                  <div className="al-spice-card-head">
                    <span className="al-tag-terra">{spice.category}</span>
                    {spice.displayMeta?.referenceOnly && (
                      <span className="al-tag-neutral">饮食文化参考</span>
                    )}
                  </div>
                  <h3>{displayName}</h3>
                  {spice.nameEn && <p className="al-card-en">{spice.nameEn}</p>}
                  {aliases.length > 0 && (
                    <p className="al-spice-aliases">又称：{aliases.join(" / ")}</p>
                  )}
                  {flavorTags.length > 0 && (
                    <div className="al-spice-card-tags">
                      {flavorTags.map(tag => (
                        <span key={tag} className="al-tag-neutral">{tag}</span>
                      ))}
                    </div>
                  )}
                  {summary && <p className="al-spice-excerpt">{summary}</p>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
