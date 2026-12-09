import type { WikiArticle } from "../src/food/foodTypes";
export function fetchWikiArticle(entry: { zhTitle?: string | null; enTitle?: string; wikidataId?: string }): Promise<WikiArticle>;
export function wikiBlocks(html: string): WikiArticle["blocks"];
export function plainText(html: string): string;
export function wikiApi(site: string, params: Record<string, string>): Promise<any>;
export function commonsImage(filename: string): Promise<any>;
export const userAgent: string;
