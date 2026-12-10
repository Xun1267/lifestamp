import { readFile, writeFile, mkdir } from "node:fs/promises";
import { wikiApi, fetchWikiArticle, commonsImage, userAgent } from "../shared/food-wiki.mjs";
import { seeds } from "./spice-seeds.mjs";

const indexPath = new URL("../src/food/data/wiki/spices.json", import.meta.url);
const imageDir = new URL("../public/food/images/wiki/", import.meta.url);
await mkdir(imageDir, { recursive: true });
await mkdir(new URL("../public/food/wiki/", import.meta.url), { recursive: true });
let prior = [];
try { prior = JSON.parse(await readFile(indexPath, "utf8")); } catch {}
const entries = [...prior];
const audit = [];
const pages = new Map();
const entities = {};
for (let offset = 0; offset < seeds.length; offset += 10) {
  const slice = seeds.slice(offset, offset + 10);
  const result = await wikiApi("en", { action: "query", titles: slice.map(seed => seed.nameEn).join("|"), redirects: "1", prop: "pageprops" });
  const redirects = new Map((result.query.redirects ?? []).map(item => [item.from, item.to]));
  for (const seed of slice) {
    let title = seed.nameEn;
    for (let hop = 0; redirects.has(title) && hop < 5; hop++) title = redirects.get(title);
    pages.set(seed.id, result.query.pages.find(page => page.title === title));
  }
  const ids = [...new Set(result.query.pages.map(page => page.pageprops?.wikibase_item).filter(Boolean))];
  const batch = await wikiApi("wd", { action: "wbgetentities", ids: ids.join("|"), props: "labels|descriptions|claims|sitelinks", languages: "zh|en" });
  Object.assign(entities, batch.entities);
  console.log("Metadata batch", offset, "verified");
}
for (const seed of seeds) {
  const existing = prior.find(row => row.id === seed.id);
  if (existing) continue;
  try {
    const page = pages.get(seed.id);
    const qid = page?.pageprops?.wikibase_item;
    if (!qid || page.pageprops.disambiguation !== undefined) throw new Error("Ambiguous or missing English article");
    const entity = entities[qid];
    if (entity.sitelinks?.enwiki?.title !== page.title) throw new Error("Sitelink mismatch");
    const zhSitelink = entity.sitelinks?.zhwiki;
    const zhIsRedirect = zhSitelink?.badges?.includes("Q70893996");
    const entry = {
      ...seed, nameEn: seed.nameEn, enTitle: page.title,
      scopeNote: zhIsRedirect
        ? `中文维基条目《${zhSitelink.title}》目前重定向至不同 Wikidata 实体的植物条目，本页百科资料取自英文维基《${page.title}》（${qid}）。`
        : (seed.nameEn !== page.title ? `本条目的资料来自《${page.title}》，其中涵盖 ${seed.nameEn}。` : undefined),
      zhTitle: zhIsRedirect ? null : (zhSitelink?.title || null),
      wikidataId: qid,
      entityDescription: entity.descriptions?.zh?.value || entity.descriptions?.en?.value || "",
      scientificName: seed.botanical ? entity.claims?.P225?.[0]?.mainsnak?.datavalue?.value : undefined,
      taxonRankId: seed.botanical ? entity.claims?.P105?.[0]?.mainsnak?.datavalue?.value?.id : undefined,
      parentTaxonId: seed.botanical ? entity.claims?.P171?.[0]?.mainsnak?.datavalue?.value?.id : undefined,
      verifiedAt: new Date().toISOString(),
    };
    const snapshot = await fetchWikiArticle(entry);
    const imageFile = page.pageprops?.page_image_free || entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
    if (imageFile && seed.nameEn === page.title) {
      try {
        const image = await commonsImage(imageFile);
        if (image) {
          const file = new URL(image.downloadUrl);
          const response = await fetch(file, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(12000) });
          const mime = response.headers.get("content-type") || "";
          if (response.ok && /^image\/(jpeg|png|webp)/.test(mime)) {
            const bytes = Buffer.from(await response.arrayBuffer());
            if (bytes.length < 2500000) {
              const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
              const local = seed.id + "." + ext;
              await writeFile(new URL(local, imageDir), bytes);
              entry.image = "/food/images/wiki/" + local;
              entry.imageAttribution = image;
            }
          }
        }
      } catch (error) { audit.push({ id: seed.id, imageError: String(error) }); }
    }
    entry.wikiSummary = snapshot.intro.map(block => block.text).join("\n\n").slice(0, 600);
    await writeFile(new URL(`../public/food/wiki/${entry.id}.json`, import.meta.url), JSON.stringify(snapshot));
    entry.wiki = { ...snapshot, blocks: snapshot.intro };
    entries.push(entry);
    console.log(`${entries.length}/${seeds.length} ${seed.id} ${qid} ${entry.zhTitle || "[English]"} image=${!!entry.image}`);
  } catch (error) {
    audit.push({ id: seed.id, error: String(error) });

    console.log("FAILED", seed.id, String(error));
  }
  // Checkpoint valid records. A failed upstream never fabricates or clears an existing entry.
  await writeFile(indexPath, JSON.stringify(entries, null, 2));

}
await writeFile(new URL("../src/food/data/wiki/audit.json", import.meta.url), JSON.stringify(audit, null, 2));
console.log(`Verified ${entries.length} entries; ${audit.length} warnings`);
await import("./finish-spice-wiki.mjs");
