import { guardGetRequest } from "../shared/api-guard.js";

type MealDbMeal = Record<string, string | null | undefined>;

const AREA_TO_ISO: Record<string, string> = {
  American: "US",
  British: "GB",
  Canadian: "CA",
  Chinese: "CN",
  Croatian: "HR",
  Dutch: "NL",
  Egyptian: "EG",
  Filipino: "PH",
  French: "FR",
  Greek: "GR",
  Indian: "IN",
  Irish: "IE",
  Italian: "IT",
  Jamaican: "JM",
  Japanese: "JP",
  Kenyan: "KE",
  Malaysian: "MY",
  Mexican: "MX",
  Moroccan: "MA",
  Norwegian: "NO",
  Polish: "PL",
  Portuguese: "PT",
  Russian: "RU",
  Spanish: "ES",
  Thai: "TH",
  Tunisian: "TN",
  Turkish: "TR",
  Ukrainian: "UA",
  Uruguayan: "UY",
  Vietnamese: "VN",
};

function mapMeal(meal: MealDbMeal) {
  const id = String(meal.idMeal ?? "").trim();
  const name = String(meal.strMeal ?? "").trim();
  if (!id || !name) return null;

  const ingredients: string[] = [];
  for (let i = 1; i <= 20; i += 1) {
    const ing = meal[`strIngredient${i}`]?.trim();
    const measure = meal[`strMeasure${i}`]?.trim();
    if (ing) {
      ingredients.push(measure ? `${measure} ${ing}` : ing);
    }
  }

  const instructions = meal.strInstructions
    ? meal.strInstructions
        .split(/\r?\n+/)
        .map(line => line.trim())
        .filter(Boolean)
    : undefined;

  const area = meal.strArea?.trim();
  const countryCode = area ? AREA_TO_ISO[area] : undefined;

  return {
    id: `themealdb:${id}`,
    source: "themealdb" as const,
    sourceId: id,
    sourceUrl: meal.strSource?.trim() || `https://www.themealdb.com/meal/${id}`,
    license: "TheMealDB API Terms",
    attribution: "TheMealDB — https://www.themealdb.com/",
    name,
    countryCode,
    cuisine: area,
    category: meal.strCategory?.trim() || undefined,
    image: meal.strMealThumb?.trim() || undefined,
    ingredients: ingredients.length ? ingredients : undefined,
    instructions: instructions?.length ? instructions : undefined,
    videoUrl: meal.strYoutube?.trim() || undefined,
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const blocked = guardGetRequest(request, {
      name: "food-catalog",
      windowSeconds: 60,
      limit: 30,
    });
    if (blocked) return blocked;

    const { searchParams } = new URL(request.url);
    const provider = searchParams.get("provider") ?? "themealdb";
    const action = searchParams.get("action") ?? "search";
    const q = (searchParams.get("q") ?? "").normalize("NFKC").trim();

    if (provider !== "themealdb") {
      return Response.json({ configured: false, rows: [], message: "不支持的数据来源。" }, { status: 400 });
    }

    const apiKey = process.env.THEMEALDB_API_KEY?.trim();
    if (!apiKey) {
      return Response.json(
        {
          configured: false,
          rows: [],
          message: "TheMealDB 尚未配置生产密钥（THEMEALDB_API_KEY），当前由 Copper 与 Forkue 开放数据独立运行。",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!q || q.length > 100 || !["search", "area", "lookup"].includes(action)) {
      return Response.json({ configured: true, rows: [], message: "请提供有效查询参数。" }, { status: 400 });
    }

    const endpoint =
      action === "area"
        ? `https://www.themealdb.com/api/json/v1/${encodeURIComponent(apiKey)}/filter.php?a=${encodeURIComponent(q)}`
        : action === "lookup"
          ? `https://www.themealdb.com/api/json/v1/${encodeURIComponent(apiKey)}/lookup.php?i=${encodeURIComponent(q)}`
          : `https://www.themealdb.com/api/json/v1/${encodeURIComponent(apiKey)}/search.php?s=${encodeURIComponent(q)}`;

    try {
      const upstream = await fetch(endpoint, {
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        return Response.json(
          { configured: true, rows: [], message: "TheMealDB 服务暂不可用。" },
          { status: 502, headers: { "Cache-Control": "no-store" } },
        );
      }
      const payload = (await upstream.json()) as { meals?: MealDbMeal[] | null };
      const rows = (payload.meals ?? []).slice(0, 20).map(mapMeal).filter(Boolean);
      return Response.json(
        { configured: true, rows },
        { headers: { "Cache-Control": "private, max-age=300" } },
      );
    } catch (error) {
      console.error("food-catalog upstream error:", error instanceof Error ? error.message : String(error));
      return Response.json(
        { configured: true, rows: [], message: "TheMealDB 请求超时或网络异常。" },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
  },
};
