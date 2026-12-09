import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { wikiBlocks } from "../shared/food-wiki.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.TEST_URL || "http://127.0.0.1:3000";
const index = JSON.parse(await readFile(new URL("../src/food/data/wiki/spices.json", import.meta.url)));
const cumin = JSON.parse(await readFile(new URL("../public/food/wiki/cumin.json", import.meta.url)));
assert.equal(new Set(index.map(row => row.id)).size, index.length);
assert.equal(wikiBlocks("<script>alert(1)</script><p>正文</p><table><tr><td>复杂表格</td></tr></table><h2>用法</h2><ul><li>列表项</li></ul>").map(block => block.text).join("|"), "正文|用法|列表项");
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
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
    await page.getByRole("searchbox", { name: "搜索香料图鉴" }).fill("孜然");
    await page.locator(".al-spice-card").filter({ has: page.getByRole("heading", { name: "孜然", exact: true }) }).click();
    await page.getByRole("heading", { name: "Wikipedia 百科介绍", exact: true }).waitFor();
    await page.getByText("当前显示已保存的百科资料。").waitFor();
    const expand = page.getByRole("button", { name: "展开更多百科内容" });
    await expand.click();
    assert.equal(await page.getByRole("button", { name: "收起", exact: true }).getAttribute("aria-expanded"), "true");
    await page.getByRole("button", { name: "收起", exact: true }).click();
    assert.equal(await expand.getAttribute("aria-expanded"), "false");
    assert.ok(cumin.revisionId);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: `/tmp/spice-detail-${width}.png` });
    assert.deepEqual(errors, []);
    await page.close();
  }
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.route("**/.netlify/functions/food-wiki?*", async route => {
    const id = new URL(route.request().url()).searchParams.get("id");
    const data = JSON.parse(await readFile(new URL(`../public/food/wiki/${id}.json`, import.meta.url)));
    return route.fulfill({ json: data });
  });
  await page.goto(base + "/#/food/recipes/pollo-a-la-brasa", { waitUntil: "domcontentloaded" });
  const link = page.locator(".al-ing-group").getByRole("link", { name: "孜然粉", exact: true });
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await link.click();
  await page.getByRole("heading", { name: "孜然", exact: true, level: 1 }).waitFor();
  await page.goBack();
  await page.getByRole("heading", { name: "秘鲁烤鸡", exact: true, level: 1 }).waitFor();
  await page.waitForFunction(expected => Math.abs(scrollY - expected) < 2, y);
  await page.goto(base + "/#/food/world/JP", { waitUntil: "domcontentloaded" });
  const country = page.locator('path[data-country-code="JP"]');
  await country.waitFor();
  await country.evaluate(node => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await country.focus();
  assert.equal(await country.evaluate(node => getComputedStyle(node).outlineStyle), "none");
  await page.keyboard.press("Enter");
  assert.match(page.url(), /world\/JP$/);
  console.log("Spice snapshots, attribution, safe blocks, same-origin fallback, expansion, recipe return and map focus passed");
} finally { await browser.close(); }
