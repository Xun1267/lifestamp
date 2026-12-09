# 时间书架（Reading Time Shelf）

个人收藏网站（线上域名：`https://lifestamp.top`），托管于 Netlify，基于 Vite + React 19 + TypeScript 构建，包含三个独立模块：

1. **书籍**（`#/`）：按读完时间整理的个人阅读书架，支持 EPUB / PDF / 封面本地解析、Open Library 书目检索、多版本与重读记录、年度回顾及 JSON 备份迁移。
2. **影视**（`#/screenings`）：按观看时间整理的观影与剧集手记，支持 TMDB 检索（经 Netlify Function 代理）与本地海报上传。
3. **美食 · A Larder of Sorts**（`#/food`）：公开的个人料理与风味志板块，包含「首页」「私房菜谱」「世界风味（基于 Copper 与 Forkue 开放美食数据集）」「香料图鉴」与「烹饪科学」。

## 数据存储与权限隔离

- **书籍与影视**：
  - 默认访客模式将数据保存于浏览器 `localStorage`（`reading-time-shelf-v2`），可通过「备份与迁移」导出或恢复 JSON 备份（上限 40 MB，恢复书籍或影视时均不影响美食模块）。
  - 站主可通过「更多 → 登录」连接 Supabase 私有云同步（`supabase/private-sync.sql`），与访客本地数据隔离。
- **美食（A Larder of Sorts）**：
  - 全部正式菜谱、香料词条、科学文章与世界美食索引均随站点作为公开静态资源发布，访客无需登录即可浏览全部内容。
  - 美食收藏记录独立保存在浏览器 `localStorage`（`lifestamp-food-preferences-v1`），不参与 Supabase 云同步，也不受书籍/影视备份覆盖。
  - 内容维护方式见 [美食模块内容维护说明](docs/food-content-guide.md)。

## 本地运行

```bash
npm install
npm run dev
```

生产构建与类型检查：

```bash
npm run build
```

更新世界风味开放数据集快照（Copper + Forkue）：

```bash
node scripts/build-world-food.mjs --fetch
```

## 浏览器回归测试

启动开发服务器后，在第二个终端运行下列命令。测试使用 Playwright 和 Chromium。可通过 `PLAYWRIGHT_MODULE` 指定已安装的 Playwright 模块路径，通过 `CHROME_PATH` 指定本机 Chrome。

```bash
node tests/backup-layout.mjs
node tests/food-module.mjs
```

美食测试在独立浏览器会话中临时提供测试内容。

## Netlify 配置与环境变量

部署使用 [netlify.toml](netlify.toml) 与 `netlify/functions/` 下的无服务器函数：

- `TMDB_READ_TOKEN`：影视搜索函数 `catalog-search` 使用的 TMDB 只读令牌。
- `THEMEALDB_API_KEY`（可选）：美食代理函数 `food-catalog` 使用的 TheMealDB 生产密钥；未配置时世界风味栏目由 Copper 与 Forkue 开放数据独立运行。
