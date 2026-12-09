import { useMemo, useState } from "react";
import type { SpiceEntry } from "./foodTypes";

const SPICE_CATEGORIES = ["全部", "植物香料", "新鲜香草", "复合香料", "酱料", "发酵调味品", "其他调味料"];

export function SpiceAtlasPage({
  spices,
  onNavigate,
}: {
  spices: SpiceEntry[];
  onNavigate: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("全部");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const categories = useMemo(() => {
    const present = new Set(spices.map(s => s.category).filter(Boolean));
    if (!present.size) return SPICE_CATEGORIES;
    return ["全部", ...new Set([...SPICE_CATEGORIES.slice(1), ...present])].filter(
      cat => cat === "全部" || present.has(cat),
    );
  }, [spices]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return spices.filter(spice => (selectedCat === "全部" || spice.category === selectedCat)
      && [spice.name, spice.nameEn, spice.scientificName].some(value => value?.toLowerCase().includes(needle)));
  }, [spices, selectedCat, query]);

  return (
    <div className="al-page">
      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">香料图鉴</h1>
          <p className="al-page-lead">收录植物香料、新鲜香草、复合香料、酱料与发酵调味品的风味档案。</p>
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

      {spices.length > 0 && <input className="al-inline-search" type="search" aria-label="搜索香料图鉴" placeholder="搜索中文名、英文名或学名" value={query} onChange={event => setQuery(event.target.value)} />}
      {spices.length === 0 ? (
        <div className="al-empty-box">
          图鉴尚未收录词条。
        </div>
      ) : filtered.length === 0 ? (
        <div className="al-empty-box">该分类下暂未收录词条。</div>
      ) : (
        <div className="al-pantry-grid">
          {filtered.map(spice => {
            const showImage = Boolean(spice.image) && !failedImages[spice.id];
            return (
              <article
                key={spice.id}
                className="al-spice-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
                onKeyDown={e => e.key === "Enter" && onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
              >
                <div className="al-spice-photo">
                  {showImage ? (
                    <img
                      src={spice.image}
                      alt={spice.name}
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
                  <span className="al-tag-terra">{spice.category}</span>
                  <h3>{spice.name}</h3>
                  {spice.nameEn && <p className="al-card-en">{spice.nameEn}</p>}
                  {spice.wikiSummary && <p className="al-spice-excerpt">{spice.wikiSummary}</p>}
                  {spice.scientificName && <p className="al-spice-latin">{spice.scientificName}</p>}
                  {spice.flavorProfile && <p>{spice.flavorProfile}</p>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
