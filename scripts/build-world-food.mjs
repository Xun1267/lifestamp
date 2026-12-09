#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "scripts/data");
const outDir = path.join(root, "public/food/world");
const forkueShardDir = path.join(outDir, "forkue");
const enrichmentPath = path.join(root, "src/food/data/world/enrichment.json");
const manualPath = path.join(root, "src/food/data/world/manual-overrides.json");
const wikiIndexOutPath = path.join(root, "src/food/data/world/wiki-index.json");
const cuisinesZhPath = path.join(root, "src/food/data/translations/cuisinesZh.json");
const ingredientsZhPath = path.join(root, "src/food/data/translations/ingredientsZh.json");
const dishNamesZhPath = path.join(root, "src/food/data/translations/dishNamesZh.json");
const forkueIngredientsZhPath = path.join(root, "src/food/data/translations/forkueIngredientsZh.json");
const wikiCacheDir = path.join(outDir, "wiki");
const copperUrl = "https://copperapp.app/data/copper-dishes.json";
const forkueUrl = "https://forkue.com/open/v1/index.json";

const shouldFetch = process.argv.includes("--fetch");

async function readJsonOptional(filePath, fallback) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function forkueShardKey(sourceId) {
  const ch = String(sourceId || "").trim().toLowerCase().charAt(0);
  return /^[0-9a-z]$/.test(ch) ? ch : "misc";
}

async function loadSnapshot(filename, url, collection) {
  const filePath = path.join(rawDir, filename);
  let text;
  if (shouldFetch) {
    console.log(`Fetching ${url} ...`);
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
    text = await response.text();
  } else {
    text = await readFile(filePath, "utf8");
  }
  const data = JSON.parse(text);
  if (data.license !== "CC-BY-4.0" || !Array.isArray(data[collection])
    || !data[collection].length || data[collection].length !== data.count) {
    throw new Error(`Check the licence and schema of ${url} before updating the snapshot`);
  }
  return { filePath, text, data };
}

/** Map Forkue's cuisine strings to ISO 3166-1 alpha-2 codes where unambiguous. */
const FORKUE_CUISINE_TO_ISO = {
  Afghan: "AF",
  Albanian: "AL",
  Algerian: "DZ",
  American: "US",
  "Asian-American": "US",
  "Chinese-American": "US",
  "Cuban-American": "US",
  "Filipino-American": "US",
  "French-American": "US",
  "Greek-American": "US",
  "Irish-American": "US",
  "Italian-American": "US",
  "Japanese-American": "US",
  "Korean-American": "US",
  "Mexican-American": "US",
  "Peruvian-American": "US",
  "Polish-American": "US",
  Cajun: "US",
  Creole: "US",
  Hawaiian: "US",
  "Tex-Mex": "US",
  Angolan: "AO",
  Antiguan: "AG",
  Argentinian: "AR",
  Armenian: "AM",
  Aruban: "AW",
  Australian: "AU",
  Austrian: "AT",
  Azerbaijani: "AZ",
  Bahamian: "BS",
  Bangladeshi: "BD",
  Barbadian: "BB",
  Basque: "ES",
  Catalan: "ES",
  Spanish: "ES",
  Belgian: "BE",
  Bolivian: "BO",
  Bosnian: "BA",
  Botswanan: "BW",
  Brazilian: "BR",
  British: "GB",
  Scottish: "GB",
  Bulgarian: "BG",
  Burmese: "MM",
  Cambodian: "KH",
  Cameroonian: "CM",
  Canadian: "CA",
  Caymanian: "KY",
  Chilean: "CL",
  Chinese: "CN",
  Colombian: "CO",
  "Costa Rican": "CR",
  Croatian: "HR",
  Cuban: "CU",
  Cypriot: "CY",
  Czech: "CZ",
  Danish: "DK",
  Dominican: "DO",
  "Dominican (Dominica)": "DM",
  Dutch: "NL",
  Ecuadorian: "EC",
  Egyptian: "EG",
  Emirati: "AE",
  Estonian: "EE",
  Ethiopian: "ET",
  Fijian: "FJ",
  Filipino: "PH",
  Finnish: "FI",
  French: "FR",
  Georgian: "GE",
  German: "DE",
  Ghanaian: "GH",
  Goan: "IN",
  Indian: "IN",
  Greek: "GR",
  Guatemalan: "GT",
  Haitian: "HT",
  Honduran: "HN",
  Hungarian: "HU",
  Icelandic: "IS",
  Indonesian: "ID",
  Iranian: "IR",
  Persian: "IR",
  Iraqi: "IQ",
  Irish: "IE",
  Israeli: "IL",
  Italian: "IT",
  Ivorian: "CI",
  Jamaican: "JM",
  Japanese: "JP",
  Jordanian: "JO",
  Kazakh: "KZ",
  Kenyan: "KE",
  Korean: "KR",
  Lao: "LA",
  Lebanese: "LB",
  Libyan: "LY",
  Lithuanian: "LT",
  Macedonian: "MK",
  Malaysian: "MY",
  Maltese: "MT",
  Mexican: "MX",
  Mongolian: "MN",
  Moroccan: "MA",
  Mozambican: "MZ",
  Nepalese: "NP",
  "New Zealand": "NZ",
  Nicaraguan: "NI",
  Nigerian: "NG",
  Norwegian: "NO",
  Pakistani: "PK",
  Palestinian: "PS",
  Panamanian: "PA",
  Paraguayan: "PY",
  Peruvian: "PE",
  Polish: "PL",
  Portuguese: "PT",
  "Puerto Rican": "PR",
  Romanian: "RO",
  Russian: "RU",
  Salvadoran: "SV",
  Samoan: "WS",
  "Saudi Arabian": "SA",
  Senegalese: "SN",
  Serbian: "RS",
  Singaporean: "SG",
  Slovak: "SK",
  Slovenian: "SI",
  Somali: "SO",
  "South African": "ZA",
  "Sri Lankan": "LK",
  Swedish: "SE",
  Swiss: "CH",
  Syrian: "SY",
  Taiwanese: "TW",
  Tanzanian: "TZ",
  Thai: "TH",
  Trinidadian: "TT",
  Tunisian: "TN",
  Turkish: "TR",
  Ugandan: "UG",
  Ukrainian: "UA",
  Uruguayan: "UY",
  Uzbek: "UZ",
  Venezuelan: "VE",
  Vietnamese: "VN",
  Yemeni: "YE",
  Zimbabwean: "ZW",
};

function cleanDifficulty(value) {
  if (value === "easy" || value === "medium" || value === "hard") return value;
  return undefined;
}

async function main() {
  await mkdir(rawDir, { recursive: true });
  await mkdir(outDir, { recursive: true });
  await mkdir(forkueShardDir, { recursive: true });

  const snapshots = await Promise.all([
    loadSnapshot("copper-dishes.json", copperUrl, "dishes"),
    loadSnapshot("forkue-index.json", forkueUrl, "recipes"),
  ]);
  const [copper, forkue] = snapshots.map(snapshot => snapshot.data);
  const forkueCards = await readJsonOptional(path.join(rawDir, "forkue-recipe-cards.json"), null);
  const enrichment = await readJsonOptional(enrichmentPath, { entities: {}, dishes: {} });
  const manual = await readJsonOptional(manualPath, { dishes: {} });
  const cuisinesZh = await readJsonOptional(cuisinesZhPath, { cuisines: {}, categories: {} });
  const ingredientsZh = await readJsonOptional(ingredientsZhPath, {});
  const dishNamesZh = await readJsonOptional(dishNamesZhPath, { byId: {}, byName: {} });
  const forkueIngredientsZh = await readJsonOptional(forkueIngredientsZhPath, {});

  const forkueCardMap = new Map((forkueCards?.recipes ?? []).map(r => [r.id, r]));
  const forkueShards = new Map();
  const wikiIndex = {};

  for (const [qid, ent] of Object.entries(enrichment.entities ?? {})) {
    if (ent && (ent.zhTitle || ent.enTitle)) {
      wikiIndex[qid] = {
        wikidataId: qid,
        ...(ent.zhTitle ? { zhTitle: ent.zhTitle } : {}),
        ...(ent.enTitle ? { enTitle: ent.enTitle } : {}),
        ...(ent.zhDesc || ent.enDesc ? { entityDescription: ent.zhDesc || ent.enDesc } : {}),
      };
    }
  }

  function foldDishName(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  // Index verified entities and localized Copper/curated names by folded name for safe Forkue matching
  const fallbackByFolded = new Map();
  for (const row of copper.dishes ?? []) {
    const id = `copper:${row.id}`;
    const enr = enrichment.dishes?.[id];
    const nameZh = manual.dishes?.[id]?.nameZh || dishNamesZh.byId?.[id] || enr?.nameZh;
    const key = foldDishName(row.dish);
    if (key && !fallbackByFolded.has(key)) {
      fallbackByFolded.set(key, { nameZh, enr });
    }
  }
  for (const [k, v] of Object.entries(dishNamesZh.byName ?? {})) {
    const key = foldDishName(k);
    if (key && !fallbackByFolded.has(key)) fallbackByFolded.set(key, { nameZh: v });
  }
  for (const ent of Object.values(enrichment.entities ?? {})) {
    if (ent?.enTitle) {
      const key = foldDishName(ent.enTitle);
      if (key && !fallbackByFolded.has(key)) {
        fallbackByFolded.set(key, { nameZh: ent.zhTitle || ent.zhLabel, ent });
      }
    }
  }

  function resolveMergedFields(id, rawName, base, alternateNames = []) {
    const man = manual.dishes?.[id];
    const enr = enrichment.dishes?.[id];
    const nameKey = String(rawName || "").trim().toLowerCase();
    const foldedKey = foldDishName(rawName);
    let fallbackMatch = fallbackByFolded.get(foldedKey);
    if (!fallbackMatch && alternateNames.length) {
      for (const alt of alternateNames) {
        fallbackMatch = fallbackByFolded.get(foldDishName(alt));
        if (fallbackMatch) break;
      }
    }

    const dictZh = dishNamesZh.byId?.[id] || dishNamesZh.byName?.[nameKey] || fallbackMatch?.nameZh;
    const nameZh = man?.nameZh || dictZh || enr?.nameZh || enr?.zhTitle || undefined;
    const wikidataId =
      man?.wikidataId ||
      enr?.wikidataId ||
      fallbackMatch?.enr?.wikidataId ||
      fallbackMatch?.ent?.wikidataId ||
      undefined;
    const ent = wikidataId ? enrichment.entities?.[wikidataId] : undefined;
    const wikiKey =
      (ent?.wikiFetched && ent?.wikiLang ? wikidataId : undefined) ||
      enr?.wikiKey ||
      fallbackMatch?.enr?.wikiKey;
    const rawSummary = enr?.wikiSummary || ent?.wikiSummary || fallbackMatch?.enr?.wikiSummary;
    const summarySnippet = rawSummary ? rawSummary.split(/\n+/)[0].slice(0, 220) : undefined;
    const resolvedImage =
      man?.image ||
      enr?.image ||
      ent?.image ||
      fallbackMatch?.enr?.image ||
      fallbackMatch?.ent?.image;

    return {
      ...base,
      ...(nameZh ? { nameZh } : {}),
      ...(base.cuisine && cuisinesZh.cuisines?.[base.cuisine] ? { cuisineZh: cuisinesZh.cuisines[base.cuisine] } : {}),
      ...(base.category && cuisinesZh.categories?.[base.category] ? { categoryZh: cuisinesZh.categories[base.category] } : {}),
      ...(resolvedImage ? { image: resolvedImage } : {}),
      ...(man?.originNotes ? { originNotes: man.originNotes } : {}),
      ...(man?.spiceIds ? { spiceIds: man.spiceIds } : {}),
      ...(man?.recipeIds ? { recipeIds: man.recipeIds } : {}),
      ...(man?.cultureArticleIds ? { cultureArticleIds: man.cultureArticleIds } : {}),
      ...(wikidataId ? { wikidataId } : {}),
      ...(man?.enTitle || enr?.enTitle || ent?.enTitle ? { enTitle: man?.enTitle || enr?.enTitle || ent?.enTitle } : {}),
      ...(enr?.zhTitle || ent?.zhTitle ? { zhTitle: enr?.zhTitle || ent?.zhTitle } : {}),
      ...(wikiKey ? { wikiKey } : {}),
      ...(ent?.wikiLang ? { wikiLang: ent.wikiLang } : {}),
      ...(enr?.wikiUrl || ent?.wikiUrl ? { wikiUrl: enr?.wikiUrl || ent?.wikiUrl } : {}),
      ...(summarySnippet ? { wikiSummary: summarySnippet } : {}),
      ...(man?.manual ? { manual: true } : {}),
    };
  }

  const dishes = [];

  for (const row of copper.dishes ?? []) {
    const code = String(row.country_code || "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(code) || !row.id || !row.dish || !row.url) {
      throw new Error(`Invalid Copper row: ${row.id}`);
    }
    const ingredients = String(row.ingredients || "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    const localizedIngredients = ingredients.map((token) => {
      const k = token.toLowerCase();
      return ingredientsZh[k] || ingredientsZh[k.replace(/s$/, "")] || token;
    });
    const references = String(row.sources || "")
      .split(/\s+/)
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\//i.test(s));

    const id = `copper:${row.id}`;
    const durationMinutes = typeof row.minutes === "number" && row.minutes > 0 ? row.minutes : undefined;
    dishes.push(
      resolveMergedFields(id, row.dish, {
        id,
        source: "copper",
        sourceId: String(row.id),
        sourceUrl: String(row.url),
        name: String(row.dish).trim(),
        countryCode: code,
        cuisine: row.region ? String(row.region).trim() : String(row.country || "").trim(),
        ...(durationMinutes ? { durationMinutes, durationIsTotal: true } : {}),
        difficulty: cleanDifficulty(row.difficulty),
        ingredients,
        ingredientsZh: localizedIngredients,
        stepCount: typeof row.steps === "number" && row.steps > 0 ? row.steps : undefined,
        references,
      }),
    );
  }

  for (const row of forkue.recipes ?? []) {
    if (!row.id || !row.name || !row.url) throw new Error(`Invalid Forkue row: ${row.id}`);
    const cuisine = String(row.cuisine || "").trim();
    const countryCode = FORKUE_CUISINE_TO_ISO[cuisine];
    const id = `forkue:${row.id}`;
    const card = forkueCardMap.get(row.id);
    const durationMinutes =
      typeof card?.minutes?.total === "number" && card.minutes.total > 0
        ? card.minutes.total
        : typeof row.total === "number" && row.total > 0
          ? row.total
          : undefined;
    const prepMinutes = typeof card?.minutes?.prep === "number" && card.minutes.prep > 0 ? card.minutes.prep : undefined;
    const cookMinutes = typeof card?.minutes?.cook === "number" && card.minutes.cook > 0 ? card.minutes.cook : undefined;
    const difficulty = cleanDifficulty(card?.difficulty);

    if (card) {
      const shardKey = forkueShardKey(row.id);
      const shardObj = forkueShards.get(shardKey) || {};
      const zhList = forkueIngredientsZh[id];
      shardObj[row.id] = {
        ...(card.description ? { description: String(card.description).trim() } : {}),
        ...(prepMinutes ? { prepMinutes } : {}),
        ...(cookMinutes ? { cookMinutes } : {}),
        ...(typeof card.servings === "number" && card.servings > 0 ? { servings: card.servings } : {}),
        ...(difficulty ? { difficulty } : {}),
        ...(Array.isArray(card.ingredients) && card.ingredients.length ? { ingredients: card.ingredients } : {}),
        ...(Array.isArray(zhList) && zhList.length === card.ingredients?.length
          ? { ingredientsZh: zhList }
          : {}),
        ...(card.nutrition
          ? {
              nutrition: {
                ...(typeof card.nutrition.calories === "number" ? { calories: card.nutrition.calories } : {}),
                ...(typeof card.nutrition.protein_g === "number" ? { protein_g: card.nutrition.protein_g } : {}),
                ...(typeof card.nutrition.carbs_g === "number" ? { carbs_g: card.nutrition.carbs_g } : {}),
                ...(typeof card.nutrition.fat_g === "number" ? { fat_g: card.nutrition.fat_g } : {}),
              },
            }
          : {}),
      };
      forkueShards.set(shardKey, shardObj);
    }

    dishes.push(
      resolveMergedFields(
        id,
        row.name,
        {
          id,
          source: "forkue",
          sourceId: String(row.id),
          sourceUrl: String(row.url),
          detailUrl: row.json ? String(row.json) : undefined,
          name: String(row.name).trim(),
          ...(countryCode ? { countryCode } : {}),
          cuisine: cuisine || undefined,
          category: row.course ? String(row.course).trim() : undefined,
          ...(durationMinutes ? { durationMinutes, durationIsTotal: true } : {}),
          ...(prepMinutes ? { prepMinutes } : {}),
          ...(cookMinutes ? { cookMinutes } : {}),
          ...(difficulty ? { difficulty } : {}),
        },
        Array.isArray(card?.alternateName) ? card.alternateName : [],
      ),
    );
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    sources: {
      copper: {
        name: copper.name || "Copper — traditional dishes of the world",
        version: copper.version,
        updated: copper.updated,
        count: (copper.dishes ?? []).length,
        license: copper.license || "CC-BY-4.0",
        attribution: copper.attribution || "Copper — traditional dishes of the world (https://copperapp.app)",
        url: "https://copperapp.app/data/",
      },
      forkue: {
        name: "Forkue Open Recipe Index",
        built: forkue.built,
        count: (forkue.recipes ?? []).length,
        license: forkue.license || "CC-BY-4.0",
        attribution: forkue.attribution || "Forkue Open Recipe Index (https://forkue.com)",
        url: "https://forkue.com/developers/",
      },
    },
    count: dishes.length,
    dishes,
  };

  if (new Set(dishes.map(dish => dish.id)).size !== dishes.length) {
    throw new Error("Duplicate source IDs in world food data");
  }
  if (shouldFetch) {
    await Promise.all(snapshots.map(({ filePath, text }) => writeFile(filePath, text, "utf8")));
  }

  // Build dedicated attribution & license manifest for the 「资料与授权」 page.
  const wikiMetaCache = new Map();
  async function readWikiMeta(key) {
    if (!key) return undefined;
    if (wikiMetaCache.has(key)) return wikiMetaCache.get(key);
    const doc = await readJsonOptional(path.join(wikiCacheDir, `${key}.json`), undefined);
    const meta = doc
      ? {
          wikiTitle: doc.title,
          wikiLang: doc.language,
          wikiUrl: doc.url,
          wikiRevisionId: doc.revisionId,
          wikiRevisionAt: doc.revisionAt,
          wikiLicense: doc.license || "CC BY-SA 4.0",
          wikiLicenseUrl: doc.licenseUrl || "https://creativecommons.org/licenses/by-sa/4.0/",
          wikiModified: doc.modified,
        }
      : undefined;
    wikiMetaCache.set(key, meta);
    return meta;
  }

  const attributionEntries = {};
  for (const dish of dishes) {
    const enr = enrichment.dishes?.[dish.id];
    const card = dish.source === "forkue" ? forkueCardMap.get(dish.sourceId) : undefined;
    const imgMatch = dish.image?.match(/^\/food\/images\/world\/(Q\d+)\.webp$/);
    const imgEnt = (imgMatch ? enrichment.entities?.[imgMatch[1]] : undefined)
      || (dish.wikidataId ? enrichment.entities?.[dish.wikidataId] : undefined);
    const wikiMeta = await readWikiMeta(dish.wikiKey || dish.wikidataId);

    const record = {};
    if (dish.source === "forkue" && card?.attribution) {
      record.attribution = card.attribution;
    }
    if (dish.image) {
      if (enr?.imageStatus === "forkue_wikimedia_webp" && card?.image?.creditUrl) {
        if (card.image.credit) record.imageCredit = card.image.credit;
        record.imageSourceUrl = card.image.creditUrl;
        if (card.image.license) record.imageLicense = card.image.license;
        if (/ai[-_ ]generated/i.test(card.image.credit || "")) record.imageIsAi = true;
      } else if (imgEnt?.imageFilename || imgEnt?.imageLicense) {
        if (imgEnt.imageFilename) {
          record.imageFilename = imgEnt.imageFilename;
          record.imageSourceUrl = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(imgEnt.imageFilename.replace(/ /g, "_"))}`;
        }
        if (imgEnt.imageLicense) record.imageLicense = imgEnt.imageLicense;
      }
    }
    if (wikiMeta) {
      Object.assign(record, wikiMeta);
    } else if (dish.wikiUrl) {
      record.wikiUrl = dish.wikiUrl;
      record.wikiTitle = dish.zhTitle || dish.enTitle;
      record.wikiLang = dish.wikiLang;
      record.wikiLicense = "CC BY-SA 4.0";
      record.wikiLicenseUrl = "https://creativecommons.org/licenses/by-sa/4.0/";
    }
    if (Object.keys(record).length > 0) {
      attributionEntries[dish.id] = record;
    }
  }

  const outPath = path.join(outDir, "world-dishes.json");
  const existingWorld = await readJsonOptional(outPath, undefined);
  const stableCompare = obj => JSON.stringify({ ...obj, generatedAt: "" });
  if (existingWorld && stableCompare(existingWorld) === stableCompare(payload)) {
    payload.generatedAt = existingWorld.generatedAt;
  }

  const attributionsPayload = {
    generatedAt: payload.generatedAt,
    sources: payload.sources,
    entries: attributionEntries,
  };

  async function writeIfChanged(filePath, nextText) {
    try {
      const prev = await readFile(filePath, "utf8");
      if (prev === nextText) return false;
    } catch {}
    await writeFile(filePath, nextText, "utf8");
    return true;
  }

  await writeIfChanged(outPath, JSON.stringify(payload));
  await writeIfChanged(path.join(outDir, "attributions.json"), JSON.stringify(attributionsPayload));
  await writeIfChanged(wikiIndexOutPath, JSON.stringify(wikiIndex));
  await Promise.all(
    [...forkueShards.entries()].map(([shardKey, obj]) =>
      writeIfChanged(path.join(forkueShardDir, `${shardKey}.json`), JSON.stringify(obj)),
    ),
  );
  const bytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
  const countries = new Set(dishes.map((d) => d.countryCode).filter(Boolean));
  const withImg = dishes.filter(d => Boolean(d.image)).length;
  const withZh = dishes.filter(d => Boolean(d.nameZh)).length;
  console.log(
    `Generated ${outPath}: ${dishes.length} dishes across ${countries.size} country codes (${(bytes / 1024).toFixed(1)} KB), ` +
    `${withImg} with photos, ${withZh} with Chinese names, ${forkueShards.size} Forkue shards`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
