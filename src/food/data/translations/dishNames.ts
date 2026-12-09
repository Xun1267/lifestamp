import dishNamesZhRaw from "./dishNamesZh.json";

const dishNamesData = dishNamesZhRaw as {
  byId?: Record<string, string>;
  byName?: Record<string, string>;
};

function foldDishName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const foldedByName = new Map<string, string>();
for (const [k, v] of Object.entries(dishNamesData.byName ?? {})) {
  foldedByName.set(k.trim().toLowerCase(), v);
  const f = foldDishName(k);
  if (!foldedByName.has(f)) foldedByName.set(f, v);
}

export function resolveDishNameZh(rawName: string, dishId?: string): string | undefined {
  if (dishId && dishNamesData.byId?.[dishId]) {
    return dishNamesData.byId[dishId];
  }
  const exact = rawName.trim().toLowerCase();
  return foldedByName.get(exact) ?? foldedByName.get(foldDishName(rawName));
}
