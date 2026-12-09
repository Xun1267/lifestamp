import { useEffect, useRef, useState, type FormEvent } from "react";
import { optimizeCover } from "./epub";
import { CollectionViewSwitch } from "./CollectionViewSwitch";
import { searchCatalog, type MediaMatch } from "./catalogApi";
import type { Screening } from "./types";
import "./screenings.css";

const months = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const today = () => {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
};

function TmdbCredit() {
  return <div className="tmdb-credit" aria-label="影视资料来源">
    <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer"><img src="/tmdb-logo.svg" alt="TMDB" /></a>
    <small>This product uses the TMDB API but is not endorsed or certified by TMDB.</small>
  </div>;
}

function Poster({ src, title }: { src?: string; title: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed
    ? <img src={src} alt={`${title}海报`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : <span className="screen-placeholder">{title}</span>;
}

function ScreeningEditor({ entry, onSave, onDelete, onClose }: {
  entry?: Screening;
  onSave: (record: Screening) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MediaMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState<Omit<Screening, "id">>(() => entry ?? { title: "", kind: "series", watchedOn: today() });

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    return () => request.current?.abort();
  }, []);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 12000);
    setSearching(true);
    setSearchMessage("");
    setResults([]);
    try {
      const matches = await searchCatalog<MediaMatch>("tmdb", query.trim(), controller.signal);
      if (request.current !== controller) return;
      setResults(matches);
      if (!matches.length) setSearchMessage("没找到作品。可以换原名搜索，或在下方手动添加。");
    } catch (error) {
      if (request.current !== controller) return;
      setSearchMessage(controller.signal.aborted ? "搜索超时，请重试。" : error instanceof Error && error.name !== "TypeError" ? error.message : "暂时无法连接 TMDB，请重试或手动添加。");
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) setSearching(false);
    }
  }

  function choose(match: MediaMatch) {
    setDraft(previous => ({ ...previous, ...match }));
    setResults([]);
    setSearchMessage(`已选中 ${match.title}`);
    setError("");
  }

  async function upload(file?: File) {
    if (!file || processing) return;
    setError("");
    setProcessing(true);
    try {
      const poster = await optimizeCover(file);
      setDraft(previous => ({ ...previous, poster }));
    } catch {
      setError("无法读取这张海报，请试试 JPG、PNG 或 WebP。");
    } finally {
      setProcessing(false);
    }
  }

  function persist(action: () => void) {
    setError("");
    try {
      action();
      dialog.current?.close();
    } catch {
      setError("浏览器储存空间不足或不可用，请备份数据后释放空间再试。");
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim() || processing) return;
    persist(() => onSave({ ...draft, title: draft.title.trim(), id: entry?.id ?? crypto.randomUUID() }));
  }

  return (
    <dialog ref={dialog} className="screen-dialog" onClose={onClose} aria-labelledby="screen-editor-title"
      onPaste={event => {
        const file = [...event.clipboardData.files].find(file => file.type.startsWith("image/"));
        if (file) { event.preventDefault(); void upload(file); }
      }}>
      <div className="screen-dialog-head">
        <h2 id="screen-editor-title">{entry ? "编辑观影记录" : "添加影视"}</h2>
        <button type="button" className="screen-close" aria-label="关闭" onClick={() => dialog.current?.close()}>×</button>
      </div>
      {!entry && <div className="screen-lookup">
        <form onSubmit={search}>
          <label htmlFor="show-query">搜索电影或剧集</label>
          <div className="screen-search-row">
            <input id="show-query" type="search" autoFocus value={query} maxLength={100}
              placeholder="例如 书虫侦探 或 Knives Out" onChange={event => setQuery(event.target.value)} />
            <button className="screen-action" disabled={searching || !query.trim()}>搜索</button>
          </div>
        </form>
        {searching && <p role="status">正在搜索…</p>}
        {searchMessage && <p role="status">{searchMessage}</p>}
        {!!results.length && <ul className="screen-results">
          {results.map(match => <li key={`${match.kind}:${match.tmdbId}`}><button type="button" disabled={processing} onClick={() => choose(match)}>
            <Poster src={match.poster} title={match.title} />
            <span><strong>{match.title}</strong><small>{[match.kind === "film" ? "电影" : "剧集", match.originalTitle !== match.title && match.originalTitle, match.releaseYear].filter(Boolean).join(" · ")}</small></span>
          </button></li>)}
        </ul>}
        <TmdbCredit />
      </div>}
      <form className="screen-form" onSubmit={save}>
        <div className="screen-form-poster">
          <Poster key={draft.poster} src={draft.poster} title={draft.title || "海报"} />
          <label>选图或粘贴海报
            <input type="file" accept="image/*" disabled={processing} onChange={event => {
              void upload(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }} />
          </label>
        </div>
        <div className="screen-fields">
          <label>片名<input value={draft.title} required maxLength={150} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
          <label>类型<select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value as Screening["kind"], tmdbId: undefined, tvmazeId: undefined })}>
            <option value="series">剧集</option><option value="film">电影</option>
          </select></label>
          <label>观看日期<input type="date" required min="0001-01-01" max="9999-12-31" value={draft.watchedOn} onChange={e => setDraft({ ...draft, watchedOn: e.target.value })} /></label>
          {entry?.tvmazeId && <a href={`https://www.tvmaze.com/shows/${entry.tvmazeId}`} target="_blank" rel="noreferrer">TVmaze 资料</a>}
          {entry?.tmdbId && <a href={`https://www.themoviedb.org/${entry.kind === "film" ? "movie" : "tv"}/${entry.tmdbId}`} target="_blank" rel="noreferrer">TMDB 资料</a>}
        </div>
        {error && <p role="alert" className="screen-form-message">{error}</p>}
        <div className="screen-form-actions">
          {entry && <button type="button" className="screen-delete" disabled={processing} onClick={() =>
            confirmDelete ? persist(() => onDelete(entry.id)) : setConfirmDelete(true)
          }>{confirmDelete ? "确认移除" : "移除"}</button>}
          <button className="screen-action" disabled={processing || !draft.title.trim()}>{processing ? "处理海报中…" : entry ? "保存" : "加入展架"}</button>
        </div>
      </form>
    </dialog>
  );
}

function ScreeningRows({ entries, columns, open }: { entries: Screening[]; columns: number; open: (entry: Screening) => void }) {
  return <div className="screen-rows">
    {Array.from({ length: Math.ceil(entries.length / columns) }, (_, row) => (
      <div className="screen-rack" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} key={row}>
        {entries.slice(row * columns, (row + 1) * columns).map(entry => (
          <article key={entry.id}>
            <button className="screen-art" aria-label={`查看${entry.title}`} onClick={() => open(entry)}>
              <Poster key={entry.poster} src={entry.poster} title={entry.title} />
            </button>
            <h3>{entry.title}</h3><time dateTime={entry.watchedOn}>{entry.watchedOn.replaceAll("-", ".")}</time>
          </article>
        ))}
      </div>
    ))}
  </div>;
}

export function ScreeningsPage({ active, entries, onSave, searchOpen, closeSearch, adding, closeAdd }: {
  active: boolean;
  entries: Screening[];
  onSave: (entries: Screening[]) => void;
  searchOpen: boolean;
  closeSearch: () => void;
  adding: boolean;
  closeAdd: () => void;
}) {
  const [editor, setEditor] = useState<Screening>();
  const [overviewSelected, setOverview] = useState(false);
  const overview = overviewSelected || searchOpen;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | Screening["kind"]>("all");
  const recordedYears = entries.map(entry => entry.watchedOn.slice(0, 4));
  const years = [...new Set([today().slice(0, 4), ...recordedYears])].sort().reverse();
  const [selectedYear, setYear] = useState<string>();
  const year = selectedYear && years.includes(selectedYear) ? selectedYear : recordedYears.sort().at(-1) ?? years[0];
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    if (!active) setEditor(undefined);
  }, [active]);
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const sorted = [...entries].sort((a, b) => b.watchedOn.localeCompare(a.watchedOn));
  const visible = sorted.filter(entry => entry.watchedOn.slice(0, 4) === year);
  const seenShows = new Set<string>();
  const allTitles = sorted.filter(entry => {
    // Search results have a stable identity. Manual entries may share a title.
    const key = entry.tmdbId ? `tmdb:${entry.kind}:${entry.tmdbId}` : entry.tvmazeId ? `tvmaze:${entry.tvmazeId}` : undefined;
    if (!key) return true;
    if (seenShows.has(key)) return false;
    seenShows.add(key);
    return true;
  });
  const needle = query.trim().normalize("NFKC").toLowerCase();
  const matches = searchOpen
    ? allTitles.filter(entry => (kind === "all" || entry.kind === kind) &&
      [entry.title, entry.originalTitle].some(title => title?.normalize("NFKC").toLowerCase().includes(needle)))
    : allTitles;
  const grouped = new Map<number, Screening[]>();
  for (const entry of visible) {
    const month = Number(entry.watchedOn.slice(5, 7));
    grouped.set(month, [...(grouped.get(month) ?? []), entry]);
  }

  return (
    <div className="screen-page">
      <div className="screen-shell">
        <main className="screen-main">
          <div className="collection-view-bar">
            <CollectionViewSwitch overview={overview} onChange={value => {
              setOverview(value);
              if (!value) closeSearch();
            }} label="影视浏览方式" />
          </div>
          <div className="screen-ticket">
            <div className="screen-ticket-info">
              <h1>观影手记</h1>
              <div className="screen-year">
                {overview ? <h2 id="screen-overview-title">影视总览</h2> : (
                  <label><span aria-hidden="true">{year} <i>⌄</i></span>
                    <select aria-label="观看年份" value={year} onChange={event => setYear(event.target.value)}>
                      {years.map(option => <option value={option} key={option}>{option}</option>)}
                    </select>
                  </label>
                )}
                <span>{overview ? allTitles.length : visible.length} 部</span>
              </div>
            </div>
            <div className="screen-print" aria-hidden="true"><img src="/projector.png" alt="" /></div>
          </div>
          {overview ? <section className="screen-overview" aria-labelledby="screen-overview-title">
            {searchOpen && <div className="collection-overview-head screen-overview-head">
              <div className="screen-overview-filters">
                <input type="search" autoFocus aria-label="在影视总览中搜索" placeholder="搜片名" value={query} onChange={event => setQuery(event.target.value)} />
                <select aria-label="筛选影视类型" value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
                  <option value="all">全部类型</option><option value="series">剧集</option><option value="film">电影</option>
                </select>
              </div>
            </div>}
            {matches.length
              ? <ScreeningRows entries={matches} columns={width <= 420 ? 2 : width <= 640 ? 3 : width <= 980 ? 4 : 5} open={setEditor} />
              : <p className="screen-empty">{allTitles.length ? "没有匹配的作品" : "还没有观影记录"}</p>}
          </section> : <>
          {!visible.length && <p className="screen-empty">这一年还没有观影记录。</p>}
          {[...grouped].map(([month, items]) => (
            <section className="screen-month" key={month}>
              <div className="screen-month-label"><h2>{months[month - 1]}</h2><small>{items.length} 部</small></div>
              <ScreeningRows entries={items} columns={width <= 640 ? 2 : 3} open={setEditor} />
            </section>
          ))}
          </>}
          {entries.some(entry => entry.tvmazeId) && <footer className="screen-source">剧集资料由 <a href="https://www.tvmaze.com/" target="_blank" rel="noreferrer">TVmaze</a> 提供</footer>}
          {entries.some(entry => entry.tmdbId) && <footer className="screen-source"><TmdbCredit /></footer>}
        </main>
      </div>
      {active && (adding || editor) && <ScreeningEditor entry={adding ? undefined : editor} onClose={() => {
        if (adding) closeAdd();
        setEditor(undefined);
      }}
        onSave={record => {
          onSave([...entries.filter(entry => entry.id !== record.id), record]);
          setYear(record.watchedOn.slice(0, 4));
        }}
        onDelete={id => onSave(entries.filter(entry => entry.id !== id))} />}
    </div>
  );
}
