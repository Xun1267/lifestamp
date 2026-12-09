import type { LibraryData } from "./types";

export const initialLibrary: LibraryData = {
  works: [],
  editions: [],
  readingRecords: [],
  readingBlocks: [],
};

export const categoryColors: Record<string, string> = {
  "纯文学": "#ead9d2",
  "心理学": "#dce4dc",
  "历史": "#e8dfc7",
  "科幻": "#d9e1e1",
  "非虚构": "#e4decd",
  "科普": "#dce4df",
};
