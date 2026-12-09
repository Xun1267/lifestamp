import { useMemo, useState } from "react";
import type { ScienceArticle } from "./foodTypes";

export function CookingSciencePage({
  section = "science",
  articles,
  onNavigate,
}: {
  section?: "science" | "culture";
  articles: ScienceArticle[];
  onNavigate: (path: string) => void;
}) {
  const isCulture = section === "culture";
  const title = isCulture ? "饮食文化" : "烹饪科学";
  const articlePath = isCulture ? "food/world/culture" : "food/science";
  const [selectedCat, setSelectedCat] = useState("全部");
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) {
      for (const c of a.categories) set.add(c);
    }
    return ["全部", ...set];
  }, [articles]);

  const filtered = useMemo(() => {
    if (selectedCat === "全部") return articles;
    return articles.filter(a => a.categories.includes(selectedCat));
  }, [articles, selectedCat]);

  return (
    <div className="al-page">
      {isCulture && <a className="al-back-btn" href="#/food/world">← 返回世界风味</a>}
      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">{title}</h1>
          <p className="al-page-lead">
            {isCulture ? "菜肴起源与各地饮食文化。" : "围绕传热、风味化学、质地变化与实验观察的笔记。"}
          </p>
        </div>

        {articles.length > 0 && categories.length > 1 && (
          <div className="al-chip-group" role="group" aria-label="文章分类筛选">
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

      {articles.length === 0 ? (
        <div className="al-empty-box">{title}栏目尚未收录文章。</div>
      ) : filtered.length === 0 ? (
        <div className="al-empty-box">该分类下暂未收录文章。</div>
      ) : (
        <div className="al-science-grid">
          {filtered.map(article => {
            const showCover = Boolean(article.coverImage) && !failedCovers[article.id];
            return (
              <article
                key={article.id}
                className="al-science-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(`${articlePath}/${encodeURIComponent(article.id)}`)}
                onKeyDown={e => e.key === "Enter" && onNavigate(`${articlePath}/${encodeURIComponent(article.id)}`)}
              >
                {showCover && (
                  <div className="al-science-photo">
                    <img
                      src={article.coverImage}
                      alt={article.title}
                      loading="lazy"
                      onError={() => setFailedCovers(prev => ({ ...prev, [article.id]: true }))}
                    />
                  </div>
                )}
                <div className="al-science-body">
                  {(article.categories.length > 0 || article.tags.length > 0) && (
                    <div className="al-pill-row">
                      {article.categories.map(c => (
                        <span key={c} className="al-tag-terra">{c}</span>
                      ))}
                      {article.tags.slice(0, 2).map(t => (
                        <span key={t} className="al-tag-neutral">{t}</span>
                      ))}
                    </div>
                  )}
                  <h3>{article.title}</h3>
                  {article.summary && <p>{article.summary}</p>}
                  <span className="al-link-arrow">阅读文章 →</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
