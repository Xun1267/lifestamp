import type { ScienceArticle } from "../../foodTypes";

/**
 * 烹饪科学文章正式数据源。
 * 可在 src/food/data/articles/ 下编写 .md 文件，配合 ?raw 导入与下方解析器加载。
 */
export const SCIENCE_ARTICLES: ScienceArticle[] = [];

export function parseScienceMarkdown(id: string, raw: string): ScienceArticle {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return {
      id,
      title: id,
      summary: "",
      categories: [],
      tags: [],
      body: raw.trim(),
    };
  }
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx > 0) {
      meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  const splitList = (val?: string) =>
    val ? val.split(/[、,，]/).map(s => s.trim()).filter(Boolean) : [];
  const references = splitList(meta.references).map(item => {
    const parts = item.split("|").map(s => s.trim());
    return parts.length >= 2 ? { label: parts[0], url: parts[1] } : { label: item };
  });

  return {
    id,
    title: meta.title || id,
    summary: meta.summary || "",
    categories: splitList(meta.categories),
    tags: splitList(meta.tags),
    coverImage: meta.coverImage || undefined,
    publishedAt: meta.publishedAt || undefined,
    updatedAt: meta.updatedAt || undefined,
    body: match[2].trim(),
    references: references.length ? references : undefined,
    relatedRecipeIds: splitList(meta.relatedRecipeIds),
    relatedSpiceIds: splitList(meta.relatedSpiceIds),
  };
}
