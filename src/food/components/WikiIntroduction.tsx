import { useEffect, useRef, useState } from "react";
import type { SpiceEntry, WikiArticle, WikiBlock } from "../foodTypes";

function Blocks({ blocks }: { blocks: WikiBlock[] }) {
  return <>{blocks.map((block, index) => {
    if (block.type === "heading") {
      return block.level === 2 ? <h3 key={index}>{block.text}</h3> : <h4 key={index}>{block.text}</h4>;
    }
    if (block.type === "list") return <ul key={index}><li>{block.text}</li></ul>;
    return <p key={index}>{block.text}</p>;
  })}</>;
}

export function WikiIntroduction({ spice, active }: { spice: SpiceEntry; active: boolean }) {
  const [article, setArticle] = useState<WikiArticle>();
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState("");
  const toggle = useRef<HTMLButtonElement>(null);
  const data = article ?? spice.wiki;
  useEffect(() => {
    if (!active || !spice.wikidataId) return;
    const controller = new AbortController();
    let fresh = false;
    fetch(`/food/wiki/${encodeURIComponent(spice.id)}.json`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Snapshot unavailable");
        return response.json();
      })
      .then(snapshot => { if (!controller.signal.aborted && !fresh) setArticle(snapshot); })
      .catch(() => {});
    fetch(`/.netlify/functions/food-wiki?id=${encodeURIComponent(spice.id)}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Update unavailable");
        return response.json();
      })
      .then(updated => {
        if (!controller.signal.aborted && Array.isArray(updated.blocks)) {
          fresh = true;
          setArticle(updated);
          setStatus("");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("当前显示已保存的百科资料。"); });
    return () => controller.abort();
  }, [spice.id, spice.wikidataId, active]);

  const intro = data?.intro ?? (spice.wikiSummary ? [{ type: "paragraph" as const, text: spice.wikiSummary }] : []);
  const remaining = data?.blocks.slice(data.intro.length) ?? [];
  function collapse() {
    if (expanded && toggle.current) {
      const top = toggle.current.getBoundingClientRect().top;
      if (top < 0) toggle.current.scrollIntoView({ block: "start" });
    }
    setExpanded(previous => !previous);
  }

  return (
    <section className="al-wiki-section">
      <div className="al-section-bar">
        <h2>Wikipedia 百科介绍</h2>
        <span className="al-muted-note">{(data?.language ?? (spice.zhTitle ? "zh" : "en")) === "zh" ? "简体中文" : "English · 英文原文"}</span>
      </div>
      {status && <p className="al-muted-note" role="status">{status}</p>}
      <div className="al-md-body"><Blocks blocks={intro} /></div>
      {remaining.length > 0 && (
        <>
          <button ref={toggle} type="button" className="al-link-arrow al-wiki-toggle" aria-expanded={expanded} onClick={collapse}>
            {expanded ? "收起" : "展开更多百科内容"}
          </button>
          <div className="al-wiki-expanded" data-expanded={expanded} inert={!expanded}>
            <div><div className="al-md-body"><Blocks blocks={remaining} /></div></div>
          </div>
        </>
      )}
      {data && (
        <p className="al-wiki-credit">
          <a href={data.url} target="_blank" rel="noreferrer">Wikipedia · {data.title}</a>
          {" · "}<a href={`${data.url.split("?")[0]}?oldid=${data.revisionId}`} target="_blank" rel="noreferrer">版本 {data.revisionId}</a>
          {" · "}<a href={data.licenseUrl} target="_blank" rel="noreferrer">{data.license}</a>
          <br />{data.modified} 原文贡献者见词条历史记录。
        </p>
      )}
    </section>
  );
}
