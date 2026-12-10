import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "output");
await mkdir(outDir, { recursive: true });
const outZip = path.join(outDir, "spice-atlas-handoff-2026-12-10.zip");

const spices = JSON.parse(await readFile(path.join(root, "src/food/data/wiki/spices.json"), "utf8"));
const baselineAudit = JSON.parse(await readFile(path.join(root, "src/food/data/wiki/image-audit-baseline.json"), "utf8"));
const finalAudit = JSON.parse(await readFile(path.join(root, "src/food/data/wiki/image-audit.json"), "utf8"));
const imageManifest = JSON.parse(await readFile(path.join(root, "scripts/data/spice-image-manifest.json"), "utf8"));
const syncReport = JSON.parse(await readFile(path.join(root, "src/food/data/wiki/image-sync-report.json"), "utf8"));

function csvEscape(val) {
  const s = val == null ? "" : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(headers, rows) {
  return [
    headers.map(csvEscape).join(","),
    ...rows.map(row => row.map(csvEscape).join(",")),
  ].join("\n") + "\n";
}

const zip = new JSZip();

// 1. 当前全部香料及调味料索引
const spiceIndex = spices.map(({ wiki, wikiSummary, ...rest }) => ({
  id: rest.id,
  name: rest.name,
  nameEn: rest.nameEn,
  category: rest.category,
  botanical: Boolean(rest.botanical),
  scientificName: rest.scientificName ?? null,
  wikidataId: rest.wikidataId ?? null,
  zhTitle: rest.zhTitle ?? null,
  enTitle: rest.enTitle ?? null,
  image: rest.image ?? null,
  imageForms: (rest.images ?? []).map(img => ({
    src: img.src,
    role: img.role,
    form: img.form ?? null,
    label: img.label ?? null,
  })),
  verifiedAt: rest.verifiedAt ?? null,
}));
zip.file("01-spice-index/spices-index.json", JSON.stringify({ total: spiceIndex.length, entries: spiceIndex }, null, 2));
zip.file(
  "01-spice-index/spices-index.csv",
  toCsv(
    ["id", "name", "nameEn", "category", "botanical", "scientificName", "wikidataId", "zhTitle", "enTitle", "primaryImage", "imageCount"],
    spiceIndex.map(e => [e.id, e.name, e.nameEn, e.category, e.botanical, e.scientificName, e.wikidataId, e.zhTitle, e.enTitle, e.image, e.imageForms.length]),
  ),
);

// 2. 每个词条的完整 ID、中文名称、英文名称及类别
const catalog = spices.map(s => ({
  id: s.id,
  name: s.name,
  nameEn: s.nameEn ?? null,
  category: s.category,
}));
zip.file("02-spice-catalog/spice-catalog.json", JSON.stringify(catalog, null, 2));
zip.file(
  "02-spice-catalog/spice-catalog.csv",
  toCsv(["id", "name", "nameEn", "category"], catalog.map(c => [c.id, c.name, c.nameEn, c.category])),
);

// 3. Wikidata 与 Wikipedia 映射
const wikiMapping = spices.map(s => ({
  id: s.id,
  name: s.name,
  nameEn: s.nameEn ?? null,
  category: s.category,
  wikidataId: s.wikidataId ?? null,
  wikidataUrl: s.wikidataId ? `https://www.wikidata.org/wiki/${s.wikidataId}` : null,
  zhTitle: s.zhTitle ?? null,
  enTitle: s.enTitle ?? null,
  wikiLanguage: s.wiki?.language ?? (s.zhTitle ? "zh" : "en"),
  wikiUrl: s.wiki?.url ?? null,
  wikiRevisionId: s.wiki?.revisionId ?? null,
  entityDescription: s.entityDescription ?? null,
  scientificName: s.scientificName ?? null,
  taxonRankId: s.taxonRankId ?? null,
  taxonRank: s.taxonRank ?? null,
  parentTaxonId: s.parentTaxonId ?? null,
  parentTaxon: s.parentTaxon ?? null,
  scopeNote: s.scopeNote ?? null,
}));
zip.file("03-wiki-mapping/wikidata-wikipedia-mapping.json", JSON.stringify(wikiMapping, null, 2));

// 4. 现有百科数据快照（不含本地二进制图片）
zip.file("04-wiki-snapshots/spices.json", await readFile(path.join(root, "src/food/data/wiki/spices.json"), "utf8"));
const wikiDir = path.join(root, "public/food/wiki");
const wikiFiles = (await readdir(wikiDir)).filter(f => f.endsWith(".json")).sort();
for (const file of wikiFiles) {
  zip.file(`04-wiki-snapshots/wiki/${file}`, await readFile(path.join(wikiDir, file), "utf8"));
}

// 5. 图片映射及缺失图片清单
const imageMapping = spices.map(s => ({
  id: s.id,
  name: s.name,
  nameEn: s.nameEn,
  category: s.category,
  primaryImage: s.image ?? null,
  images: s.images ?? [],
}));
zip.file("05-image-audit/image-mapping.json", JSON.stringify(imageMapping, null, 2));
zip.file("05-image-audit/missing-images-baseline.json", JSON.stringify(baselineAudit, null, 2));
zip.file("05-image-audit/image-audit-final.json", JSON.stringify(finalAudit, null, 2));
zip.file("05-image-audit/spice-image-manifest.json", JSON.stringify(imageManifest, null, 2));
zip.file("05-image-audit/image-sync-report.json", JSON.stringify(syncReport, null, 2));

// 6. TypeScript 类型定义
zip.file("06-types/foodTypes.ts", await readFile(path.join(root, "src/food/foodTypes.ts"), "utf8"));

// 7. 当前香料数据读取及详情页渲染代码
const codeFiles = [
  "src/food/data/spices/index.ts",
  "src/food/data/spices/culinary.json",
  "src/food/SpiceAtlasPage.tsx",
  "src/food/SpiceDetail.tsx",
  "src/food/components/WikiIntroduction.tsx",
  "src/food/WorldAttributionsPage.tsx",
  "src/food/components/FoodSearch.tsx",
  "netlify/functions/food-wiki.mts",
  "shared/food-wiki.mjs",
];
for (const rel of codeFiles) {
  zip.file(`07-code/${rel}`, await readFile(path.join(root, rel), "utf8"));
}

// 8. 新增原创烹饪知识字段的数据格式说明
const culinarySpecMd = `# 香料图鉴中文烹饪知识数据格式说明

## 1. 交回位置与文件格式

请在外部 AI 工具中整理完成中文烹饪知识后，按 **词条 ID 为键的 JSON 对象** 写入并交回至项目以下路径：

\`src/food/data/spices/culinary.json\`

项目构建与运行时会自动通过 [\`src/food/data/spices/index.ts\`](07-code/src/food/data/spices/index.ts) 将该文件中的字段合并到对应 \`SpiceEntry.culinary\` 中。

## 2. 核心原则

- **全字段可选、动态渲染**：未填写的字段、空字符串或空数组在页面中会自动隐藏，不展示空区块，也不生成虚假数据或评分。
- **按类别按需填写**：
  - **植物香料 / 辣椒**：建议重点填写 \`flavorTags\`、\`flavorSummary\`、\`flavorNotes\`、\`forms\`（整粒/粉末/碎片等差异）、\`usageGuide\`（炝锅/炒制/炖煮时机与用量）、\`ingredientPairings\`、\`spicePairings\`、\`suitableDishes\`、\`substitutes\`、\`storage\`。
  - **新鲜香草**：建议重点填写新鲜与干燥形态对比（\`forms\`）、出锅前或冷拌使用时机（\`cookingTiming\` / \`usageGuide\`）、保鲜与干燥保存法（\`storage\`）、注意事项（如不耐长时间高温久炖）。
  - **复合香料**：建议重点说明配比风味定位、适用菜系、干腌/调汁/撒料时机、替代调配思路（\`substitutes\`）。
  - **酱料 / 发酵调味品 / 其他调味料**：可省略不适用的形态对比，重点填写风味特征（咸鲜/酸度/发酵风味/辣度）、菜肴用途、开封前后的保存方法（\`storage\`）及钠含量/高温焦糊等注意事项（\`precautions\`）。

## 3. 字段详细定义（对应 \`SpiceCulinaryKnowledge\`）

| 字段名 | 类型 | 中文含义 | 说明 |
| :--- | :--- | :--- | :--- |
| \`flavorTags\` | \`string[]\` | 风味标签 | 2–5 个简短风味词，如 \`["温热", "木质辛香", "微苦回甘"]\` |
| \`flavorSummary\` | \`string\` | 一句话风味概览 | 展示在列表卡片及详情页顶部简介（建议 20–50 字） |
| \`flavorNotes\` | \`string\` | 风味特征详述 | 整体风味轮廓、在菜肴中的作用（去腥/增香/定底味等） |
| \`aroma\` | \`string\` | 香气表现 | 前调/中调/加热后挥发特征（如焦香、柑橘香、樟脑凉感） |
| \`taste\` | \`string\` | 滋味层次 | 入口味觉特征（如微苦、甘甜、鲜咸、酸涩、麻感） |
| \`heatLevel\` | \`string\` | 辣度 / 刺激感 | 辣椒或辛烈香料的温和/中辣/烈辣/麻感说明 |
| \`forms\` | \`SpiceFormGuide[]\` | 常见商品形态 | 每项含 \`form\`（枚举见下）、\`label\`、\`description\`、\`buyingTips\`、\`usageNote\` |
| \`suitableDishes\` | \`SpiceDishUsage[]\` | 适用菜肴 | 每项含 \`name\`（菜名或菜类）、\`cuisine\`（可选菜系）、\`note\`（可选用法说明） |
| \`ingredientPairings\` | \`SpiceIngredientPairing[]\` | 适合搭配的食材 | 按食材分组，每组含 \`group\`（如“牛羊肉类”“根茎蔬菜”）、\`items\`（\`string[]\`）、\`note\` |
| \`spicePairings\` | \`SpicePairingRef[]\` | 常见香料搭配 | 每项含 \`name\`、\`spiceId\`（可选，填词条 ID 可在页面直接跳转）、\`note\` |
| \`cookingTiming\` | \`string \\| string[]\` | 烹饪使用时机 | 简洁文字或要点列表，如爆香、腌制、炖煮中途、出锅前撒入 |
| \`recommendedDosage\` | \`string\` | 建议用量 | 按常规家庭 2–4 人份菜肴给出的实用参考范围 |
| \`usageGuide\` | \`SpiceUsageRow[]\` | 使用方法对照表 | 每行含 \`stage\`（使用时机）、\`form\`（推荐形态）、\`dosage\`（建议用量）、\`method\`（操作要点） |
| \`substitutes\` | \`SpiceSubstitute[]\` | 替代方案 | 每项含 \`name\`、\`spiceId\`（可选，填词条 ID 可跳转）、\`ratio\`（建议比例）、\`note\` |
| \`precautions\` | \`string[]\` | 使用注意事项 | 如易焦糊、过量发苦、光敏/过敏、孕妇或特殊人群慎用等实用提示 |
| \`storage\` | \`SpiceStorageGuide\` | 保存方法 | 含 \`method\`（保存环境与容器）、\`shelfLife\`（赏味期）、\`tips\`（防潮/避光/冷藏建议） |
| \`relatedRecipeIds\` | \`string[]\` | 相关私房菜谱 ID | 关联本站私房菜谱的 \`id\`，页面会自动与菜谱中声明的 \`spiceIds\` 合并去重 |

### \`forms[].form\` 枚举值（与本地图片 \`form\` 自动联动匹配配图）
- \`"whole"\`：整粒 / 原形
- \`"ground"\`：研磨粉末
- \`"fresh"\`：新鲜状态
- \`"dried"\`：干燥状态
- \`"paste"\`：酱体 / 膏状
- \`"liquid"\`：液态调味
- \`"flake"\`：碎末 / 粗片
- \`"blend"\`：复合调配
- \`"other"\`：其他形态

## 4. 打包文件清单

- \`01-spice-index/\`：全部 100 条香料与调味料完整索引（JSON / CSV）
- \`02-spice-catalog/\`：全量 \`id\`、中文名、英文名、类别对照表（JSON / CSV）
- \`03-wiki-mapping/\`：Wikidata QID、中英文 Wikipedia 标题及分类阶元映射
- \`04-wiki-snapshots/\`：全部 100 条 Wikipedia 百科快照 JSON
- \`05-image-audit/\`：图片映射表、改造前缺失原因基线诊断、补图后最终审计、同步日志与 manifest
- \`06-types/\`：\`foodTypes.ts\` 完整 TypeScript 类型定义
- \`07-code/\`：数据读取、图鉴列表、详情手册、百科折叠、授权页面及代理函数源码
- \`08-culinary-schema/\`：本格式说明、\`culinary.schema.json\` 及 \`culinary.example.json\`
`;

const culinarySchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "SpiceCulinaryKnowledgeMap",
  description: "以香料词条 ID 为键的中文厨房烹饪知识字典，保存于 src/food/data/spices/culinary.json",
  type: "object",
  additionalProperties: {
    type: "object",
    additionalProperties: false,
    properties: {
      flavorTags: { type: "array", items: { type: "string" } },
      flavorSummary: { type: "string" },
      flavorNotes: { type: "string" },
      aroma: { type: "string" },
      taste: { type: "string" },
      heatLevel: { type: "string" },
      forms: {
        type: "array",
        items: {
          type: "object",
          required: ["form", "label"],
          additionalProperties: false,
          properties: {
            form: { enum: ["whole", "ground", "fresh", "dried", "paste", "liquid", "flake", "blend", "other"] },
            label: { type: "string" },
            description: { type: "string" },
            buyingTips: { type: "string" },
            usageNote: { type: "string" },
          },
        },
      },
      suitableDishes: {
        type: "array",
        items: {
          type: "object",
          required: ["name"],
          additionalProperties: false,
          properties: {
            name: { type: "string" },
            cuisine: { type: "string" },
            note: { type: "string" },
          },
        },
      },
      ingredientPairings: {
        type: "array",
        items: {
          type: "object",
          required: ["group", "items"],
          additionalProperties: false,
          properties: {
            group: { type: "string" },
            items: { type: "array", items: { type: "string" } },
            note: { type: "string" },
          },
        },
      },
      spicePairings: {
        type: "array",
        items: {
          type: "object",
          required: ["name"],
          additionalProperties: false,
          properties: {
            name: { type: "string" },
            spiceId: { type: "string" },
            note: { type: "string" },
          },
        },
      },
      cookingTiming: {
        oneOf: [
          { type: "string" },
          { type: "array", items: { type: "string" } },
        ],
      },
      recommendedDosage: { type: "string" },
      usageGuide: {
        type: "array",
        items: {
          type: "object",
          required: ["stage", "method"],
          additionalProperties: false,
          properties: {
            stage: { type: "string" },
            form: { type: "string" },
            dosage: { type: "string" },
            method: { type: "string" },
          },
        },
      },
      substitutes: {
        type: "array",
        items: {
          type: "object",
          required: ["name"],
          additionalProperties: false,
          properties: {
            name: { type: "string" },
            spiceId: { type: "string" },
            ratio: { type: "string" },
            note: { type: "string" },
          },
        },
      },
      precautions: { type: "array", items: { type: "string" } },
      storage: {
        type: "object",
        required: ["method"],
        additionalProperties: false,
        properties: {
          method: { type: "string" },
          shelfLife: { type: "string" },
          tips: { type: "string" },
        },
      },
      relatedRecipeIds: { type: "array", items: { type: "string" } },
    },
  },
};

const culinaryExample = {
  _comment: "本文件仅为结构示例，展示不同类别词条可按实际特点选填字段；交回项目时请提供真实编写的词条数据至 src/food/data/spices/culinary.json。",
  cumin: {
    flavorTags: ["温热辛香", "泥土感", "烘烤坚果香"],
    flavorSummary: "温热浓烈的木质与坚果香气，擅于压制牛羊肉腥膻并提升烧烤与炖菜底味。",
    flavorNotes: "含高比例枯茗醛，干烘或热油激发后香气成倍放大，是烤肉、咖喱与拉丁美洲炖豆的核心底味香料。",
    aroma: "干炒后呈温暖的坚果与轻微焦香",
    taste: "微苦回甘，带淡淡温热辛感",
    forms: [
      {
        form: "whole",
        label: "整粒孜然",
        description: "香气保留最完整，适合热油炝锅或干锅慢焙。",
        buyingTips: "挑选颗粒饱满、色泽棕绿、搓揉有明显辛香的整籽。",
        usageNote: "先小火干焙 30 秒再捣碎，风味最佳。",
      },
      {
        form: "ground",
        label: "孜然粉",
        description: "入味极快，适合腌肉、撒料及快炒。",
        buyingTips: "少量购买，颜色发灰或香气寡淡说明挥发油已流失。",
        usageNote: "出锅前撒入或拌入腌料，避免高温久炸发苦。",
      },
    ],
    suitableDishes: [
      { name: "烤羊肉串 / 孜然炒肉", cuisine: "西北 / 中式烧烤", note: "出锅前撒粉并搭配辣椒面与白芝麻" },
      { name: "鹰嘴豆炖菜 / Chana Masala", cuisine: "印度 / 中东", note: "热油爆香整粒孜然作为底油" },
    ],
    ingredientPairings: [
      { group: "肉类", items: ["羊肉", "牛肉", "鸡腿肉"], note: "能有效中和脂肪与膻味" },
      { group: "蔬菜与豆类", items: ["胡萝卜", "土豆", "茄子", "鹰嘴豆"] },
    ],
    spicePairings: [
      { name: "芫荽籽", spiceId: "coriander", note: "柑橘清香能平衡孜然的厚重感" },
      { name: "黑胡椒", spiceId: "black-pepper" },
    ],
    usageGuide: [
      { stage: "热油炝锅", form: "整粒", dosage: "每 500 g 食材约 1/2–1 茶匙", method: "温油下锅爆出气泡香气即下主料，勿炸黑" },
      { stage: "出锅撒料", form: "粉末", dosage: "每盘约 1/2 茶匙", method: "离火或临出锅前撒入拌匀，保留挥发香气" },
    ],
    substitutes: [
      { name: "葛缕子", spiceId: "caraway", ratio: "1 : 1", note: "风味更清凉带茴香感，适合替代部分炖菜用量" },
      { name: "葛拉姆马萨拉", spiceId: "garam-masala", ratio: "1 : 1", note: "仅在南亚风味炖菜中可应急替代" },
    ],
    precautions: ["孜然粉极易在高温油中焦糊发苦，忌冷油大火久炸。"],
    storage: {
      method: "密封深色玻璃罐，置于阴凉避光干燥处",
      shelfLife: "整粒约 12–18 个月；粉末约 4–6 个月",
      tips: "远离灶台蒸汽与阳光直射。",
    },
    relatedRecipeIds: ["pollo-a-la-brasa"],
  },
  "soy-sauce": {
    flavorTags: ["鲜味（Umami）", "醇厚酱香", "咸鲜"],
    flavorSummary: "经发酵酿造的液态复合鲜味来源，兼顾咸度、鲜味与焦糖色泽。",
    taste: "咸鲜饱满，带发酵氨基酸甜味",
    suitableDishes: [
      { name: "白灼 / 凉拌菜蘸汁", note: "生抽或头抽直接点蘸" },
      { name: "红烧肉 / 卤味", note: "生抽提鲜、老抽上色" },
    ],
    ingredientPairings: [
      { group: "基础食材", items: ["猪肉", "鱼鲜", "豆腐", "菌菇", "叶菜"] },
    ],
    spicePairings: [
      { name: "姜", spiceId: "ginger", note: "去腥提鲜经典组合" },
      { name: "八角", spiceId: "star-anise", note: "卤煮红烧常用搭配" },
    ],
    cookingTiming: ["腌制入底味", "沿锅边淋入炝出酱香", "凉拌或出锅前点鲜"],
    precautions: ["含盐量高，使用后需相应减少食盐用量。"],
    storage: {
      method: "开封后拧紧瓶盖冷藏或避光阴凉保存",
      shelfLife: "开封后建议 3–6 个月内风味最佳",
    },
  },
};

zip.file("08-culinary-schema/CULINARY-DATA-SPEC.md", culinarySpecMd);
zip.file("08-culinary-schema/culinary.schema.json", JSON.stringify(culinarySchema, null, 2));
zip.file("08-culinary-schema/culinary.example.json", JSON.stringify(culinaryExample, null, 2));

const buffer = await zip.generateAsync({
  type: "nodebuffer",
  compression: "DEFLATE",
  compressionOptions: { level: 6 },
});
await writeFile(outZip, buffer);
console.log(`Exported handoff archive: ${outZip} (${(buffer.length / 1024).toFixed(1)} KB, ${Object.keys(zip.files).length} entries)`);
