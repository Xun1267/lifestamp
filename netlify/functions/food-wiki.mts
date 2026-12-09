import type { Config } from "@netlify/functions";
import index from "../../src/food/data/wiki/spices.json";
import { fetchWikiArticle } from "../../shared/food-wiki.mjs";

export const config: Config = {
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: "ip", windowSize: 60, windowLimit: 20 },
};
const allowed = new Map(index.map(entry => [entry.id, entry]));
const pending = new Map<string, Promise<unknown>>();
const cache = new Map<string, { expires: number; data: unknown }>();
let active = 0;

export default async function handler(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const entry = allowed.get(id);
  if (!entry || [...url.searchParams.keys()].some(key => key !== "id")) {
    return Response.json({ error: "未知词条或参数。" }, { status: 400 });
  }
  const stored = cache.get(id);
  if (stored && stored.expires > Date.now()) {
    return respond(stored.data);
  }
  if (active >= 2 && !pending.has(id)) {
    return Response.json({ error: "请求繁忙，请稍后重试。" }, { status: 503, headers: { "Retry-After": "5" } });
  }
  try {
    let task = pending.get(id);
    if (!task) {
      active += 1;
      task = fetchWikiArticle(entry).then(data => {
        cache.set(id, { data, expires: Date.now() + 86400000 });
        return data;
      }).finally(() => {
        active -= 1;
        pending.delete(id);
      });
      pending.set(id, task);
    }
    return respond(await task);
  } catch {
    return Response.json({ error: "百科服务暂时无法更新，继续使用本地资料。" }, {
      status: 502, headers: { "Cache-Control": "no-store" },
    });
  }
}
function respond(data: unknown) {
  return Response.json(data, { headers: {
    "Cache-Control": "public, max-age=300",
    "Netlify-CDN-Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
  } });
}
