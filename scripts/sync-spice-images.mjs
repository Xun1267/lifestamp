import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { wikiApi, plainText, userAgent } from "../shared/food-wiki.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const spicesPath = path.join(root, "src/food/data/wiki/spices.json");
const manifestPath = path.join(root, "scripts/data/spice-image-manifest.json");
const imageDir = path.join(root, "public/food/images/wiki");
await mkdir(imageDir, { recursive: true });

const spices = JSON.parse(await readFile(spicesPath, "utf8"));
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

function isAllowedFreeLicense(license) {
  if (!license) return false;
  if (/(?:NC|ND|NonCommercial|NoDerivs|Fair\s*use|Copyrighted)/i.test(license)) return false;
  return /^(Public domain|PD[- ].*|No restrictions|CC0|CC[- ]BY(?:-SA)?[- ](?:[1-4]\.0|2\.5|2\.0)(?:\s+[a-z]{2})?)$/i.test(license);
}

// 1. Batch-fetch Commons imageinfo metadata for all manifest items needing filename lookup
const filenames = [...new Set(
  Object.values(manifest)
    .flat()
    .map(item => item.filename)
    .filter(Boolean),
)];

console.log(`Checking Commons metadata for ${filenames.length} curated files...`);
const metaByFile = new Map();
for (let i = 0; i < filenames.length; i += 25) {
  const slice = filenames.slice(i, i + 25);
  const res = await wikiApi("commons", {
    action: "query",
    titles: slice.map(f => "File:" + f).join("|"),
    redirects: "1",
    prop: "imageinfo",
    iiprop: "url|extmetadata|mime",
    iiurlwidth: "640",
  });
  const redirects = new Map((res.query?.redirects ?? []).map(r => [r.from, r.to]));
  const pagesByTitle = new Map();
  for (const p of res.query?.pages ?? []) {
    pagesByTitle.set(p.title, p);
  }
  for (const f of slice) {
    let title = "File:" + f.replace(/_/g, " ");
    for (let h = 0; redirects.has(title) && h < 5; h++) title = redirects.get(title);
    const p = pagesByTitle.get(title);
    const info = p?.imageinfo?.[0];
    if (!info) continue;
    const ext = info.extmetadata || {};
    const license = plainText(ext.LicenseShortName?.value);
    if (!isAllowedFreeLicense(license)) {
      console.warn(`License skipped for ${f}: ${license}`);
      continue;
    }
    let author = plainText(ext.Artist?.value);
    if (!author && /^(Public domain|PD[- ].*|CC0)$/i.test(license)) {
      author = plainText(ext.Credit?.value) || "Public domain";
    }
    const downloadUrl = info.thumburl || info.url;
    if (!author || !downloadUrl || !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(downloadUrl)) {
      console.warn(`Missing author or invalid URL for ${f}`);
      continue;
    }
    metaByFile.set(f, {
      attribution: {
        filename: f,
        author,
        license,
        licenseUrl: /^https?:\/\//.test(ext.LicenseUrl?.value || "")
          ? ext.LicenseUrl.value
          : "https://commons.wikimedia.org/wiki/Commons:Licensing",
        sourceUrl: info.descriptionurl,
        modifications: "按页面宽度缩放显示。",
      },
      downloadUrl,
      mime: info.mime || "",
    });
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function downloadWithRetry(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 429 || response.status === 503) {
        const wait = 1500 * (attempt + 1);
        console.warn(`Rate limited (${response.status}), retrying in ${wait}ms...`);
        await sleep(wait);
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const mime = response.headers.get("content-type") || "";
      if (!/^image\/(jpeg|png|webp)/i.test(mime)) throw new Error(`Unsupported mime ${mime}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length >= 2500000) throw new Error(`Invalid byte length ${bytes.length}`);
      return { bytes, mime };
    } catch (err) {
      if (attempt === 2) throw err;
      await sleep(1000 * (attempt + 1));
    }
  }
}

function findExistingFixedFile(stem) {
  for (const ext of ["jpg", "png", "webp"]) {
    const rel = `/food/images/wiki/${stem}.${ext}`;
    const abs = path.join(root, "public", rel.slice(1));
    if (existsSync(abs) && statSync(abs).size > 0) return { rel, abs };
  }
  return null;
}

let downloaded = 0;
let reused = 0;
const failures = [];

for (const entry of spices) {
  const specs = manifest[entry.id] ?? [];
  const nextAssets = [];
  const usedStems = new Set();

  for (const spec of specs) {
    // Preserve already-downloaded legacy local file untouched
    if (spec.existingLocal) {
      const abs = path.join(root, "public", spec.existingLocal.replace(/^\//, ""));
      const existingAssetAttr = entry.images?.find(img => img.src === spec.existingLocal)?.attribution
        ?? (entry.image === spec.existingLocal ? entry.imageAttribution : undefined);
      if (existsSync(abs) && statSync(abs).size > 0 && existingAssetAttr) {
        nextAssets.push({
          src: spec.existingLocal,
          role: spec.role,
          ...(spec.form ? { form: spec.form } : {}),
          ...(spec.label ? { label: spec.label } : {}),
          attribution: existingAssetAttr,
        });
        reused += 1;
        continue;
      }
    }

    const meta = metaByFile.get(spec.filename);
    if (!meta) {
      failures.push({ id: entry.id, filename: spec.filename, reason: "metadata_or_license_unavailable" });
      continue;
    }

    const baseKey = spec.form || spec.role;
    let stem = `${entry.id}-${baseKey}`;
    if (usedStems.has(stem)) {
      let n = 2;
      while (usedStems.has(`${stem}-${n}`)) n += 1;
      stem = `${stem}-${n}`;
    }
    usedStems.add(stem);

    const cached = findExistingFixedFile(stem);
    if (cached) {
      nextAssets.push({
        src: cached.rel,
        role: spec.role,
        ...(spec.form ? { form: spec.form } : {}),
        ...(spec.label ? { label: spec.label } : {}),
        attribution: meta.attribution,
      });
      reused += 1;
      continue;
    }

    try {
      await sleep(320);
      const { bytes, mime } = await downloadWithRetry(meta.downloadUrl);
      const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
      const rel = `/food/images/wiki/${stem}.${ext}`;
      const abs = path.join(root, "public", rel.slice(1));
      await writeFile(abs, bytes);
      nextAssets.push({
        src: rel,
        role: spec.role,
        ...(spec.form ? { form: spec.form } : {}),
        ...(spec.label ? { label: spec.label } : {}),
        attribution: meta.attribution,
      });
      downloaded += 1;
      console.log(`Downloaded ${rel} <- ${spec.filename} (${meta.attribution.license})`);
    } catch (err) {
      failures.push({ id: entry.id, filename: spec.filename, reason: String(err) });
      console.warn(`FAILED ${entry.id} (${spec.filename}): ${String(err)}`);
    }
  }

  if (nextAssets.length > 0) {
    const primary = nextAssets.find(a => a.role === "culinary") ?? nextAssets[0];
    entry.images = nextAssets;
    entry.image = primary.src;
    entry.imageAttribution = primary.attribution;
  }
}

await writeFile(spicesPath, JSON.stringify(spices, null, 2));
await writeFile(
  path.join(root, "src/food/data/wiki/image-sync-report.json"),
  JSON.stringify({
    syncedAt: new Date().toISOString(),
    reused,
    downloaded,
    failures,
  }, null, 2),
);
console.log(`Sync complete: reused=${reused}, downloaded=${downloaded}, failures=${failures.length}`);
