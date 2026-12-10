export type FoodSubRoute =
  | { view: "home" }
  | { view: "recipes" }
  | { view: "recipe"; id: string }
  | { view: "world"; countryCode?: string }
  | { view: "worldDish"; id: string }
  | { view: "culture" }
  | { view: "cultureArticle"; id: string }
  | { view: "spices" }
  | { view: "spice"; id: string }
  | { view: "science" }
  | { view: "article"; id: string }
  | { view: "favourites" }
  | { view: "attributions"; dishId?: string };

export type RecipeIngredient = {
  name: string;
  /** Numeric quantity, fraction ("1/2"), range ("2-3"), or non-numeric ("适量"). */
  amount?: number | string;
  unit?: string;
  note?: string;
  group?: string;
  optional?: boolean;
  spiceIds?: string[];
};

export type RecipePhoto = { src: string; caption?: string };

export type RecipePhotoAttribution = {
  caption?: string;
  author?: string;
  sourceName?: string;
  sourceUrl?: string;
  license?: string;
  licenseUrl?: string;
  modifications?: string;
};

export type RecipeTimerOption = {
  label: string;
  seconds: number;
};

export type RecipeStepReminder = {
  atSeconds: number;
  text: string;
};

export type RecipeStepAlternative = {
  title: string;
  text: string;
};

export type RecipeStep = {
  title?: string;
  phase?: string;
  text: string;
  photos?: RecipePhoto[];
  scienceIds?: string[];
  /** Optional timer duration in seconds. Omitted when step needs no timer. */
  durationSeconds?: number;
  durationOptions?: RecipeTimerOption[];
  reminders?: RecipeStepReminder[];
  primaryMethodLabel?: string;
  alternativeMethodLabel?: string;
  alternative?: RecipeStepAlternative;
  image?: string;
  caption?: string;
  note?: string;
};

export type CookingLogEntry = {
  date?: string;
  notes?: string;
  adjustments?: string;
  photos?: RecipePhoto[];
};

export type PrivateRecipe = {
  id: string;
  title: string;
  nameEn?: string;
  version?: string;
  summary?: string;
  region?: string;
  cuisine?: string;
  difficulty?: string;
  cookingMethod?: string;
  flavorTags?: string[];
  times?: {
    preparation?: string;
    marinating?: string;
    cooking?: string;
  };
  countryCode?: string;
  categories: string[];
  minutes?: number;
  heat?: string;
  /** Base serving count used for ingredient scaling. Omit to hide scaling controls. */
  servings?: number;
  /** Bundled URL for the recipe’s own cover image. */
  photo?: string;
  photoAttribution?: RecipePhotoAttribution;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  tips?: string[];
  tools?: string[];
  substitutions?: string[];
  tastingNotes?: string;
  references?: ReferenceLink[];
  cookingLogs?: CookingLogEntry[];
  spiceIds?: string[];
  scienceIds?: string[];
  cultureIds?: string[];
  featured?: boolean;
};

export type SpiceCategory =
  | "植物香料"
  | "新鲜香草"
  | "辣椒"
  | "复合香料"
  | "酱料"
  | "发酵调味品"
  | "其他调味料";

export type SpiceImageRole = "culinary" | "botanical" | "illustration";

export type SpiceFormKey =
  | "whole"
  | "ground"
  | "fresh"
  | "dried"
  | "paste"
  | "liquid"
  | "flake"
  | "blend"
  | "other";

export type SpiceImageAttribution = {
  filename: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  modifications: string;
};

export type SpiceImageAsset = {
  src: string;
  role: SpiceImageRole;
  form?: SpiceFormKey;
  label?: string;
  attribution: SpiceImageAttribution;
};

export type SpiceFormGuide = {
  form: SpiceFormKey;
  label: string;
  description?: string;
  buyingTips?: string;
  usageNote?: string;
};

export type SpiceDishUsage = {
  name: string;
  cuisine?: string;
  note?: string;
};

export type SpiceIngredientPairing = {
  group: string;
  items: string[];
  note?: string;
};

export type SpicePairingRef = {
  name: string;
  spiceId?: string;
  note?: string;
};

export type SpiceUsageRow = {
  stage: string;
  form?: string;
  dosage?: string;
  method: string;
};

export type SpiceSubstitute = {
  name: string;
  spiceId?: string;
  ratio?: string;
  note?: string;
};

export type SpiceStorageGuide = {
  method: string;
  shelfLife?: string;
  tips?: string;
};

export type SpiceCulinaryKnowledge = {
  flavorTags?: string[];
  flavorSummary?: string;
  flavorNotes?: string;
  aroma?: string;
  taste?: string;
  heatLevel?: string;
  forms?: SpiceFormGuide[];
  suitableDishes?: SpiceDishUsage[];
  ingredientPairings?: SpiceIngredientPairing[];
  spicePairings?: SpicePairingRef[];
  cookingTiming?: string | string[];
  recommendedDosage?: string;
  usageGuide?: SpiceUsageRow[];
  substitutes?: SpiceSubstitute[];
  precautions?: string[];
  storage?: SpiceStorageGuide;
  relatedRecipeIds?: string[];
};

export type ReferenceLink = {
  label: string;
  url?: string;
};

export type WikiBlock = { type: "heading" | "paragraph" | "list"; text: string; level?: number };
export type WikiArticle = {
  language: string;
  title: string;
  revisionId: number;
  revisionAt: string;
  url: string;
  license: string;
  licenseUrl: string;
  modified: string;
  fetchedAt: string;
  intro: WikiBlock[];
  blocks: WikiBlock[];
};

export type SpiceDisplayMeta = {
  displayName: string;
  aliases: string[];
  searchTerms: string[];
  usageTier: number;
  sortOrder: number;
  referenceOnly?: boolean;
};

export type SpiceEntry = {
  id: string;
  name: string;
  nameEn?: string;
  scientificName?: string;
  wikidataId?: string;
  zhTitle?: string | null;
  enTitle?: string;
  entityDescription?: string;
  scopeNote?: string;
  wikiSummary?: string;
  wiki?: WikiArticle;
  taxonRankId?: string;
  parentTaxonId?: string;
  parentTaxon?: string;
  taxonRank?: string;
  originalArticle?: { title: string; body: string };
  imageAttribution?: SpiceImageAttribution;
  images?: SpiceImageAsset[];
  culinary?: SpiceCulinaryKnowledge;
  displayMeta?: SpiceDisplayMeta;
  category: SpiceCategory | (string & {});
  origin?: string;
  botanicalSource?: string;
  processingForm?: string;
  flavorProfile?: string;
  usage?: string;
  pairings?: string[];
  storage?: string;
  precautions?: string;
  image?: string;
  imageCredit?: string;
  relatedRecipeIds?: string[];
  references?: ReferenceLink[];
};

export type ScienceArticle = {
  id: string;
  title: string;
  summary: string;
  categories: string[];
  tags: string[];
  coverImage?: string;
  publishedAt?: string;
  updatedAt?: string;
  body: string;
  references?: ReferenceLink[];
  relatedRecipeIds?: string[];
  relatedSpiceIds?: string[];
};

export type WorldDishSource = "copper" | "forkue" | "themealdb";

export type WorldWikiArticle = WikiArticle & {
  wikidataId?: string;
  zhTitle?: string;
  enTitle?: string;
  entityDescription?: string;
  dishId?: string;
};

export type WorldDish = {
  id: string;
  source: WorldDishSource;
  sourceId: string;
  sourceUrl: string;
  detailUrl?: string;
  license: string;
  attribution: string;
  name: string;
  nameZh?: string;
  countryCode?: string;
  cuisine?: string;
  cuisineZh?: string;
  category?: string;
  categoryZh?: string;
  description?: string;
  originNotes?: string;
  image?: string;
  imageCredit?: string;
  ingredients?: string[];
  ingredientsZh?: string[];
  instructions?: string[];
  durationMinutes?: number;
  durationIsTotal?: boolean;
  prepMinutes?: number;
  cookMinutes?: number;
  difficulty?: "easy" | "medium" | "hard";
  stepCount?: number;
  servings?: number;
  nutrition?: {
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
  };
  references?: string[];
  videoUrl?: string;
  wikidataId?: string;
  enTitle?: string;
  zhTitle?: string;
  wikiKey?: string;
  wikiLang?: "zh" | "en";
  wikiUrl?: string;
  wikiSummary?: string;
  spiceIds?: string[];
  recipeIds?: string[];
  cultureArticleIds?: string[];
  manual?: boolean;
};

export type FoodFavouriteKind = "recipe" | "world" | "spice" | "article";

export type FoodFavouriteEntry = {
  /** Composite key: `${kind}:${source}:${id}` */
  key: string;
  kind: FoodFavouriteKind;
  source: "owner" | WorldDishSource;
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
  countryCode?: string;
  savedAt: string;
};

export type CountryMeta = {
  code: string;
  nameZh: string;
  nameEn: string;
  hasMapPolygon: boolean;
};

export type MapCountryPolygon = {
  code: string;
  d: string;
};

export type WorldAttributionRecord = {
  attribution?: string;
  imageCredit?: string;
  imageFilename?: string;
  imageSourceUrl?: string;
  imageLicense?: string;
  imageIsAi?: boolean;
  wikiTitle?: string;
  wikiLang?: "zh" | "en" | string;
  wikiUrl?: string;
  wikiRevisionId?: number;
  wikiRevisionAt?: string;
  wikiLicense?: string;
  wikiLicenseUrl?: string;
  wikiModified?: string;
};

export type WorldAttributionsPayload = {
  generatedAt: string;
  sources: {
    copper: { name: string; version?: string; updated?: string; count: number; license: string; attribution?: string; url: string };
    forkue: { name: string; built?: string; count: number; license: string; attribution?: string; url: string };
  };
  entries: Record<string, WorldAttributionRecord>;
};
