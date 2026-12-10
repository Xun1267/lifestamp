import { readFile, writeFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { wikiApi, plainText } from "../shared/food-wiki.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const spicesPath = path.join(root, "src/food/data/wiki/spices.json");
const outPath = path.join(root, "src/food/data/wiki/image-audit.json");
const spices = JSON.parse(await readFile(spicesPath, "utf8"));

const roleClassified = {
  "sichuan-pepper": "culinary",
  thyme: "culinary",
  paprika: "culinary",
  poblano: "culinary",
  "aleppo-pepper": "culinary",
  "chili-powder": "culinary",
  "five-spice": "culinary",
  baharat: "culinary",
  shichimi: "culinary",
  "sesame-oil": "culinary",
  oregano: "botanical",
  basil: "botanical",
  rosemary: "botanical",
  savory: "botanical",
  cumin: "illustration",
  "black-pepper": "illustration",
  cassia: "illustration",
  clove: "illustration",
  anise: "illustration",
  coriander: "illustration",
  caraway: "illustration",
  allspice: "illustration",
  sesame: "illustration",
  dill: "illustration",
  tarragon: "illustration",
};

const manualFormRemoval = new Set(["white-pepper", "mace", "yellow-mustard"]);

function isAllowedFreeLicense(license) {
  if (!license) return false;
  if (/(?:NC|ND|NonCommercial|NoDerivs|Fair\s*use|Copyrighted)/i.test(license)) return false;
  return /^(Public domain|PD[- ].*|No restrictions|CC0|CC[- ]BY(?:-SA)?[- ](?:[1-4]\.0|2\.5|2\.0)(?:\s+[a-z]{2})?)$/i.test(license);
}

function isLegacyLicense(license) {
  return /^(Public domain|CC0|CC BY(?:-SA)? [1-4]\.0)$/i.test(license || "");
}

// Fetch Wikipedia page_image_free + Wikidata P18/P373 in batches for diagnosis
const pageInfoByTitle = new Map();
const titles = [...new Set(spices.map(s => s.enTitle).filter(Boolean))];
for (let i = 0; i < titles.length; i += 20) {
  const slice = titles.slice(i, i + 20);
  const res = await wikiApi("en", {
    action: "query",
    titles: slice.join("|"),
    redirects: "1",
    prop: "pageprops",
  });
  for (const page of res.query?.pages ?? []) {
    pageInfoByTitle.set(page.title, page);
  }
}

const wdById = {};
const qids = [...new Set(spices.map(s => s.wikidataId).filter(Boolean))];
for (let i = 0; i < qids.length; i += 40) {
  const res = await wikiApi("wd", {
    action: "wbgetentities",
    ids: qids.slice(i, i + 40).join("|"),
    props: "claims|sitelinks",
  });
  Object.assign(wdById, res.entities ?? {});
}

// Inspect Commons imageinfo for entries missing local image (or to diagnose license rejection)
const candidateFiles = new Map();
for (const s of spices) {
  const page = pageInfoByTitle.get(s.enTitle);
  const wd = wdById[s.wikidataId];
  const p18 = wd?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  const pageImg = page?.pageprops?.page_image_free;
  const file = pageImg || p18;
  if (file) candidateFiles.set(s.id, file);
}

const metaByFile = new Map();
const uniqueFiles = [...new Set(
  spices
    .filter(s => !s.image && candidateFiles.has(s.id))
    .map(s => candidateFiles.get(s.id))
)];
for (let i = 0; i < uniqueFiles.length; i += 20) {
  const slice = uniqueFiles.slice(i, i + 20);
  const res = await wikiApi("commons", {
    action: "query",
    titles: slice.map(f => "File:" + f).join("|"),
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "640",
  });
  for (const page of res.query?.pages ?? []) {
    const clean = page.title.replace(/^File:/, "").replace(/ /g, "_");
    metaByFile.set(clean, page.imageinfo?.[0]);
  }
}

const records = [];
const summary = {
  total: spices.length,
  withLocalImage: 0,
  missingImage: 0,
  brokenLocalPath: 0,
  culinaryReady: 0,
  botanicalOrIllustrationOnly: 0,
  missingReasonCounts: {},
};

for (const s of spices) {
  const localFile = s.image ? path.join(root, "public", s.image.replace(/^\//, "")) : null;
  const localPathValid = Boolean(localFile && existsSync(localFile) && statSync(localFile).size > 0);
  const imagesArr = Array.isArray(s.images) ? s.images : [];
  const hasCulinary = imagesArr.some(img => img.role === "culinary")
    || roleClassified[s.id] === "culinary";
  const currentRole = imagesArr.length
    ? (hasCulinary ? "culinary" : imagesArr[0].role)
    : (s.image ? (roleClassified[s.id] || "culinary") : "missing");

  const wd = wdById[s.wikidataId];
  const p18 = wd?.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null;
  const p373 = wd?.claims?.P373?.[0]?.mainsnak?.datavalue?.value || null;
  const page = pageInfoByTitle.get(s.enTitle);
  const pageImg = page?.pageprops?.page_image_free || null;
  const candidate = candidateFiles.get(s.id) || null;
  const candidateKey = candidate ? candidate.replace(/ /g, "_") : null;
  const info = candidateKey ? metaByFile.get(candidateKey) : null;
  const license = info ? plainText(info.extmetadata?.LicenseShortName?.value) : null;
  const author = info ? plainText(info.extmetadata?.Artist?.value) : null;

  let status = "ok";
  let missingReason = null;
  let diagnosis = "";

  if (s.image && !localPathValid) {
    status = "broken_path";
    missingReason = "local_path_broken";
    diagnosis = `本地路径 ${s.image} 失效或文件为空。`;
    summary.brokenLocalPath += 1;
  } else if (s.image && localPathValid) {
    summary.withLocalImage += 1;
    if (hasCulinary) {
      summary.culinaryReady += 1;
      status = "ok";
      diagnosis = "已具备本地厨房成品图片且署名完整。";
    } else {
      summary.botanicalOrIllustrationOnly += 1;
      status = "needs_culinary_image";
      missingReason = "botanical_only";
      diagnosis = `当前仅有${currentRole === "illustration" ? "植物学插画" : "植株原貌"}（${s.imageAttribution?.filename || s.image}），缺少厨房实际使用形态成品图。`;
    }
  } else {
    summary.missingImage += 1;
    status = "missing";
    if (manualFormRemoval.has(s.id)) {
      missingReason = "entity_form_mismatch_removed";
      diagnosis = "原有百科主图与该加工/调配形态不符（finish-spice-wiki.mjs 已主动移除），需补充对应形态成品图。";
    } else if (s.nameEn !== s.enTitle && candidate) {
      missingReason = "redirect_skipped";
      diagnosis = `原采集脚本因 nameEn (${s.nameEn}) 与 enTitle (${s.enTitle}) 不一致而跳过抓图；候选文件为 ${candidate}。`;
    } else if (!candidate) {
      missingReason = "no_wiki_image";
      diagnosis = `Wikipedia page_image_free 与 Wikidata ${s.wikidataId} P18 均未提供代表图${p373 ? `（Commons 分类：${p373}）` : ""}。`;
    } else if (!info) {
      missingReason = "commons_metadata_missing";
      diagnosis = `Commons 文件 ${candidate} 无法获取 imageinfo 元数据（可能非自由本地文件或已删除）。`;
    } else if (!isLegacyLicense(license)) {
      missingReason = isAllowedFreeLicense(license) ? "license_rejected_strict_regex" : "license_non_free";
      diagnosis = `Commons 文件 ${candidate} 许可为 "${license}"，被原脚本严格正则拦截${isAllowedFreeLicense(license) ? "（实际为自由许可，可合规使用）" : "（非自由许可，不可使用）"}。`;
    } else if (!author) {
      missingReason = "missing_author_metadata";
      diagnosis = `Commons 文件 ${candidate} 缺少 Artist 作者字段。`;
    } else {
      missingReason = "download_failed_or_unfetched";
      diagnosis = `Commons 文件 ${candidate} (${license}) 可用但此前未成功下载（网络限流、超时或体积超限）。`;
    }
  }

  if (missingReason) {
    summary.missingReasonCounts[missingReason] = (summary.missingReasonCounts[missingReason] || 0) + 1;
  }

  records.push({
    id: s.id,
    name: s.name,
    nameEn: s.nameEn,
    category: s.category,
    wikidataId: s.wikidataId,
    enTitle: s.enTitle,
    zhTitle: s.zhTitle,
    image: s.image || null,
    imageCount: imagesArr.length || (s.image ? 1 : 0),
    localPathValid,
    currentRole,
    status,
    missingReason,
    diagnosis,
    wikiPageImage: pageImg,
    wikidataP18: p18,
    commonsCategory: p373,
    candidateLicense: license,
  });
}

await writeFile(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), summary, records }, null, 2));
console.log("Image audit summary:", JSON.stringify(summary, null, 2));
