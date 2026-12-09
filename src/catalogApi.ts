import type { Screening } from "./types";

export type MediaMatch = Pick<Screening, "kind" | "title" | "originalTitle" | "releaseYear" | "poster"> & { tmdbId: number };
export type BookMatch = { id: string; title: string; author?: string; year?: number; isbn?: string; coverImage?: string };

export async function searchCatalog<T>(provider: "tmdb" | "books", query: string, signal: AbortSignal): Promise<T[]> {
  const params = new URLSearchParams({ provider, q: query });
  const response = await fetch(`/.netlify/functions/catalog-search?${params}`, { signal });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("搜索服务暂时不可用，可以手动添加。");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "搜索失败，请重试。");
  return data.rows;
}

export function isTmdbPoster(src: string) {
  return /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[a-z\d]+\.(?:jpg|png|webp)$/i.test(src);
}

export function isOpenLibraryCover(src: string) {
  return /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-M\.jpg\?default=false$/.test(src);
}
