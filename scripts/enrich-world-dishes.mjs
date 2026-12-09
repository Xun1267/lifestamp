import { execFile } from "node:child_process";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { plainText, userAgent, wikiApi, wikiBlocks } from "../shared/food-wiki.mjs";

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const copperPath = path.join(root, "scripts/data/copper-dishes.json");
const forkueCardsPath = path.join(root, "scripts/data/forkue-recipe-cards.json");
const manualPath = path.join(root, "src/food/data/world/manual-overrides.json");
const enrichmentPath = path.join(root, "src/food/data/world/enrichment.json");
const auditPath = path.join(root, "src/food/data/world/audit.json");
const wikiOutDir = path.join(root, "public/food/world/wiki");
const imgOutDir = path.join(root, "public/food/images/world");
const tmpDlDir = "/tmp/larder-world-dl";
const pythonBin = process.env.PYTHON_BIN || "/Library/Frameworks/Python.framework/Versions/3.13/bin/python3";

const args = new Set(process.argv.slice(2));
const refreshAll = args.has("--refresh");
const copperOnly = args.has("--copper-only");
const forkueOnly = args.has("--forkue-only");
const skipForkueThumbs = args.has("--no-forkue-thumbs");
const skipForkueWiki = args.has("--skip-forkue-wiki");
const retryUnmatched = args.has("--retry-unmatched");

const BANNED_WIKI_TITLE =
  /(_cuisine$|^Cuisine_of_|^List_of_|^Culture_of_|^History_of_|^Economy_of_|^Dried_lime$|^Oshikundu$|^Category:|_\(disambiguation\)$)/i;

const NON_FOOD_DESC =
  /\b(municipality|village|commune|township|province|county|district|river|mountain|island|album|single|song|film|television|series|novel|band|musician|singer|actor|actress|footballer|player|politician|writer|poet|painter|company|brand|airport|station|church|temple|taxon|genus|species of (bird|mammal|insect|beetle|spider|moth|fungus))\b/i;

const FOOD_HINT_DESC =
  /\b(dish|food|soup|stew|bread|flatbread|pastry|cake|dessert|dumpling|noodle|pasta|rice|curry|salad|sauce|condiment|porridge|sausage|cheese|drink|beverage|cuisine|snack|pie|sandwich|roast|seafood|meat|breakfast|appetizer|sweet|confection|fermented)\b/i;

const NON_FOOD_QIDS = new Set([
  "Q5", "Q515", "Q532", "Q6256", "Q11424", "Q482994", "Q7366", "Q215380", "Q7725634",
]);

const NON_RETRYABLE = /Article unavailable|Wikidata identity mismatch|Unsupported site|HTTP 400|HTTP 404/i;

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function readJsonSafe(p, fallback) {
  try {
    return JSON.parse(await readFile(p, "utf8"));
  } catch {
    return fallback;
  }
}

async function retry(fn, label, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = lastErr?.cause?.code || lastErr?.message || String(lastErr);
      if (NON_RETRYABLE.test(msg)) {
        throw new Error(`${label}: ${msg}`);
      }
      if (i < tries - 1) {
        await new Promise(r => setTimeout(r, 800 * (i + 1)));
      }
    }
  }
  throw new Error(`${label}: ${lastErr?.cause?.code || lastErr?.message || lastErr}`);
}

function extractCopperWikiTitle(sources) {
  const matches = String(sources || "").match(/https?:\/\/en\.wikipedia\.org\/wiki\/([^#\s?]+)/gi) || [];
  for (const m of matches) {
    const raw = decodeURIComponent(m.replace(/^https?:\/\/en\.wikipedia\.org\/wiki\//i, ""));
    const clean = raw.replace(/_/g, " ").trim();
    if (!clean) continue;
    if (BANNED_WIKI_TITLE.test(raw.replace(/ /g, "_"))) continue;
    return clean;
  }
  return undefined;
}

function isBadImageFilename(name) {
  if (!name) return true;
  return /\.(svg|ogg|ogv|webm|pdf|djvu)$/i.test(name) ||
    /(flag_of|coat_of_arms|map_of|location_of|locator_map|wikibooks|commons-logo|stub)/i.test(name);
}

async function resolveTitlesBatch(titles) {
  if (!titles.length) return new Map();
  let data;
  try {
    data = await retry(
      () =>
        wikiApi("en", {
          action: "query",
          titles: titles.join("|"),
          redirects: "1",
          prop: "pageprops|pageimages|info",
          inprop: "url",
          piprop: "name",
          ppprop: "wikibase_item|disambiguation",
        }),
      `enwiki batch (${titles[0]})`,
    );
  } catch (err) {
    if (titles.length === 1) {
      console.warn(`  ! enwiki title failed (${titles[0]}): ${err.message}`);
      return new Map();
    }
    const mid = Math.ceil(titles.length / 2);
    const left = await resolveTitlesBatch(titles.slice(0, mid));
    const right = await resolveTitlesBatch(titles.slice(mid));
    return new Map([...left, ...right]);
  }

  const redirects = new Map((data.query?.redirects ?? []).map(r => [r.from, r.to]));
  const normalized = new Map((data.query?.normalized ?? []).map(n => [n.from, n.to]));
  const pagesByTitle = new Map();
  for (const page of data.query?.pages ?? []) {
    pagesByTitle.set(page.title, page);
  }

  const out = new Map();
  for (const input of titles) {
    let t = normalized.get(input) ?? input;
    for (let i = 0; i < 4 && redirects.has(t); i++) t = redirects.get(t);
    const page = pagesByTitle.get(t);
    if (!page || page.missing || page.pageprops?.disambiguation !== undefined) continue;
    if (BANNED_WIKI_TITLE.test(page.title.replace(/ /g, "_"))) continue;
    const qid = page.pageprops?.wikibase_item;
    if (!qid) continue;
    const pageimage = page.pageimage && !isBadImageFilename(page.pageimage) ? page.pageimage : undefined;
    out.set(input, {
      enTitle: page.title,
      wikidataId: qid,
      url: page.fullurl,
      pageimage,
    });
  }
  return out;
}

async function fetchWikidataEntitiesBatch(qids) {
  if (!qids.length) return new Map();
  let data;
  try {
    data = await retry(
      () =>
        wikiApi("wd", {
          action: "wbgetentities",
          ids: qids.join("|"),
          props: "sitelinks|labels|descriptions|claims",
          languages: "zh-cn|zh-hans|zh|en",
        }),
      `wd batch (${qids[0]})`,
    );
  } catch (err) {
    if (qids.length === 1) return new Map();
    const mid = Math.ceil(qids.length / 2);
    return new Map([
      ...(await fetchWikidataEntitiesBatch(qids.slice(0, mid))),
      ...(await fetchWikidataEntitiesBatch(qids.slice(mid))),
    ]);
  }

  const out = new Map();
  for (const [qid, entity] of Object.entries(data.entities ?? {})) {
    if (!entity || entity.missing) continue;
    const p31 = (entity.claims?.P31 ?? [])
      .map(c => c.mainsnak?.datavalue?.value?.id)
      .filter(Boolean);
    const zhLabel =
      entity.labels?.["zh-cn"]?.value ||
      entity.labels?.["zh-hans"]?.value ||
      entity.labels?.zh?.value;
    const enLabel = entity.labels?.en?.value;
    const zhDesc =
      entity.descriptions?.["zh-cn"]?.value ||
      entity.descriptions?.["zh-hans"]?.value ||
      entity.descriptions?.zh?.value;
    const enDesc = entity.descriptions?.en?.value;
    const zhTitle = entity.sitelinks?.zhwiki?.title;
    const enTitle = entity.sitelinks?.enwiki?.title;
    const p18 = entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
    out.set(qid, {
      wikidataId: qid,
      zhLabel,
      enLabel,
      zhDesc,
      enDesc,
      zhTitle,
      enTitle,
      p31,
      p18: p18 && !isBadImageFilename(p18) ? p18 : undefined,
    });
  }
  return out;
}

async function searchWikidataDish(dishName, countryName) {
  try {
    const res = await retry(
      () =>
        wikiApi("wd", {
          action: "wbsearchentities",
          search: dishName,
          language: "en",
          type: "item",
          limit: "6",
        }),
      `wdsearch ${dishName}`,
    );
    const hits = res.search ?? [];
    for (const hit of hits) {
      const desc = `${hit.description || ""}`;
      if (NON_FOOD_DESC.test(desc)) continue;
      if (FOOD_HINT_DESC.test(desc)) return hit.id;
      const labelLower = (hit.label || "").toLowerCase();
      const dishLower = dishName.toLowerCase();
      if ((labelLower === dishLower || labelLower.includes(dishLower)) &&
        (!desc || FOOD_HINT_DESC.test(desc) || (countryName && desc.toLowerCase().includes(countryName.toLowerCase())))) {
        return hit.id;
      }
    }
    const wp = await retry(
      () =>
        wikiApi("en", {
          action: "query",
          list: "search",
          srsearch: `"${dishName}" dish`,
          srlimit: "3",
        }),
      `enwiki search ${dishName}`,
    );
    for (const item of wp.query?.search ?? []) {
      if (BANNED_WIKI_TITLE.test(item.title.replace(/ /g, "_"))) continue;
      const snip = plainText(item.snippet || "");
      if (FOOD_HINT_DESC.test(snip)) {
        const resolved = await resolveTitlesBatch([item.title]);
        const match = resolved.get(item.title);
        if (match) return match.wikidataId;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Batch Wikimedia Commons imageinfo query (up to 15 filenames per request).
 */
async function commonsImageBatch(filenames) {
  if (!filenames.length) return new Map();
  let data;
  try {
    data = await retry(
      () =>
        wikiApi("commons", {
          action: "query",
          titles: filenames.map(f => "File:" + f).join("|"),
          redirects: "1",
          prop: "imageinfo",
          iiprop: "url|extmetadata",
          iiurlwidth: "640",
        }),
      `commons batch (${filenames[0]})`,
    );
  } catch (err) {
    if (filenames.length === 1) return new Map();
    const mid = Math.ceil(filenames.length / 2);
    return new Map([
      ...(await commonsImageBatch(filenames.slice(0, mid))),
      ...(await commonsImageBatch(filenames.slice(mid))),
    ]);
  }

  const redirects = new Map((data.query?.redirects ?? []).map(r => [r.from, r.to]));
  const normalized = new Map((data.query?.normalized ?? []).map(n => [n.from, n.to]));
  const pageByTitle = new Map((data.query?.pages ?? []).map(p => [p.title, p]));

  const out = new Map();
  for (const rawFile of filenames) {
    let key = "File:" + rawFile;
    key = normalized.get(key) ?? key;
    for (let i = 0; i < 3 && redirects.has(key); i++) key = redirects.get(key);
    const page = pageByTitle.get(key);
    const info = page?.imageinfo?.[0];
    if (!info) continue;
    const meta = info.extmetadata || {};
    const license = plainText(meta.LicenseShortName?.value);
    if (!/^(Public domain|CC0|CC BY(?:-SA)? [1-4]\.\d)$/i.test(license)) continue;
    const url = info.thumburl || info.url;
    if (!url || !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(url)) continue;
    out.set(rawFile, {
      filename: rawFile,
      license,
      downloadUrl: url,
      sourceUrl: info.descriptionurl,
    });
  }
  return out;
}

/**
 * Fetch MediaWiki full article extracts one page at a time per endpoint
 * (MediaWiki's TextExtracts forces exlimit=1 for full-body extracts).
 * Polite 150ms spacing is enforced per site endpoint inside wikiApi / here.
 */
async function fetchWikiArticlesBatch(site, items) {
  if (!items.length) return new Map();
  const out = new Map();
  let done = 0;
  for (const item of items) {
    done++;
    try {
      const data = await retry(
        () =>
          wikiApi(site, {
            action: "query",
            titles: item.title,
            redirects: "1",
            prop: "extracts|info|revisions|pageprops",
            inprop: "url",
            rvprop: "ids|timestamp",
            variant: site === "zh" ? "zh-cn" : "en",
          }),
        `${site}wiki ${item.title}`,
        3,
      );
      const page = data.query?.pages?.[0];
      if (!page || page.missing || page.pageprops?.disambiguation !== undefined) continue;
      if (page.pageprops?.wikibase_item !== item.wikidataId) continue;
      const blocks = wikiBlocks(page.extract || "");
      if (!blocks.length) continue;
      const firstHeading = blocks.findIndex(b => b.type === "heading");
      const intro = blocks.slice(0, firstHeading < 0 ? blocks.length : firstHeading);
      out.set(item.wikidataId, {
        language: site,
        title: page.title,
        revisionId: page.revisions?.[0]?.revid,
        revisionAt: page.revisions?.[0]?.timestamp,
        url: page.fullurl,
        license: "CC BY-SA 4.0",
        licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
        modified: site === "zh"
          ? "节选正文，移除导航、表格及编辑控件，中文转换为简体。"
          : "节选英文正文，移除导航、表格及编辑控件。",
        fetchedAt: new Date().toISOString(),
        intro,
        blocks,
      });
    } catch {
      // Skip non-available articles cleanly
    }
    if (done % 25 === 0 || done === items.length) {
      console.log(`    ${site}wiki extract progress: ${done}/${items.length} (saved: ${out.size})`);
    }
  }
  return out;
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      await worker(items[i], i);
    }
  });
  await Promise.all(runners);
}

/**
 * Download remote images concurrently into tmp files, then batch-convert via a single Python PIL invocation.
 */
async function batchDownloadAndConvertToWebp(jobs, maxWidth = 680) {
  if (!jobs.length) return new Set();
  await mkdir(tmpDlDir, { recursive: true });
  const pendingConvert = [];
  const directWebpOk = new Set();

  await runPool(jobs, 6, async (job, i) => {
    try {
      const buf = await retry(async () => {
        const r = await fetch(job.url, {
          headers: { "User-Agent": userAgent },
          signal: AbortSignal.timeout(18000),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return Buffer.from(await r.arrayBuffer());
      }, `dl ${job.key}`, 3);

      // Fast-path: if already WebP (RIFF....WEBP) and copyDirectIfWebp is set (Forkue 480.webp!), copy directly!
      if (job.copyDirectIfWebp && buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
        await writeFile(job.outPath, buf);
        directWebpOk.add(job.key);
        return;
      }

      const tmpIn = path.join(tmpDlDir, `dl-${process.pid}-${i}.bin`);
      await writeFile(tmpIn, buf);
      pendingConvert.push({ key: job.key, inPath: tmpIn, outPath: job.outPath });
    } catch (err) {
      console.warn(`  ! dl fail ${job.key}: ${err.message}`);
    }
  });

  if (pendingConvert.length) {
    const manifestPath = path.join(tmpDlDir, `manifest-${process.pid}.json`);
    await writeFile(manifestPath, JSON.stringify(pendingConvert), "utf8");
    const pyCode = `
import json, sys
from PIL import Image, ImageOps
manifest = json.load(open(sys.argv[1]))
max_w = int(sys.argv[2])
ok = []
for row in manifest:
    try:
        img = Image.open(row["inPath"])
        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "transparency" in img.info else "RGB")
        w, h = img.size
        if w > max_w:
            img = img.resize((max_w, max(1, round(h * max_w / w))), Image.Resampling.LANCZOS)
        img.save(row["outPath"], format="WEBP", quality=82, method=4)
        ok.append(row["key"])
    except Exception as e:
        print(f"PIL skip {row['key']}: {e}", file=sys.stderr)
print(json.dumps(ok))
`;
    const { stdout } = await execFileAsync(pythonBin, ["-c", pyCode, manifestPath, String(maxWidth)], {
      maxBuffer: 10 * 1024 * 1024,
    });
    const okKeys = JSON.parse(stdout.trim() || "[]");
    for (const k of okKeys) directWebpOk.add(k);
  }

  await rm(tmpDlDir, { recursive: true, force: true }).catch(() => {});
  return directWebpOk;
}

async function hydrateEntitiesBatch(qids, enrichment, extraHints = new Map()) {
  const uniqueQids = [...new Set(qids)].filter(q => {
    const ent = enrichment.entities[q];
    if (!ent) return false;
    if (ent.p31?.some(p => NON_FOOD_QIDS.has(p))) return false;
    if (ent.enDesc && NON_FOOD_DESC.test(ent.enDesc) && !FOOD_HINT_DESC.test(ent.enDesc)) return false;
    return true;
  });

  // 1. Batch commons check for all entities needing an image check
  const needImgCheck = uniqueQids.filter(q => {
    const ent = enrichment.entities[q];
    if (refreshAll) return true;
    if (!ent.imageChecked) return true;
    return false;
  });

  if (needImgCheck.length) {
    console.log(`  Batch checking Commons licenses for ${needImgCheck.length} entities...`);
    const fileToQids = new Map();
    const allFiles = [];
    for (const q of needImgCheck) {
      const ent = enrichment.entities[q];
      const hint = extraHints.get(q);
      const file = hint?.pageimage || ent.pageimage || ent.p18;
      if (file && !isBadImageFilename(file)) {
        ent.pageimage = ent.pageimage || file;
        allFiles.push(file);
        const list = fileToQids.get(file) || [];
        list.push(q);
        fileToQids.set(file, list);
      } else {
        ent.imageChecked = true;
      }
    }

    const uniqueFiles = [...new Set(allFiles)];
    const commonsMap = new Map();
    for (let i = 0; i < uniqueFiles.length; i += 15) {
      const res = await commonsImageBatch(uniqueFiles.slice(i, i + 15));
      for (const [f, info] of res) commonsMap.set(f, info);
      if ((i / 15) % 4 === 3 || i + 15 >= uniqueFiles.length) {
        console.log(`    commons batch: ${Math.min(i + 15, uniqueFiles.length)}/${uniqueFiles.length} (licensed: ${commonsMap.size})`);
      }
    }

    const dlJobs = [];
    for (const q of needImgCheck) {
      const ent = enrichment.entities[q];
      const hint = extraHints.get(q);
      const file = hint?.pageimage || ent.pageimage || ent.p18;
      const info = file ? commonsMap.get(file) : undefined;
      if (!info) {
        ent.imageChecked = true;
        continue;
      }
      const outPath = path.join(imgOutDir, `${q}.webp`);
      dlJobs.push({ key: q, url: info.downloadUrl, outPath, filename: info.filename, license: info.license });
    }

    console.log(`  Downloading & converting ${dlJobs.length} dish photos to local WebP...`);
    const okKeys = await batchDownloadAndConvertToWebp(dlJobs, 680);
    for (const job of dlJobs) {
      const ent = enrichment.entities[job.key];
      ent.imageChecked = true;
      if (okKeys.has(job.key)) {
        ent.image = `/food/images/world/${job.key}.webp`;
        ent.imageLicense = job.license;
        ent.imageFilename = job.filename;
      }
    }
  }

  // 2. Fetch Wikipedia articles (zhwiki first, then enwiki fallback)
  const needWiki = [];
  for (const q of uniqueQids) {
    const ent = enrichment.entities[q];
    if (!ent.zhTitle && !ent.enTitle) continue;
    const fileOk = await exists(path.join(wikiOutDir, `${q}.json`));
    if (refreshAll || !fileOk) {
      needWiki.push(q);
    }
  }

  if (needWiki.length) {
    const zhItems = needWiki
      .map(q => ({ wikidataId: q, title: enrichment.entities[q].zhTitle }))
      .filter(i => Boolean(i.title));
    console.log(`  Fetching ${zhItems.length} zhwiki extracts...`);
    const zhArticles = await fetchWikiArticlesBatch("zh", zhItems);

    const enItems = needWiki
      .filter(q => !zhArticles.has(q) && enrichment.entities[q].enTitle)
      .map(q => ({ wikidataId: q, title: enrichment.entities[q].enTitle }));
    console.log(`  Fetching ${enItems.length} enwiki extracts...`);
    const enArticles = await fetchWikiArticlesBatch("en", enItems);

    for (const q of needWiki) {
      const ent = enrichment.entities[q];
      const art = zhArticles.get(q) || enArticles.get(q);
      ent.wikiFetched = true;
      if (art) {
        const payload = {
          ...art,
          wikidataId: q,
          zhTitle: ent.zhTitle,
          enTitle: ent.enTitle,
          entityDescription: ent.zhDesc || ent.enDesc,
        };
        await writeFile(path.join(wikiOutDir, `${q}.json`), JSON.stringify(payload, null, 2), "utf8");
        ent.wikiLang = art.language;
        ent.wikiTitle = art.title;
        ent.wikiUrl = art.url;
        ent.wikiSummary = art.intro.slice(0, 2).map(b => b.text).join("\n\n");
        ent.verifiedAt = new Date().toISOString();
      }
    }
  }
}

async function main() {
  await mkdir(wikiOutDir, { recursive: true });
  await mkdir(imgOutDir, { recursive: true });

  const copper = await readJsonSafe(copperPath, { dishes: [] });
  const forkueCards = await readJsonSafe(forkueCardsPath, { recipes: [] });
  const manual = await readJsonSafe(manualPath, { dishes: {} });
  const enrichment = await readJsonSafe(enrichmentPath, { updatedAt: null, entities: {}, dishes: {} });
  enrichment.entities ||= {};
  enrichment.dishes ||= {};
  const manualDishes = manual.dishes || {};

  async function saveCheckpoint() {
    enrichment.updatedAt = new Date().toISOString();
    await writeFile(enrichmentPath, JSON.stringify(enrichment, null, 2), "utf8");
  }

  // PHASE 1: COPPER (586 dishes)
  if (!forkueOnly) {
    console.log(`\n=== Phase 1: Processing ${copper.dishes.length} Copper traditional dishes ===`);
    const dishTitleMap = new Map();
    const pendingSearch = [];
    const preCandidates = [];

    for (const row of copper.dishes) {
      const id = `copper:${row.id}`;
      const man = manualDishes[id];
      const cur = enrichment.dishes[id];
      if (!refreshAll && cur && (cur.wikidataId || !retryUnmatched) && (!man?.enTitle || cur.enTitle === man.enTitle)) {
        continue;
      }
      const urlTitle = man?.enTitle || extractCopperWikiTitle(row.sources);
      if (urlTitle) {
        preCandidates.push({ id, row, man, candidateTitle: urlTitle, via: "copper_wikipedia_source" });
      } else {
        preCandidates.push({ id, row, man, candidateTitle: row.dish, via: "dish_title_exact" });
      }
    }

    if (preCandidates.length) {
      const uniqueTitles = [...new Set(preCandidates.filter(p => !p.man?.wikidataId).map(p => p.candidateTitle))];
      console.log(`Batch-resolving ${uniqueTitles.length} Copper Wikipedia candidate titles...`);
      for (let i = 0; i < uniqueTitles.length; i += 20) {
        const res = await resolveTitlesBatch(uniqueTitles.slice(i, i + 20));
        for (const [k, v] of res) dishTitleMap.set(k, v);
      }
      console.log(`  Matched ${dishTitleMap.size}/${uniqueTitles.length} via direct enwiki lookup.`);

      for (const p of preCandidates) {
        const hit = dishTitleMap.get(p.candidateTitle);
        if (!p.man?.wikidataId && !hit) {
          pendingSearch.push(p);
        }
      }

      console.log(`Searching Wikidata for remaining ${pendingSearch.length} unmatched Copper dishes...`);
      const searchQids = new Map();
      for (let i = 0; i < pendingSearch.length; i++) {
        const p = pendingSearch[i];
        const qid = await searchWikidataDish(p.row.dish, p.row.country);
        if (qid) searchQids.set(p.id, qid);
        if ((i + 1) % 25 === 0 || i + 1 === pendingSearch.length) {
          console.log(`  wdsearch progress: ${i + 1}/${pendingSearch.length} (hits: ${searchQids.size})`);
        }
      }

      const extraHints = new Map();
      const allFoundQids = [];
      for (const p of preCandidates) {
        const hit = dishTitleMap.get(p.candidateTitle);
        const qid = p.man?.wikidataId || hit?.wikidataId || searchQids.get(p.id);
        if (qid) {
          allFoundQids.push(qid);
          if (hit) extraHints.set(qid, hit);
        }
      }

      // Batch fetch missing Wikidata entities
      const needWd = [...new Set(allFoundQids)].filter(q => refreshAll || !enrichment.entities[q]?.wikidataId);
      console.log(`Fetching Wikidata metadata for ${needWd.length} entities...`);
      for (let i = 0; i < needWd.length; i += 35) {
        const res = await fetchWikidataEntitiesBatch(needWd.slice(i, i + 35));
        for (const [qid, wd] of res) enrichment.entities[qid] = { ...(enrichment.entities[qid] || {}), ...wd };
      }

      // Hydrate ALL Copper entities in clean batches
      await hydrateEntitiesBatch(allFoundQids, enrichment, extraHints);

      // Assign dish records
      for (const p of preCandidates) {
        const hit = dishTitleMap.get(p.candidateTitle);
        const qid = p.man?.wikidataId || hit?.wikidataId || searchQids.get(p.id);
        const ent = qid ? enrichment.entities[qid] : undefined;
        const validEnt = ent && (p.man?.manual || (!ent.p31?.some(x => NON_FOOD_QIDS.has(x)) && !(ent.enDesc && NON_FOOD_DESC.test(ent.enDesc) && !FOOD_HINT_DESC.test(ent.enDesc)))) ? ent : undefined;

        enrichment.dishes[p.id] = {
          id: p.id,
          source: "copper",
          wikidataId: validEnt?.wikidataId,
          enTitle: p.man?.enTitle || validEnt?.enTitle || hit?.enTitle,
          zhTitle: validEnt?.zhTitle,
          nameZh: p.man?.nameZh || enrichment.dishes[p.id]?.nameZh || validEnt?.zhTitle || validEnt?.zhLabel,
          image: p.man?.image || validEnt?.image,
          imageStatus: p.man?.image ? "manual" : validEnt?.image ? "wikimedia_webp" : "none",
          wikiKey: validEnt?.wikiFetched && validEnt?.wikiLang ? validEnt.wikidataId : undefined,
          wikiStatus: validEnt?.wikiLang ? `${validEnt.wikiLang}wiki` : "none",
          wikiSummary: validEnt?.wikiSummary,
          wikiUrl: validEnt?.wikiUrl,
          matchedFrom: p.man?.manual ? "manual" : hit ? p.via : validEnt ? "wikidata_search" : "unmatched",
          verifiedAt: new Date().toISOString(),
        };
      }
      await saveCheckpoint();
    } else {
      // Ensure all already-stored Copper dishes' entities have complete wiki/image hydration
      const existingQids = Object.values(enrichment.dishes)
        .filter(d => d.source === "copper" && d.wikidataId)
        .map(d => d.wikidataId);
      await hydrateEntitiesBatch(existingQids, enrichment);
      await saveCheckpoint();
    }
  }

  // PHASE 2: FORKUE (2,672 recipes)
  if (!copperOnly) {
    console.log(`\n=== Phase 2: Processing ${forkueCards.recipes.length} Forkue recipes ===`);
    // 2a. Download all verified Wikimedia thumbnails from Forkue CDN cleanly in batches
    const thumbJobs = [];
    for (const r of forkueCards.recipes) {
      const id = `forkue:${r.id}`;
      const man = manualDishes[id];
      const isRealWm =
        r.image?.thumb &&
        r.image?.creditUrl &&
        /wikimedia\.org/i.test(r.image.creditUrl) &&
        !/ai-generated/i.test(r.image.credit || "");
      if (!man?.image && !skipForkueThumbs && isRealWm) {
        const outPath = path.join(imgOutDir, `forkue-${r.id}.webp`);
        if (refreshAll || !(await exists(outPath))) {
          thumbJobs.push({ key: id, url: r.image.thumb, outPath, copyDirectIfWebp: true });
        }
      }
    }
    if (thumbJobs.length) {
      console.log(`Downloading ${thumbJobs.length} verified Wikimedia photos from Forkue...`);
      const okForkue = await batchDownloadAndConvertToWebp(thumbJobs, 480);
      console.log(`  Forkue Wikimedia photos cached: ${okForkue.size}/${thumbJobs.length}`);
    }

    // 2b. Resolve exact Wikipedia dish titles for Forkue recipes
    const forkueResolved = new Map();
    if (!skipForkueWiki) {
      const toLookup = [...new Set(
        forkueCards.recipes
          .filter(r => refreshAll || enrichment.dishes[`forkue:${r.id}`]?.matchedFrom === undefined)
          .map(r => r.name),
      )];
      if (toLookup.length) {
        console.log(`Resolving ${toLookup.length} unique Forkue titles against enwiki...`);
        for (let i = 0; i < toLookup.length; i += 25) {
          const res = await resolveTitlesBatch(toLookup.slice(i, i + 25));
          for (const [k, v] of res) forkueResolved.set(k.toLowerCase(), v);
          if ((i / 25) % 25 === 24 || i + 25 >= toLookup.length) {
            console.log(`  forkue title batch: ${Math.min(i + 25, toLookup.length)}/${toLookup.length} (matched: ${forkueResolved.size})`);
          }
        }
      }
    }

    const forkueQids = [...new Set([
      ...forkueCards.recipes.map(r => enrichment.dishes[`forkue:${r.id}`]?.wikidataId).filter(Boolean),
      ...[...forkueResolved.values()].map(v => v.wikidataId),
    ])];
    const needWd = forkueQids.filter(q => refreshAll || !enrichment.entities[q]?.wikidataId);
    if (needWd.length) {
      console.log(`Fetching Wikidata metadata for ${needWd.length} Forkue entities...`);
      for (let i = 0; i < needWd.length; i += 35) {
        const res = await fetchWikidataEntitiesBatch(needWd.slice(i, i + 35));
        for (const [qid, wd] of res) enrichment.entities[qid] = { ...(enrichment.entities[qid] || {}), ...wd };
      }
    }

    const extraHints = new Map();
    for (const v of forkueResolved.values()) extraHints.set(v.wikidataId, v);
    if (forkueQids.length) {
      await hydrateEntitiesBatch(forkueQids, enrichment, extraHints);
    }

    // Also reuse already-cached forkue-<id>.webp & entity mappings across all 2,672 recipes
    for (const r of forkueCards.recipes) {
      const id = `forkue:${r.id}`;
      const man = manualDishes[id];
      const existing = enrichment.dishes[id] || {};
      const hint = forkueResolved.get(r.name.toLowerCase());
      const qid = man?.wikidataId || existing.wikidataId || hint?.wikidataId;
      let ent = qid ? enrichment.entities[qid] : undefined;
      if (ent && !man?.manual && (ent.p31?.some(x => NON_FOOD_QIDS.has(x)) || (ent.enDesc && NON_FOOD_DESC.test(ent.enDesc) && !FOOD_HINT_DESC.test(ent.enDesc)))) {
        ent = undefined;
      }

      const forkueWebpRel = `/food/images/world/forkue-${r.id}.webp`;
      const hasForkueWebp = await exists(path.join(imgOutDir, `forkue-${r.id}.webp`));
      const image = man?.image || (hasForkueWebp ? forkueWebpRel : undefined) || ent?.image;
      const imageStatus = man?.image
        ? "manual"
        : hasForkueWebp
          ? "forkue_wikimedia_webp"
          : ent?.image
            ? "wikimedia_webp"
            : "none";

      enrichment.dishes[id] = {
        id,
        source: "forkue",
        wikidataId: ent?.wikidataId,
        enTitle: man?.enTitle || ent?.enTitle || hint?.enTitle,
        zhTitle: ent?.zhTitle,
        nameZh: man?.nameZh || existing.nameZh || ent?.zhTitle || ent?.zhLabel,
        image,
        imageStatus,
        wikiKey: ent?.wikiFetched && ent?.wikiLang ? ent.wikidataId : undefined,
        wikiStatus: ent?.wikiLang ? `${ent.wikiLang}wiki` : "none",
        wikiSummary: ent?.wikiSummary,
        wikiUrl: ent?.wikiUrl,
        matchedFrom: man?.manual ? "manual" : hint ? "enwiki_exact" : existing.matchedFrom || (hasForkueWebp ? "forkue_wikimedia" : "none"),
        verifiedAt: new Date().toISOString(),
      };
    }
    await saveCheckpoint();
  }

  // Sync updated entity image/wiki refs back to all Copper dish records in enrichment.json
  for (const d of Object.values(enrichment.dishes)) {
    if (d.wikidataId && enrichment.entities[d.wikidataId]) {
      const ent = enrichment.entities[d.wikidataId];
      if (!d.image && ent.image) {
        d.image = ent.image;
        d.imageStatus = "wikimedia_webp";
      }
      if (!d.wikiKey && ent.wikiFetched && ent.wikiLang) {
        d.wikiKey = ent.wikidataId;
        d.wikiStatus = `${ent.wikiLang}wiki`;
        d.wikiSummary = ent.wikiSummary;
        d.wikiUrl = ent.wikiUrl;
      }
      if (!d.nameZh && (ent.zhTitle || ent.zhLabel)) {
        d.nameZh = ent.zhTitle || ent.zhLabel;
      }
    }
  }
  await saveCheckpoint();

  // AUDIT SUMMARY
  const allEntries = Object.values(enrichment.dishes);
  const copperEntries = allEntries.filter(d => d.source === "copper");
  const forkueEntries = allEntries.filter(d => d.source === "forkue");
  const summarize = arr => ({
    total: arr.length,
    withNameZh: arr.filter(d => Boolean(d.nameZh)).length,
    withWikidata: arr.filter(d => Boolean(d.wikidataId)).length,
    withZhWiki: arr.filter(d => d.wikiStatus === "zhwiki").length,
    withEnWiki: arr.filter(d => d.wikiStatus === "enwiki").length,
    withImage: arr.filter(d => Boolean(d.image)).length,
  });

  const audit = {
    generatedAt: new Date().toISOString(),
    copper: {
      ...summarize(copperEntries),
      unmatchedWikiIds: copperEntries.filter(d => !d.wikidataId).map(d => d.id),
      unmatchedImageIds: copperEntries.filter(d => !d.image).map(d => d.id),
    },
    forkue: summarize(forkueEntries),
    totalDishes: allEntries.length,
  };
  await writeFile(auditPath, JSON.stringify(audit, null, 2), "utf8");
  console.log("\n=== Enrichment Audit Summary ===");
  console.log(JSON.stringify({
    copper: { ...audit.copper, unmatchedWikiIds: `${audit.copper.unmatchedWikiIds.length} items`, unmatchedImageIds: `${audit.copper.unmatchedImageIds.length} items` },
    forkue: audit.forkue,
  }, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
