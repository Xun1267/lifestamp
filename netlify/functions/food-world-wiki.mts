import type { Config } from "@netlify/functions";
import { fetchWikiArticle } from "../../shared/food-wiki.mjs";
import wikiIndexRaw from "../../src/food/data/world/wiki-index.json" with { type: "json" };

export const config: Config = {
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: "ip", windowSize: 60, windowLimit: 25 },
};

type WikiIndexEntry = {
  wikidataId: string;
  zhTitle?: string;
  enTitle?: string;
  entityDescription?: string;
};

const wikiIndex = wikiIndexRaw as Record<string, WikiIndexEntry>;
const cache = new Map<string, { at: number; body: string }>();
const TTL = 24 * 60 * 60 * 1000;
let active = 0;

function jsonResponse(body: string, status: number, extra: Record<string, string> = {}) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}

export default async function handler(req: Request) {
  const qid = new URL(req.url).searchParams.get("qid")?.trim() || "";
  if (!/^Q\d+$/.test(qid)) {
    return jsonResponse(JSON.stringify({ error: "Invalid Wikidata QID" }), 400);
  }
  const entry = wikiIndex[qid];
  if (!entry || (!entry.zhTitle && !entry.enTitle)) {
    return jsonResponse(JSON.stringify({ error: "Unknown entity" }), 404);
  }

  const cached = cache.get(qid);
  if (cached && Date.now() - cached.at < TTL) {
    return jsonResponse(cached.body, 200, { "Cache-Control": "public, max-age=86400" });
  }
  if (active >= 2) {
    return jsonResponse(JSON.stringify({ error: "Busy, please retry shortly" }), 429, { "Retry-After": "10" });
  }

  active++;
  try {
    const article = await fetchWikiArticle({
      wikidataId: entry.wikidataId,
      zhTitle: entry.zhTitle,
      enTitle: entry.enTitle,
    });
    const body = JSON.stringify({
      ...article,
      wikidataId: entry.wikidataId,
      zhTitle: entry.zhTitle,
      enTitle: entry.enTitle,
      entityDescription: entry.entityDescription,
    });
    cache.set(qid, { at: Date.now(), body });
    return jsonResponse(body, 200, { "Cache-Control": "public, max-age=86400" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Wikimedia unavailable";
    return jsonResponse(JSON.stringify({ error: msg }), 502);
  } finally {
    active--;
  }
}
