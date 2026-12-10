import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { categoryColors, initialLibrary } from "./data";
import { searchCatalog, type BookMatch } from "./catalogApi";
import { optimizeCover, parseEpub } from "./epub";
import { BackupPanel } from "./BackupPanel";
import { ScreeningsPage } from "./ScreeningsPage";
import { CollectionViewSwitch } from "./CollectionViewSwitch";
import { signInOwner, useCloudLibrary } from "./cloudLibrary";
import type { FoodSubRoute } from "./food/foodTypes";
import type { PdfPagePreview } from "./pdf";
import type {
  CollectionModule,
  CoverStyle,
  DatePrecision,
  Edition,
  LibraryData,
  ReadingBlock,
  ReadingRecord,
  Route,
  Screening,
  Work,
} from "./types";

const loadFoodPage = () => import("./food/FoodPage");
const FoodPage = lazy(loadFoodPage);

const STORE_KEY = "reading-time-shelf-v2";
const RETIRED_STORE_KEYS = ["reading-time-shelf-v1"];
const currentYear = new Date().getFullYear();
const monthNames = [
  "时间未详",
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
];
const monthEnglish = [
  "DATE UNKNOWN",
  "JANUARY",
  "FEBRUARY",
  "MARCH",
  "APRIL",
  "MAY",
  "JUNE",
  "JULY",
  "AUGUST",
  "SEPTEMBER",
  "OCTOBER",
  "NOVEMBER",
  "DECEMBER",
];

type RecordItem = {
  record: ReadingRecord;
  edition: Edition;
  work: Work;
};

type ManualSeed = {
  title?: string;
  author?: string;
  category?: string;
  tags?: string[];
  coverStyle?: CoverStyle;
  coverImage?: string;
  isbn?: string;
};

function loadLibrary(): LibraryData {
  try {
    RETIRED_STORE_KEYS.forEach((key) => localStorage.removeItem(key));
    const stored = localStorage.getItem(STORE_KEY);
    if (!stored) return initialLibrary;
    const parsed = JSON.parse(stored) as LibraryData;
    if (!Array.isArray(parsed.works) || !Array.isArray(parsed.readingRecords)) {
      return initialLibrary;
    }
    return parsed;
  } catch {
    return initialLibrary;
  }
}

function decodeSegment(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseFoodSubRoute(path: string): FoodSubRoute {
  const sub = path.replace(/^food\/?/, "");
  if (!sub) return { view: "home" };
  if (sub === "recipes") return { view: "recipes" };
  if (sub.startsWith("recipes/")) return { view: "recipe", id: decodeSegment(sub.slice(8)) };
  if (sub === "world") return { view: "world" };
  if (sub === "world/culture") return { view: "culture" };
  if (sub.startsWith("world/culture/")) return { view: "cultureArticle", id: decodeSegment(sub.slice(14)) };
  if (sub.startsWith("world/dish/")) return { view: "worldDish", id: decodeSegment(sub.slice(11)) };
  if (sub.startsWith("world/")) return { view: "world", countryCode: decodeSegment(sub.slice(6)).toUpperCase() };
  if (sub === "spices") return { view: "spices" };
  if (sub.startsWith("spices/")) return { view: "spice", id: decodeSegment(sub.slice(7)) };
  if (sub === "science") return { view: "science" };
  if (sub.startsWith("science/")) return { view: "article", id: decodeSegment(sub.slice(8)) };
  if (sub === "favourites") return { view: "favourites" };
  if (sub === "attributions") return { view: "attributions" };
  if (sub.startsWith("attributions/")) return { view: "attributions", dishId: decodeSegment(sub.slice(13)) };
  return { view: "home" };
}

function parseRoute(): Route {
  const path = window.location.hash.replace(/^#\/?/, "");
  if (path.startsWith("book/")) return { page: "book", id: path.slice(5) };
  if (path === "categories") return { page: "categories" };
  if (path === "tags") return { page: "tags" };
  if (path === "review") return { page: "review" };
  if (path === "manual") return { page: "manual" };
  if (path === "import") return { page: "import" };
  if (path === "catalog") return { page: "catalog" };
  if (path === "backup") return { page: "backup" };
  if (path === "screenings") return { page: "screenings" };
  if (path === "food" || path.startsWith("food/")) return { page: "food", sub: parseFoodSubRoute(path) };
  return { page: "shelf" };
}

function moduleOfRoute(route: Route): CollectionModule {
  if (route.page === "screenings") return "screenings";
  if (route.page === "food") return "food";
  return "books";
}

function foodSubRouteToPath(sub: FoodSubRoute): string {
  switch (sub.view) {
    case "home":
      return "food";
    case "recipes":
      return "food/recipes";
    case "recipe":
      return `food/recipes/${encodeURIComponent(sub.id)}`;
    case "world":
      return sub.countryCode ? `food/world/${encodeURIComponent(sub.countryCode)}` : "food/world";
    case "worldDish":
      return `food/world/dish/${encodeURIComponent(sub.id)}`;
    case "culture":
      return "food/world/culture";
    case "cultureArticle":
      return `food/world/culture/${encodeURIComponent(sub.id)}`;
    case "spices":
      return "food/spices";
    case "spice":
      return `food/spices/${encodeURIComponent(sub.id)}`;
    case "science":
      return "food/science";
    case "article":
      return `food/science/${encodeURIComponent(sub.id)}`;
    case "favourites":
      return "food/favourites";
    case "attributions":
      return sub.dishId ? `food/attributions/${encodeURIComponent(sub.dishId)}` : "food/attributions";
  }
}

function routeToPath(route: Route): string {
  if (route.page === "shelf") return "";
  if (route.page === "book") return `book/${route.id}`;
  if (route.page === "food") return foodSubRouteToPath(route.sub);
  return route.page;
}

function navigate(path: string) {
  const hash = `#/${path}`;
  if (window.location.hash === hash) {
    window.scrollTo({ top: 0, behavior: "instant" });
  } else {
    window.location.hash = hash;
  }
}

function Icon({ name }: { name: "book" | "search" | "plus" | "close" | "upload" | "chevron" | "more" }) {
  return <svg className="ui-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "book" ? <path d="M12 6v14M3 4.5c3-.8 6-.3 9 1.5 3-1.8 6-2.3 9-1.5V19c-3-.8-6-.3-9 1.5-3-1.8-6-2.3-9-1.5Z" /> : null}
    {name === "search" ? <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></> : null}
    {name === "plus" ? <path d="M12 5v14M5 12h14" /> : null}
    {name === "close" ? <path d="m6 6 12 12M18 6 6 18" /> : null}
    {name === "upload" ? <path d="M12 16V3m-4 4 4-4 4 4M4 15v5h16v-5" /> : null}
    {name === "chevron" ? <path d="m8 10 4 4 4-4" /> : null}
    {name === "more" ? <path d="M5 12h.01m6.99 0h.01m6.99 0h.01" strokeWidth="3" /> : null}
  </svg>;
}

function getRecordItems(library: LibraryData): RecordItem[] {
  const editions = new Map(library.editions.map(edition => [edition.id, edition]));
  const works = new Map(library.works.map(work => [work.id, work]));
  return library.readingRecords.flatMap((record) => {
    const edition = editions.get(record.editionId);
    if (!edition) return [];
    const work = works.get(edition.workId);
    return work ? [{ record, edition, work }] : [];
  });
}

function yearOf(record: ReadingRecord) {
  return Number(record.finishedAt.slice(0, 4));
}

function monthOf(record: ReadingRecord) {
  if (record.datePrecision === "year") return 0;
  return Number(record.finishedAt.slice(5, 7)) || 0;
}

function formatDate(record: ReadingRecord) {
  return record.finishedAt.replaceAll("-", ".");
}

function formatRange(record: ReadingRecord) {
  if (!record.startedAt) return formatDate(record);
  return `${record.startedAt.replaceAll("-", ".")} — ${formatDate(record)}`;
}

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function titleIdentity(title: string) {
  return title
    .normalize("NFKC")
    .replace(/\[[^\]]+\].*$/, "")
    .replace(/[_\s·・]/g, "")
    .toLowerCase();
}

function randomCover(title: string): CoverStyle {
  const palette = [
    ["#d8d0bd", "#24211d", "#963f35"],
    ["#becdc7", "#21302b", "#e9e0c9"],
    ["#dec9bc", "#362a29", "#f4ece0"],
    ["#c6c5b5", "#202521", "#7e4938"],
    ["#d9cfaa", "#312a1d", "#985044"],
  ];
  const index = [...title].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length;
  return {
    background: palette[index][0],
    ink: palette[index][1],
    accent: palette[index][2],
    mark: title.slice(0, 1).toUpperCase(),
    ratio: 0.64 + (index % 4) * 0.025,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function addBookToLibrary(
  library: LibraryData,
  input: {
    title: string;
    author?: string;
    category?: string;
    tags?: string[];
    finishedAt: string;
    datePrecision: DatePrecision;
    startedAt?: string;
    coverImage?: string;
    coverStyle?: CoverStyle;
    publisher?: string;
    isbn?: string;
  },
) {
  const workId = uid("work");
  const editionId = uid("edition");
  const recordId = uid("reading");
  const work: Work = {
    id: workId,
    title: input.title.trim(),
    author: input.author?.trim(),
    category: input.category?.trim(),
    tags: input.tags ?? [],
    coverStyle: input.coverStyle ?? randomCover(input.title),
  };
  const edition: Edition = {
    id: editionId,
    workId,
    publisher: input.publisher?.trim(),
    isbn: input.isbn?.trim(),
    coverImage: input.coverImage,
  };
  const record: ReadingRecord = {
    id: recordId,
    editionId,
    readingNumber: 1,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    datePrecision: input.datePrecision,
  };
  return {
    library: {
      ...library,
      works: [...library.works, work],
      editions: [...library.editions, edition],
      readingRecords: [...library.readingRecords, record],
    },
    workId,
    record,
  };
}

function BookCover({
  work,
  edition,
  readingNumber,
  large = false,
}: {
  work: Work;
  edition?: Edition;
  readingNumber?: number;
  large?: boolean;
}) {
  const [failedCover, setFailedCover] = useState<string>();
  const coverImage = edition?.coverImage !== failedCover ? edition?.coverImage : undefined;
  const style = {
    "--cover-bg": work.coverStyle.background,
    "--cover-ink": work.coverStyle.ink,
    "--cover-accent": work.coverStyle.accent,
    "--cover-ratio": work.coverStyle.ratio,
    viewTransitionName: `cover-${work.id}`,
  } as CSSProperties;

  return (
    <div className={`book-cover ${coverImage ? "book-cover--image" : ""} ${large ? "book-cover--large" : ""}`} style={style}>
      {coverImage ? (
        <img src={coverImage} alt={`${work.title}封面`} loading={large ? "eager" : "lazy"} referrerPolicy="no-referrer" onError={() => setFailedCover(coverImage)} />
      ) : (
        <>
          <span className="cover-rule" />
          <span className="cover-mark" aria-hidden="true">{work.coverStyle.mark}</span>
          <span className="cover-title">{work.title}</span>
          <span className="cover-author">{work.author}</span>
        </>
      )}
      {readingNumber && readingNumber > 1 ? (
        <span className="reread-mark">↻ {readingNumber}</span>
      ) : null}
    </div>
  );
}

function ShelfBook({ item, highlight, showDate }: { item: RecordItem; highlight?: boolean; showDate?: boolean }) {
  return (
    <article className={`book-slot ${highlight ? "book-slot--new" : ""}`}>
      <button className="book-link" aria-label={item.work.title} onClick={() => navigate(`book/${item.work.id}`)}>
        <div className="book-cover-wrap">
          <BookCover
            work={item.work}
            edition={item.edition}
            readingNumber={item.record.readingNumber}
          />
        </div>
        <span className="book-title" title={item.work.title}>{item.work.title}</span>
      </button>
      {showDate && <time className="shelf-overview-date" dateTime={item.record.finishedAt}>{formatDate(item.record)}</time>}
    </article>
  );
}

function MonthShelf({
  month,
  items,
  highlightId,
}: {
  month: number;
  items: RecordItem[];
  highlightId?: string;
}) {
  return (
    <section className="month-section">
      <header className="month-heading">
        <h2>{monthNames[month]}</h2>
        <p>{monthEnglish[month]} · {items.length} {items.length === 1 ? "BOOK" : "BOOKS"}</p>
      </header>
      <ShelfRows items={items} highlightId={highlightId} />
    </section>
  );
}

function ShelfRows({ items, highlightId, showDate }: { items: RecordItem[]; highlightId?: string; showDate?: boolean }) {
  const getColumns = () => window.innerWidth <= 600 ? 2 : window.innerWidth <= 1000 ? 3 : window.innerWidth <= 1200 ? 4 : 5;
  const [columns, setColumns] = useState(getColumns);
  useEffect(() => {
    const resize = () => setColumns(getColumns());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return <div className="shelf-rows" style={{ "--shelf-columns": columns } as CSSProperties}>
    {Array.from({ length: Math.ceil(items.length / columns) }, (_, row) => (
      <div className="shelf-row" key={row}>
        <div className="shelf-board" aria-hidden="true" />
        {items.slice(row * columns, (row + 1) * columns).map(item => (
          <ShelfBook key={item.record.id} item={item} highlight={item.work.id === highlightId} showDate={showDate} />
        ))}
      </div>
    ))}
  </div>;
}

function Header({
  route,
  activeModule,
  searchOpen,
  onSearch,
  onAddScreening,
  onSwitchModule,
  onPreloadFood,
  onLogin,
}: {
  route: Route;
  activeModule: CollectionModule;
  searchOpen: boolean;
  onSearch: () => void;
  onAddScreening: () => void;
  onSwitchModule: (target: CollectionModule) => void;
  onPreloadFood: () => void;
  onLogin?: () => void;
}) {
  const screeningMode = activeModule === "screenings";
  const foodMode = activeModule === "food";
  const [menu, setMenu] = useState<"add" | "more">();
  const actions = useRef<HTMLDivElement>(null);

  useEffect(() => setMenu(undefined), [route]);
  useEffect(() => {
    if (!menu) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      actions.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
      setMenu(undefined);
    };
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !actions.current?.contains(event.target)) setMenu(undefined);
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [menu]);

  const items = menu === "add"
    ? [["搜索书籍", "catalog"], ["导入文件", "import"], ["手动添加", "manual"]]
    : foodMode
      ? []
      : [...(screeningMode ? [] : [["分类", "categories"], ["标签", "tags"], ["回顾", "review"]]), ["备份与迁移", "backup"]];
  const showMoreButton = !foodMode || Boolean(onLogin);
  const menuLinks = menu ? <div className="toolbar-menu" aria-label={menu === "add" ? "添加方式" : "更多功能"}>
    {items.map(([label, path]) => <button key={path}
      aria-current={route.page === path ? "page" : undefined}
      onClick={() => { setMenu(undefined); navigate(path); }}>{label}</button>)}
    {menu === "more" && onLogin && <button onClick={() => { setMenu(undefined); onLogin(); }}>
      登录 <small className="login-note">暂未开放</small>
    </button>}
  </div> : null;

  return (
    <header className="collection-header" data-module={activeModule}>
      <span className="collection-brand"><Icon name="book" />LifeStamp</span>
      <nav className="collection-switch" aria-label="收藏切换" data-module={activeModule}>
        <button aria-pressed={activeModule === "books"} onClick={() => onSwitchModule("books")}>书籍</button>
        <button aria-pressed={activeModule === "screenings"} onClick={() => onSwitchModule("screenings")}>影视</button>
        <button
          aria-pressed={activeModule === "food"}
          onPointerEnter={onPreloadFood}
          onFocus={onPreloadFood}
          onClick={() => onSwitchModule("food")}
        >美食</button>
      </nav>
      <div className="collection-actions" ref={actions} hidden={foodMode && !showMoreButton}>
        {!foodMode && <button type="button" className="toolbar-icon" aria-label={searchOpen ? "关闭搜索" : "搜索"} aria-expanded={searchOpen}
          onClick={() => { setMenu(undefined); onSearch(); }}><Icon name={searchOpen ? "close" : "search"} /></button>}
        {!foodMode && <div className="toolbar-anchor">
          <button type="button" className="toolbar-icon" aria-label={screeningMode ? "添加影视" : "添加书籍"}
            aria-expanded={screeningMode ? undefined : menu === "add"}
            onClick={() => {
              if (screeningMode) { setMenu(undefined); onAddScreening(); }
              else setMenu(menu === "add" ? undefined : "add");
            }}><Icon name="plus" /></button>
          {menu === "add" && menuLinks}
        </div>}
        {showMoreButton && <div className="toolbar-anchor">
          <button type="button" className="toolbar-icon" aria-label="更多" aria-expanded={menu === "more"}
            onClick={() => setMenu(menu === "more" ? undefined : "more")}><Icon name="more" /></button>
          {menu === "more" && menuLinks}
        </div>}
      </div>
    </header>
  );
}

function SearchPanel({ library, close }: { library: LibraryData; close: () => void }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const items = useMemo(() => getRecordItems(library), [library]);
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return items
      .filter(({ work, edition }) =>
        [work.title, work.author, work.category, edition.isbn, ...work.tags]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle)),
      )
      .sort((a, b) => b.record.finishedAt.localeCompare(a.record.finishedAt));
  }, [items, query]);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => {
    const onEscape = (event: globalThis.KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [close]);

  const grouped = results.reduce<Record<string, Record<number, RecordItem[]>>>((acc, item) => {
    const year = String(yearOf(item.record));
    const month = monthOf(item.record);
    acc[year] ??= {};
    acc[year][month] ??= [];
    acc[year][month].push(item);
    return acc;
  }, {});

  return (
    <div className="search-panel">
      <div className="search-inner">
        <label className="search-field">
          <Icon name="search" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="书名、作者、ISBN、标签、分类"
            aria-label="搜索书架"
          />
        </label>
        {query && results.length === 0 ? <p className="empty-state">没有找到</p> : null}
        <div className="search-results">
          {Object.entries(grouped)
            .sort(([a], [b]) => Number(b) - Number(a))
            .map(([year, months]) => (
              <section key={year}>
                <h2>{year}</h2>
                {Object.entries(months)
                  .sort(([a], [b]) => Number(b) - Number(a))
                  .map(([month, monthItems]) => (
                    <div className="search-month" key={month}>
                      <h3>{monthNames[Number(month)]}</h3>
                      <div className="result-strip">
                        {monthItems.map((item) => (
                          <button key={item.record.id} onClick={() => { close(); navigate(`book/${item.work.id}`); }}>
                            <BookCover work={item.work} edition={item.edition} readingNumber={item.record.readingNumber} />
                            <span>{item.work.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </section>
            ))}
        </div>
      </div>
    </div>
  );
}

function YearHeader({
  year,
  count,
  years,
  setYear,
}: {
  year: number;
  count: number;
  years: number[];
  setYear: (year: number) => void;
}) {
  const [chooserOpen, setChooserOpen] = useState(false);
  return (
    <div className="year-sticky">
      <div className="year-title">
        <button onClick={() => setChooserOpen(!chooserOpen)} aria-expanded={chooserOpen}>
          {year}
          <Icon name="chevron" />
          <span>{count} 本</span>
        </button>
        {chooserOpen ? (
          <div className="year-chooser">
            {years.map((item) => (
              <button key={item} className={item === year ? "active" : ""} onClick={() => { setYear(item); setChooserOpen(false); }}>
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ShelfPage({
  library,
  year,
  setYear,
  highlightId,
  overview,
  onOverviewChange,
  showSearch,
}: {
  library: LibraryData;
  year: number;
  setYear: (year: number) => void;
  highlightId?: string;
  overview: boolean;
  onOverviewChange: (overview: boolean) => void;
  showSearch: boolean;
}) {
  const [query, setQuery] = useState("");
  const items = useMemo(() => getRecordItems(library), [library]);
  const allBooks = useMemo(() => {
    const latest = new Map<string, RecordItem>();
    const sorted = [...items].sort((a, b) =>
      b.record.finishedAt.localeCompare(a.record.finishedAt) || b.record.readingNumber - a.record.readingNumber
    );
    for (const item of sorted) {
      if (!latest.has(item.work.id)) latest.set(item.work.id, item);
    }
    return [...latest.values()];
  }, [items]);
  const needle = showSearch ? query.trim().normalize("NFKC").toLowerCase() : "";
  const matches = needle ? allBooks.filter(({ work }) =>
    [work.title, work.originalTitle, work.author].some(value => value?.normalize("NFKC").toLowerCase().includes(needle))
  ) : allBooks;
  const years = useMemo(() => {
    const found = new Set(items.map((item) => yearOf(item.record)));
    found.add(currentYear);
    return [...found].sort((a, b) => a - b);
  }, [items]);
  const yearItems = items
    .filter((item) => yearOf(item.record) === year)
    .sort((a, b) => b.record.finishedAt.localeCompare(a.record.finishedAt));
  const groups = yearItems.reduce<Record<number, RecordItem[]>>((acc, item) => {
    const month = monthOf(item.record);
    acc[month] ??= [];
    acc[month].push(item);
    return acc;
  }, {});

  return (
    <main className="shelf-page page-enter">
      <div className="collection-view-bar"><CollectionViewSwitch overview={overview} onChange={onOverviewChange} label="书籍浏览方式" /></div>
      {overview ? <section aria-labelledby="books-overview-title" className="books-overview">
        <div className="collection-overview-head">
          <div><h1 id="books-overview-title">书籍总览</h1><span>{allBooks.length} 本</span></div>
          {showSearch && <input type="search" autoFocus aria-label="在书籍总览中搜索" placeholder="搜书名或作者" value={query} onChange={event => setQuery(event.target.value)} />}
        </div>
        {matches.length ? <ShelfRows items={matches} showDate /> : <p className="empty-state">{allBooks.length ? "没有匹配的书籍" : "还没有阅读记录"}</p>}
      </section> : <>
      <YearHeader year={year} count={yearItems.length} years={years} setYear={setYear} />
      <div className="shelf-content">
        {Object.entries(groups)
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([month, monthItems]) => (
            <MonthShelf key={month} month={Number(month)} items={monthItems} highlightId={highlightId} />
          ))}
        {yearItems.length === 0 ? <p className="empty-state year-empty">这一年还没有记录</p> : null}
      </div>
      </>}
    </main>
  );
}

function FlatBookGrid({ items }: { items: RecordItem[] }) {
  const unique = items.filter((item, index, all) => all.findIndex((other) => other.work.id === item.work.id) === index);
  return (
    <div className="flat-book-grid">
      {unique.map((item) => (
        <ShelfBook key={item.work.id} item={item} />
      ))}
    </div>
  );
}

function CategoriesPage({ library }: { library: LibraryData }) {
  const items = useMemo(() => getRecordItems(library), [library]);
  const categories = [...new Set(library.works.map((work) => work.category).filter(Boolean))] as string[];
  const [active, setActive] = useState(categories[0] ?? "");
  const filtered = items.filter((item) => item.work.category === active);
  return (
    <main className="browse-page page-enter">
      <h1>分类</h1>
      <div className="paper-index category-index">
        {categories.map((category) => (
          <button
            key={category}
            className={active === category ? "active" : ""}
            style={{ "--tab-color": categoryColors[category] ?? "#e6e0d5" } as CSSProperties}
            onClick={() => setActive(category)}
          >
            {category}<span>{items.filter((item) => item.work.category === category).length}</span>
          </button>
        ))}
      </div>
      <h2 className="browse-title">{active}</h2>
      <FlatBookGrid items={filtered} />
    </main>
  );
}

function TagsPage({ library }: { library: LibraryData }) {
  const items = useMemo(() => getRecordItems(library), [library]);
  const tags = [...new Set(library.works.flatMap((work) => work.tags))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const [active, setActive] = useState(tags[0] ?? "");
  const filtered = items.filter((item) => item.work.tags.includes(active));
  return (
    <main className="browse-page page-enter">
      <h1>标签</h1>
      <div className="tag-cloud">
        {tags.map((tag, index) => (
          <button
            key={tag}
            className={active === tag ? "active" : ""}
            style={{ "--tag-offset": `${index % 3}px` } as CSSProperties}
            onClick={() => setActive(tag)}
          >
            {tag}<span>{library.works.filter((work) => work.tags.includes(tag)).length}</span>
          </button>
        ))}
      </div>
      <h2 className="browse-title">{active}</h2>
      <FlatBookGrid items={filtered} />
    </main>
  );
}

function ReviewPage({
  library,
  onImport,
}: {
  library: LibraryData;
  onImport: (data: LibraryData) => void;
}) {
  const items = useMemo(() => getRecordItems(library), [library]);
  const year = Math.max(...items.map((item) => yearOf(item.record)), currentYear);
  const yearItems = items.filter((item) => yearOf(item.record) === year);
  const months = Array.from({ length: 12 }, (_, index) => yearItems.filter((item) => monthOf(item.record) === index + 1).length);
  const mostCategory = Object.entries(
    yearItems.reduce<Record<string, number>>((acc, item) => {
      const key = item.work.category ?? "未分类";
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

  return (
    <main className="review-page page-enter">
      <h1>回顾</h1>
      <div className="review-year">{year}</div>
      <div className="review-facts">
        <p><strong>{yearItems.length}</strong><span>本</span></p>
        <p><strong>{mostCategory}</strong><span>最多分类</span></p>
        <p><strong>{yearItems.filter((item) => item.record.readingNumber > 1).length}</strong><span>次重读</span></p>
      </div>
      <div className="month-bars" aria-label={`${year} 每月读完数量`}>
        {months.map((count, index) => (
          <div key={index} title={`${index + 1}月 · ${count}本`}>
            <span style={{ height: `${Math.max(1, count / Math.max(1, ...months) * 100)}%` }} />
            <small>{index + 1}</small>
          </div>
        ))}
      </div>
      <BackupPanel library={library} onImport={onImport} />
    </main>
  );
}

function BookDetail({
  library,
  workId,
  onChange,
  onDelete,
  openImage,
}: {
  library: LibraryData;
  workId: string;
  onChange: (data: LibraryData) => void;
  onDelete: (workId: string) => void;
  openImage: (src: string, caption?: string) => void;
}) {
  const work = library.works.find((item) => item.id === workId);
  const edition = library.editions.find((item) => item.workId === workId);
  const records = edition
    ? library.readingRecords.filter((item) => item.editionId === edition.id).sort((a, b) => b.readingNumber - a.readingNumber)
    : [];
  const [activeRecordId, setActiveRecordId] = useState(records[0]?.id ?? "");
  const [editing, setEditing] = useState(false);
  const record = records.find((item) => item.id === activeRecordId) ?? records[0];
  const blocks = library.readingBlocks
    .filter((item) => item.readingRecordId === record?.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (!work || !edition || !record) {
    return <main className="not-found"><button onClick={() => navigate("")}>← 书架</button><p>没有找到这本书</p></main>;
  }

  return (
    <main className="detail-page page-enter">
      <div className="detail-toolbar">
      <button className="back-button" onClick={() => history.length > 1 ? history.back() : navigate("")} aria-label="返回">←</button>
      <div className="detail-date">{formatDate(record)}</div>
      <div className="detail-actions">
        <button className="edit-button" onClick={() => setEditing(true)}>编辑</button>
        <button className="delete-button" onClick={() => {
          if (window.confirm("删除这本书及其所有阅读记录？")) onDelete(work.id);
        }}>删除</button>
      </div>
      </div>
      <section className="detail-hero">
        <div className="detail-cover-area">
          <BookCover work={work} edition={edition} readingNumber={record.readingNumber} large />
        </div>
        <div className="detail-title-area">
          <h1>{work.title}</h1>
          {work.originalTitle ? <p className="original-title">{work.originalTitle}</p> : null}
          <p className="detail-author">{work.author}</p>
          <p className="reading-count">第{record.readingNumber === 1 ? "一" : record.readingNumber}次阅读</p>
        </div>
        <aside className="detail-index" aria-label="分类和标签">
          {work.category ? <button style={{ "--tab-color": categoryColors[work.category] ?? "#e8e0d2" } as CSSProperties}>{work.category}</button> : null}
          {work.tags.map((tag, index) => (
            <button key={tag} style={{ "--tab-color": ["#e4ddd0", "#dce3dd", "#e7dcd8"][index % 3] } as CSSProperties}>{tag}</button>
          ))}
        </aside>
      </section>

      <section className="edition-line" aria-label="版本信息">
        {[edition.publisher, edition.translator && `${edition.translator} 译`, edition.publicationYear, edition.pageCount && `${edition.pageCount} 页`]
          .filter(Boolean)
          .map((value) => <span key={value}>{value}</span>)}
      </section>

      {records.length > 1 ? (
        <div className="reading-switcher">
          {records.map((item) => (
            <button key={item.id} className={item.id === record.id ? "active" : ""} onClick={() => setActiveRecordId(item.id)}>
              第{item.readingNumber}次 · {formatDate(item)}
            </button>
          ))}
        </div>
      ) : null}

      <article className="reading-flow">
        <header>
          <h2>第{record.readingNumber === 1 ? "一" : record.readingNumber}次阅读</h2>
          <p>{formatRange(record)}</p>
        </header>
        {blocks.length === 0 ? <p className="empty-note">还没有读后感</p> : null}
        {blocks.map((block) =>
          block.type === "image" && block.imageUrl ? (
            <figure className="note-image" key={block.id}>
              <button onClick={() => openImage(block.imageUrl!, block.caption)}>
                <img src={block.imageUrl} alt={block.caption ?? "阅读记录图片"} />
              </button>
              {block.caption ? <figcaption>{block.caption}</figcaption> : null}
            </figure>
          ) : (
            <p key={block.id}>{block.content}</p>
          ),
        )}
      </article>

      {editing ? (
        <EditDialog
          work={work}
          edition={edition}
          record={record}
          blocks={blocks}
          close={() => setEditing(false)}
          save={onChange}
          library={library}
        />
      ) : null}
    </main>
  );
}

function EditDialog({
  work,
  edition,
  record,
  blocks,
  library,
  close,
  save,
}: {
  work: Work;
  edition: Edition;
  record: ReadingRecord;
  blocks: ReadingBlock[];
  library: LibraryData;
  close: () => void;
  save: (library: LibraryData) => void;
}) {
  const [title, setTitle] = useState(work.title);
  const [author, setAuthor] = useState(work.author ?? "");
  const [finishedAt, setFinishedAt] = useState(record.finishedAt);
  const [reflection, setReflection] = useState(blocks.find((item) => item.type === "text")?.content ?? "");
  const [images, setImages] = useState<{ url: string; caption: string }[]>([]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const existingText = blocks.find((item) => item.type === "text");
    const updatedBlocks = library.readingBlocks
      .filter((item) => item.id !== existingText?.id)
      .concat(
        reflection.trim()
          ? [{ id: existingText?.id ?? uid("block"), readingRecordId: record.id, type: "text" as const, content: reflection.trim(), sortOrder: existingText?.sortOrder ?? 1 }]
          : [],
        images.map((image, index) => ({ id: uid("block"), readingRecordId: record.id, type: "image" as const, imageUrl: image.url, caption: image.caption, sortOrder: blocks.length + index + 1 })),
      );
    save({
      ...library,
      works: library.works.map((item) => item.id === work.id ? { ...item, title: title.trim(), author: author.trim() } : item),
      readingRecords: library.readingRecords.map((item) => item.id === record.id ? { ...item, finishedAt } : item),
      readingBlocks: updatedBlocks,
    });
    close();
  };

  const addImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    const urls = await Promise.all(files.map(readFileAsDataUrl));
    setImages((current) => [...current, ...urls.map((url) => ({ url, caption: "" }))]);
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <form className="edit-dialog" onSubmit={submit}>
        <header><h2>编辑</h2><button type="button" onClick={close} aria-label="关闭">×</button></header>
        <label>书名<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
        <label>作者<input value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
        <label>读完时间<input value={finishedAt} onChange={(event) => setFinishedAt(event.target.value)} required /></label>
        <label>读后感<textarea value={reflection} onChange={(event) => setReflection(event.target.value)} rows={7} /></label>
        <label className="image-add">添加图片<input type="file" accept="image/*" multiple onChange={addImages} /></label>
        {images.map((image, index) => (
          <label key={index}>图片说明<input value={image.caption} onChange={(event) => setImages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, caption: event.target.value } : item))} /></label>
        ))}
        <div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary-button">保存</button></div>
      </form>
    </div>
  );
}

function ManualPage({
  seed,
  onAdd,
}: {
  seed?: ManualSeed;
  onAdd: (input: Parameters<typeof addBookToLibrary>[1]) => void;
}) {
  const [title, setTitle] = useState(seed?.title ?? "");
  const [author, setAuthor] = useState(seed?.author ?? "");
  const [precision, setPrecision] = useState<DatePrecision>("day");
  const [finishedAt, setFinishedAt] = useState(new Date().toISOString().slice(0, 10));
  const [startedAt, setStartedAt] = useState("");
  const [showStart, setShowStart] = useState(false);
  const [category, setCategory] = useState(seed?.category ?? "");
  const [tags, setTags] = useState(seed?.tags?.join("、") ?? "");
  const [publisher, setPublisher] = useState("");
  const [isbn, setIsbn] = useState(seed?.isbn ?? "");
  const [coverImage, setCoverImage] = useState(seed?.coverImage ?? "");
  const [failedCover, setFailedCover] = useState<string>();

  useEffect(() => {
    if (precision === "year") setFinishedAt(finishedAt.slice(0, 4));
    if (precision === "month" && finishedAt.length > 7) setFinishedAt(finishedAt.slice(0, 7));
  }, [precision]);

  const setCoverFile = async (file?: File) => {
    if (file && file.type.startsWith("image/")) setCoverImage(await readFileAsDataUrl(file));
  };

  const pasteCover = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const image = [...event.clipboardData.items].find((item) => item.type.startsWith("image/"))?.getAsFile();
    if (image) void setCoverFile(image);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onAdd({
      title,
      author,
      category,
      tags: tags.split(/[、,，]/).map((tag) => tag.trim()).filter(Boolean),
      finishedAt,
      datePrecision: precision,
      startedAt: startedAt || undefined,
      coverImage: coverImage || undefined,
      coverStyle: seed?.coverStyle,
      publisher,
      isbn,
    });
  };

  return (
    <main className="form-page page-enter">
      <button className="back-button" onClick={() => history.back()}>←</button>
      <h1>手动添加</h1>
      <form className="book-form" onSubmit={submit}>
        <div className="form-cover-column">
          <div className={`cover-drop ${coverImage && coverImage !== failedCover ? "has-image" : ""}`} tabIndex={0} onPaste={pasteCover}>
            {coverImage && coverImage !== failedCover
              ? <img src={coverImage} alt="待添加的封面" referrerPolicy="no-referrer" onError={() => setFailedCover(coverImage)} />
              : <><span>封面</span><small>上传 / 粘贴</small></>}
            <input type="file" accept="image/*" onChange={(event) => void setCoverFile(event.target.files?.[0])} aria-label="上传封面" />
          </div>
        </div>
        <div className="form-fields">
          <label>书名<input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
          <label>作者<input value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
          <fieldset>
            <legend>读完时间</legend>
            <div className="precision-options">
              {(["day", "month", "year"] as DatePrecision[]).map((item) => (
                <label key={item}><input type="radio" checked={precision === item} onChange={() => setPrecision(item)} />{item === "day" ? "具体日期" : item === "month" ? "只记得月份" : "只记得年份"}</label>
              ))}
            </div>
            <input
              type={precision === "day" ? "date" : precision === "month" ? "month" : "number"}
              min={precision === "year" ? 1900 : undefined}
              max={precision === "year" ? 2100 : undefined}
              value={finishedAt}
              onChange={(event) => setFinishedAt(event.target.value)}
              required
            />
          </fieldset>
          <button type="button" className="disclosure" onClick={() => setShowStart(!showStart)}>{showStart ? "−" : "＋"} 开始时间</button>
          {showStart ? <label>开始时间<input type="date" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} /></label> : null}
          <div className="two-columns">
            <label>分类<input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="可留空" /></label>
            <label>标签<input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="用、分隔" /></label>
          </div>
          <div className="two-columns secondary-fields">
            <label>出版社<input value={publisher} onChange={(event) => setPublisher(event.target.value)} /></label>
            <label>ISBN<input value={isbn} onChange={(event) => setIsbn(event.target.value)} /></label>
          </div>
          <div className="form-actions"><button type="button" onClick={() => history.back()}>取消</button><button className="primary-button">加入书架</button></div>
        </div>
      </form>
    </main>
  );
}

function CatalogPage({ choose }: { choose: (seed: ManualSeed) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<AbortController>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function search(event: FormEvent) {
    event.preventDefault();
    if (!query.trim() || searching) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    setSearching(true);
    setMessage("");
    setResults([]);
    try {
      const matches = await searchCatalog<BookMatch>("books", query.trim(), controller.signal);
      setResults(matches);
      if (!matches.length) setMessage("没有找到相关书籍。可以试试 ISBN、英文原名或作者。");
    } catch (error) {
      setMessage(controller.signal.aborted ? "搜索超时，请重试。" : error instanceof Error && error.name !== "TypeError" ? error.message : "暂时无法连接 Open Library。");
    } finally {
      window.clearTimeout(timeout);
      setSearching(false);
    }
  }
  return (
    <main className="form-page catalog-page page-enter">
      <button className="back-button" onClick={() => history.back()}>←</button>
      <h1>搜索书籍</h1>
      <form className="catalog-search" onSubmit={search}><Icon name="search" />
        <input autoFocus type="search" aria-label="书名、作者或 ISBN" value={query} maxLength={120} onChange={(event) => setQuery(event.target.value)} placeholder="书名、作者或 ISBN" />
        <button className="text-button" disabled={searching || !query.trim()}>搜索</button>
      </form>
      <p className="catalog-credit">书目由 <a href="https://openlibrary.org/" target="_blank" rel="noreferrer">Open Library</a> 提供</p>
      {(searching || message) && <p className="empty-state" role="status">{searching ? "正在搜索…" : message}</p>}
      <div className="catalog-results">
        {results.map((item) => (
          <button key={item.id} onClick={() => choose({ title: item.title, author: item.author, coverImage: item.coverImage, isbn: item.isbn })}>
            <BookCover work={{ id: item.id, title: item.title, author: item.author, tags: [], coverStyle: randomCover(item.title) }}
              edition={{ id: item.id, workId: item.id, coverImage: item.coverImage }} />
            <span><strong>{item.title}</strong><small>{[item.author, item.year].filter(Boolean).join(" · ")}</small></span>
            <i>选择</i>
          </button>
        ))}
      </div>
      <button className="text-button add-new-version" onClick={() => choose({ title: query.trim() })}>手动添加</button>
    </main>
  );
}

const coverExtensions = ["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp"];
const importExtensions = ["epub", "pdf", "mobi", ...coverExtensions];

function isCoverFile(file: File) {
  return coverExtensions.includes(file.name.split(".").pop()?.toLowerCase() ?? "");
}

type ImportStatus = "识别中" | "已识别" | "封面已就绪" | "未找到封面" | "待确认" | "识别失败";
type ImportedBook = {
  id: string;
  file: File;
  title: string;
  author?: string;
  publisher?: string;
  isbn?: string;
  coverImage?: string;
  pagePreviews?: PdfPagePreview[];
  status: ImportStatus;
  error?: string;
};

function importedFileDefaults(file: File) {
  const base = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/\s*\((?:z-library\.sk|1lib\.sk|z-lib\.sk)[^)]*\)\s*$/i, "")
    .replaceAll("_", " ")
    .trim();
  const credit = base.match(/^(.*?)\s+\(([\s\S]*(?:编著|著|译)[\s\S]*)\)$/);
  return {
    title: credit?.[1]?.trim() || base,
    author: credit?.[2]?.trim(),
  };
}

function ImportPage({ addMany }: { addMany: (books: ImportedBook[], finishedAt: string) => void }) {
  const [books, setBooks] = useState<ImportedBook[]>([]);
  const [finishedAt, setFinishedAt] = useState(new Date().toISOString().slice(0, 7));
  const [fileNotice, setFileNotice] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const receive = async (files: FileList | File[]) => {
    const accepted = [...files].filter((file) => importExtensions.includes(file.name.split(".").pop()?.toLowerCase() ?? ""));
    setFileNotice(accepted.length < files.length ? "部分文件格式不受支持。封面可用 JPG、PNG、WebP、GIF、AVIF 或 BMP。" : "");
    const pending: ImportedBook[] = accepted.map((file) => ({
        ...importedFileDefaults(file),
        id: uid("file"),
        file,
        status: /\.mobi$/i.test(file.name) ? "待确认" : "识别中",
      }));
    setBooks((current) => [...current, ...pending]);

    await Promise.all(pending.map(async (book) => {
      const isEpub = book.file.name.toLowerCase().endsWith(".epub");
      const isPdf = book.file.name.toLowerCase().endsWith(".pdf");
      const isCover = isCoverFile(book.file);
      if (!isEpub && !isPdf && !isCover) return;
      try {
        if (isCover) {
          const coverImage = await optimizeCover(book.file);
          setBooks((current) => current.map((item) => item.id === book.id ? {
            ...item, coverImage, status: "封面已就绪",
          } : item));
          return;
        }
        if (isPdf) {
          const { parsePdf } = await import("./pdf");
          const metadata = await parsePdf(book.file);
          setBooks((current) => current.map((item) => item.id === book.id ? {
            ...item,
            title: metadata.title || item.title,
            author: metadata.author,
            coverImage: metadata.pages[0]?.image,
            pagePreviews: metadata.pages,
            status: metadata.pages.length > 1 ? "待确认" : metadata.pages.length === 1 ? "已识别" : "未找到封面",
          } : item));
          return;
        }
        const metadata = await parseEpub(book.file);
        setBooks((current) => current.map((item) => item.id === book.id ? {
          ...item,
          title: metadata.title || item.title,
          author: metadata.author,
          publisher: metadata.publisher,
          isbn: metadata.isbn,
          coverImage: metadata.coverImage,
          status: metadata.coverImage ? "已识别" : "未找到封面",
        } : item));
      } catch (error) {
        setBooks((current) => current.map((item) => item.id === book.id ? {
          ...item,
          status: "识别失败",
          error: isCover ? "无法读取这张封面，请移除此项并选择可打开的图片。" : error instanceof Error ? error.message : "无法解析文件",
        } : item));
      }
    }));
  };

  return (
    <main className="form-page import-page page-enter">
      <button className="back-button" onClick={() => history.back()}>←</button>
      <h1>导入文件</h1>
      <div
        className="file-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); void receive(event.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
      >
        <Icon name="upload" />
        <span>电子书或封面图片</span>
        <small>拖到这里，或选择文件</small>
      </div>
      <input ref={inputRef} hidden type="file" accept={importExtensions.map(extension => `.${extension}`).join(",")} multiple onChange={(event) => {
        if (event.target.files?.length) void receive(event.target.files);
        event.target.value = "";
      }} />
      {fileNotice ? <p className="file-notice" role="status">{fileNotice}</p> : null}
      {books.length ? (
        <>
          <div className="import-date"><label>这些书均读于 <input type="month" value={finishedAt} onChange={(event) => setFinishedAt(event.target.value)} /></label></div>
          <div className="import-list">
            {books.map((book) => (
              <div key={book.id}>
                <div className={`import-cover ${book.coverImage ? "has-cover" : ""}`}>
                  {book.coverImage ? <img src={book.coverImage} alt={`${book.title}封面`} /> : <span>{book.file.name.split(".").pop()?.toUpperCase()}</span>}
                </div>
                <div className="import-fields">
                  <label>书名<input value={book.title} onChange={(event) => setBooks((current) => current.map((item) => item.id === book.id ? { ...item, title: event.target.value } : item))} /></label>
                  <label>作者<input value={book.author ?? ""} onChange={(event) => setBooks((current) => current.map((item) => item.id === book.id ? { ...item, author: event.target.value } : item))} /></label>
                  {book.publisher || book.isbn ? <p>{[book.publisher, book.isbn].filter(Boolean).join(" · ")}</p> : null}
                  {book.error ? <p className="import-error">{book.error}</p> : null}
                  {book.pagePreviews?.length ? (
                    <div className="pdf-pages">
                      {book.pagePreviews.map((page) => (
                        <button
                          key={page.pageNumber}
                          className={book.coverImage === page.image ? "active" : ""}
                          onClick={() => setBooks((current) => current.map((item) => item.id === book.id ? { ...item, coverImage: page.image, status: "已识别" } : item))}
                          aria-label={`第 ${page.pageNumber} 页`}
                        >
                          <img src={page.image} alt="" />
                          <span>{page.pageNumber}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <span className={`file-status ${["待确认", "未找到封面", "识别失败"].includes(book.status) ? "uncertain" : ""}`}>{book.status}</span>
                <button onClick={() => setBooks((current) => current.filter((item) => item.id !== book.id))} aria-label={`移除${book.title}`}>×</button>
              </div>
            ))}
          </div>
          <div className="form-actions import-actions">
            <button onClick={() => setBooks([])}>清空</button>
            <button className="primary-button" disabled={!finishedAt || books.some((book) => !book.title.trim() || book.status === "识别中" || (isCoverFile(book.file) && !book.coverImage))} onClick={() => addMany(books, finishedAt)}>确认加入</button>
          </div>
        </>
      ) : null}
    </main>
  );
}

function Lightbox({ src, caption, close }: { src: string; caption?: string; close: () => void }) {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    document.body.classList.add("no-scroll");
    return () => { window.removeEventListener("keydown", onKey); document.body.classList.remove("no-scroll"); };
  }, [close]);
  return (
    <div className="lightbox" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <button onClick={close} aria-label="关闭图片">×</button>
      <figure><img src={src} alt={caption ?? "阅读记录图片"} />{caption ? <figcaption>{caption}</figcaption> : null}</figure>
    </div>
  );
}

function OwnerLogin({ onClose, onSignedIn }: { onClose: () => void; onSignedIn: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      await signInOwner(String(form.get("email")).trim(), String(form.get("password")));
      onSignedIn();
      dialog.current?.close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "暂时无法登录。");
    } finally {
      setWorking(false);
    }
  }
  return <dialog ref={dialog} className="owner-login edit-dialog" onClose={onClose} aria-labelledby="owner-login-title">
    <form onSubmit={submit}>
      <header><h2 id="owner-login-title">登录</h2><button type="button" aria-label="关闭" onClick={() => dialog.current?.close()}>×</button></header>
      <p>仅限站主，暂未开放注册。</p>
      <label>邮箱<input name="email" type="email" required autoComplete="username" /></label>
      <label>密码<input name="password" type="password" required autoComplete="current-password" /></label>
      {error && <p role="alert">{error}</p>}
      <div className="form-actions"><button className="primary-button" disabled={working}>{working ? "正在登录…" : "登录"}</button></div>
    </form>
  </dialog>;
}

export default function App() {
  const [localLibrary, setLocalLibrary] = useState<LibraryData>(loadLibrary);
  const cloud = useCloudLibrary();
  const library = cloud.signedIn ? cloud.data ?? initialLibrary : localLibrary;
  const [loginOpen, setLoginOpen] = useState(false);
  const [{ route, bookRoute, foodRoute }, setLocation] = useState<{
    route: Route;
    bookRoute: Route;
    foodRoute: FoodSubRoute;
  }>(() => {
    const initial = parseRoute();
    const initialBook: Route =
      initial.page === "screenings" || initial.page === "food" ? { page: "shelf" } : initial;
    const initialFood: FoodSubRoute = initial.page === "food" ? initial.sub : { view: "home" };
    return { route: initial, bookRoute: initialBook, foodRoute: initialFood };
  });
  const activeModule = moduleOfRoute(route);
  const screeningMode = activeModule === "screenings";
  const foodMode = activeModule === "food";
  const [foodMounted, setFoodMounted] = useState(() => activeModule === "food");
  const [year, setYear] = useState(() => library.readingRecords.length ? Math.max(...library.readingRecords.map(yearOf)) : currentYear);
  const [searchOpen, setSearchOpen] = useState(false);
  const [foodSearchOpen, setFoodSearchOpen] = useState(false);
  const [addingScreening, setAddingScreening] = useState(false);
  const [booksOverview, setBooksOverview] = useState(false);
  const [manualSeed, setManualSeed] = useState<ManualSeed>();
  const [highlightId, setHighlightId] = useState<string>();
  const [lightbox, setLightbox] = useState<{ src: string; caption?: string }>();
  const [foodDetailTitle, setFoodDetailTitle] = useState<{ path: string; title: string }>();

  const scrollPositions = useRef(new Map<string, number>());
  const currentRoute = useRef(route);
  const pendingScroll = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);

  useEffect(() => {
    if (route.page === "screenings") {
      document.title = "观影手记 · LifeStamp";
      return;
    }
    if (route.page === "book") {
      const work = library.works.find((item) => item.id === route.id);
      document.title = work?.title ? `${work.title} · LifeStamp` : "时间书架 · LifeStamp";
      return;
    }
    if (route.page === "food") {
      const currentFoodPath = foodSubRouteToPath(route.sub);
      document.title =
        foodDetailTitle && foodDetailTitle.path === currentFoodPath && foodDetailTitle.title
          ? `${foodDetailTitle.title} · LifeStamp`
          : "A Larder of Sorts · LifeStamp";
      return;
    }
    document.title = "时间书架 · LifeStamp";
  }, [route, library.works, foodDetailTitle]);

  useLayoutEffect(() => {
    currentRoute.current = route;
    const target = pendingScroll.current;
    if (target === undefined) return;
    pendingScroll.current = undefined;
    const restore = () => window.scrollTo({ top: target, behavior: "instant" });
    restore();
    if (window.scrollY >= target) return;

    // A newly mounted recipe can grow as its lazy photos acquire their natural sizes.
    const pane = document.querySelector(".collection-pane[data-active=true]");
    if (!pane) return;
    const stop = () => controller.abort();
    const controller = new AbortController();
    const observer = new ResizeObserver(() => {
      restore();
      if (window.scrollY >= target) stop();
    });
    const deadline = window.setTimeout(stop, 1500);
    controller.signal.addEventListener("abort", () => {
      window.clearTimeout(deadline);
      observer.disconnect();
    }, { once: true });
    for (const type of ["wheel", "touchstart", "keydown"]) {
      window.addEventListener(type, stop, { once: true, passive: true, signal: controller.signal });
    }
    observer.observe(pane);
    return stop;
  }, [route]);

  const openedCloud = useRef(false);
  useEffect(() => {
    if (cloud.signedIn && cloud.data && !openedCloud.current) {
      openedCloud.current = true;
      setYear(Math.max(0, ...cloud.data.readingRecords.map(yearOf)) || currentYear);
    }
    if (!cloud.signedIn) openedCloud.current = false;
  }, [cloud.signedIn, cloud.data]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseRoute();
      const nextModule = moduleOfRoute(next);
      const previous = currentRoute.current;
      const previousPath = routeToPath(previous);
      const nextPath = routeToPath(next);
      const scrollY = window.scrollY;
      scrollPositions.current.set(previousPath, scrollY);
      const changingCountry = previous.page === "food" && previous.sub.view === "world"
        && next.page === "food" && next.sub.view === "world";
      pendingScroll.current = changingCountry ? scrollY : scrollPositions.current.get(nextPath) ?? 0;
      if (nextModule === "food") setFoodMounted(true);
      setSearchOpen(false);
      setFoodSearchOpen(false);
      setAddingScreening(false);
      setLocation(previous => ({
        route: next,
        bookRoute: next.page !== "screenings" && next.page !== "food" ? next : previous.bookRoute,
        foodRoute: next.page === "food" && foodSubRouteToPath(next.sub) !== foodSubRouteToPath(previous.foodRoute)
          ? next.sub : previous.foodRoute,
      }));
      if (nextModule !== "books") {
        setLightbox(undefined);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const switchModule = (target: CollectionModule) => {
    if (target === activeModule) {
      if (target === "books" && bookRoute.page !== "shelf") navigate("");
      return;
    }
    if (target === "food") navigate(foodSubRouteToPath(foodRoute));
    else if (target === "screenings") navigate("screenings");
    else navigate(routeToPath(bookRoute));
  };

  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(localLibrary)); }
    catch { window.alert("本设备存储空间不足或不可用，最新修改尚未保存。请先导出备份，避免刷新后丢失。"); }
  }, [localLibrary]);

  const setLibrary = (next: LibraryData) => {
    if (cloud.signedIn) cloud.save(library, next);
    else setLocalLibrary(next);
  };

  const restoreLibrary = (data: LibraryData) => {
    // localStorage.setItem is atomic: a quota error leaves the old value intact.
    // Persist before updating React so a failed import cannot replace visible data.
    const restored = data.screenings === undefined && library.screenings !== undefined
      ? { ...data, screenings: library.screenings }
      : data;
    if (!cloud.signedIn) localStorage.setItem(STORE_KEY, JSON.stringify(restored));
    setLibrary(restored);
    setYear(data.readingRecords.length ? Math.max(...data.readingRecords.map(yearOf)) : currentYear);
    setHighlightId(undefined);
    setSearchOpen(false);
  };

  const saveScreenings = (screenings: Screening[]) => {
    const next = { ...library, screenings };
    if (!cloud.signedIn) localStorage.setItem(STORE_KEY, JSON.stringify(next));
    setLibrary(next);
  };

  const addOne = (input: Parameters<typeof addBookToLibrary>[1]) => {
    const added = addBookToLibrary(library, input);
    setLibrary(added.library);
    setYear(yearOf(added.record));
    setHighlightId(added.workId);
    setManualSeed(undefined);
    navigate("");
    window.setTimeout(() => setHighlightId(undefined), 2600);
  };

  const addMany = (books: ImportedBook[], finishedAt: string) => {
    let next = library;
    let lastId = "";
    books.forEach((book) => {
      const incomingTitle = titleIdentity(book.title);
      const existingWork = next.works.find((work) => {
        const savedTitle = titleIdentity(work.title);
        return savedTitle === incomingTitle
          || (!isCoverFile(book.file) && Math.min(savedTitle.length, incomingTitle.length) >= 6
            && (savedTitle.startsWith(incomingTitle) || incomingTitle.startsWith(savedTitle)));
      });
      const existingEdition = existingWork
        ? next.editions.find((edition) => edition.workId === existingWork.id)
        : undefined;
      if (existingWork && existingEdition) {
        next = {
          ...next,
          works: next.works.map((work) => work.id === existingWork.id ? {
            ...work,
            title: book.title,
            author: book.author || work.author,
          } : work),
          editions: next.editions.map((edition) => edition.id === existingEdition.id ? {
            ...edition,
            coverImage: book.coverImage || edition.coverImage,
            publisher: book.publisher || edition.publisher,
            isbn: book.isbn || edition.isbn,
          } : edition),
        };
        lastId = existingWork.id;
        return;
      }
      const added = addBookToLibrary(next, {
        title: book.title,
        author: book.author,
        publisher: book.publisher,
        isbn: book.isbn,
        coverImage: book.coverImage,
        finishedAt,
        datePrecision: "month",
      });
      next = added.library;
      lastId = added.workId;
    });
    setLibrary(next);
    setYear(Number(finishedAt.slice(0, 4)));
    setHighlightId(lastId);
    navigate("");
    window.setTimeout(() => setHighlightId(undefined), 2600);
  };

  const deleteWork = (workId: string) => {
    const editionIds = library.editions.filter((edition) => edition.workId === workId).map((edition) => edition.id);
    const recordIds = library.readingRecords.filter((record) => editionIds.includes(record.editionId)).map((record) => record.id);
    setLibrary({
      ...library,
      works: library.works.filter((work) => work.id !== workId),
      editions: library.editions.filter((edition) => !editionIds.includes(edition.id)),
      readingRecords: library.readingRecords.filter((record) => !recordIds.includes(record.id)),
      readingBlocks: library.readingBlocks.filter((block) => !recordIds.includes(block.readingRecordId)),
    });
    navigate("");
  };

  const waitingForCloud = cloud.checking || (cloud.signedIn && !cloud.data);
  return (
    <>
      <Header
        route={route}
        activeModule={activeModule}
        searchOpen={searchOpen}
        onSearch={() => setSearchOpen(prev => !prev)}
        onAddScreening={() => { setSearchOpen(false); setAddingScreening(true); }}
        onSwitchModule={switchModule}
        onPreloadFood={() => { void loadFoodPage(); }}
        onLogin={cloud.signedIn ? undefined : () => setLoginOpen(true)}
      />
      {!foodMode && cloud.error && <div className="cloud-notice" role="alert">{cloud.error}
        {cloud.dirty && "，修改等待同步"}
        <button className="text-button" onClick={() => void cloud.retry()}>重试</button>
      </div>}
      {!foodMode && cloud.dirty && !cloud.error && <p className="cloud-notice" role="status">正在同步…</p>}
      <div className="collection-stage">
        <div
          className="collection-pane collection-books"
          data-active={activeModule === "books"}
          data-side={activeModule === "books" ? "center" : "left"}
          inert={activeModule !== "books"}
        >
          {waitingForCloud && !cloud.error ? (
            <main><p role="status">正在加载收藏…</p></main>
          ) : (
            <>
              {bookRoute.page === "shelf" ? <ShelfPage library={library} year={year} setYear={setYear} highlightId={highlightId}
                overview={booksOverview} onOverviewChange={value => { setSearchOpen(false); setBooksOverview(value); }}
                showSearch={activeModule === "books" && searchOpen} /> : null}
              {bookRoute.page === "categories" ? <CategoriesPage library={library} /> : null}
              {bookRoute.page === "tags" ? <TagsPage library={library} /> : null}
              {bookRoute.page === "review" ? <ReviewPage library={library} onImport={restoreLibrary} /> : null}
              {bookRoute.page === "backup" ? <main className="backup-page"><BackupPanel library={library} onImport={restoreLibrary} /></main> : null}
              {bookRoute.page === "book" ? <BookDetail library={library} workId={bookRoute.id} onChange={setLibrary} onDelete={deleteWork} openImage={(src, caption) => setLightbox({ src, caption })} /> : null}
              {bookRoute.page === "manual" ? <ManualPage seed={manualSeed} onAdd={addOne} /> : null}
              {bookRoute.page === "catalog" ? <CatalogPage choose={(seed) => { setManualSeed(seed); navigate("manual"); }} /> : null}
              {bookRoute.page === "import" ? <ImportPage addMany={addMany} /> : null}
            </>
          )}
        </div>
        <div
          className="collection-pane collection-screenings"
          data-active={activeModule === "screenings"}
          data-side={activeModule === "books" ? "right" : activeModule === "screenings" ? "center" : "left"}
          inert={activeModule !== "screenings"}
        >
          {waitingForCloud && !cloud.error ? (
            <main><p role="status">正在加载收藏…</p></main>
          ) : (
            <ScreeningsPage active={screeningMode} entries={library.screenings ?? []} onSave={saveScreenings}
              searchOpen={screeningMode && searchOpen} closeSearch={() => setSearchOpen(false)}
              adding={addingScreening} closeAdd={() => setAddingScreening(false)} />
          )}
        </div>
        <div
          className="collection-pane collection-food"
          data-active={activeModule === "food"}
          data-side={activeModule === "food" ? "center" : "right"}
          inert={activeModule !== "food"}
        >
          {foodMounted && (
            <Suspense fallback={<div className="larder-root"><div className="al-container"><p role="status">正在载入 A Larder of Sorts…</p></div></div>}>
              <FoodPage
                active={foodMode}
                sub={foodRoute}
                searchOpen={foodMode && foodSearchOpen}
                onOpenSearch={() => setFoodSearchOpen(true)}
                onCloseSearch={() => setFoodSearchOpen(false)}
                onNavigate={navigate}
                onDetailTitleChange={setFoodDetailTitle}
              />
            </Suspense>
          )}
        </div>
      </div>
      {activeModule === "books" && !waitingForCloud && searchOpen && !(route.page === "shelf" && booksOverview)
        ? <SearchPanel library={library} close={() => setSearchOpen(false)} /> : null}
      {activeModule === "books" && lightbox ? <Lightbox {...lightbox} close={() => setLightbox(undefined)} /> : null}
      {loginOpen && <OwnerLogin onClose={() => setLoginOpen(false)} onSignedIn={cloud.activate} />}
    </>
  );
}
