import { useEffect, useMemo, useState } from "react";
import { getCountryNameZh } from "./data/world/countries";
import { loadWorldAttributions } from "./foodCatalogApi";
import type { SpiceEntry, WorldAttributionRecord, WorldAttributionsPayload, WorldDish } from "./foodTypes";
import { getSpiceDisplayName } from "./utils/spiceSearch";

type FilterMode = "all" | "image" | "wiki";

function DishAttributionBlock({
  dish,
  record,
  onOpenDish,
}: {
  dish: WorldDish;
  record?: WorldAttributionRecord;
  onOpenDish: () => void;
}) {
  const countryZh = dish.countryCode ? getCountryNameZh(dish.countryCode) : undefined;
  const attributionText = record?.attribution || dish.attribution;

  return (
    <article className="al-attr-item">
      <div className="al-attr-item-head">
        <div>
          <h3>
            <button type="button" className="al-inline-title-btn" onClick={onOpenDish}>
              {dish.nameZh || dish.name}
            </button>
          </h3>
          <p className="al-attr-item-sub">
            {[
              dish.nameZh && dish.nameZh !== dish.name ? dish.name : undefined,
              countryZh,
              dish.cuisineZh && dish.cuisineZh !== countryZh ? dish.cuisineZh : undefined,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className="al-tag-neutral">{dish.license}</span>
      </div>

      <dl className="al-attr-dl">
        <div>
          <dt>数据来源与编号</dt>
          <dd>
            {dish.source} · <code>{dish.sourceId}</code>
          </dd>
        </div>
        <div>
          <dt>原始链接</dt>
          <dd>
            <a href={dish.sourceUrl} target="_blank" rel="noreferrer">
              {dish.sourceUrl}
            </a>
          </dd>
        </div>
        <div>
          <dt>数据署名</dt>
          <dd>{attributionText}</dd>
        </div>
        {dish.image && (
          <div>
            <dt>图片署名与许可</dt>
            <dd>
              {record?.imageIsAi ? (
                <span>AI 生成图像（非真实菜品摄影）</span>
              ) : (
                <span>真实摄影 / 公开图库</span>
              )}
              {record?.imageCredit && ` · ${record.imageCredit}`}
              {!record?.imageCredit && record?.imageFilename && ` · 文件：${record.imageFilename}`}
              {record?.imageLicense && ` · 许可：${record.imageLicense}`}
              {record?.imageSourceUrl && (
                <>
                  {" · "}
                  <a href={record.imageSourceUrl} target="_blank" rel="noreferrer">
                    查看图片出处 ↗
                  </a>
                </>
              )}
            </dd>
          </div>
        )}
        {(record?.wikiUrl || dish.wikiUrl) && (
          <div>
            <dt>维基百科词条</dt>
            <dd>
              <a href={record?.wikiUrl || dish.wikiUrl} target="_blank" rel="noreferrer">
                {record?.wikiTitle || dish.zhTitle || dish.enTitle || "原词条"} ↗
              </a>
              {record?.wikiLang && `（${record.wikiLang === "zh" ? "中文" : "英文"}）`}
              {record?.wikiRevisionAt && ` · 版本日期 ${record.wikiRevisionAt.slice(0, 10)}`}
              {` · 许可：${record?.wikiLicense || "CC BY-SA 4.0"}`}
              {record?.wikiModified && ` · ${record.wikiModified}`}
            </dd>
          </div>
        )}
        {dish.references && dish.references.length > 0 && (
          <div>
            <dt>原始参考文献</dt>
            <dd className="al-attr-ref-links">
              {dish.references.map((url, idx) => (
                <a key={idx} href={url} target="_blank" rel="noreferrer">
                  {url}
                </a>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </article>
  );
}

export function WorldAttributionsPage({
  active,
  focusedDishId,
  dishes,
  byId,
  spices = [],
  loadingCorpus,
  corpusError,
  onRetryCorpus,
  onNavigate,
}: {
  active: boolean;
  focusedDishId?: string;
  dishes: WorldDish[];
  byId: Map<string, WorldDish>;
  spices?: SpiceEntry[];
  loadingCorpus: boolean;
  corpusError: string;
  onRetryCorpus: () => void;
  onNavigate: (path: string) => void;
}) {
  const [payload, setPayload] = useState<WorldAttributionsPayload>();
  const [attrError, setAttrError] = useState("");
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [visibleCount, setVisibleCount] = useState(30);
  const [spiceVisibleCount, setSpiceVisibleCount] = useState(20);
  const [spiceQuery, setSpiceQuery] = useState("");

  useEffect(() => {
    if (!active || payload) return;
    let current = true;
    setAttrError("");
    loadWorldAttributions()
      .then(data => {
        if (current) setPayload(data);
      })
      .catch(() => {
        if (current) setAttrError("未能加载详细图片与词条授权索引。");
      });
    return () => {
      current = false;
    };
  }, [active, payload]);

  useEffect(() => {
    setVisibleCount(30);
  }, [query, filterMode]);

  const focusedDish = focusedDishId ? byId.get(focusedDishId) : undefined;
  const entries = payload?.entries ?? {};
  const needle = query.trim().normalize("NFKC").toLowerCase();

  const filteredDishes = useMemo(() => {
    return dishes.filter(dish => {
      const rec = entries[dish.id];
      if (filterMode === "image" && !dish.image) return false;
      if (filterMode === "wiki" && !rec?.wikiUrl && !dish.wikiUrl) return false;
      if (!needle) return true;
      return [
        dish.id,
        dish.sourceId,
        dish.nameZh,
        dish.name,
        dish.license,
        dish.attribution,
        rec?.attribution,
        rec?.imageCredit,
        rec?.imageFilename,
        rec?.imageLicense,
        rec?.wikiTitle,
      ]
        .filter(Boolean)
        .some(v => String(v).normalize("NFKC").toLowerCase().includes(needle));
    });
  }, [dishes, entries, filterMode, needle]);

  const visibleDishes = filteredDishes.slice(0, visibleCount);
  const copperSource = payload?.sources.copper;
  const forkueSource = payload?.sources.forkue;

  const spiceNeedle = spiceQuery.trim().normalize("NFKC").toLowerCase();
  const filteredSpices = useMemo(() => {
    return spices.filter(spice => {
      if (!spiceNeedle) return true;
      const imageMeta = [
        ...(spice.images ?? []).flatMap(img => [img.attribution.filename, img.attribution.author, img.attribution.license]),
        spice.imageAttribution?.filename,
        spice.imageAttribution?.author,
        spice.imageAttribution?.license,
      ];
      return [
        spice.id,
        getSpiceDisplayName(spice),
        spice.name,
        spice.nameEn,
        ...(spice.displayMeta?.aliases ?? []),
        spice.wikidataId,
        spice.enTitle,
        spice.zhTitle,
        ...imageMeta,
      ]
        .filter(Boolean)
        .some(v => String(v).normalize("NFKC").toLowerCase().includes(spiceNeedle));
    });
  }, [spices, spiceNeedle]);
  const visibleSpices = filteredSpices.slice(0, spiceVisibleCount);

  return (
    <div className="al-page al-attr-page">
      <div className="al-attr-nav-row">
        <button className="al-back-btn" type="button" onClick={() => onNavigate("food/world")}>
          ← 返回世界风味
        </button>
        {focusedDish && (
          <button
            className="al-back-btn"
            type="button"
            onClick={() => onNavigate(`food/world/dish/${encodeURIComponent(focusedDish.id)}`)}
          >
            ← 返回「{focusedDish.nameZh || focusedDish.name}」
          </button>
        )}
      </div>

      <div className="al-section-bar">
        <div>
          <h1 className="al-page-title">资料与授权</h1>
          <p className="al-page-lead">
            集中整理世界风味模块所使用的开放数据集、图片作者署名、维基百科词条引用及相应许可证说明。
          </p>
        </div>
      </div>

      {focusedDish && (
        <section className="al-attr-focused" aria-label="当前菜肴授权记录">
          <div className="al-section-bar" style={{ marginBottom: 14 }}>
            <h2 className="al-section-title" style={{ fontSize: 24 }}>当前查阅条目授权信息</h2>
          </div>
          <DishAttributionBlock
            dish={focusedDish}
            record={entries[focusedDish.id]}
            onOpenDish={() => onNavigate(`food/world/dish/${encodeURIComponent(focusedDish.id)}`)}
          />
        </section>
      )}

      <section className="al-attr-overview" aria-label="开放数据集与授权汇总">
        <article className="al-attr-summary-card">
          <h2>Copper — traditional dishes of the world</h2>
          <p>
            提供世界各国家与地区的传统菜肴索引、主要食材及参考链接（共 {copperSource?.count ?? 586} 条）。
          </p>
          <p className="al-attr-meta-line">
            授权协议：{copperSource?.license || "CC-BY-4.0"}
            {copperSource?.version ? ` · 版本 ${copperSource.version}` : ""}
            {copperSource?.updated ? ` · 更新 ${copperSource.updated}` : ""}
            {" · "}
            <a href={copperSource?.url || "https://copperapp.app/data/"} target="_blank" rel="noreferrer">
              原始项目主页 ↗
            </a>
          </p>
        </article>

        <article className="al-attr-summary-card">
          <h2>Forkue Open Recipe Index</h2>
          <p>
            提供开放菜谱索引、结构化食材用量、制作耗时、参考份量与营养估算（共 {forkueSource?.count ?? 2672} 条）。
          </p>
          <p className="al-attr-meta-line">
            授权协议：{forkueSource?.license || "CC-BY-4.0"}
            {forkueSource?.built ? ` · 构建 ${forkueSource.built}` : ""}
            {" · "}
            <a href={forkueSource?.url || "https://forkue.com/developers/"} target="_blank" rel="noreferrer">
              原始项目主页 ↗
            </a>
          </p>
        </article>

        <article className="al-attr-summary-card">
          <h2>Wikidata 与维基百科（Wikipedia）</h2>
          <p>
            结构化实体对齐使用 Wikidata（CC0）；词条导览与背景正文摘录自中文及英文维基百科，并保留原条目链接与版本记录。
          </p>
          <p className="al-attr-meta-line">
            授权协议：CC BY-SA 4.0（维基百科）/ CC0（Wikidata） · 本站仅作中文导览整理与片段呈现，不改变原词条许可。
          </p>
        </article>

        <article className="al-attr-summary-card">
          <h2>图片署名与本地化说明</h2>
          <p>
            世界风味菜肴配图均采自 Wikimedia Commons 公开图库并注明原作者与许可证；原数据集标注为 AI 生成的配图已在接入时剔除，不作为真实菜品摄影展示。
          </p>
          <p className="al-attr-meta-line">
            菜名、菜系与食材清单由本地静态词典与人工校对完成；未翻译的英文简介及英文百科正文保留原文并按需展开，不编造替代文本。
          </p>
        </article>
      </section>

      <section className="al-section-block" aria-label="条目级来源与图片署名名录">
        <div className="al-section-bar">
          <h2 className="al-section-title">条目授权与署名名录</h2>
          <div className="al-world-filter-bar">
            <input
              type="search"
              className="al-inline-search"
              placeholder="按菜名、ID、图片作者或许可证检索…"
              aria-label="检索条目授权与署名"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            <div className="al-chip-group" role="group" aria-label="筛选授权类型">
              <button
                type="button"
                className={`al-chip ${filterMode === "all" ? "active" : ""}`}
                onClick={() => setFilterMode("all")}
              >
                全部（{dishes.length}）
              </button>
              <button
                type="button"
                className={`al-chip ${filterMode === "image" ? "active" : ""}`}
                onClick={() => setFilterMode("image")}
              >
                含图片署名
              </button>
              <button
                type="button"
                className={`al-chip ${filterMode === "wiki" ? "active" : ""}`}
                onClick={() => setFilterMode("wiki")}
              >
                含百科词条
              </button>
            </div>
          </div>
        </div>

        {corpusError ? (
          <div className="al-empty-box" role="alert">
            <p>{corpusError}</p>
            <button type="button" className="al-btn-secondary" onClick={onRetryCorpus}>
              重新加载
            </button>
          </div>
        ) : loadingCorpus && dishes.length === 0 ? (
          <div className="al-empty-box">正在加载条目授权索引…</div>
        ) : (
          <>
            {attrError && <p className="al-muted-note" style={{ marginBottom: 12 }}>{attrError}</p>}
            <p className="al-muted-note" style={{ marginBottom: 16 }}>
              当前匹配 {filteredDishes.length} 条记录，展示前 {visibleDishes.length} 条。
            </p>
            {visibleDishes.length > 0 ? (
              <div className="al-attr-list">
                {visibleDishes.map(dish => (
                  <DishAttributionBlock
                    key={dish.id}
                    dish={dish}
                    record={entries[dish.id]}
                    onOpenDish={() => onNavigate(`food/world/dish/${encodeURIComponent(dish.id)}`)}
                  />
                ))}
              </div>
            ) : (
              <div className="al-empty-box">没有找到匹配的授权记录。</div>
            )}

            {visibleDishes.length < filteredDishes.length && (
              <div className="al-attr-more">
                <button
                  type="button"
                  className="al-btn-secondary"
                  onClick={() => setVisibleCount(c => c + 40)}
                >
                  继续加载（剩余 {filteredDishes.length - visibleDishes.length} 条）
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {spices.length > 0 && (
        <section className="al-section-block" aria-label="香料图鉴图片与百科授权名录">
          <div className="al-section-bar">
            <h2 className="al-section-title">香料图鉴授权与图片署名（{filteredSpices.length}）</h2>
            <input
              type="search"
              className="al-inline-search"
              placeholder="按香料名、ID、图片作者或许可证检索…"
              aria-label="检索香料图鉴授权与署名"
              value={spiceQuery}
              onChange={e => {
                setSpiceQuery(e.target.value);
                setSpiceVisibleCount(20);
              }}
            />
          </div>

          <div className="al-attr-list">
            {visibleSpices.map(spice => {
              const assets = spice.images && spice.images.length > 0
                ? spice.images
                : (spice.image && spice.imageAttribution
                    ? [{ src: spice.image, role: "culinary" as const, attribution: spice.imageAttribution }]
                    : []);
              return (
                <article key={spice.id} className="al-attr-item">
                  <div className="al-attr-item-head">
                    <div>
                      <h3>
                        <button
                          type="button"
                          className="al-inline-title-btn"
                          onClick={() => onNavigate(`food/spices/${encodeURIComponent(spice.id)}`)}
                        >
                          {getSpiceDisplayName(spice)}
                        </button>
                      </h3>
                      <p className="al-attr-item-sub">
                        {[spice.nameEn, spice.category, spice.wikidataId].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="al-tag-neutral">{assets.length} 张本地图</span>
                  </div>
                  <dl className="al-attr-dl">
                    {spice.wikidataId && (
                      <div>
                        <dt>Wikidata / 维基</dt>
                        <dd>
                          <a href={`https://www.wikidata.org/wiki/${spice.wikidataId}`} target="_blank" rel="noreferrer">
                            {spice.wikidataId} ↗
                          </a>
                          {spice.wiki?.url && (
                            <>
                              {" · "}
                              <a href={spice.wiki.url} target="_blank" rel="noreferrer">
                                {spice.wiki.title}（{spice.wiki.license}）↗
                              </a>
                            </>
                          )}
                        </dd>
                      </div>
                    )}
                    {assets.length > 0 && (
                      <div>
                        <dt>图片署名与许可</dt>
                        <dd className="al-attr-ref-links">
                          {assets.map(asset => (
                            <span key={asset.src}>
                              {asset.label || asset.role} · {asset.attribution.filename} · 作者：{asset.attribution.author} · 许可：
                              <a href={asset.attribution.licenseUrl} target="_blank" rel="noreferrer">
                                {asset.attribution.license}
                              </a>
                              {" · "}
                              <a href={asset.attribution.sourceUrl} target="_blank" rel="noreferrer">
                                Commons ↗
                              </a>
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                  </dl>
                </article>
              );
            })}
          </div>

          {visibleSpices.length < filteredSpices.length && (
            <div className="al-attr-more">
              <button
                type="button"
                className="al-btn-secondary"
                onClick={() => setSpiceVisibleCount(c => c + 30)}
              >
                继续加载香料记录（剩余 {filteredSpices.length - visibleSpices.length} 条）
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
