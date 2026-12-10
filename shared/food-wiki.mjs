import { parseFragment } from "parse5";

export const userAgent = "LifestampLarder/1.0 (https://lifestamp.top; spice reference atlas)";
const endpoints = {
  en: "https://en.wikipedia.org/w/api.php",
  zh: "https://zh.wikipedia.org/w/api.php",
  wd: "https://www.wikidata.org/w/api.php",
  commons: "https://commons.wikimedia.org/w/api.php",
};
let pending = Promise.resolve();
export async function wikiApi(site, params) {
  if (!endpoints[site]) throw new Error("Unsupported site");
  // One request at a time per process, separated by 150 ms.
  const previous = pending;
  let release;
  pending = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    const url = new URL(endpoints[site]);
    url.search = new URLSearchParams({ format: "json", formatversion: "2", ...params });
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(url, { headers: { "User-Agent": userAgent }, redirect: "error", signal: AbortSignal.timeout(15000) });
      if (response.status === 429 || response.status === 503) {
        if (!attempt) { await new Promise(resolve => setTimeout(resolve, 1000)); continue; }
      }
      if (!response.ok) throw new Error(`Wikimedia HTTP ${response.status}`);
      const data = await response.json();
      if (data.error) {
        if (data.error.code === "maxlag" && !attempt) {
          await new Promise(resolve => setTimeout(resolve, 2000));
          continue;
        }
        throw new Error(data.error.code);
      }
      return data;
    }
  } finally {
    await new Promise(resolve => setTimeout(resolve, 150));
    release();
  }
}
const textOf = node => node.nodeName === "#text" ? node.value : (node.childNodes ?? []).map(textOf).join("");
export function plainText(html) {
  return textOf(parseFragment(html || "")).trim();
}
export function wikiBlocks(html) {
  const root = parseFragment(html);
  const blocks = [];
  function visit(node) {
    const tag = node.tagName;
    if (["script","style","table","sup","figure"].includes(tag)) return;
    const classes = node.attrs?.find(attr => attr.name === "class")?.value || "";
    if (/navbox|metadata|mw-editsection|hatnote|infobox|reflist|toc/.test(classes)) return;
    if (/^h[2-6]$/.test(tag || "")) {
      const text = textOf(node).replace(/\[.*?\]/g, "").trim();
      if (text) blocks.push({ type: "heading", level: Number(tag[1]), text });
      return;
    }
    if (tag === "p" || tag === "li") {
      const text = textOf(node).replace(/\[\d+\]/g, "").trim();
      if (text) blocks.push({ type: tag === "li" ? "list" : "paragraph", text });
      return;
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(root);
  return blocks;
}
export async function fetchWikiArticle(entry) {
  const lang = entry.zhTitle ? "zh" : "en";
  const title = entry.zhTitle || entry.enTitle;
  const data = await wikiApi(lang, {
    action: "query", titles: title, redirects: "1",
    prop: "extracts|info|revisions|pageprops", inprop: "url",
    rvprop: "ids|timestamp", variant: lang === "zh" ? "zh-cn" : "en",
  });
  const page = data.query?.pages?.[0];
  if (!page || page.missing || page.pageprops?.disambiguation !== undefined) throw new Error("Article unavailable");
  if (page.pageprops?.wikibase_item !== entry.wikidataId) throw new Error("Wikidata identity mismatch");
  const blocks = wikiBlocks(page.extract || "");
  const firstHeading = blocks.findIndex(block => block.type === "heading");
  const intro = blocks.slice(0, firstHeading < 0 ? blocks.length : firstHeading);
  return {
    language: lang, title: page.title, revisionId: page.revisions?.[0]?.revid,
    revisionAt: page.revisions?.[0]?.timestamp,
    url: page.fullurl, license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    modified: lang === "zh" ? "节选正文，移除导航、表格及编辑控件，中文转换为简体。" : "节选英文正文，移除导航、表格及编辑控件。",
    fetchedAt: new Date().toISOString(), intro, blocks,
  };
}

function isAllowedFreeLicense(license) {
  if (!license) return false;
  if (/(?:NC|ND|NonCommercial|NoDerivs|Fair\s*use|Copyrighted)/i.test(license)) return false;
  return /^(Public domain|PD[- ].*|CC0|CC[- ]BY(?:-SA)?[- ](?:[1-4]\.0|2\.5|2\.0)(?:\s+[a-z]{2})?)$/i.test(license);
}

export async function commonsImage(filename) {
  const clean = String(filename || "").replace(/^File:/i, "").trim();
  if (!clean) return;
  const data = await wikiApi("commons", {
    action: "query", titles: "File:" + clean, prop: "imageinfo",
    iiprop: "url|extmetadata", iiurlwidth: "640",
  });
  const info = data.query?.pages?.[0]?.imageinfo?.[0];
  if (!info) return;
  const meta = info.extmetadata || {};
  const license = plainText(meta.LicenseShortName?.value);
  if (!isAllowedFreeLicense(license)) return;
  let author = plainText(meta.Artist?.value);
  if (!author && /^(Public domain|PD[- ].*|CC0)$/i.test(license)) {
    author = plainText(meta.Credit?.value) || "Public domain";
  }
  const url = info.thumburl || info.url;
  if (!author || !url || !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(url)) return;
  return {
    filename: clean,
    author,
    license,
    licenseUrl: /^https?:\/\//.test(meta.LicenseUrl?.value || "") ? meta.LicenseUrl.value : "https://commons.wikimedia.org/wiki/Commons:Licensing",
    sourceUrl: info.descriptionurl,
    downloadUrl: url,
    modifications: "按页面宽度缩放显示。",
  };
}
