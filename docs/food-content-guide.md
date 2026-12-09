# A Larder of Sorts（美食模块）内容维护说明

美食模块采用**站主通过源文件维护 + GitHub（`Xun1267/lifestamp`）推送 + Netlify 自动构建部署**的静态发布流程，不设在线新增/编辑/删除后台，且数据与书籍/影视模块的 `localStorage` 及 Supabase 云同步完全隔离。

> 发布与回退约定：日常仅需 `git commit` 后 `git push origin main` 即可触发 Netlify 云端自动构建；外部数据更新脚本（`build-world-food.mjs --fetch`、`update-spice-wiki.mjs`）仅在明确需要更新数据源时手动执行，不随常规 `npm run build` 运行；如需回退已上线变更，请使用 `git revert <commit>` 并推送 `main` 触发重部署。

---

## 一、新增私房菜谱

复制 [Markdown 菜谱模板](../src/food/data/templates/recipe.template.md) 为 `src/food/data/recipes/<菜谱id>/recipe.md`。目录名使用稳定的英文或拼音短标识，也就是网址里的 ID。开发服务器和正式构建会扫描这些文件。使用 `status: draft` 可保留草稿，正式发布时改为 `published` 或省略。

- YAML 中只有 `title` 必填。原文名、配方版本、国家、地区、菜系、简介可以按实际内容填写 `nameEn`、`version`、`countryCode`、`region`、`cuisine`、`summary`。
- `categories` 用于分类筛选，`flavorTags` 用于标注口味。首页可用 `featured: true` 标记精选菜谱。
- `times` 下的 `preparation`、`marinating`、`cooking` 可填写带单位和范围的原始文字。
- `ingredients` 由 `group` 和 `items` 组成。食材用 `name`、`amount`、`unit` 和可选的 `note` 表示。分数和范围可加引号，描述性用量可以直接写成文字。只有同时具备明确的 `servings` 和可计算食材用量才会出现份量调整。
- 工具、替代方案、个人制作记录及已核对来源可写入 `tools`、`substitutions`、`cookingLogs` 和 `references`。待核对的资料可留在 `researchNotes`，这一项仅在源文件中保留。

Markdown 正文以 `## 制作步骤` 为标题。简明菜谱用三级标题写各步骤。有阶段的菜谱用三级标题写阶段、四级标题写步骤。网页按文件顺序连续编号。需要为步骤关联照片、文章或计时时，可在步骤标题后加稳定 ID，例如 `#### 烤制 {#roast}`，并在 YAML 的 `stepDetails.roast` 下填写 `photos`、`scienceIds` 或精确的 `durationSeconds`。时间范围继续写在正文里。可选正文另有 `## 烹饪要点` 和 `## 风味记录`。

食材勾选和调整过的份量按菜谱保存在浏览器的 `lifestamp-food-prep-v1:<菜谱id>` 中。

## 二、添加照片

将照片放在菜谱自己的 `images/` 目录。封面填 `photo: images/cover.webp`。步骤正文中可单独写一行 `![说明](images/step-1.webp)`，多张图各写一行。也可在 `stepDetails` 或 `cookingLogs` 的 `photos` 中填写 `[{ src: images/step-1.webp, caption: 说明 }]`。封面留空时自动使用纯文字封面。

香料词条及文章可通过 `/food/images/…` 引用 `public/food/images/` 中的图片。无私房菜谱时的世界风味首图来自 Jahra Tasfia Reza。[照片来源](https://www.pexels.com/photo/39853054/) · [Pexels 许可](https://www.pexels.com/license/)

## 三、香料百科与原创图鉴

编辑 `scripts/spice-seeds.mjs` 中的人工核对目录。每项使用稳定 ID、中文名称、英文百科页名称和分类。运行 `node scripts/update-spice-wiki.mjs`，脚本通过英文词条的 Wikidata ID 核验对应实体和中英文 sitelink，再读取中文百科（无中文时使用英文）及 Commons 图片许可。

首次运行获取全部内容，再次运行保留已经验证的快照并补齐缺失项。最后自动运行整理脚本，补充分类名称、加工形态说明及主要关联词条图片。需要刷新某项时，从 `src/food/data/wiki/spices.json` 删除该项再运行脚本。请核对最后的 `audit.json`、实体描述、文章和图片的实际对象。遇到歧义页会跳过。某些加工品与植物共用百科页面，应在索引里用 `scopeNote` 说明对应关系。

正文快照保存在 `public/food/wiki/<id>.json`，图片保存在 `public/food/images/wiki/`，列表只载入摘要、来源和本地图片。照片记录作者、文件页、许可和缩放说明。详情通过 `/.netlify/functions/food-wiki?id=<id>` 同源更新，缓存 24 小时并后台重新验证。接口只接受已收录的稳定 ID。

原创文章写在 `src/food/data/spices/articles/<id>.md`，沿用文章模板的简明 Front Matter，填写 `publishedAt` 后自动显示。百科内容保留 Wikipedia 版本链接、许可及删节说明，原创章节另有标题。

## 四、新增烹饪科学文章

1. 复制 [src/food/data/templates/article.template.md](../src/food/data/templates/article.template.md) 到 `src/food/data/articles/<文章id>.md`。
2. 在文章顶部 Frontmatter 区域填写 `title`、`summary`、`categories`、`tags`、`coverImage`、`publishedAt`、`updatedAt`、`relatedRecipeIds`、`relatedSpiceIds` 与 `references`（格式为 `标题 | URL`，多项用中文顿号 `、` 分隔）。
3. 在 [src/food/data/articles/index.ts](../src/food/data/articles/index.ts) 中使用 Vite `?raw` 导入，并通过内置的 `parseScienceMarkdown(id, raw)` 解析后加入 `SCIENCE_ARTICLES` 数组：

```ts
import maillardRaw from "./maillard.md?raw";

export const SCIENCE_ARTICLES: ScienceArticle[] = [
  parseScienceMarkdown("maillard", maillardRaw),
];
```

---

## 五、饮食文化与内容关联

饮食历史和地域文化文章放在 `src/food/data/culture/<文章id>.md`，沿用文章模板。填写 `publishedAt` 的文章会自动进入世界风味的「饮食文化」，详情地址为 `#/food/world/culture/<文章id>`。

只显示能指向已发布内容的关联。可在菜谱的 `cultureIds`、`spiceIds`、`scienceIds` 中填写文章或词条的稳定 ID，也可在知识条目中填写 `relatedRecipeIds`。食材可以通过 `items` 下的 `spiceIds` 链接到对应香料词条。单步的 `scienceIds` 会显示在该步的「延伸阅读」。

---

## 六、更新世界美食开放数据集

世界风味模块（`#/food/world`）读取本地预处理后的静态索引 [public/food/world/world-dishes.json](../public/food/world/world-dishes.json)。

更新上游数据集的命令：

```bash
node scripts/build-world-food.mjs --fetch
```

若使用本地已有快照，运行 `node scripts/build-world-food.mjs` 即可重新生成索引。

脚本会从以下开放数据源重新拉取快照至 `scripts/data/`，并标准化为统一模型输出到 `public/food/world/world-dishes.json`：

- **Copper Open Data**：`https://copperapp.app/data/copper-dishes.json`（CC BY 4.0）
- **Forkue Open Index**：`https://forkue.com/open/v1/index.json`（CC BY 4.0）

如需为外文菜名补充经过核实的中文译名，可编辑本地字典 [src/food/data/translations/dishNames.ts](../src/food/data/translations/dishNames.ts)；未录入的菜名会直接保留原文。

---

## 七、外部数据来源与授权说明

| 数据源 | 授权协议 | 页面展示与署名规范 |
| :--- | :--- | :--- |
| **Copper Open Data** | CC BY 4.0 | 保留原始 `id`、`url` 与 `sources` 文献链接，注明 `Copper — https://copperapp.app/data/`；不虚构未分发的完整步骤。 |
| **Forkue** | CC BY 4.0（食谱卡片数据） | 卡片链接回原始食谱并标注 Forkue。图片单独核查，详情仅显示带署名及已支持开放许可的图片，列表使用无图排版。制作步骤见原站。 |
| **Natural Earth** | [公有领域](https://www.naturalearthdata.com/about/terms-of-use/) | 地图轮廓来自 [Natural Earth 1:110m 国家边界](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/)，可用 `node scripts/build-world-map.mjs` 更新。地图比例下难以辨认的地区可按名称或 ISO 代码检索。 |
| **TheMealDB（可选）** | TheMealDB 服务条款 | 测试 Key `"1"` 仅限本地开发与学习，不得用于公开生产部署；已预留服务器端代理接口 `/.netlify/functions/food-catalog`。 |

---

## 八、环境变量与配置

- `THEMEALDB_API_KEY`（可选，仅服务器端 Netlify 环境变量）：如需启用 TheMealDB 在线接口，在 Netlify 后台配置该环境变量；未配置时世界风味栏目仍由 Copper 与 Forkue 开放数据独立支撑。
- `TMDB_READ_TOKEN`（原有影视搜索环境变量）：由 `/.netlify/functions/catalog-search` 读取，与美食模块互不影响。
