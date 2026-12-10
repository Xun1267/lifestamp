import { useMemo, useState } from "react";
import { WikiIntroduction } from "./components/WikiIntroduction";
import { MarkdownBody } from "./components/MarkdownBody";
import { RecipeCard } from "./components/RecipeCard";
import { recipeSpiceIds } from "./utils/recipeLinks";
import { getSpiceDisplayName } from "./utils/spiceSearch";
import type {
  PrivateRecipe,
  SpiceCulinaryKnowledge,
  SpiceEntry,
  SpiceFormKey,
  SpiceImageAsset,
} from "./foodTypes";

const FORM_LABEL_MAP: Record<SpiceFormKey, string> = {
  whole: "整粒 / 原形",
  ground: "研磨粉末",
  fresh: "新鲜状态",
  dried: "干燥状态",
  paste: "酱体 / 膏状",
  liquid: "液态调味",
  flake: "碎末 / 粗片",
  blend: "复合调配",
  other: "其他形态",
};

function imageLabel(asset: SpiceImageAsset): string {
  if (asset.label) return asset.label;
  if (asset.form) return FORM_LABEL_MAP[asset.form] ?? asset.form;
  if (asset.role === "botanical") return "植物原貌";
  if (asset.role === "illustration") return "植物学插画";
  return "厨房实拍";
}

function hasText(value?: string | null): value is string {
  return Boolean(value && value.trim().length > 0);
}

function hasCulinaryContent(c?: SpiceCulinaryKnowledge): boolean {
  if (!c) return false;
  return Boolean(
    (c.flavorTags && c.flavorTags.length > 0)
    || hasText(c.flavorSummary)
    || hasText(c.flavorNotes)
    || hasText(c.aroma)
    || hasText(c.taste)
    || hasText(c.heatLevel)
    || (c.forms && c.forms.length > 0)
    || (c.suitableDishes && c.suitableDishes.length > 0)
    || (c.ingredientPairings && c.ingredientPairings.length > 0)
    || (c.spicePairings && c.spicePairings.length > 0)
    || (Array.isArray(c.cookingTiming) ? c.cookingTiming.length > 0 : hasText(c.cookingTiming))
    || hasText(c.recommendedDosage)
    || (c.usageGuide && c.usageGuide.length > 0)
    || (c.substitutes && c.substitutes.length > 0)
    || (c.precautions && c.precautions.length > 0)
    || (c.storage && hasText(c.storage.method)),
  );
}

export function SpiceDetail({
  active,
  spice,
  spices = [],
  recipes,
  saved,
  isRecipeSaved,
  onToggleSpiceSave,
  onToggleRecipeSave,
  onNavigate,
}: {
  active: boolean;
  spice?: SpiceEntry;
  spices?: SpiceEntry[];
  recipes: PrivateRecipe[];
  saved: boolean;
  isRecipeSaved: (recipe: PrivateRecipe) => boolean;
  onToggleSpiceSave: (spice: SpiceEntry) => void;
  onToggleRecipeSave: (recipe: PrivateRecipe) => void;
  onNavigate: (path: string) => void;
}) {
  const [selectedSrc, setSelectedSrc] = useState<string>();
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [authExpanded, setAuthExpanded] = useState(false);

  const spiceMap = useMemo(() => new Map(spices.map(s => [s.id, s])), [spices]);

  if (!spice) {
    return (
      <div className="al-detail-wrap">
        <button className="al-back-btn" type="button" onClick={() => onNavigate("food/spices")}>
          ← 返回香料图鉴
        </button>
        <div className="al-empty-box">未找到对应的香料词条。</div>
      </div>
    );
  }

  const displayName = getSpiceDisplayName(spice);
  const isReferenceOnly = Boolean(spice.displayMeta?.referenceOnly);
  const aliases = spice.displayMeta?.aliases ?? [];

  const allAssets: SpiceImageAsset[] = spice.images && spice.images.length > 0
    ? spice.images
    : (spice.image && spice.imageAttribution
        ? [{ src: spice.image, role: "culinary", attribution: spice.imageAttribution }]
        : []);

  const culinaryAssets = allAssets.filter(img => img.role === "culinary");
  const supplementaryAssets = allAssets.filter(img => img.role !== "culinary");
  const primaryPool = culinaryAssets.length > 0 ? culinaryAssets : allAssets;
  const activeAsset = primaryPool.find(img => img.src === selectedSrc) ?? primaryPool[0];
  const heroSrc = activeAsset?.src ?? spice.image;
  const showHero = Boolean(heroSrc && !failedSrcs[heroSrc]);

  const relatedIds = new Set([...(spice.relatedRecipeIds ?? []), ...(spice.culinary?.relatedRecipeIds ?? [])]);
  const relatedRecipes = isReferenceOnly
    ? []
    : recipes.filter(r => relatedIds.has(r.id) || recipeSpiceIds(r).has(spice.id));

  const culinary = spice.culinary;
  const hasFlavorDetails = Boolean(
    hasText(culinary?.flavorNotes)
    || hasText(culinary?.aroma)
    || hasText(culinary?.taste)
    || hasText(culinary?.heatLevel)
    || hasText(spice.flavorProfile),
  );

  const timingItems = Array.isArray(culinary?.cookingTiming)
    ? culinary.cookingTiming.filter(hasText)
    : (hasText(culinary?.cookingTiming) ? [culinary.cookingTiming] : []);

  const hasTimingOrDosage = !isReferenceOnly && Boolean(
    timingItems.length > 0
    || hasText(culinary?.recommendedDosage)
    || hasText(spice.usage),
  );

  const hasUsageSection = !isReferenceOnly && Boolean(
    (culinary?.usageGuide && culinary.usageGuide.length > 0) || hasTimingOrDosage,
  );

  const precautionsList = [
    ...(culinary?.precautions ?? []),
    ...(hasText(spice.precautions) ? [spice.precautions] : []),
  ].filter(hasText);

  const storageInfo = isReferenceOnly
    ? undefined
    : (culinary?.storage ?? (hasText(spice.storage) ? { method: spice.storage } : undefined));

  const legacyFacts: Array<[string, string]> = ([
    ["主要产地", spice.origin],
    ["植物来源", spice.botanicalSource],
    ["加工形态", spice.processingForm],
  ] as Array<[string, string | undefined]>).filter((pair): pair is [string, string] => hasText(pair[1]));

  const hasBasicInfo = Boolean(
    aliases.length > 0
    || hasText(spice.scientificName)
    || (spice.name && spice.name !== displayName)
    || legacyFacts.length > 0,
  );

  const flavorTags = culinary?.flavorTags?.filter(hasText) ?? [];
  const heroLead = culinary?.flavorSummary || spice.flavorProfile;

  const hasAttributionSection = Boolean(
    spice.wikidataId
    || spice.scopeNote
    || allAssets.length > 0
    || spice.imageAttribution
    || (spice.references && spice.references.length > 0),
  );

  return (
    <div className="al-detail-wrap al-spice-handbook">
      <button className="al-back-btn" type="button" onClick={() => onNavigate("food/spices")}>
        ← 返回香料图鉴
      </button>

      {/* 顶部厨房手册概览卡 */}
      <section className={`al-detail-header-card ${!showHero ? "al-detail-header-card--text" : ""}`}>
        {showHero && heroSrc && (
          <div className="al-spice-hero-media">
            <div className={`al-detail-photo al-detail-photo--square ${activeAsset?.role === "illustration" ? "al-spice-photo--contain" : ""}`}>
              <img
                src={heroSrc}
                alt={`${displayName}${activeAsset ? ` · ${imageLabel(activeAsset)}` : ""}`}
                onError={() => setFailedSrcs(prev => ({ ...prev, [heroSrc]: true }))}
              />
            </div>
            {primaryPool.length > 1 && (
              <div className="al-spice-form-switcher" role="group" aria-label="切换商品形态图片">
                {primaryPool.map(asset => (
                  <button
                    key={asset.src}
                    type="button"
                    className={`al-chip ${activeAsset?.src === asset.src ? "active" : ""}`}
                    onClick={() => setSelectedSrc(asset.src)}
                  >
                    {imageLabel(asset)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="al-detail-intro">
          <div className="al-pill-row">
            <span className="al-tag-terra">{spice.category}</span>
            {isReferenceOnly && (
              <span className="al-tag-neutral">饮食文化参考</span>
            )}
            {activeAsset && (
              <span className="al-tag-neutral">{imageLabel(activeAsset)}</span>
            )}
          </div>

          <h1 className="al-detail-title">{displayName}</h1>
          {spice.nameEn && <div className="al-detail-en">{spice.nameEn}</div>}

          {flavorTags.length > 0 && (
            <div className="al-flavor-tag-row" aria-label="风味标签">
              {flavorTags.map(tag => (
                <span key={tag} className="al-flavor-pill">{tag}</span>
              ))}
            </div>
          )}

          {hasText(heroLead) && <p className="al-detail-lead">{heroLead}</p>}

          <div className="al-hero-cta-row">
            <button
              type="button"
              className="al-btn-secondary"
              aria-pressed={saved}
              onClick={() => onToggleSpiceSave(spice)}
            >
              {saved ? "♥ 已收藏" : "♡ 收藏词条"}
            </button>
          </div>
        </div>
      </section>

      {isReferenceOnly && (
        <section className="al-section-block" aria-label="饮食文化识别说明">
          <div className="al-spice-reference-notice">
            <h2>饮食文化识别资料</h2>
            <p>
              本词条仅用于世界饮食文化与食材文献识别，不提供家庭日常烹饪推荐、购买建议或食用剂量参考。各地食品法规不同，请严格遵守所在地区食品安全规定。
            </p>
          </div>
        </section>
      )}

      {/* 基本信息与常用名称 */}
      {hasBasicInfo && (
        <section className="al-section-block" aria-label="基本信息与常用名称">
          <div className="al-section-bar">
            <h2 className="al-section-title">基本信息与常用名称</h2>
          </div>
          <div className="al-spice-facts-grid" style={{ marginTop: 0 }}>
            {aliases.length > 0 && (
              <article className="al-sci-point-card">
                <h3>常用名称与商品形态</h3>
                <div className="al-spice-chip-list">
                  {aliases.map(alias => (
                    <span key={alias} className="al-tag-neutral">{alias}</span>
                  ))}
                </div>
              </article>
            )}
            {hasText(spice.scientificName) && (
              <article className="al-sci-point-card">
                <h3>拉丁学名</h3>
                <p><em>{spice.scientificName}</em></p>
              </article>
            )}
            {spice.name && spice.name !== displayName && (
              <article className="al-sci-point-card">
                <h3>百科对应中文名</h3>
                <p>{spice.name}</p>
              </article>
            )}
            {legacyFacts.map(([label, val]) => (
              <article key={label} className="al-sci-point-card">
                <h3>{label}</h3>
                <p>{val}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 风味特征 */}
      {hasFlavorDetails && (
        <section className="al-section-block" aria-label="风味特征">
          <div className="al-section-bar">
            <h2 className="al-section-title">风味特征</h2>
          </div>
          <div className="al-spice-facts-grid" style={{ marginTop: 0 }}>
            {hasText(culinary?.flavorNotes) && (
              <article className="al-sci-point-card">
                <h3>风味画像</h3>
                <p>{culinary.flavorNotes}</p>
              </article>
            )}
            {hasText(culinary?.aroma) && (
              <article className="al-sci-point-card">
                <h3>香气表现</h3>
                <p>{culinary.aroma}</p>
              </article>
            )}
            {hasText(culinary?.taste) && (
              <article className="al-sci-point-card">
                <h3>滋味层次</h3>
                <p>{culinary.taste}</p>
              </article>
            )}
            {hasText(culinary?.heatLevel) && (
              <article className="al-sci-point-card">
                <h3>辣度 / 刺激感</h3>
                <p>{culinary.heatLevel}</p>
              </article>
            )}
            {!hasText(culinary?.flavorNotes) && hasText(spice.flavorProfile) && (
              <article className="al-sci-point-card">
                <h3>风味描述</h3>
                <p>{spice.flavorProfile}</p>
              </article>
            )}
          </div>
        </section>
      )}

      {/* 常见商品形态 */}
      {!isReferenceOnly && culinary?.forms && culinary.forms.length > 0 && (
        <section className="al-section-block" aria-label="常见商品形态">
          <div className="al-section-bar">
            <h2 className="al-section-title">常见商品形态</h2>
          </div>
          <div className="al-spice-forms-grid">
            {culinary.forms.map((formItem, idx) => {
              const matchedPhoto = allAssets.find(a => a.form === formItem.form && a.role === "culinary")
                ?? allAssets.find(a => a.form === formItem.form);
              const photoVisible = Boolean(matchedPhoto && !failedSrcs[matchedPhoto.src]);
              return (
                <article key={`${formItem.form}-${idx}`} className="al-spice-form-card">
                  {photoVisible && matchedPhoto && (
                    <div className="al-spice-form-thumb">
                      <img
                        src={matchedPhoto.src}
                        alt={`${displayName} · ${formItem.label}`}
                        loading="lazy"
                        onError={() => setFailedSrcs(prev => ({ ...prev, [matchedPhoto.src]: true }))}
                      />
                    </div>
                  )}
                  <div className="al-spice-form-body">
                    <div className="al-pill-row">
                      <span className="al-tag-terra">{FORM_LABEL_MAP[formItem.form] ?? formItem.form}</span>
                    </div>
                    <h3>{formItem.label}</h3>
                    {hasText(formItem.description) && <p>{formItem.description}</p>}
                    {hasText(formItem.buyingTips) && (
                      <p className="al-spice-form-note"><strong>挑选：</strong>{formItem.buyingTips}</p>
                    )}
                    {hasText(formItem.usageNote) && (
                      <p className="al-spice-form-note"><strong>适用：</strong>{formItem.usageNote}</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 烹饪使用方法、使用时机与建议用量 */}
      {hasUsageSection && (
        <section className="al-section-block" aria-label="烹饪使用与建议用量">
          <div className="al-section-bar">
            <h2 className="al-section-title">烹饪使用方法与时机</h2>
          </div>

          {hasTimingOrDosage && (
            <div className="al-spice-facts-grid" style={{ marginTop: 0, marginBottom: culinary?.usageGuide?.length ? 22 : 0 }}>
              {timingItems.length > 0 && (
                <article className="al-sci-point-card">
                  <h3>使用时机</h3>
                  <ul className="al-spice-list">
                    {timingItems.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </article>
              )}
              {hasText(culinary?.recommendedDosage) && (
                <article className="al-sci-point-card">
                  <h3>情境参考用量</h3>
                  <p>{culinary.recommendedDosage}</p>
                </article>
              )}
              {!culinary?.usageGuide?.length && hasText(spice.usage) && (
                <article className="al-sci-point-card">
                  <h3>使用方法</h3>
                  <p>{spice.usage}</p>
                </article>
              )}
            </div>
          )}

          {culinary?.usageGuide && culinary.usageGuide.length > 0 && (
            <div className="al-md-table-wrap al-spice-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>使用时机</th>
                    <th>推荐形态</th>
                    <th>参考用量</th>
                    <th>操作要点</th>
                  </tr>
                </thead>
                <tbody>
                  {culinary.usageGuide.map((row, idx) => (
                    <tr key={idx}>
                      <td><strong>{row.stage}</strong></td>
                      <td>{row.form || "—"}</td>
                      <td>{row.dosage || "—"}</td>
                      <td>{row.method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 适用菜肴 */}
      {!isReferenceOnly && culinary?.suitableDishes && culinary.suitableDishes.length > 0 && (
        <section className="al-section-block" aria-label="适用菜肴">
          <div className="al-section-bar">
            <h2 className="al-section-title">适用菜肴</h2>
          </div>
          <div className="al-spice-facts-grid" style={{ marginTop: 0 }}>
            {culinary.suitableDishes.map((dish, idx) => (
              <article key={`${dish.name}-${idx}`} className="al-sci-point-card">
                <div className="al-spice-dish-head">
                  <h3>{dish.name}</h3>
                  {hasText(dish.cuisine) && <span className="al-tag-neutral">{dish.cuisine}</span>}
                </div>
                {hasText(dish.note) && <p>{dish.note}</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 食材搭配 */}
      {!isReferenceOnly && culinary?.ingredientPairings && culinary.ingredientPairings.length > 0 && (
        <section className="al-section-block" aria-label="食材搭配">
          <div className="al-section-bar">
            <h2 className="al-section-title">食材搭配</h2>
          </div>
          <div className="al-spice-pairing-grid">
            {culinary.ingredientPairings.map((group, idx) => (
              <article key={`${group.group}-${idx}`} className="al-sci-point-card">
                <h3>{group.group}</h3>
                <div className="al-spice-chip-list">
                  {group.items.map(item => (
                    <span key={item} className="al-tag-neutral">{item}</span>
                  ))}
                </div>
                {hasText(group.note) && <p className="al-spice-pairing-note">{group.note}</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 香料搭配 */}
      {!isReferenceOnly && ((culinary?.spicePairings && culinary.spicePairings.length > 0) || (spice.pairings && spice.pairings.length > 0)) && (
        <section className="al-section-block" aria-label="香料搭配">
          <div className="al-section-bar">
            <h2 className="al-section-title">香料搭配</h2>
          </div>
          {culinary?.spicePairings && culinary.spicePairings.length > 0 ? (
            <div className="al-spice-link-grid">
              {culinary.spicePairings.map((pair, idx) => {
                const linked = pair.spiceId ? spiceMap.get(pair.spiceId) : undefined;
                return (
                  <article key={`${pair.name}-${idx}`} className="al-spice-ref-card">
                    <div className="al-spice-ref-head">
                      {linked ? (
                        <button
                          type="button"
                          className="al-inline-title-btn"
                          onClick={() => onNavigate(`food/spices/${encodeURIComponent(linked.id)}`)}
                        >
                          {pair.name} ↗
                        </button>
                      ) : (
                        <h3>{pair.name}</h3>
                      )}
                    </div>
                    {hasText(pair.note) && <p>{pair.note}</p>}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="al-spice-chip-list">
              {spice.pairings?.map(item => (
                <span key={item} className="al-tag-neutral">{item}</span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 替代方案 */}
      {!isReferenceOnly && culinary?.substitutes && culinary.substitutes.length > 0 && (
        <section className="al-section-block" aria-label="替代方案">
          <div className="al-section-bar">
            <h2 className="al-section-title">替代方案</h2>
          </div>
          <div className="al-spice-link-grid">
            {culinary.substitutes.map((sub, idx) => {
              const linked = sub.spiceId ? spiceMap.get(sub.spiceId) : undefined;
              return (
                <article key={`${sub.name}-${idx}`} className="al-spice-ref-card">
                  <div className="al-spice-ref-head">
                    {linked ? (
                      <button
                        type="button"
                        className="al-inline-title-btn"
                        onClick={() => onNavigate(`food/spices/${encodeURIComponent(linked.id)}`)}
                      >
                        {sub.name} ↗
                      </button>
                    ) : (
                      <h3>{sub.name}</h3>
                    )}
                    {hasText(sub.ratio) && <span className="al-tag-terra">{sub.ratio}</span>}
                  </div>
                  {hasText(sub.note) && <p>{sub.note}</p>}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 注意事项与保存方法 */}
      {(precautionsList.length > 0 || storageInfo) && (
        <section className="al-section-block" aria-label="注意事项与保存方法">
          <div className="al-section-bar">
            <h2 className="al-section-title">{storageInfo ? "注意事项与保存方法" : "使用注意事项"}</h2>
          </div>
          <div className="al-spice-facts-grid" style={{ marginTop: 0 }}>
            {precautionsList.length > 0 && (
              <article className="al-sci-point-card">
                <h3>注意事项</h3>
                <ul className="al-spice-list">
                  {precautionsList.map((item, idx) => <li key={idx}>{item}</li>)}
                </ul>
              </article>
            )}
            {storageInfo && (
              <article className="al-sci-point-card">
                <h3>保存方法</h3>
                <p>{storageInfo.method}</p>
                {hasText(storageInfo.shelfLife) && (
                  <p className="al-spice-form-note"><strong>赏味期限：</strong>{storageInfo.shelfLife}</p>
                )}
                {hasText(storageInfo.tips) && (
                  <p className="al-spice-form-note"><strong>保存提示：</strong>{storageInfo.tips}</p>
                )}
              </article>
            )}
          </div>
        </section>
      )}

      {/* 相关私房菜谱 */}
      {relatedRecipes.length > 0 && (
        <section className="al-section-block" aria-label="相关私房菜谱">
          <div className="al-section-bar">
            <h2 className="al-section-title">相关私房菜谱</h2>
          </div>
          <div className="al-recipe-grid">
            {relatedRecipes.map(recipe => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                saved={isRecipeSaved(recipe)}
                onToggleSave={() => onToggleRecipeSave(recipe)}
                onOpen={() => onNavigate(`food/recipes/${encodeURIComponent(recipe.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      {/* 站主原创图鉴 */}
      {spice.originalArticle && (
        <section className="al-section-block">
          <div className="al-article-sheet">
            <h2 className="al-section-title" style={{ marginBottom: 16 }}>
              站主原创图鉴 · {spice.originalArticle.title}
            </h2>
            <MarkdownBody source={spice.originalArticle.body} />
          </div>
        </section>
      )}

      {/* 植物原貌与植物学插画（作为详情页补充图片展示） */}
      {supplementaryAssets.length > 0 && (
        <section className="al-section-block" aria-label="植物原貌与补充图集">
          <div className="al-section-bar">
            <h2 className="al-section-title">植物原貌与补充图集</h2>
          </div>
          <div className="al-spice-supp-grid">
            {supplementaryAssets.map(asset => (
              <figure key={asset.src} className="al-spice-supp-card">
                <div className={`al-spice-supp-photo ${asset.role === "illustration" ? "al-spice-photo--contain" : ""}`}>
                  {!failedSrcs[asset.src] ? (
                    <img
                      src={asset.src}
                      alt={`${displayName} · ${imageLabel(asset)}`}
                      loading="lazy"
                      onError={() => setFailedSrcs(prev => ({ ...prev, [asset.src]: true }))}
                    />
                  ) : (
                    <div className="al-spice-placeholder" aria-hidden="true">
                      <span>{imageLabel(asset)}</span>
                    </div>
                  )}
                </div>
                <figcaption>{imageLabel(asset)}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {!hasCulinaryContent(culinary) && !spice.originalArticle && (
        <p className="al-muted-note al-spice-pending-note">
          中文厨房实用条目正在整理中；下方可展开查阅已缓存的 Wikipedia 背景资料与图片授权信息。
        </p>
      )}

      {/* 页面底部：默认折叠的 Wikipedia 百科介绍 */}
      {spice.wikidataId && <WikiIntroduction key={spice.id} spice={spice} active={active} />}

      {/* 页面底部：默认折叠的资料与图片授权 */}
      {hasAttributionSection && (
        <section className="al-wiki-section al-collapsible-panel" aria-label="资料与图片授权">
          <div className="al-collapsible-head">
            <div>
              <h2>资料与图片授权</h2>
              <span className="al-muted-note">Wikidata 实体映射、图片原作者署名与许可证记录（默认折叠）</span>
            </div>
            <button
              type="button"
              className="al-btn-secondary"
              aria-expanded={authExpanded}
              onClick={() => setAuthExpanded(prev => !prev)}
            >
              {authExpanded ? "收起授权信息" : "展开授权信息"}
            </button>
          </div>

          <div className="al-wiki-expanded" data-expanded={authExpanded} inert={!authExpanded}>
            <div>
              <div className="al-collapsible-body al-spice-auth-body">
                {spice.scopeNote && <p className="al-muted-note">{spice.scopeNote}</p>}

                {spice.wikidataId && (
                  <div className="al-spice-auth-block">
                    <h3>实体与分类映射</h3>
                    <p>
                      <a href={`https://www.wikidata.org/wiki/${spice.wikidataId}`} target="_blank" rel="noreferrer">
                        Wikidata · {spice.wikidataId}
                      </a>
                      {spice.entityDescription ? ` — ${spice.entityDescription}` : ""}
                    </p>
                    {spice.parentTaxonId && (
                      <p>
                        上级分类 ·{" "}
                        <a href={`https://www.wikidata.org/wiki/${spice.parentTaxonId}`} target="_blank" rel="noreferrer">
                          {spice.parentTaxon ?? spice.parentTaxonId}
                        </a>
                      </p>
                    )}
                    {spice.taxonRankId && (
                      <p>
                        分类阶元 ·{" "}
                        <a href={`https://www.wikidata.org/wiki/${spice.taxonRankId}`} target="_blank" rel="noreferrer">
                          {spice.taxonRank ?? spice.taxonRankId}
                        </a>
                      </p>
                    )}
                  </div>
                )}

                {allAssets.length > 0 && (
                  <div className="al-spice-auth-block">
                    <h3>图片署名与许可</h3>
                    <ul className="al-spice-auth-list">
                      {allAssets.map(asset => (
                        <li key={asset.src}>
                          <strong>{imageLabel(asset)}</strong>（{asset.attribution.filename}）· 作者：{asset.attribution.author} · 许可：
                          <a href={asset.attribution.licenseUrl} target="_blank" rel="noreferrer">
                            {asset.attribution.license}
                          </a>
                          {" · "}
                          <a href={asset.attribution.sourceUrl} target="_blank" rel="noreferrer">
                            Wikimedia Commons ↗
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {spice.references && spice.references.length > 0 && (
                  <div className="al-spice-auth-block">
                    <h3>参考资料</h3>
                    <ul className="al-spice-auth-list">
                      {spice.references.map((ref, idx) => (
                        <li key={idx}>
                          {ref.url ? (
                            <a href={ref.url} target="_blank" rel="noreferrer">{ref.label}</a>
                          ) : (
                            ref.label
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="al-muted-note">
                  <button
                    type="button"
                    className="al-inline-link"
                    onClick={() => onNavigate("food/attributions")}
                  >
                    查看全站资料与授权汇总 →
                  </button>
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
