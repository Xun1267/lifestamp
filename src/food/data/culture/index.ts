import { parseScienceMarkdown } from "../articles";

const files = import.meta.glob<string>("./*.md", { query: "?raw", import: "default", eager: true });

export const WORLD_CULTURE_ARTICLES = Object.entries(files)
  .flatMap(([file, raw]) => {
    const article = parseScienceMarkdown(file.slice(2, -3), raw);
    return article.publishedAt ? [article] : [];
  });
