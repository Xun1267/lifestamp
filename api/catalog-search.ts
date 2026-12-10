import { guardGetRequest } from "../shared/api-guard.js";

type TmdbResult = {
  id: number;
  media_type: string;
  adult?: boolean;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string;
};

type OpenLibraryResult = {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
};

const aliases = new Map([
  ["喜鹊谋杀案", "Magpie Murders"],
  ["月光花谋杀案", "Moonflower Murders"],
  ["马洛谋杀俱乐部", "The Marlow Murder Club"],
  ["书虫侦探", "Bookish"],
  ["谜探路德维希", "Ludwig"],
]);

function problem(status: number, message: string) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const blocked = guardGetRequest(request, {
      name: "catalog-search",
      windowSeconds: 60,
      limit: 30,
      rateLimitMessage: "搜索太频繁，请稍后再试。",
    });
    if (blocked) return blocked;

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").normalize("NFKC").trim();
    const provider = searchParams.get("provider");
    if (!q || q.length > 120 || (provider !== "tmdb" && provider !== "books")) {
      return problem(400, "请输入要搜索的名称（最多 120 个字符）。");
    }

    const headers = new Headers({ Accept: "application/json" });
    let url: URL;
    const compact = q.replace(/[\s-]/g, "");
    const isbn = /^(?:\d{9}[\dXx]|97[89]\d{10})$/.test(compact) ? compact.toUpperCase() : undefined;
    if (provider === "tmdb") {
      const token = process.env.TMDB_READ_TOKEN?.trim();
      if (!token) return problem(503, "影视搜索暂不可用，可以手动添加。");
      headers.set("Authorization", `Bearer ${token}`);
      url = new URL("https://api.themoviedb.org/3/search/multi");
      url.search = new URLSearchParams({ query: aliases.get(q) ?? q, language: "zh-CN", include_adult: "false" }).toString();
    } else {
      url = new URL("https://openlibrary.org/search.json");
      url.search = new URLSearchParams({
        q: isbn ? `isbn:${isbn}` : q,
        fields: "key,title,author_name,first_publish_year,cover_i",
        limit: "12",
      }).toString();
      headers.set("User-Agent", "Reading Time Shelf (https://lifestamp.top/)");
    }

    try {
      const upstream = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(8000) });
      if (upstream.status === 429) return problem(429, "搜索太频繁，请稍后再试。");
      if (!upstream.ok) return problem(502, "资料服务暂时无法使用。请重试，或手动添加。");

      const data = await upstream.json();
      const rows = provider === "tmdb" ? mapScreenings(data.results ?? [], q) : mapBooks(data.docs ?? [], isbn);
      return Response.json({ rows }, { headers: { "Cache-Control": "private, max-age=300" } });
    } catch (error) {
      console.error("catalog-search upstream error:", error instanceof Error ? error.message : String(error));
      return problem(502, "资料服务响应超时或暂不可用。请重试，或手动添加。");
    }
  },
};

function mapScreenings(rows: TmdbResult[], query: string) {
  return rows.filter(row => !row.adult && (row.media_type === "movie" || row.media_type === "tv"))
    .slice(0, 12).flatMap(row => {
      const originalTitle = row.original_title || row.original_name;
      const matchedAlias = aliases.get(query)?.toLowerCase() === originalTitle?.toLowerCase() && aliases.has(query);
      const title = (matchedAlias ? query : row.title || row.name || originalTitle)?.trim();
      if (!title || !Number.isSafeInteger(row.id) || row.id < 1) return [];
      const date = row.release_date || row.first_air_date;
      return [{
        tmdbId: row.id,
        kind: row.media_type === "movie" ? "film" : "series",
        title,
        originalTitle,
        releaseYear: date?.match(/^\d{4}(?=-)/)?.[0],
        poster: row.poster_path && /^\/[a-z\d]+\.(?:jpg|png|webp)$/i.test(row.poster_path)
          ? `https://image.tmdb.org/t/p/w500${row.poster_path}` : undefined,
      }];
    });
}

function mapBooks(rows: OpenLibraryResult[], isbn?: string) {
  return rows.slice(0, 12).flatMap(row => {
    if (!/^\/works\/OL\d+W$/.test(row.key) || !row.title?.trim()) return [];
    return [{
      id: row.key,
      title: row.title,
      author: row.author_name?.join("、"),
      year: row.first_publish_year,
      isbn,
      coverImage: row.cover_i && Number.isSafeInteger(row.cover_i) && row.cover_i > 0
        ? `https://covers.openlibrary.org/b/id/${row.cover_i}-M.jpg?default=false` : undefined,
    }];
  });
}
