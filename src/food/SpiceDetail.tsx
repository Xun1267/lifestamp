import { WikiIntroduction } from "./components/WikiIntroduction";
import { MarkdownBody } from "./components/MarkdownBody";
import { useState } from "react";
import { recipeSpiceIds } from "./utils/recipeLinks";
import { RecipeCard } from "./components/RecipeCard";
import type { PrivateRecipe, SpiceEntry } from "./foodTypes";

export function SpiceDetail({
  active,
  spice,
  recipes,
  saved,
  isRecipeSaved,
  onToggleSpiceSave,
  onToggleRecipeSave,
  onNavigate,
}: {
  active: boolean;
  spice?: SpiceEntry;
  recipes: PrivateRecipe[];
  saved: boolean;
  isRecipeSaved: (recipe: PrivateRecipe) => boolean;
  onToggleSpiceSave: (spice: SpiceEntry) => void;
  onToggleRecipeSave: (recipe: PrivateRecipe) => void;
  onNavigate: (path: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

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

  const relatedIds = new Set(spice.relatedRecipeIds ?? []);
  const relatedRecipes = recipes.filter(
    r => relatedIds.has(r.id) || recipeSpiceIds(r).has(spice.id),
  );
  const showImage = Boolean(spice.image) && !imgFailed;

  const facts: Array<[string, string | undefined]> = [
    ["主要产地", spice.origin],
    ["植物来源", spice.botanicalSource],
    ["加工形态", spice.processingForm],
    ["风味描述", spice.flavorProfile],
    ["使用方法", spice.usage],
    ["保存方法", spice.storage],
    ["注意事项", spice.precautions],
  ];

  return (
    <div className="al-detail-wrap">
      <button className="al-back-btn" type="button" onClick={() => onNavigate("food/spices")}>
        ← 返回香料图鉴
      </button>

      <section className={`al-detail-header-card ${!showImage ? "al-detail-header-card--text" : ""}`}>
        {showImage && (
          <div className="al-detail-photo al-detail-photo--square">
            <img src={spice.image} alt={spice.name} onError={() => setImgFailed(true)} />
          </div>
        )}
        <div className="al-detail-intro">
          <div className="al-pill-row">
            <span className="al-tag-terra">{spice.category}</span>
            {spice.scientificName && <span className="al-tag-neutral"><em>{spice.scientificName}</em></span>}
          </div>
          <h1 className="al-detail-title">{spice.name}</h1>
          {spice.nameEn && <div className="al-detail-en">{spice.nameEn}</div>}
          {spice.flavorProfile && <p className="al-detail-lead">{spice.flavorProfile}</p>}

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

      <div className="al-spice-facts-grid">
        {facts.map(([label, val]) =>
          val ? (
            <article key={label} className="al-sci-point-card">
              <h3>{label}</h3>
              <p>{val}</p>
            </article>
          ) : null,
        )}

        {spice.pairings && spice.pairings.length > 0 && (
          <article className="al-sci-point-card">
            <h3>常见搭配</h3>
            <p>{spice.pairings.join(" · ")}</p>
          </article>
        )}
      </div>

      {spice.scopeNote && <p className="al-muted-note">{spice.scopeNote}</p>}
      {spice.wikidataId && <WikiIntroduction key={spice.id} spice={spice} active={active} />}

      {spice.originalArticle && (
        <section className="al-wiki-section">
          <h2>站主原创图鉴 · {spice.originalArticle.title}</h2>
          <MarkdownBody source={spice.originalArticle.body} />
        </section>
      )}

      {spice.wikidataId && (
        <section className="al-ref-panel">
          <h2>资料参考</h2>
          <p><a href={`https://www.wikidata.org/wiki/${spice.wikidataId}`} target="_blank" rel="noreferrer">Wikidata · {spice.wikidataId}</a></p>
          {spice.entityDescription && <p>{spice.entityDescription}</p>}
          {spice.parentTaxonId && <p>上级分类 · <a href={`https://www.wikidata.org/wiki/${spice.parentTaxonId}`} target="_blank" rel="noreferrer">{spice.parentTaxon ?? spice.parentTaxonId}</a></p>}
          {spice.taxonRankId && <p>分类阶元 · <a href={`https://www.wikidata.org/wiki/${spice.taxonRankId}`} target="_blank" rel="noreferrer">{spice.taxonRank ?? spice.taxonRankId}</a></p>}
        </section>
      )}

      {spice.references && spice.references.length > 0 && (
        <section className="al-ref-panel">
          <h2>参考资料</h2>
          <ul>
            {spice.references.map((ref, idx) => (
              <li key={idx}>
                {ref.url ? (
                  <a href={ref.url} target="_blank" rel="noreferrer">
                    {ref.label}
                  </a>
                ) : (
                  ref.label
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {relatedRecipes.length > 0 && (
        <section className="al-section-block">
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
    </div>
  );
}
