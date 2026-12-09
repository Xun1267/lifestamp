import { useState } from "react";
import type { RecipePhoto } from "../foodTypes";
import { FoodDialog } from "./FoodDialog";
import { FoodImage } from "./FoodImage";

export function RecipePhotos({
  photos,
  label,
  followAlong = false,
}: {
  photos: RecipePhoto[];
  label: string;
  followAlong?: boolean;
}) {
  const [selected, setSelected] = useState<number>();
  const index = selected ?? 0;
  const canBrowse = photos.length > 1;
  const current = photos[index];
  if (!current) return null;

  const browse = canBrowse && (
    <div className="al-photo-controls" aria-label="图片浏览">
      <button type="button" className="al-chip" onClick={() => setSelected(index - 1)} disabled={index === 0}>上一张</button>
      <span aria-live="polite">{index + 1} / {photos.length}</span>
      <button type="button" className="al-chip" onClick={() => setSelected(index + 1)} disabled={index === photos.length - 1}>下一张</button>
    </div>
  );
  const caption = current.caption || `${label} · 图片 ${index + 1}`;

  if (followAlong) {
    return (
      <div className="al-recipe-photos">
        <figure className="al-step-figure">
          <FoodImage src={current.src} alt={caption} />
          {current.caption && <figcaption>{current.caption}</figcaption>}
        </figure>
        {browse}
      </div>
    );
  }

  return (
    <div className="al-recipe-photos">
      {photos.map((photo, photoIndex) => {
        const alt = photo.caption || `${label} · 图片 ${photoIndex + 1}`;
        return (
          <figure key={`${photo.src}-${photoIndex}`} className="al-step-figure">
            <button type="button" className="al-photo-zoom" aria-label={`放大${alt}`} onClick={() => setSelected(photoIndex)}>
              <FoodImage src={photo.src} alt={alt} />
            </button>
            {photo.caption && <figcaption>{photo.caption}</figcaption>}
          </figure>
        );
      })}
      {selected !== undefined && (
        <FoodDialog titleId="al-recipe-photo-title" onClose={() => setSelected(undefined)}>
          <div className="al-dialog al-photo-dialog">
            <div className="al-dialog-head">
              <h2 id="al-recipe-photo-title">{caption}</h2>
              <button data-initial-focus className="al-close-x" type="button" aria-label="关闭图片" onClick={() => setSelected(undefined)}>✕</button>
            </div>
            <FoodImage src={current.src} alt={caption} />
            {browse}
          </div>
        </FoodDialog>
      )}
    </div>
  );
}
