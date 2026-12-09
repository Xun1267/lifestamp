import type { FoodSubRoute } from "./food/foodTypes";

export type DatePrecision = "day" | "month" | "year";

export type CoverStyle = {
  background: string;
  ink: string;
  accent: string;
  mark: string;
  ratio: number;
};

export type Work = {
  id: string;
  title: string;
  originalTitle?: string;
  author?: string;
  category?: string;
  tags: string[];
  coverStyle: CoverStyle;
};

export type Edition = {
  id: string;
  workId: string;
  versionTitle?: string;
  translator?: string;
  publisher?: string;
  publicationYear?: string;
  isbn?: string;
  language?: string;
  pageCount?: string;
  coverImage?: string;
};

export type ReadingRecord = {
  id: string;
  editionId: string;
  readingNumber: number;
  startedAt?: string;
  finishedAt: string;
  datePrecision: DatePrecision;
};

export type ReadingBlock = {
  id: string;
  readingRecordId: string;
  type: "text" | "image";
  content?: string;
  imageUrl?: string;
  caption?: string;
  sortOrder: number;
};

export type LibraryData = {
  works: Work[];
  editions: Edition[];
  readingRecords: ReadingRecord[];
  readingBlocks: ReadingBlock[];
  screenings?: Screening[];
};

export type Screening = {
  id: string;
  title: string;
  kind: "series" | "film";
  watchedOn: string;
  originalTitle?: string;
  releaseYear?: string;
  poster?: string;
  tvmazeId?: number;
  tmdbId?: number;
};

export type CollectionModule = "books" | "screenings" | "food";

export type Route =
  | { page: "shelf" }
  | { page: "screenings" }
  | { page: "categories" }
  | { page: "tags" }
  | { page: "review" }
  | { page: "book"; id: string }
  | { page: "manual" }
  | { page: "import" }
  | { page: "backup" }
  | { page: "catalog" }
  | { page: "food"; sub: FoodSubRoute };
