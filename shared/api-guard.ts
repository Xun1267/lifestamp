type BucketEntry = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Map<string, BucketEntry>>();

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Enforce GET-only access and per-IP sliding/fixed window rate limiting for Vercel Functions.
 */
export function guardGetRequest(
  request: Request,
  options: { name: string; windowSeconds: number; limit: number; rateLimitMessage?: string },
): Response | undefined {
  if (request.method !== "GET") {
    return Response.json(
      { error: "Method Not Allowed", message: "仅支持 GET 请求。" },
      { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } },
    );
  }

  let store = buckets.get(options.name);
  if (!store) {
    store = new Map<string, BucketEntry>();
    buckets.set(options.name, store);
  }

  const now = Date.now();
  if (store.size > 1000) {
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) store.delete(key);
    }
  }

  const ip = clientIp(request);
  const existing = store.get(ip);
  if (!existing || existing.resetAt <= now) {
    store.set(ip, { count: 1, resetAt: now + options.windowSeconds * 1000 });
    return undefined;
  }

  if (existing.count >= options.limit) {
    const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    const message = options.rateLimitMessage ?? "请求太频繁，请稍后再试。";
    return Response.json(
      { error: message, message },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  existing.count += 1;
  return undefined;
}
