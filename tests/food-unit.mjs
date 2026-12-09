import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Test world-dishes.json & world-map.json structure & open data integrity
const worldRaw = JSON.parse(await readFile(path.join(root, "public/food/world/world-dishes.json"), "utf8"));
const mapRaw = JSON.parse(await readFile(path.join(root, "public/food/maps/world-map.json"), "utf8"));

assert.ok(worldRaw.count >= 3000, `Expected >= 3000 dishes, got ${worldRaw.count}`);
assert.equal(worldRaw.dishes.length, worldRaw.count);
assert.equal(worldRaw.sources.copper.license, "CC-BY-4.0");
assert.equal(worldRaw.sources.forkue.license, "CC-BY-4.0");

const copperDishes = worldRaw.dishes.filter(d => d.source === "copper");
const forkueDishes = worldRaw.dishes.filter(d => d.source === "forkue");
assert.ok(copperDishes.length >= 580, "Copper dishes preserved");
assert.ok(forkueDishes.length >= 2500, "Forkue dishes preserved");
assert.ok(copperDishes.every(d => d.countryCode && /^[A-Z]{2}$/.test(d.countryCode)), "All Copper dishes have ISO alpha-2 code");
assert.ok(copperDishes.every(d => d.sourceUrl && d.sourceId), "All Copper dishes retain sourceId & sourceUrl");
assert.ok(copperDishes.every(d => d.nameZh && d.cuisineZh), "All Copper dishes have Chinese name & cuisine");
assert.ok(copperDishes.every(d => d.durationIsTotal === true || !d.durationMinutes), "Copper durations explicitly marked as total time");
assert.ok(forkueDishes.every(d => d.sourceUrl && d.sourceId), "All Forkue dishes retain sourceId & sourceUrl");
assert.ok(forkueDishes.every(d => d.nameZh && d.cuisineZh), "All Forkue dishes have Chinese name & cuisine label");
assert.equal(worldRaw.dishes.filter(d => Boolean(d.nameZh)).length, 3258, "All 3258 dishes have Chinese name");

// Verify Forkue static shards all include ingredientsZh matching ingredients length
const { readdirSync } = await import("node:fs");
const forkueShardDir = path.join(root, "public/food/world/forkue");
let shardCountTotal = 0;
for (const file of readdirSync(forkueShardDir)) {
  const shard = JSON.parse(await readFile(path.join(forkueShardDir, file), "utf8"));
  for (const [id, entry] of Object.entries(shard)) {
    shardCountTotal++;
    assert.ok(Array.isArray(entry.ingredientsZh), `Missing ingredientsZh in shard for ${id}`);
    assert.equal(entry.ingredientsZh.length, entry.ingredients.length, `Length mismatch in shard for ${id}`);
  }
}
assert.equal(shardCountTotal, 2672, "All 2672 Forkue shards present with ingredientsZh");

// Verify attributions.json exists and records sources + image/wiki credits
const attributionsRaw = JSON.parse(await readFile(path.join(root, "public/food/world/attributions.json"), "utf8"));
assert.equal(attributionsRaw.sources.copper.license, "CC-BY-4.0");
assert.equal(attributionsRaw.sources.forkue.license, "CC-BY-4.0");
assert.ok(Object.keys(attributionsRaw.entries).length >= 2672, "Attributions manifest populated");

// Verify local WebP image files referenced by world-dishes exist cleanly
const dishesWithImg = worldRaw.dishes.filter(d => d.image);
assert.ok(dishesWithImg.length >= 1500, `Expected >= 1500 local photos, got ${dishesWithImg.length}`);
const { access } = await import("node:fs/promises");
for (const d of dishesWithImg.slice(0, 60)) {
  assert.ok(d.image.startsWith("/food/images/world/"), `Expected local path, got ${d.image}`);
  await access(path.join(root, "public", d.image.replace(/^\//, "")));
}

assert.equal(mapRaw.length, 174, "All 174 unique ISO map polygons preserved");
assert.ok(mapRaw.every(p => /^[A-Z]{2}$/.test(p.code) && p.d.length > 5), "All map polygons have valid ISO codes & SVG paths");

// Test ingredient scaling logic directly by importing TypeScript source via Node strip-types or simple evaluation
const { execSync } = await import("node:child_process");
execSync("./node_modules/.bin/tsc src/food/utils/ingredients.ts --outDir /tmp/food-unit-dist --module es2022 --moduleResolution bundler --target es2022 --skipLibCheck", { cwd: root });
const { scaleAmount, formatIngredientLine } = await import("/tmp/food-unit-dist/ingredients.js");

assert.equal(scaleAmount(200, 2, 4), "400");
assert.equal(scaleAmount(1.5, 2, 3), "2.25");
assert.equal(scaleAmount("1/2", 2, 4), "1");
assert.equal(scaleAmount("1 1/2", 2, 4), "3");
assert.equal(scaleAmount("2-3", 2, 4), "4-6");
assert.equal(scaleAmount("适量", 2, 6), "适量");
assert.equal(scaleAmount("少许", 2, 4), "少许");
assert.equal(scaleAmount("1撮", 2, 4), "1撮");
assert.equal(formatIngredientLine({ name: "牛肉", amount: 500, unit: "g" }, 4, 2), "250 g");
assert.equal(formatIngredientLine({ name: "盐", amount: "适量" }, 2, 4), "适量");
assert.equal(formatIngredientLine({ name: "清水", amount: 300, unit: "ml" }), "300 ml");

// Test localized world ingredient translation & boundary regex safety ("1 lemon" must not chop 'l')
execSync("./node_modules/.bin/tsc src/food/data/translations/ingredientsZh.ts --outDir /tmp/food-unit-dist --module esnext --moduleResolution bundler --target es2022 --resolveJsonModule --skipLibCheck", { cwd: root });
const { copyFileSync, mkdirSync, writeFileSync } = await import("node:fs");
mkdirSync("/tmp/food-unit-dist", { recursive: true });
copyFileSync(path.join(root, "src/food/data/translations/ingredientsZh.json"), "/tmp/food-unit-dist/ingredientsZh.json");
const compiledIng = (await readFile("/tmp/food-unit-dist/ingredientsZh.js", "utf8"))
  .replace('from "./ingredientsZh.json";', 'from "./ingredientsZh.json" with { type: "json" };');
writeFileSync("/tmp/food-unit-dist/ingredientsZh.js", compiledIng, "utf8");
const { translateIngredientLine, translateCopperIngredient } = await import("/tmp/food-unit-dist/ingredientsZh.js");
assert.equal(translateCopperIngredient("all-purpose flour"), "中筋面粉");
assert.equal(translateIngredientLine("1 lemon"), "柠檬（1）");
assert.equal(translateIngredientLine("1 lime"), "青柠（1）");
assert.equal(translateIngredientLine("1 green bell pepper"), "青椒（1）");
assert.equal(translateIngredientLine("2 tbsp olive oil"), "橄榄油（2 汤匙）");

console.log("food-unit tests passed:", {
  worldDishes: worldRaw.count,
  copper: copperDishes.length,
  forkue: forkueDishes.length,
  mapPolygons: mapRaw.length,
});
