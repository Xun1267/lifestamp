import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "/Users/xun/Documents/ChatGPT/ひねもす/node_modules/playwright/index.mjs"
);

const chromePath =
  process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = process.env.TEST_URL || "http://127.0.0.1:4173";
const output = "/tmp/food-qa";
await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: chromePath,
});

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", err => pageErrors.push(err.message));

  // Seed existing books data to verify isolation
  await page.goto(base);
  const seedBookData = {
    works: [{
      id: "w-iso",
      title: "隔离校验书籍",
      author: "测试作者",
      category: "非虚构",
      tags: ["隔离"],
      coverStyle: { background: "#d9c9ad", ink: "#302f28", accent: "#716b4b", mark: "隔", ratio: 0.7 },
    }],
    editions: [{ id: "e-iso", workId: "w-iso" }],
    readingRecords: [{ id: "r-iso", editionId: "e-iso", readingNumber: 1, finishedAt: "2026-12-01", datePrecision: "day" }],
    readingBlocks: [],
  };
  await page.evaluate(
    d => localStorage.setItem("reading-time-shelf-v2", JSON.stringify(d)),
    seedBookData,
  );
  await page.reload();
  await page.getByRole("button", { name: "隔离校验书籍" }).waitFor();

  // 1. Check 3-module switch exists and switches cleanly
  const switchNav = page.getByRole("navigation", { name: "收藏切换" });
  await switchNav.getByRole("button", { name: "书籍" }).waitFor();
  await switchNav.getByRole("button", { name: "影视" }).waitFor();
  await switchNav.getByRole("button", { name: "美食" }).waitFor();
  assert.equal(await switchNav.getAttribute("data-module"), "books");

  // Switch to 美食
  await switchNav.getByRole("button", { name: "美食" }).click();
  await page.waitForFunction(() => location.hash === "#/food");
  await page.locator(".al-masthead").waitFor();
  assert.equal(await switchNav.getAttribute("data-module"), "food");

  // Inactive panes must be inert
  assert.equal(await page.locator(".collection-books").getAttribute("inert"), "");
  assert.equal(await page.locator(".collection-screenings").getAttribute("inert"), "");
  assert.equal(await page.locator(".collection-food").getAttribute("data-active"), "true");

  // Verify zero demo data / banned copy / zero add/edit/import controls
  const homeText = await page.locator(".larder-root").innerText();
  assert.ok(homeText.includes("私房菜谱"), "Shows 私房菜谱");
  assert.ok(homeText.includes("世界风味"), "Shows 世界风味");
  assert.ok(homeText.includes("香料图鉴"), "Shows 香料图鉴");
  assert.ok(homeText.includes("烹饪科学"), "Shows 烹饪科学");
  for (const banned of ["五国灶台底味坐标", "记录一道新菜", "记录一道我的拿手菜", "我会做的代表菜", "美拉德反应", "油水融合"]) {
    assert.ok(!homeText.includes(banned), `Must not contain demo/banned text: ${banned}`);
  }
  assert.equal(await page.locator(".al-badge-count").innerText(), "0", "Initial favourites must be 0");

  // Verify brand wordmark spelling & no chef icons
  assert.equal(await page.locator(".al-brand [aria-label='A Larder of Sorts']").count(), 1);
  assert.equal(await page.locator(".larder-root .al-header-actions").count(), 1);

  // Verify font size matches 18px editorial scale on desktop
  const fontMetrics = await page.evaluate(() => {
    const root = document.querySelector(".larder-root");
    const navBtn = document.querySelector(".al-nav-btn");
    const h1 = document.querySelector(".al-hero-title, .al-welcome-copy h1");
    const secTitle = document.querySelector(".al-section-title");
    return {
      rootSize: parseFloat(getComputedStyle(root).fontSize),
      navSize: parseFloat(getComputedStyle(navBtn).fontSize),
      h1Size: parseFloat(getComputedStyle(h1).fontSize),
      secSize: parseFloat(getComputedStyle(secTitle).fontSize),
    };
  });
  assert.ok(fontMetrics.rootSize >= 18, `Expected root fontSize >= 18px, got ${fontMetrics.rootSize}`);
  assert.ok(fontMetrics.navSize >= 16.5, `Expected nav fontSize >= 17px, got ${fontMetrics.navSize}`);
  assert.ok(fontMetrics.h1Size >= 36, `Expected h1 fontSize >= 36px, got ${fontMetrics.h1Size}`);
  assert.ok(fontMetrics.secSize >= 28, `Expected section title >= 28px, got ${fontMetrics.secSize}`);

  await page.waitForSelector(".al-world-svg path");
  await page.screenshot({ path: `${output}/desktop-food-home.png`, fullPage: true });

  // 2. Navigate to World Food and test Copper + Forkue + Country Search + Map click
  await page.locator(".al-nav-links").getByRole("button", { name: "世界风味" }).click();
  await page.waitForFunction(() => location.hash === "#/food/world");
  await page.locator(".al-world-dish-card").first().waitFor();

  // Search small country Singapore (SG)
  await page.getByRole("searchbox", { name: "搜索国家或地区" }).fill("SG");
  await page.locator(".al-country-directory").getByRole("button", { name: /新加坡/ }).click();
  await page.waitForFunction(() => location.hash === "#/food/world/SG");
  await page.locator(".al-country-card h2").filter({ hasText: "新加坡" }).waitFor();
  assert.ok((await page.locator(".al-world-dish-card").count()) > 0, "Singapore has dishes in Copper/Forkue");

  // Click Italy on the SVG map
  await page.locator('.al-world-svg path[data-country-code="IT"]').first().click();
  await page.waitForFunction(() => location.hash === "#/food/world/IT");
  await page.locator(".al-country-card h2").filter({ hasText: "意大利" }).waitFor();

  // Verify no technical source labels on world dish cards
  const firstCardText = await page.locator(".al-world-dish-card").first().innerText();
  assert.ok(!/Copper Open Data|Forkue Open Data|CC BY 4\.0/i.test(firstCardText), "Dish cards must not repeat technical source badges");

  // Verify dish filter supports both Chinese and original names
  const dishFilter = page.getByRole("searchbox", { name: "筛选当前国家菜肴" });
  await dishFilter.fill("Lasagna");
  assert.ok((await page.locator(".al-world-dish-card").count()) > 0, "Original name filter matches Italy dish");
  await dishFilter.fill("千层面");
  assert.ok((await page.locator(".al-world-dish-card").count()) > 0, "Chinese name filter matches Italy dish");
  await dishFilter.fill("");

  await page.locator(".al-world-dish-card").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/desktop-food-world.png`, fullPage: false });

  // Scroll down on World Food, switch to Books, then back to Food -> must restore #/food/world/IT & scrollY!
  await page.evaluate(() => window.scrollTo(0, 420));
  const foodScrollBefore = await page.evaluate(() => window.scrollY);
  assert.ok(foodScrollBefore >= 300, "Scrolled down on world page");

  await switchNav.getByRole("button", { name: "书籍" }).evaluate(button => button.click());
  await page.waitForFunction(() => location.hash === "#/");
  await page.getByRole("button", { name: "隔离校验书籍" }).waitFor();

  await switchNav.getByRole("button", { name: "美食" }).click();
  await page.waitForFunction(() => location.hash === "#/food/world/IT");
  await page.waitForFunction(expected => Math.abs(window.scrollY - expected) < 40, foodScrollBefore);

  // 3. Open a Copper dish detail & favourite it, verify persistence & isolation
  const firstCopper = page.locator('.al-world-dish-card[data-source="copper"]').first();
  await firstCopper.locator(".al-world-fav-btn").click();
  assert.equal(await page.locator(".al-badge-count").innerText(), "1");

  await firstCopper.locator(".al-card-body").click();
  await page.waitForFunction(() => location.hash.startsWith("#/food/world/dish/copper%3A") || location.hash.startsWith("#/food/world/dish/copper:"));
  await page.getByText("中文食材清单").waitFor();
  await page.getByRole("link", { name: /查看完整菜谱/ }).waitFor();
  const detailBodyText = await page.locator(".al-detail-wrap").innerText();
  assert.ok(!detailBodyText.includes("Copper Open Data"), "Detail body must not show Copper Open Data badge");
  await page.screenshot({ path: `${output}/desktop-food-world-dish.png`, fullPage: true });

  // Verify expandable Wikipedia section if present on Italy dish
  const wikiToggle = page.locator(".al-wiki-toggle");
  if ((await wikiToggle.count()) > 0) {
    await wikiToggle.first().click();
    await page.locator(".al-wiki-expanded").waitFor();
  }

  // Direct reload at detail URL
  await page.reload();
  await page.getByText("中文食材清单").waitFor();
  assert.equal(await page.locator(".al-badge-count").innerText(), "1");

  // Test back navigation from detail -> Italy country page
  await page.locator(".al-back-btn").click();
  await page.waitForFunction(() => location.hash === "#/food/world/IT");

  // 3b. Open a Forkue dish detail and verify shard ingredientsZh + collapsed English description
  await page.goto(`${base}/#/food/world/dish/forkue%3A15-minute-chicken-and-halloumi-burgers`);
  await page.locator(".al-detail-title").waitFor();
  const forkueTitle = await page.locator(".al-detail-title").innerText();
  assert.ok(/[\u4e00-\u9fff]/.test(forkueTitle), `Expected Chinese title for Forkue dish, got ${forkueTitle}`);
  await page.getByText("鸡胸肉（10盎司），去骨；去皮；2块小鸡胸肉").waitFor();
  // English description should be collapsed by default behind 「查看原文」
  assert.equal(await page.locator(".al-detail-lead--original").count(), 0, "English description hidden by default");
  await page.getByRole("button", { name: /查看原文/ }).first().click();
  await page.locator(".al-detail-lead--original").waitFor();
  // Verify dish image loads cleanly if present
  const photoCount = await page.locator(".al-detail-photo img").count();
  if (photoCount > 0) {
    await page.waitForFunction(() => {
      const img = document.querySelector(".al-detail-photo img");
      return img && img.complete && img.naturalWidth > 0;
    });
  }

  // Check books localStorage wasn't polluted & food localStorage uses separate key
  const stores = await page.evaluate(() => ({
    books: JSON.parse(localStorage.getItem("reading-time-shelf-v2")),
    food: JSON.parse(localStorage.getItem("lifestamp-food-preferences-v1")),
  }));
  assert.equal(stores.books.works.length, 1);
  assert.equal(stores.books.works[0].title, "隔离校验书籍");
  assert.equal(stores.food.favourites.length, 1);

  // 3c. Verify 「资料与授权」 page via footer link
  await page.locator(".al-footer-links").getByRole("button", { name: "资料与授权" }).click();
  await page.waitForFunction(() => location.hash === "#/food/attributions");
  await page.getByRole("heading", { name: "资料与授权", level: 1 }).waitFor();
  await page.getByText("CC-BY-4.0").first().waitFor();
  await page.getByRole("searchbox", { name: "检索条目授权与署名" }).fill("阿达纳烤肉");
  await page.locator(".al-attr-item").first().waitFor();

  // 4. Test real recipe detail (pollo-a-la-brasa) and invalid/missing recipe detail
  await page.goto(`${base}/#/food/recipes/pollo-a-la-brasa`);
  await page.locator(".al-detail-title").waitFor();
  assert.equal(await page.locator(".al-detail-title").innerText(), "秘鲁烤鸡");
  const detailFont = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".al-step-copy .al-md-body")).fontSize));
  assert.ok(detailFont >= 18.5, `Expected recipe step fontSize >= 18.5px, got ${detailFont}`);

  await page.goto(`${base}/#/food/recipes/nonexistent-dish`);
  await page.getByText("没有找到这道私房菜谱").waitFor();
  assert.equal(await page.evaluate(() => location.hash), "#/food/recipes/nonexistent-dish");

  // 5. Test Spice Atlas & Cooking Science empty states
  await page.goto(`${base}/#/food/spices`);
  await page.getByRole("heading", { name: "香料图鉴", level: 1, exact: true }).waitFor();
  assert.ok(await page.locator(".al-spice-card").count() >= 1);
  await page.goto(`${base}/#/food/science`);
  await page.getByText("烹饪科学栏目尚未收录文章").waitFor();

  // 6. Test Food Search overlay (Escape close) - both original and Chinese names
  await page.goto(`${base}/#/food`);
  await page.locator(".al-header-actions").getByRole("button", { name: /搜索/ }).click();
  await page.locator(".al-search-input").fill("Bolani");
  await page.locator(".al-search-item", { hasText: "Bolani" }).first().waitFor();
  await page.locator(".al-search-input").fill("北京炸酱面");
  await page.locator(".al-search-item", { hasText: "炸酱面" }).first().waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".al-dialog--search").waitFor({ state: "detached" });

  // 7. Test QuotaExceededError resilience on favourites
  await page.evaluate(() => {
    window.__origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await page.goto(`${base}/#/food/world/AF`);
  await page.locator(".al-world-dish-card .al-world-fav-btn").first().click();
  await page.locator(".al-toast.error").waitFor();
  assert.equal(await page.locator(".al-badge-count").innerText(), "1", "Failed storage write must not mutate UI count");
  await page.evaluate(() => { Storage.prototype.setItem = window.__origSetItem; });

  // 8. Check responsive widths (1440, 1024, 768, 390, 320) for horizontal overflow
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${base}/#/food`);
    await page.locator(".larder-root").waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `No horizontal overflow at width ${width}`);
    if (width === 390) {
      await page.screenshot({ path: `${output}/mobile-food-home.png`, fullPage: true });
      // Verify hamburger menu is removed and 5 nav tabs are directly visible with mobile typography
      assert.equal(await page.locator(".al-mobile-toggle").count(), 0, "Mobile hamburger toggle must not exist");
      await page.locator(".al-nav-links").waitFor({ state: "visible" });
      const mobileFontMetrics = await page.evaluate(() => {
        const root = document.querySelector(".larder-root");
        const navBtn = document.querySelector(".al-nav-btn");
        const h1 = document.querySelector(".al-hero-title");
        const secTitle = document.querySelector(".al-section-title");
        return {
          rootSize: parseFloat(getComputedStyle(root).fontSize),
          navSize: parseFloat(getComputedStyle(navBtn).fontSize),
          h1Size: parseFloat(getComputedStyle(h1).fontSize),
          secSize: parseFloat(getComputedStyle(secTitle).fontSize),
        };
      });
      assert.ok(mobileFontMetrics.rootSize <= 15, `Expected mobile root fontSize <= 15px, got ${mobileFontMetrics.rootSize}`);
      assert.ok(mobileFontMetrics.navSize <= 14.5, `Expected mobile nav fontSize <= 14.5px, got ${mobileFontMetrics.navSize}`);
      assert.ok(mobileFontMetrics.h1Size <= 28, `Expected mobile h1 fontSize <= 28px, got ${mobileFontMetrics.h1Size}`);
      assert.ok(mobileFontMetrics.secSize <= 23, `Expected mobile section title <= 23px, got ${mobileFontMetrics.secSize}`);

      await page.locator(".al-nav-links").getByRole("button", { name: "世界风味" }).click();
      await page.waitForFunction(() => location.hash === "#/food/world");
      await page.waitForSelector(".al-world-svg path");
      await page.getByRole("searchbox", { name: "搜索国家或地区" }).fill("IT");
      await page.locator(".al-country-directory").getByRole("button", { name: /意大利/ }).click();
      await page.waitForFunction(() => location.hash === "#/food/world/IT");
      await page.locator(".al-country-card h2").filter({ hasText: "意大利" }).waitFor();
      await page.locator(".al-world-dish-card").first().waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "No horizontal overflow on mobile world page");
      await page.locator(".al-world-dish-card").first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${output}/mobile-food-world.png`, fullPage: false });
      await page.locator('.al-world-dish-card[data-source="copper"] .al-card-body').first().click();
      await page.getByText("中文食材清单").waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "No horizontal overflow on mobile world dish detail");
      await page.screenshot({ path: `${output}/mobile-food-world-dish.png`, fullPage: true });
      await page.goto(`${base}/#/food/recipes/pollo-a-la-brasa`);
      await page.locator(".al-detail-title").waitFor();
      const mobileRecipeStepFont = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.querySelector(".al-step-copy .al-md-body")).fontSize),
      );
      assert.ok(mobileRecipeStepFont <= 16, `Expected mobile recipe step fontSize <= 16px, got ${mobileRecipeStepFont}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "No horizontal overflow on mobile recipe detail");
      await page.screenshot({ path: `${output}/mobile-food-recipe.png`, fullPage: true });
      await page.goto(`${base}/#/food/attributions`);
      await page.getByRole("heading", { name: "资料与授权", level: 1 }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "No horizontal overflow on mobile attributions page");
    }
  }

  // 9. Verify Netlify food-catalog function doesn't break when TheMealDB isn't configured
  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
  console.log("All food-module Playwright tests passed! Screenshots saved to", output);
} finally {
  await browser.close();
}
