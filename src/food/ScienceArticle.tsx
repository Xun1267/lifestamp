import { useState } from "react";
import { MarkdownBody } from "./components/MarkdownBody";
import { recipeScienceIds } from "./utils/recipeLinks";
import { RecipeCard } from "./components/RecipeCard";
import type { PrivateRecipe, ScienceArticle as ScienceArticleType, SpiceEntry } from "./foodTypes";

export function ScienceArticle({
  section = "science",
  article,
  recipes,
  spices,
  saved,
  isRecipeSaved,
  onToggleArticleSave,
  onToggleRecipeSave,
  onNavigate,
}: {
  section?: "science" | "culture";
  article?: ScienceArticleType;
  recipes: PrivateRecipe[];
  spices: SpiceEntry[];
  saved: boolean;
  isRecipeSaved: (recipe: PrivateRecipe) => boolean;
  onToggleArticleSave?: (article: ScienceArticleType) => void;
  onToggleRecipeSave: (recipe: PrivateRecipe) => void;
  onNavigate: (path: string) => void;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const isCulture = section === "culture";
  const sectionTitle = isCulture ? "饮食文化" : "烹饪科学";
  const backPath = isCulture ? "food/world/culture" : "food/science";

  if (!article) {
    return (
      <div className="al-detail-wrap">
        <button className="al-back-btn" type="button" onClick={() => onNavigate(backPath)}>
          ← 返回{sectionTitle}
        </button>
        <div className="al-empty-box">未找到对应的{sectionTitle}文章。</div>
      </div>
    );
  }

  const relatedRecipeIds = new Set(article.relatedRecipeIds ?? []);
  const relatedRecipes = recipes.filter(
    r => relatedRecipeIds.has(r.id) || (isCulture ? r.cultureIds?.includes(article.id) : recipeScienceIds(r).has(article.id)),
  );
  const relatedSpices = (article.relatedSpiceIds ?? [])
    .map(id => spices.find(s => s.id === id))
    .filter((s): s is SpiceEntry => Boolean(s));

  const showCover = Boolean(article.coverImage) && !coverFailed;

  return (
    <div className="al-detail-wrap al-article-wrap">
      <button className="al-back-btn" type="button" onClick={() => onNavigate(backPath)}>
        ← 返回{sectionTitle}
      </button>

      <article className="al-article-sheet">
        <header className="al-article-header">
          {(article.categories.length > 0 || article.tags.length > 0) && (
            <div className="al-pill-row">
              {article.categories.map(c => (
                <span key={c} className="al-tag-terra">{c}</span>
              ))}
              {article.tags.map(t => (
                <span key={t} className="al-tag-neutral">{t}</span>
              ))}
            </div>
          )}

          <h1>{article.title}</h1>
          {article.summary && <p className="al-detail-lead">{article.summary}</p>}

          <div className="al-article-meta">
            {article.publishedAt && <span>发布于 {article.publishedAt}</span>}
            {article.updatedAt && article.updatedAt !== article.publishedAt && (
              <span>更新于 {article.updatedAt}</span>
            )}
            {onToggleArticleSave && (
              <button type="button" className="al-chip" aria-pressed={saved} onClick={() => onToggleArticleSave(article)}>
                {saved ? "♥ 已收藏" : "♡ 收藏文章"}
              </button>
            )}
          </div>
        </header>

        {showCover && (
          <div className="al-article-cover">
            <img src={article.coverImage} alt={article.title} onError={() => setCoverFailed(true)} />
          </div>
        )}

        <MarkdownBody source={article.body} />

        {article.references && article.references.length > 0 && (
          <section className="al-ref-panel">
            <h2>参考文献</h2>
            <ul>
              {article.references.map((ref, idx) => (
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
      </article>

      {relatedSpices.length > 0 && (
        <section className="al-section-block">
          <div className="al-section-bar">
            <h2 className="al-section-title">关联香料词条</h2>
          </div>
          <div className="al-connections-grid">
            {relatedSpices.map(sp => (
              <article
                key={sp.id}
                className="al-conn-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(`food/spices/${encodeURIComponent(sp.id)}`)}
                onKeyDown={e => e.key === "Enter" && onNavigate(`food/spices/${encodeURIComponent(sp.id)}`)}
              >
                <span className="al-tag-terra">{sp.category}</span>
                <h4>{sp.name} ↗</h4>
                {sp.flavorProfile && <p>{sp.flavorProfile}</p>}
              </article>
            ))}
          </div>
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
