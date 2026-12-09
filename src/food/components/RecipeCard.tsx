import { useState } from "react";
import { RecipeCover } from "./RecipeCover";
import type { PrivateRecipe } from "../foodTypes";

export function RecipeCard({
  recipe,
  saved,
  onToggleSave,
  onOpen,
}: {
  recipe: PrivateRecipe;
  saved: boolean;
  onToggleSave: () => void;
  onOpen: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = Boolean(recipe.photo) && !imgFailed;
  const metaParts = [recipe.region, ...recipe.categories].filter(Boolean);

  return (
    <article className="al-recipe-card">
      <div className="al-card-photo" onClick={onOpen} role="link" aria-label={`查看${recipe.title}`} tabIndex={0} onKeyDown={e => e.key === "Enter" && onOpen()}>
        {showPhoto ? (
          <img src={recipe.photo} alt={recipe.title} loading="lazy" onError={() => setImgFailed(true)} />
        ) : (
          <RecipeCover recipe={recipe} />
        )}
        {showPhoto && recipe.photoAttribution?.caption && (
          <span className="al-card-ref-pill">{recipe.photoAttribution.caption}</span>
        )}
        {recipe.times?.cooking && showPhoto && <span className="al-card-time-pill">烹饪 {recipe.times.cooking}</span>}
        {!recipe.times?.cooking && recipe.minutes && recipe.minutes > 0 && (
          <span className="al-card-time-pill">{recipe.minutes} 分钟</span>
        )}
      </div>

      <button
        type="button"
        className={`al-fav-btn ${saved ? "saved" : ""}`}
        aria-label={saved ? `取消收藏${recipe.title}` : `收藏${recipe.title}`}
        aria-pressed={saved}
        onClick={event => {
          event.stopPropagation();
          onToggleSave();
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.8 8.5c0 4.7-8.8 10-8.8 10s-8.8-5.3-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z" />
        </svg>
      </button>

      <div className="al-card-body" onClick={onOpen} role="link" tabIndex={0} onKeyDown={e => e.key === "Enter" && onOpen()}>
        {(metaParts.length > 0 || recipe.heat) && (
          <div className="al-card-tags">
            {metaParts.slice(0, 2).map((part, idx) => (
              <span key={part}>
                {idx > 0 && <span className="al-sep"> · </span>}
                {part}
              </span>
            ))}
            {recipe.heat && (
              <>
                {metaParts.length > 0 && <span className="al-sep"> · </span>}
                <span className="al-heat">{recipe.heat}</span>
              </>
            )}
          </div>
        )}
        <h3 className="al-card-title">{recipe.title}</h3>
        {recipe.nameEn && <p className="al-card-en">{recipe.nameEn}</p>}
        {recipe.summary && <p className="al-card-summary">{recipe.summary}</p>}
      </div>
    </article>
  );
}
