import { useEffect, useState } from "react";
import { MarkdownBody } from "./components/MarkdownBody";
import { RecipePhotos } from "./components/RecipePhotos";
import { getCountryNameZh } from "./data/world/countries";
import { loadRecipePrep, saveRecipePrep } from "./foodStorage";
import type { PrivateRecipe, RecipeIngredient, RecipeStep, ScienceArticle, SpiceEntry } from "./foodTypes";
import { formatIngredientLine, hasScalableAmount } from "./utils/ingredients";
import { recipeScienceIds, recipeSpiceIds } from "./utils/recipeLinks";

type IndexedStep = { step: RecipeStep; index: number };

function recipePhases(steps: RecipeStep[]) {
  const phases: Array<{ name?: string; steps: IndexedStep[] }> = [];
  steps.forEach((step, index) => {
    const previous = phases.at(-1);
    if (previous && previous.name === step.phase) previous.steps.push({ step, index });
    else phases.push({ name: step.phase, steps: [{ step, index }] });
  });
  return phases;
}

function ingredientGroups(ingredients: RecipeIngredient[]) {
  const groups = new Map<string | undefined, RecipeIngredient[]>();
  for (const item of ingredients) {
    const rows = groups.get(item.group) ?? [];
    rows.push(item);
    groups.set(item.group, rows);
  }
  return groups;
}

function RecipeIngredients({ recipe, spices }: { recipe: PrivateRecipe; spices: SpiceEntry[] }) {
  const base = recipe.servings;
  const canScale = Boolean(base && base > 0 && recipe.ingredients.some(hasScalableAmount));
  const [prep, setPrep] = useState(() => loadRecipePrep(recipe.id));
  const servings = prep.servings ?? base ?? 1;
  const groups = ingredientGroups(recipe.ingredients);

  useEffect(() => {
    saveRecipePrep(recipe.id, prep);
  }, [recipe.id, prep]);

  function mark(key: string, checked: boolean) {
    setPrep(previous => ({
      ...previous,
      checked: checked ? [...previous.checked, key] : previous.checked.filter(item => item !== key),
    }));
  }

  return (
    <aside className="al-ingredients-panel al-recipe-ingredients" aria-label="食材清单">
      <div className="al-ing-panel-head">
        <h2>食材清单</h2>
        {canScale && (
          <div className="al-portion-ctrl" role="group" aria-label="份量调整">
            <button type="button" aria-label="减少份量" disabled={servings <= 1}
              onClick={() => setPrep(p => ({ ...p, servings: Math.max(1, servings - 1) }))}>−</button>
            <span>{servings} 人份</span>
            <button type="button" aria-label="增加份量"
              onClick={() => setPrep(p => ({ ...p, servings: servings + 1 }))}>+</button>
          </div>
        )}
      </div>

      {[...groups].map(([group, list], groupIndex) => (
        <section className="al-ing-group" key={group ?? ""}>
          {group && <h3>{group}</h3>}
          {list.map((item, index) => {
            const key = JSON.stringify([group, item.name, list.slice(0, index).filter(row => row.name === item.name).length]);
            const inputId = `al-ing-${groupIndex}-${index}`;
            const amount = formatIngredientLine(item, canScale ? base : undefined, servings);
            const linked = spices.filter(spice => item.spiceIds?.includes(spice.id));
            const done = prep.checked.includes(key);
            return (
              <div key={key} className={`al-ing-row ${done ? "done" : ""}`}>
                <input id={inputId} type="checkbox" aria-label={item.name} checked={done}
                  onChange={event => mark(key, event.target.checked)} />
                <div className="al-ing-name">
                  <span className="al-ing-title-line">
                    {linked.length === 1 ? (
                      <a href={`#/food/spices/${encodeURIComponent(linked[0].id)}`}>{item.name}</a>
                    ) : <label htmlFor={inputId}>{item.name}</label>}
                    {item.optional && <span className="al-ing-optional">可选</span>}
                  </span>
                  {item.note && <small className="al-ing-note">{item.note}</small>}
                  {linked.length > 1 && (
                    <small className="al-ing-note">
                      {linked.map((spice, sIdx) => (
                        <span key={spice.id}>
                          {sIdx > 0 && " · "}
                          <a href={`#/food/spices/${encodeURIComponent(spice.id)}`}>{spice.name}</a>
                        </span>
                      ))}
                    </small>
                  )}
                </div>
                {amount && <span className="al-ing-amount">{amount}</span>}
              </div>
            );
          })}
        </section>
      ))}
    </aside>
  );
}

function formatStepTimerLabel(step: RecipeStep) {
  if (step.durationOptions && step.durationOptions.length > 1) {
    return `跟做本步并计时（${step.durationOptions.map(option => option.label).join(" / ")}）`;
  }
  const seconds = step.durationSeconds;
  if (!seconds) return "跟做本步并计时";
  const unitLabel = seconds < 60
    ? `${seconds} 秒`
    : seconds % 60 === 0
      ? `${seconds / 60} 分钟`
      : `${seconds} 秒`;
  const reminderHint = step.reminders?.length ? " · 含中途提醒" : "";
  return `跟做本步并计时（${unitLabel}${reminderHint}）`;
}

export function RecipeDetail({
  recipe,
  spices,
  articles,
  cultureArticles,
  saved,
  onToggleSave,
  onNavigate,
  onStartCook,
}: {
  recipe?: PrivateRecipe;
  spices: SpiceEntry[];
  articles: ScienceArticle[];
  cultureArticles: ScienceArticle[];
  saved: boolean;
  onToggleSave: (recipe: PrivateRecipe) => void;
  onNavigate: (path: string) => void;
  onStartCook: (recipeId: string, stepIndex: number) => void;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [expandedAlts, setExpandedAlts] = useState<Record<number, boolean>>({});
  const back = <button className="al-back-btn" type="button" onClick={() => onNavigate("food/recipes")}>← 返回私房菜谱</button>;
  if (!recipe) return <div className="al-detail-wrap">{back}<p className="al-empty-box">没有找到这道私房菜谱。</p></div>;

  const phases = recipePhases(recipe.steps);
  const cityOrCountry = [recipe.countryCode && getCountryNameZh(recipe.countryCode), recipe.region, recipe.cuisine].filter(Boolean);
  const scienceIds = recipeScienceIds(recipe);
  const spiceIds = recipeSpiceIds(recipe);
  const linkedScience = articles.filter(article => scienceIds.has(article.id) || article.relatedRecipeIds?.includes(recipe.id));
  const linkedCulture = cultureArticles.filter(article => recipe.cultureIds?.includes(article.id) || article.relatedRecipeIds?.includes(recipe.id));
  const linkedSpices = spices.filter(spice => spiceIds.has(spice.id) || spice.relatedRecipeIds?.includes(recipe.id));
  const hasPhoto = Boolean(recipe.photo) && !photoFailed;
  const specs = [
    ["准备", recipe.times?.preparation],
    ["腌制", recipe.times?.marinating],
    ["烹饪", recipe.times?.cooking ?? (recipe.minutes ? `${recipe.minutes} 分钟` : undefined)],
    ["基础份量", recipe.servings ? `${recipe.servings} 人份` : undefined],
    ["难度", recipe.difficulty],
    ["烹饪方式", recipe.cookingMethod],
    ["火候", recipe.heat],
  ].filter(([, value]) => value);

  function moveToStage(index: number) {
    const anchor = document.getElementById(`al-recipe-phase-${index}`);
    anchor?.focus({ preventScroll: true });
    anchor?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return (
    <article className="al-detail-wrap al-recipe-detail">
      {back}
      <header className={`al-detail-header-card ${hasPhoto ? "" : "al-detail-header-card--text"}`}>
        {hasPhoto && (
          <figure className="al-detail-photo">
            <img
              src={recipe.photo}
              alt={recipe.photoAttribution?.caption ? `${recipe.title}（${recipe.photoAttribution.caption}）` : recipe.title}
              onError={() => setPhotoFailed(true)}
            />
            {recipe.photoAttribution && (
              <figcaption className="al-photo-attribution">
                {recipe.photoAttribution.caption && <strong>{recipe.photoAttribution.caption}</strong>}
                <span>
                  {[
                    recipe.photoAttribution.author ? `摄影：${recipe.photoAttribution.author}` : undefined,
                    recipe.photoAttribution.license,
                  ].filter(Boolean).join(" · ")}
                  {recipe.photoAttribution.sourceUrl && (
                    <>
                      {" · "}
                      <a href={recipe.photoAttribution.sourceUrl} target="_blank" rel="noreferrer">
                        {recipe.photoAttribution.sourceName || "图片来源"} ↗
                      </a>
                    </>
                  )}
                  {recipe.photoAttribution.licenseUrl && recipe.photoAttribution.license && (
                    <>
                      {" · "}
                      <a href={recipe.photoAttribution.licenseUrl} target="_blank" rel="noreferrer">
                        许可协议
                      </a>
                    </>
                  )}
                </span>
                {recipe.photoAttribution.modifications && <small>{recipe.photoAttribution.modifications}</small>}
              </figcaption>
            )}
          </figure>
        )}

        <div className="al-detail-intro">
          {cityOrCountry.length > 0 && <p className="al-recipe-kicker">{[...new Set(cityOrCountry)].join(" · ")}</p>}
          <h1 className="al-detail-title">{recipe.title}</h1>
          {(recipe.nameEn || recipe.version) && (
            <div className="al-recipe-edition">
              {recipe.nameEn && <em>{recipe.nameEn}</em>}
              {recipe.version && <span>{recipe.version}</span>}
            </div>
          )}
          {linkedCulture.length > 0 && (
            <p className="al-related-links">
              <span>关于这道菜</span>
              {linkedCulture.map(article => (
                <a key={article.id} href={`#/food/world/culture/${encodeURIComponent(article.id)}`}>{article.title}</a>
              ))}
            </p>
          )}
          {recipe.summary && <p className="al-detail-lead">{recipe.summary}</p>}
          {recipe.flavorTags && recipe.flavorTags.length > 0 && <p className="al-recipe-flavors">{recipe.flavorTags.join(" · ")}</p>}
          {specs.length > 0 && (
            <dl className="al-recipe-specs">
              {specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
          <div className="al-hero-cta-row">
            <button className="al-btn-primary" type="button" onClick={() => onStartCook(recipe.id, 0)}>进入跟做模式</button>
            <button className="al-btn-secondary" type="button" aria-pressed={saved} onClick={() => onToggleSave(recipe)}>
              {saved ? "♥ 已收藏" : "♡ 收藏菜谱"}
            </button>
          </div>
        </div>
      </header>

      {phases.length > 1 && (
        <nav className="al-phase-navigation" aria-label="制作阶段">
          {phases.map((phase, index) => (
            <button type="button" className="al-chip" key={index} onClick={() => moveToStage(index)}>
              {phase.name ?? "制作步骤"}
            </button>
          ))}
        </nav>
      )}

      <div className={`al-detail-columns ${recipe.ingredients.length ? "" : "al-detail-columns--single"}`}>
        {recipe.ingredients.length > 0 && <RecipeIngredients recipe={recipe} spices={spices} />}
        <div className="al-detail-main-col">
          {Boolean(recipe.tools?.length || recipe.substitutions?.length) && (
            <div className="al-recipe-preparation">
              {recipe.tools && recipe.tools.length > 0 && (
                <section>
                  <h2>所需工具</h2>
                  <ul>{recipe.tools.map(tool => <li key={tool}>{tool}</li>)}</ul>
                </section>
              )}
              {recipe.substitutions && recipe.substitutions.length > 0 && (
                <section>
                  <h2>食材替代</h2>
                  <ul>{recipe.substitutions.map(item => <li key={item}>{item}</li>)}</ul>
                </section>
              )}
            </div>
          )}
          {phases.length > 0 && (
            <section className="al-steps-panel">
              <h2>制作步骤</h2>
              {phases.map((phase, phaseIndex) => (
                <div className="al-recipe-phase" key={phaseIndex} id={`al-recipe-phase-${phaseIndex}`} tabIndex={-1}>
                  {phase.name && <h3>{phase.name}</h3>}
                  {phase.steps.map(({ step, index }) => {
                    const stepArticles = linkedScience.filter(article => step.scienceIds?.includes(article.id));
                    const stepPhotos = step.photos ?? (step.image ? [{ src: step.image, caption: step.caption }] : []);
                    const title = step.title ?? `步骤 ${index + 1}`;
                    const hasTimer = Boolean(step.durationSeconds || step.durationOptions?.length);
                    const altOpen = Boolean(expandedAlts[index]);
                    return (
                      <div key={index} className="al-step-item">
                        <span className="al-step-num">{String(index + 1).padStart(2, "0")}</span>
                        <div className="al-step-copy">
                          {step.title && <h4>{step.title}</h4>}
                          <MarkdownBody source={step.text} />
                          {step.note && <p className="al-step-note">{step.note}</p>}
                          {step.alternative && (
                            <div className="al-step-alt">
                              <button
                                type="button"
                                className="al-step-alt-toggle"
                                aria-expanded={altOpen}
                                onClick={() => setExpandedAlts(prev => ({ ...prev, [index]: !prev[index] }))}
                              >
                                {altOpen ? `收起${step.alternative.title} ↑` : `查看替代方法：${step.alternative.title} ↓`}
                              </button>
                              {altOpen && (
                                <div className="al-step-alt-body">
                                  <MarkdownBody source={step.alternative.text} />
                                </div>
                              )}
                            </div>
                          )}
                          {stepPhotos.length > 0 && <RecipePhotos photos={stepPhotos} label={title} />}
                          {hasTimer && (
                            <button className="al-step-timer-chip" type="button" onClick={() => onStartCook(recipe.id, index)}>
                              {formatStepTimerLabel(step)}
                            </button>
                          )}
                          {stepArticles.length > 0 && (
                            <p className="al-related-links">
                              <span>延伸阅读</span>
                              {stepArticles.map(article => (
                                <a key={article.id} href={`#/food/science/${encodeURIComponent(article.id)}`}>{article.title}</a>
                              ))}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
              {recipe.tips && recipe.tips.length > 0 && (
                <section className="al-chef-key-card">
                  <h3>烹饪要点</h3>
                  <ul>{recipe.tips.map((tip, index) => <li key={index}><MarkdownBody source={tip} /></li>)}</ul>
                </section>
              )}
            </section>
          )}

          {recipe.tastingNotes && (
            <section className="al-logs-panel">
              <h2>风味记录</h2>
              <MarkdownBody source={recipe.tastingNotes} />
            </section>
          )}
          {recipe.cookingLogs && recipe.cookingLogs.length > 0 && (
            <section className="al-logs-panel">
              <h2>制作记录</h2>
              <div className="al-logs-list">
                {recipe.cookingLogs.map((log, index) => (
                  <div className="al-log-entry" key={index}>
                    {log.date && <time className="al-log-date">{log.date}</time>}
                    {log.notes && <MarkdownBody source={log.notes} />}
                    {log.adjustments && <p className="al-log-adjust">调整记录：{log.adjustments}</p>}
                    {log.photos && log.photos.length > 0 && <RecipePhotos photos={log.photos} label="制作记录" />}
                  </div>
                ))}
              </div>
            </section>
          )}

          {(linkedSpices.length > 0 || linkedScience.length > 0 || linkedCulture.length > 0) && (
            <section className="al-ref-panel">
              <h2>相关知识</h2>
              <ul>
                {linkedCulture.map(item => <li key={`culture:${item.id}`}><a href={`#/food/world/culture/${encodeURIComponent(item.id)}`}>{item.title}</a></li>)}
                {linkedSpices.map(item => <li key={`spice:${item.id}`}><a href={`#/food/spices/${encodeURIComponent(item.id)}`}>{item.name}</a></li>)}
                {linkedScience.map(item => <li key={`science:${item.id}`}><a href={`#/food/science/${encodeURIComponent(item.id)}`}>{item.title}</a></li>)}
              </ul>
            </section>
          )}
          {recipe.references && recipe.references.length > 0 && (
            <section className="al-ref-panel">
              <h2>配方参考资料</h2>
              <ul>
                {recipe.references.map((ref, index) => (
                  <li key={index}>{ref.url ? <a href={ref.url} target="_blank" rel="noreferrer">{ref.label}</a> : ref.label}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </article>
  );
}
