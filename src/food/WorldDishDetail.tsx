import { useEffect, useMemo, useState } from "react";
import { getCountryNameZh } from "./data/world/countries";
import { fetchForkueDishDetail, loadWorldWikiArticle } from "./foodCatalogApi";
import type { PrivateRecipe, ScienceArticle, SpiceEntry, WorldDish, WorldWikiArticle } from "./foodTypes";
import {
  matchCultureArticlesForWorldDish,
  matchRecipesForWorldDish,
  matchSpicesForWorldDish,
} from "./utils/worldLinks";

const DIFFICULTY_LABEL: Record<"easy" | "medium" | "hard", string> = {
  easy: "简单",
  medium: "适中",
  hard: "较复杂",
};

function hasChineseText(value?: string): boolean {
  return Boolean(value && /[\u4e00-\u9fff]/.test(value));
}

export function WorldDishDetail({
  active,
  dishId,
  baseDish,
  spices,
  recipes,
  cultureArticles,
  loadingCorpus,
  corpusError,
  onRetry,
  saved,
  onToggleSave,
  onNavigate,
}: {
  active: boolean;
  dishId: string;
  baseDish?: WorldDish;
  spices: SpiceEntry[];
  recipes: PrivateRecipe[];
  cultureArticles: ScienceArticle[];
  loadingCorpus: boolean;
  corpusError: string;
  onRetry: () => void;
  saved: boolean;
  onToggleSave: (dish: WorldDish) => void;
  onNavigate: (path: string) => void;
}) {
  const [detail, setDetail] = useState<WorldDish>();
  const dish = detail ?? baseDish;
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [wiki, setWiki] = useState<WorldWikiArticle>();
  const [loadingWiki, setLoadingWiki] = useState(false);
  const [wikiExpanded, setWikiExpanded] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [rawIngExpanded, setRawIngExpanded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setDetail(undefined);
    setDetailError("");
    setWiki(undefined);
    setWikiExpanded(false);
    setDescExpanded(false);
    setRawIngExpanded(false);
    setImgFailed(false);
  }, [dishId]);

  useEffect(() => {
    if (!active || detail || !baseDish || baseDish.source !== "forkue") return;
    setDetailError("");

    const controller = new AbortController();
    setLoadingDetail(true);
    fetchForkueDishDetail(baseDish, controller.signal)
      .then(full => {
        if (!controller.signal.aborted) setDetail(full);
      })
      .catch(error => {
        if (!controller.signal.aborted && error?.name !== "AbortError") {
          setDetailError("未能拉取 Forkue 完整食谱详情，当前展示索引基础信息。");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });

    return () => controller.abort();
  }, [active, baseDish, detail]);

  useEffect(() => {
    if (!active || !dish || (!dish.wikiKey && !dish.wikidataId)) return;
    const controller = new AbortController();
    setLoadingWiki(true);
    loadWorldWikiArticle(dish, controller.signal)
      .then(loaded => {
        if (!controller.signal.aborted && loaded) setWiki(loaded);
      })
      .catch(() => {
        // Offline/unavailable wiki falls back cleanly to local wikiSummary if present.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingWiki(false);
      });
    return () => controller.abort();
  }, [active, dish?.id, dish?.wikiKey, dish?.wikidataId]);

  const relatedSpices = useMemo(
    () => (dish ? matchSpicesForWorldDish(dish, spices) : []),
    [dish, spices],
  );
  const relatedRecipes = useMemo(
    () => (dish ? matchRecipesForWorldDish(dish, recipes) : []),
    [dish, recipes],
  );
  const relatedCulture = useMemo(
    () => (dish ? matchCultureArticlesForWorldDish(dish, cultureArticles) : []),
    [dish, cultureArticles],
  );

  if (loadingCorpus && !dish) {
    return (
      <div className="al-detail-wrap">
        <div className="al-empty-box">正在加载世界菜肴详情…</div>
      </div>
    );
  }

  if (!dish) {
    return (
      <div className="al-detail-wrap">
        <button className="al-back-btn" type="button" onClick={() => onNavigate("food/world")}>
          ← 返回世界风味
        </button>
        <div className="al-empty-box">
          {corpusError ? (
            <>
              <p role="alert">{corpusError}</p>
              <button type="button" className="al-btn-secondary" onClick={onRetry}>重新加载</button>
            </>
          ) : `没有找到编号为「${dishId}」的世界菜肴条目。`}
        </div>
      </div>
    );
  }

  const countryName = dish.countryCode ? getCountryNameZh(dish.countryCode) : undefined;
  const showImage = Boolean(dish.image) && !imgFailed;
  const backPath = dish.countryCode ? `food/world/${encodeURIComponent(dish.countryCode)}` : "food/world";
  const cuisineLabel = dish.cuisineZh || dish.cuisine;
  const categoryLabel = dish.categoryZh || dish.category;

  const wikiIntro = wiki?.intro ?? [];
  const wikiRest = wiki ? wiki.blocks.slice(wikiIntro.length) : [];
  const hasWikiSection = Boolean(wiki || dish.wikiSummary || loadingWiki);
  const hasZhDescription = hasChineseText(dish.description);
  const hasZhSummary = hasChineseText(dish.wikiSummary);

  const zhIngredients = dish.ingredientsZh?.length ? dish.ingredientsZh : dish.ingredients ?? [];
  const rawIngredients = dish.ingredients ?? [];
  const hasBilingualDiff = rawIngredients.some((orig, idx) => orig && orig !== zhIngredients[idx]);

  return (
    <div className="al-detail-wrap">
      <button className="al-back-btn" type="button" onClick={() => onNavigate(backPath)}>
        ← 返回{countryName ? ` ${countryName}` : "世界风味"}
      </button>

      <section className={`al-detail-header-card ${!showImage ? "al-detail-header-card--text" : ""}`}>
        {showImage && (
          <div className="al-detail-photo">
            <img
              src={dish.image}
              alt={dish.nameZh || dish.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          </div>
        )}

        <div className="al-detail-intro">
          <div className="al-pill-row">
            {countryName && <span className="al-tag-terra">{countryName}</span>}
            {cuisineLabel && cuisineLabel !== countryName && (
              <span className="al-tag-neutral">{cuisineLabel}</span>
            )}
            {categoryLabel && <span className="al-tag-neutral">{categoryLabel}</span>}
          </div>

          <h1 className="al-detail-title">{dish.nameZh || dish.name}</h1>
          {dish.nameZh && dish.nameZh !== dish.name && (
            <div className="al-detail-en" lang="en">{dish.name}</div>
          )}
          {dish.description && (
            hasZhDescription ? (
              <p className="al-detail-lead">{dish.description}</p>
            ) : (
              <div className="al-original-toggle-wrap">
                <button
                  type="button"
                  className="al-wiki-toggle"
                  aria-expanded={descExpanded}
                  onClick={() => setDescExpanded(v => !v)}
                >
                  {descExpanded ? "收起英文简介 ↑" : "查看原文 ↓"}
                </button>
                {descExpanded && (
                  <p className="al-detail-lead al-detail-lead--original" lang="en">
                    {dish.description}
                  </p>
                )}
              </div>
            )
          )}

          {(dish.durationMinutes || dish.difficulty || dish.servings) && (
            <div className="al-specs-strip">
              {typeof dish.durationMinutes === "number" && dish.durationMinutes > 0 && (
                <div className="al-spec-item">
                  <strong>{dish.durationMinutes} 分钟</strong>
                  <span>
                    {dish.source === "copper"
                      ? "总耗时（含浸泡/静置等）"
                      : dish.cookMinutes
                        ? `总耗时（备料 ${dish.prepMinutes ?? 0} + 烹制 ${dish.cookMinutes} 分钟）`
                        : "总耗时"}
                  </span>
                </div>
              )}
              {dish.difficulty && (
                <div className="al-spec-item">
                  <strong>{DIFFICULTY_LABEL[dish.difficulty]}</strong>
                  <span>制作难度</span>
                </div>
              )}
              {typeof dish.servings === "number" && dish.servings > 0 && (
                <div className="al-spec-item">
                  <strong>{dish.servings} 人份</strong>
                  <span>参考份量</span>
                </div>
              )}
            </div>
          )}

          <div className="al-hero-cta-row">
            <a className="al-btn-primary" href={dish.sourceUrl} target="_blank" rel="noreferrer">
              查看完整菜谱 ↗
            </a>
            <button
              type="button"
              className="al-btn-secondary"
              aria-pressed={saved}
              onClick={() => onToggleSave(dish)}
            >
              {saved ? "♥ 已收藏" : "♡ 收藏菜肴"}
            </button>
          </div>
        </div>
      </section>

      {hasWikiSection && (
        <section className="al-wiki-section" aria-label="百科介绍">
          <div className="al-section-bar">
            <h2>百科介绍</h2>
          </div>

          {wiki?.entityDescription && hasChineseText(wiki.entityDescription) && (
            <p className="al-world-wiki-brief">{wiki.entityDescription}</p>
          )}

          {loadingWiki && !wiki && !dish.wikiSummary && (
            <p className="al-muted-note">正在读取百科介绍…</p>
          )}

          {wiki ? (
            wiki.language === "zh" ? (
              <>
                {wikiIntro.map((block, index) => (
                  <p key={index} className="al-wiki-lead-para">
                    {block.text}
                  </p>
                ))}

                {wikiRest.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="al-wiki-toggle"
                      aria-expanded={wikiExpanded}
                      onClick={() => setWikiExpanded(v => !v)}
                    >
                      {wikiExpanded ? "收起正文 ↑" : `展开更多百科正文（共 ${wikiRest.length} 段） ↓`}
                    </button>

                    {wikiExpanded && (
                      <div className="al-wiki-expanded" data-expanded="true">
                        <div>
                          {wikiRest.map((block, index) => {
                            if (block.type === "heading") {
                              return <h3 key={index}>{block.text}</h3>;
                            }
                            if (block.type === "list") {
                              return <li key={index}>{block.text}</li>;
                            }
                            return <p key={index}>{block.text}</p>;
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}

                <footer className="al-wiki-credit">
                  <p>
                    条目《
                    <a href={wiki.url} target="_blank" rel="noreferrer">
                      {wiki.title}
                    </a>
                    》来自中文维基百科
                    {wiki.revisionAt ? `（${wiki.revisionAt.slice(0, 10)}）` : ""}
                    ，依据{" "}
                    <a href={wiki.licenseUrl} target="_blank" rel="noreferrer">
                      {wiki.license}
                    </a>{" "}
                    许可。
                  </p>
                </footer>
              </>
            ) : (
              <>
                <p className="al-muted-note">
                  当前菜肴暂无中文百科正文，保留英文维基百科词条《{wiki.title}》供对照阅读。
                </p>

                <button
                  type="button"
                  className="al-wiki-toggle"
                  aria-expanded={wikiExpanded}
                  onClick={() => setWikiExpanded(v => !v)}
                >
                  {wikiExpanded ? "收起原文 ↑" : "查看原文 ↓"}
                </button>

                {wikiExpanded && (
                  <>
                    <div className="al-wiki-expanded" data-expanded="true" lang="en">
                      <div>
                        {wikiIntro.map((block, index) => (
                          <p key={`intro-${index}`} className="al-wiki-lead-para">
                            {block.text}
                          </p>
                        ))}
                        {wikiRest.map((block, index) => {
                          if (block.type === "heading") {
                            return <h3 key={index}>{block.text}</h3>;
                          }
                          if (block.type === "list") {
                            return <li key={index}>{block.text}</li>;
                          }
                          return <p key={index}>{block.text}</p>;
                        })}
                      </div>
                    </div>

                    <footer className="al-wiki-credit">
                      <p>
                        条目《
                        <a href={wiki.url} target="_blank" rel="noreferrer">
                          {wiki.title}
                        </a>
                        》来自英文维基百科
                        {wiki.revisionAt ? `（${wiki.revisionAt.slice(0, 10)}）` : ""}
                        ，依据{" "}
                        <a href={wiki.licenseUrl} target="_blank" rel="noreferrer">
                          {wiki.license}
                        </a>{" "}
                        许可。
                      </p>
                    </footer>
                  </>
                )}
              </>
            )
          ) : dish.wikiSummary ? (
            hasZhSummary ? (
              <>
                <p className="al-wiki-lead-para">{dish.wikiSummary}</p>
                {dish.wikiUrl && (
                  <footer className="al-wiki-credit">
                    <p>
                      条目：
                      <a href={dish.wikiUrl} target="_blank" rel="noreferrer">
                        {dish.zhTitle || dish.enTitle || "维基百科词条"} ↗
                      </a>{" "}
                      （CC BY-SA 4.0）
                    </p>
                  </footer>
                )}
              </>
            ) : (
              <>
                <p className="al-muted-note">
                  当前菜肴暂无中文百科摘要，保留英文词条摘要供参考。
                </p>
                <button
                  type="button"
                  className="al-wiki-toggle"
                  aria-expanded={wikiExpanded}
                  onClick={() => setWikiExpanded(v => !v)}
                >
                  {wikiExpanded ? "收起原文 ↑" : "查看原文 ↓"}
                </button>
                {wikiExpanded && (
                  <>
                    <div className="al-wiki-expanded" data-expanded="true" lang="en">
                      <div>
                        <p className="al-wiki-lead-para">{dish.wikiSummary}</p>
                      </div>
                    </div>
                    {dish.wikiUrl && (
                      <footer className="al-wiki-credit">
                        <p>
                          条目：
                          <a href={dish.wikiUrl} target="_blank" rel="noreferrer">
                            {dish.enTitle || dish.zhTitle || "维基百科词条"} ↗
                          </a>{" "}
                          （CC BY-SA 4.0）
                        </p>
                      </footer>
                    )}
                  </>
                )}
              </>
            )
          ) : null}
        </section>
      )}

      {(dish.originNotes || relatedCulture.length > 0) && (
        <section className="al-world-origin-card" aria-label="菜肴起源及饮食文化">
          <h2>菜肴起源及饮食文化</h2>
          {dish.originNotes && <p>{dish.originNotes}</p>}
          {relatedCulture.length > 0 && (
            <div className="al-world-link-grid">
              {relatedCulture.map(article => (
                <button
                  key={article.id}
                  type="button"
                  className="al-world-link-card"
                  onClick={() => onNavigate(`food/world/culture/${encodeURIComponent(article.id)}`)}
                >
                  <span className="al-tag-terra">饮食文化文章</span>
                  <strong>{article.title}</strong>
                  <span>{article.summary}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {loadingDetail && <p className="al-muted-note">正在读取完整食材清单与营养估算…</p>}
      {detailError && <p className="al-muted-note">{detailError}</p>}

      <div className={`al-world-detail-grid ${!dish.nutrition ? "al-world-detail-grid--single" : ""}`}>
        <section className="al-steps-panel">
          <div className="al-section-bar" style={{ marginBottom: 14 }}>
            <h2 style={{ marginBottom: 0 }}>中文食材清单</h2>
            {hasBilingualDiff && (
              <button
                type="button"
                className="al-chip"
                aria-expanded={rawIngExpanded}
                onClick={() => setRawIngExpanded(v => !v)}
              >
                {rawIngExpanded ? "隐藏原文对照" : "对照原文食材"}
              </button>
            )}
          </div>
          {dish.source === "copper" && zhIngredients.length > 0 && (
            <p className="al-muted-note" style={{ marginBottom: 14 }}>
              以下为该菜肴的主要传统食材，暂未收录具体克数配比。
            </p>
          )}
          {zhIngredients.length > 0 ? (
            <ul className="al-world-ing-list">
              {zhIngredients.map((itemZh, idx) => {
                const orig = rawIngredients[idx];
                return (
                  <li key={idx}>
                    <span className="al-world-ing-zh">{itemZh}</span>
                    {rawIngExpanded && orig && orig !== itemZh && (
                      <span className="al-world-ing-en" lang="en">{orig}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="al-muted-note">该条目暂未收录完整食材清单，可点击「查看完整菜谱」前往原站查阅。</p>
          )}

          {dish.instructions && dish.instructions.length > 0 ? (
            <>
              <h2 style={{ marginTop: 28 }}>制作说明</h2>
              <ol className="al-world-steps-list">
                {dish.instructions.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </>
          ) : (
            <div className="al-chef-key-card">
              <h3>制作步骤说明</h3>
              <p>
                {dish.stepCount
                  ? `该菜肴参考菜谱包含约 ${dish.stepCount} 个步骤；本站仅保留食材与基础风味信息，完整步骤请点击顶部「查看完整菜谱」前往原站阅读。`
                  : "本站仅保留食材配比、耗时、份量与营养参考；完整烹饪步骤请点击顶部「查看完整菜谱」前往原站阅读。"}
              </p>
            </div>
          )}
        </section>

        {dish.nutrition && (
          <aside className="al-ingredients-panel">
            <h2>营养参考（每份）</h2>
            <dl className="al-meta-dl">
              {dish.nutrition.calories !== undefined && (
                <div>
                  <dt>热量</dt>
                  <dd>{dish.nutrition.calories} 千卡</dd>
                </div>
              )}
              {dish.nutrition.protein_g !== undefined && (
                <div>
                  <dt>蛋白质</dt>
                  <dd>{dish.nutrition.protein_g} 克</dd>
                </div>
              )}
              {dish.nutrition.carbs_g !== undefined && (
                <div>
                  <dt>碳水化合物</dt>
                  <dd>{dish.nutrition.carbs_g} 克</dd>
                </div>
              )}
              {dish.nutrition.fat_g !== undefined && (
                <div>
                  <dt>脂肪</dt>
                  <dd>{dish.nutrition.fat_g} 克</dd>
                </div>
              )}
            </dl>
          </aside>
        )}
      </div>

      {relatedSpices.length > 0 && (
        <section className="al-world-related-section" aria-label="相关香料图鉴词条">
          <div className="al-section-bar">
            <h2>相关香料图鉴词条</h2>
          </div>
          <div className="al-world-link-grid">
            {relatedSpices.map(spice => (
              <button
                key={spice.id}
                type="button"
                className="al-world-link-card"
                onClick={() => onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
              >
                <span className="al-tag-neutral">{spice.category || "香料图鉴"}</span>
                <strong>
                  {spice.name}
                  {spice.nameEn ? ` · ${spice.nameEn}` : ""}
                </strong>
                <span>{spice.flavorProfile || spice.scientificName || "查看植物学资料与料理搭配 →"}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {relatedRecipes.length > 0 && (
        <section className="al-world-related-section" aria-label="相关私房菜谱">
          <div className="al-section-bar">
            <h2>站内相关私房菜谱</h2>
          </div>
          <div className="al-world-link-grid">
            {relatedRecipes.map(recipe => (
              <button
                key={recipe.id}
                type="button"
                className="al-world-link-card"
                onClick={() => onNavigate(`food/recipes/${encodeURIComponent(recipe.id)}`)}
              >
                <span className="al-tag-terra">私房菜谱</span>
                <strong>{recipe.title}</strong>
                <span>{recipe.summary || "查看站主个人做法与步骤记录 →"}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <p className="al-world-detail-footnote">
        本条目的数据来源、图片作者署名与许可证信息统一收录于{" "}
        <button
          type="button"
          className="al-inline-link"
          onClick={() => onNavigate(`food/attributions/${encodeURIComponent(dish.id)}`)}
        >
          资料与授权
        </button>
        。
      </p>
    </div>
  );
}
