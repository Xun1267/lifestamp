import { readFile, writeFile } from "node:fs/promises";
import { wikiApi, commonsImage, userAgent } from "../shared/food-wiki.mjs";
import { seeds } from "./spice-seeds.mjs";
const indexFile = new URL("../src/food/data/wiki/spices.json", import.meta.url);
const entries = JSON.parse(await readFile(indexFile, "utf8"));
const seedsById = new Map(seeds.map(seed => [seed.id, seed]));
const materialForms = new Set(["white-pepper", "mace", "juniper", "poppy-seed", "bay-leaf", "annatto", "sumac"]);
const scope = {
  "white-pepper": "白胡椒是胡椒果实的加工形态，本页百科资料来自涵盖黑、白胡椒的《胡椒》。",
  mace: "肉豆蔻衣是肉豆蔻种子外的假种皮，本页百科资料来自《肉豆蔻》。",
  sumac: "此处指用作调味的漆树果实，所关联百科为盐肤木属。该属还包含其他成员，具体可食物种应按食用产品标示区分。",
  "yellow-mustard": "黄芥末酱属于调制芥末酱。本页百科资料涵盖多种调制芥末酱，所关联实体为调味成品。",
  "bay-leaf": "月桂叶为叶片调味料，百科包含多种被用于烹饪的月桂叶来源。",
};
for (const entry of entries) {
  const seed = seedsById.get(entry.id);
  entry.name = seed.name;
  entry.nameEn = seed.nameEn;
  if (scope[entry.id]) entry.scopeNote = scope[entry.id];
  if (materialForms.has(entry.id) || !seed.botanical) {
    delete entry.scientificName;
    delete entry.parentTaxonId;
    delete entry.taxonRankId;
  }
  if (entry.id === "white-pepper" || entry.id === "mace" || entry.id === "yellow-mustard") {
    delete entry.image;
    delete entry.imageAttribution;
  }
  if (entry.wiki) entry.wiki.blocks = entry.wiki.intro;
}
const taxonIds = [...new Set(entries.flatMap(entry => [entry.taxonRankId, entry.parentTaxonId]).filter(Boolean))];
const labels = {};
for (let offset = 0; offset < taxonIds.length; offset += 40) {
  const { entities } = await wikiApi("wd", { action: "wbgetentities", ids: taxonIds.slice(offset, offset + 40).join("|"), props: "labels", languages: "zh|zh-hans|en" });
  for (const [id, entity] of Object.entries(entities)) labels[id] = entity.labels?.["zh-hans"]?.value || entity.labels?.zh?.value || entity.labels?.en?.value || id;
}
for (const entry of entries) {
  if (entry.taxonRankId) entry.taxonRank = labels[entry.taxonRankId];
  if (entry.parentTaxonId) entry.parentTaxon = labels[entry.parentTaxonId];
  if (!entry.image && ["thyme", "oregano", "rosemary", "dill", "basil"].includes(entry.id)) {
    try {
      const { query } = await wikiApi("en", { action: "query", titles: entry.enTitle, prop: "pageprops" });
      const filename = query.pages[0]?.pageprops?.page_image_free;
      if (!filename) continue;
      const image = await commonsImage(filename);
      if (!image) continue;
      const response = await fetch(image.downloadUrl, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(12000) });
      const mime = response.headers.get("content-type") || "";
      if (!response.ok || !/^image\/(jpeg|png|webp)/.test(mime)) continue;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 2500000) continue;
      const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
      await writeFile(new URL(`../public/food/images/wiki/${entry.id}.${ext}`, import.meta.url), bytes);
      entry.image = `/food/images/wiki/${entry.id}.${ext}`;
      entry.imageAttribution = image;
      console.log("Image verified", entry.id);
    } catch (error) { console.log("Image skipped", entry.id, String(error)); }
  }
}
await writeFile(indexFile, JSON.stringify(entries, null, 2));
console.log("Final index", entries.length, "entries,", entries.filter(entry => entry.image).length, "local licensed images");
