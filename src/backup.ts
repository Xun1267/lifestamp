import type { LibraryData } from "./types";
import { isTvmazePoster } from "./tvmaze";
import { isOpenLibraryCover, isTmdbPoster } from "./catalogApi";

export const BACKUP_FORMAT = "reading-time-shelf";
export const MAX_BACKUP_BYTES = 40 * 1024 * 1024;

type ObjectValue = Record<string, unknown>;
function object(value: unknown): ObjectValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("备份内容不完整或格式错误");
  return value as ObjectValue;
}
function string(value: unknown, label: string, required = false) {
  if (value === undefined && !required) return;
  if (typeof value !== "string" || (required && !value.trim())) throw new Error(`${label}格式错误`);
}
function fields(value: ObjectValue, names: string[]) {
  names.forEach(name => string(value[name], name));
}
function list(value: unknown): ObjectValue[] {
  if (!Array.isArray(value) || value.length > 100000) throw new Error("备份列表无效或过大");
  return value.map(object);
}
function ids(rows: ObjectValue[]) {
  const result = new Set<string>();
  for (const row of rows) {
    string(row.id, "编号", true);
    if (result.has(row.id as string)) throw new Error("备份含有重复编号");
    result.add(row.id as string);
  }
  return result;
}
function date(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) throw new Error("阅读日期格式错误");
  const [year, month = 1, day = 1] = value.split("-").map(Number);
  const parsed = new Date(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00Z`);
  if (year < 1 || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== day) throw new Error("备份含有无效日期");
}
function embeddedImage(value: unknown) {
  if (value === undefined || value === "") return;
  if (typeof value !== "string" || !/^data:image\/(?:png|jpe?g|webp|gif|avif|bmp|svg\+xml|x-icon)(?:;[^,]*)?,/i.test(value)) {
    throw new Error("备份含有未嵌入的图片，请在原设备重新上传图片后导出");
  }
}

/** Validate the entire graph before anything can replace the current library. */
export function validateLibrary(value: unknown): LibraryData {
  const data = object(value);
  const works = list(data.works), editions = list(data.editions);
  const records = list(data.readingRecords), blocks = list(data.readingBlocks);
  const workIds = ids(works), editionIds = ids(editions), recordIds = ids(records);
  ids(blocks);
  works.forEach(work => {
    string(work.title, "书名", true);
    fields(work, ["originalTitle", "author", "category"]);
    if (!Array.isArray(work.tags) || work.tags.some(tag => typeof tag !== "string")) throw new Error("标签格式错误");
    const cover = object(work.coverStyle);
    ["background", "ink", "accent", "mark"].forEach(key => string(cover[key], "封面样式", true));
    if (typeof cover.ratio !== "number" || !Number.isFinite(cover.ratio) || cover.ratio <= 0 || cover.ratio > 5) throw new Error("封面比例无效");
  });
  editions.forEach(edition => {
    if (!workIds.has(edition.workId as string)) throw new Error("版本缺少对应的书籍");
    fields(edition, ["versionTitle", "translator", "publisher", "publicationYear", "isbn", "language", "pageCount"]);
    if (typeof edition.coverImage !== "string" || !isOpenLibraryCover(edition.coverImage)) embeddedImage(edition.coverImage);
  });
  records.forEach(record => {
    if (!editionIds.has(record.editionId as string)) throw new Error("阅读记录缺少对应的版本");
    if (!Number.isInteger(record.readingNumber) || Number(record.readingNumber) < 1) throw new Error("阅读次数无效");
    if (!["year", "month", "day"].includes(record.datePrecision as string)) throw new Error("日期精度无效");
    date(record.finishedAt);
    if (record.startedAt) date(record.startedAt);
    else string(record.startedAt, "开始日期");
  });
  blocks.forEach(block => {
    if (!recordIds.has(block.readingRecordId as string)) throw new Error("笔记缺少对应的阅读记录");
    if (block.type !== "text" && block.type !== "image") throw new Error("笔记类型无效");
    if (typeof block.sortOrder !== "number" || !Number.isFinite(block.sortOrder)) throw new Error("笔记顺序无效");
    fields(block, ["content", "caption"]);
    embeddedImage(block.imageUrl);
    if (block.type === "image" && !block.imageUrl) throw new Error("笔记图片缺失");
  });
  const screenings = data.screenings === undefined ? undefined : list(data.screenings);
  if (screenings) {
    ids(screenings);
    screenings.forEach(item => {
      string(item.title, "片名", true);
      if (item.kind !== "series" && item.kind !== "film") throw new Error("影视类型无效");
      if (typeof item.watchedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.watchedOn)) throw new Error("观看日期无效");
      date(item.watchedOn);
      if (item.releaseYear !== undefined && (typeof item.releaseYear !== "string" || !/^\d{4}$/.test(item.releaseYear))) throw new Error("上映年份无效");
      fields(item, ["originalTitle"]);
      for (const id of [item.tvmazeId, item.tmdbId]) {
        if (id !== undefined && (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)) throw new Error("影视编号无效");
      }
      if (typeof item.poster !== "string" || (!isTvmazePoster(item.poster) && !isTmdbPoster(item.poster))) embeddedImage(item.poster);
    });
  }
  return { works, editions, readingRecords: records, readingBlocks: blocks, ...(screenings ? { screenings } : {}) } as LibraryData;
}

export function imageSources(data: LibraryData) {
  return [...new Set([
    ...data.editions.map(edition => edition.coverImage),
    ...data.readingBlocks.map(block => block.imageUrl),
    ...(data.screenings ?? []).map(entry => entry.poster).filter(src => src?.startsWith("data:")),
  ].filter((src): src is string => Boolean(src?.startsWith("data:"))))];
}

export async function verifyImages(data: LibraryData) {
  // Decode one at a time to avoid a memory spike on phones with many photos.
  for (const src of imageSources(data)) {
    await new Promise<void>((resolve, reject) => {
      const image = new Image();
      const timer = window.setTimeout(() => { image.src = ""; reject(new Error("图片校验超时，当前书架未更改")); }, 15000);
      image.onload = () => { clearTimeout(timer); resolve(); };
      image.onerror = () => { clearTimeout(timer); reject(new Error("备份中有损坏的图片，当前书架未更改")); };
      image.src = src;
    });
  }
}

export function parseBackup(text: string) {
  let parsed: ObjectValue;
  try { parsed = object(JSON.parse(text)); } catch { throw new Error("无法读取这份 JSON 备份"); }
  if ("format" in parsed || "version" in parsed) {
    if (parsed.format !== BACKUP_FORMAT || parsed.version !== 1) throw new Error("不支持这份备份的格式或版本");
    string(parsed.exportedAt, "备份时间", true);
    return { data: validateLibrary(parsed.library), exportedAt: parsed.exportedAt as string };
  }
  // Compatibility with the original, unversioned exports.
  return { data: validateLibrary(parsed), exportedAt: undefined };
}

export function serializeBackup(data: LibraryData) {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), library: validateLibrary(data) });
}

export function downloadBackup(contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `时间书架-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
