import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { wikiBlocks } from "../shared/food-wiki.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "/Users/xun/Documents/ChatGPT/ひねもす/node_modules/playwright/index.mjs"
);
const chromePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = process.env.TEST_URL || "http://127.0.0.1:4173";

const index = JSON.parse(await readFile(path.join(root, "src/food/data/wiki/spices.json"), "utf8"));
const culinary = JSON.parse(await readFile(path.join(root, "src/food/data/spices/culinary.json"), "utf8"));
const displayMeta = JSON.parse(await readFile(path.join(root, "src/food/data/spices/display-meta.json"), "utf8"));
const cumin = JSON.parse(await readFile(path.join(root, "public/food/wiki/cumin.json"), "utf8"));

assert.equal(index.length, 100, "Expected all 100 spice entries");
assert.equal(new Set(index.map(row => row.id)).size, index.length, "All spice IDs unique");
assert.ok(index.some(row => row.id === "sichuan-pepper"), "sichuan-pepper present");
assert.equal(Object.keys(culinary).length, 100, "All 100 culinary entries present");
assert.equal(Object.keys(displayMeta).length, 100, "All 100 displayMeta entries present");

const sortOrders = Object.values(displayMeta).map(m => m.sortOrder).sort((a, b) => a - b);
assert.deepEqual(sortOrders, Array.from({ length: 100 }, (_, i) => i + 1), "sortOrder must be unique 1..100");

for (const row of index) {
  assert.ok(culinary[row.id], `Missing culinary for ${row.id}`);
  assert.ok(displayMeta[row.id]?.displayName, `Missing displayMeta for ${row.id}`);
  assert.ok(row.image, `Missing primary image for ${row.id}`);
  assert.ok(Array.isArray(row.images) && row.images.length > 0, `Missing images[] for ${row.id}`);
  assert.ok(row.images.some(img => img.role === "culinary"), `Missing culinary image for ${row.id}`);
  const seenFilenames = new Set();
  for (const img of row.images) {
    assert.ok(!img.src.includes("sichuan-pepper-ground"), "Excluded sichuan-pepper-ground must not exist");
    assert.ok(!img.src.includes("lemon-balm-liquid"), "Excluded lemon-balm-liquid must not exist");
    const abs = path.join(root, "public", img.src.replace(/^\//, ""));
    assert.ok(existsSync(abs) && statSync(abs).size > 0, `Broken local image path: ${img.src}`);
    assert.ok(img.attribution?.author && img.attribution?.license, `Missing attribution for ${img.src}`);
    assert.equal(seenFilenames.has(img.attribution.filename), false, `Duplicate attribution filename in ${row.id}: ${img.attribution.filename}`);
    seenFilenames.add(img.attribution.filename);
  }
}

assert.equal(
  wikiBlocks("<script>alert(1)</script><p>正文</p><table><tr><td>复杂表格</td></tr></table><h2>用法</h2><ul><li>列表项</li></ul>")
    .map(block => block.text)
    .join("|"),
  "正文|用法|列表项",
);

const browser = await chromium.launch({
  headless: true,
  executablePath: chromePath,
});

try {
  for (const width of (process.env.WIKI_TEST_WIDTHS || "1440,390,320").split(",").map(Number)) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const errors = [];
    const wikiRequests = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      assert.equal(/https:\/\/[^/]*(wikipedia|wikidata|wikimedia)\./.test(request.url()), false);
      if (request.url().includes("food-wiki")) wikiRequests.push(request.url());
    });

    await page.route("**/.netlify/functions/food-wiki?*", route => route.fulfill({ status: 502, json: { error: "QA offline" } }));
    await page.goto(base + "/#/food/spices", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "香料图鉴", exact: true, level: 1 }).waitFor();
    assert.equal(wikiRequests.length, 0);

    // Default sort puts 食盐 (sortOrder=1) first, and zero tier/score badges
    const cards = page.locator(".al-spice-card");
    assert.equal(await cards.count(), 100);
    assert.equal(await cards.first().locator("h3").innerText(), "食盐");
    const firstCardText = await cards.first().innerText();
    assert.ok(!/Wikipedia|usageTier|sortOrder/i.test(firstCardText));

    // Sort switcher works and category filter keeps active sort
    await page.getByRole("button", { name: "中文名称", exact: true }).click();
    const firstByName = await cards.first().locator("h3").innerText();
    assert.notEqual(firstByName, "食盐");
    await page.getByRole("button", { name: "常用程度", exact: true }).click();
    assert.equal(await cards.first().locator("h3").innerText(), "食盐");

    await page.getByRole("button", { name: "植物香料", exact: true }).click();
    assert.equal(await cards.first().locator("h3").innerText(), "生姜");
    await page.getByRole("button", { name: "辣椒", exact: true }).click();
    assert.equal(await cards.count(), 8);
    await page.getByRole("button", { name: "全部", exact: true }).click();
    assert.equal(await cards.count(), 100);

    // Search by searchTerm ("山椒" -> 花椒) without displaying searchTerms as strict aliases
    const searchBox = page.getByRole("searchbox", { name: "搜索香料图鉴" });
    await searchBox.fill("山椒");
    assert.equal(await cards.first().locator("h3").innerText(), "花椒");
    const sichuanCardText = await cards.first().innerText();
    assert.ok(!sichuanCardText.includes("山椒"), "searchTerms must not be rendered as card aliases");

    // Search by exact/alias for 孜然 and open detail
    await searchBox.fill("孜然");
    await cards.filter({ has: page.getByRole("heading", { name: "孜然", exact: true }) }).click();
    await page.getByRole("heading", { name: "孜然", exact: true, level: 1 }).waitFor();

    // Multi-form switcher switches image src between whole and ground cumin
    const heroImg = page.locator(".al-spice-hero-media img").first();
    assert.match(await heroImg.getAttribute("src"), /cumin-whole\.jpg$/);
    await page.getByRole("button", { name: "孜然粉（研磨）", exact: true }).click();
    assert.match(await heroImg.getAttribute("src"), /cumin-ground\.jpg$/);

    // Culinary knowledge sections rendered on cumin
    await page.getByText("烤肉、豆类和咖喱中常用，具有浓郁的暖香。").waitFor();
    await page.locator(".al-flavor-pill").filter({ hasText: "暖香" }).waitFor();
    await page.getByRole("heading", { name: "基本信息与常用名称", exact: true }).waitFor();
    await page.getByRole("heading", { name: "常见商品形态", exact: true }).waitFor();
    await page.getByRole("heading", { name: "烹饪使用方法与时机", exact: true }).waitFor();
    await page.getByRole("heading", { name: "适用菜肴", exact: true }).waitFor();
    await page.getByRole("heading", { name: "食材搭配", exact: true }).waitFor();
    await page.getByRole("heading", { name: "香料搭配", exact: true }).waitFor();
    await page.getByRole("heading", { name: "替代方案", exact: true }).waitFor();
    await page.getByRole("heading", { name: "注意事项与保存方法", exact: true }).waitFor();
    await page.getByRole("heading", { name: "植物原貌与补充图集", exact: true }).waitFor();

    // Wikipedia section is collapsed by default and expands on click
    const wikiBtn = page.getByRole("button", { name: "展开百科介绍", exact: true });
    assert.equal(await wikiBtn.getAttribute("aria-expanded"), "false");
    await wikiBtn.click();
    await page.getByRole("button", { name: "收起百科介绍", exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "收起百科介绍", exact: true }).getAttribute("aria-expanded"), "true");
    await page.getByText("当前显示已保存的百科资料。").waitFor();
    await page.getByRole("button", { name: "收起百科介绍", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "展开百科介绍", exact: true }).getAttribute("aria-expanded"), "false");

    // Attribution panel is collapsed by default and expands on click
    const authBtn = page.getByRole("button", { name: "展开授权信息", exact: true });
    assert.equal(await authBtn.getAttribute("aria-expanded"), "false");
    await authBtn.click();
    assert.equal(await page.getByRole("button", { name: "收起授权信息", exact: true }).getAttribute("aria-expanded"), "true");

    assert.ok(cumin.revisionId);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width}px`);
    await page.screenshot({ path: `/tmp/spice-detail-${width}.png` });

    // Check referenceOnly entry (poppy-seed) hides home cooking recommendations
    await page.goto(base + "/#/food/spices/poppy-seed", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "罂粟籽", exact: true, level: 1 }).waitFor();
    await page.getByRole("heading", { name: "饮食文化识别资料", exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "常见商品形态", exact: true }).count(), 0);
    assert.equal(await page.getByRole("heading", { name: "烹饪使用方法与时机", exact: true }).count(), 0);
    assert.equal(await page.getByRole("heading", { name: "适用菜肴", exact: true }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow on referenceOnly at ${width}px`);

    assert.deepEqual(errors, []);
    await page.close();
  }

  // Test global FoodSearch alias/searchTerm support + recipe back scroll + map focus
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.route("**/.netlify/functions/food-wiki?*", async route => {
    const id = new URL(route.request().url()).searchParams.get("id");
    const data = JSON.parse(await readFile(path.join(root, `public/food/wiki/${id}.json`), "utf8"));
    return route.fulfill({ json: data });
  });

  await page.goto(base + "/#/food/spices", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /搜索/ }).click();
  await page.locator("#al-search-input, .al-search-input").fill("山椒");
  await page.locator(".al-search-item").filter({ hasText: "花椒" }).first().click();
  await page.getByRole("heading", { name: "花椒", exact: true, level: 1 }).waitFor();

  await page.goto(base + "/#/food/recipes/pollo-a-la-brasa", { waitUntil: "networkidle" });
  const link = page.locator(".al-ing-group").getByRole("link", { name: "孜然粉", exact: true });
  await link.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  const y = await page.evaluate(() => scrollY);
  await link.click();
  await page.getByRole("heading", { name: "孜然", exact: true, level: 1 }).waitFor();
  await page.goBack();
  await page.getByRole("heading", { name: "秘鲁烤鸡", exact: true, level: 1 }).waitFor();
  await page.waitForFunction(expected => Math.abs(scrollY - expected) < 30 && scrollY > 1000, y);

  await page.goto(base + "/#/food/world/JP", { waitUntil: "domcontentloaded" });
  const country = page.locator('path[data-country-code="JP"]');
  await country.waitFor();
  await country.evaluate(node => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await country.focus();
  assert.equal(await country.evaluate(node => getComputedStyle(node).outlineStyle), "none");
  await page.keyboard.press("Enter");
  assert.match(page.url(), /world\/JP$/);

  console.log("All 100 spice culinary entries, displayMeta sorting/aliasing, visual images, referenceOnly rules, FoodSearch, and layout checks passed");
} finally {
  await browser.close();
}
