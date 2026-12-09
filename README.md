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

## 日常维护、数据更新、版本回退与自动部署

本项目已接入 **GitHub 私有仓库（[`Xun1267/lifestamp`](https://github.com/Xun1267/lifestamp)）+ Netlify 持续部署（站点 `xun-reading-time-shelf`，域名 `https://lifestamp.top`）**。常规 `npm run build` 仅执行 TypeScript 检查与 Vite 打包，不请求外部 API，也不重编静态图片或改写时间戳，确保内容未变的静态资源在多次构建间保持相同的 SHA-256 摘要。

1. **代码与菜谱修改（自动部署）**
   - 本仓库已将提交邮箱配置为与 Netlify 团队账号一致的 `unx44419@gmail.com`（确保私有仓库自动构建权限校验通过）。
   - 在本地修改代码或菜谱 Markdown 后，先运行 `npm run build` 与 `node tests/food-unit.mjs` 验证。
   - 提交并推送到 `main` 分支，GitHub Webhook 会自动触发 Netlify 云端构建与发布，无需再使用本地全量 CLI 上传：
     ```bash
     git add <修改文件>
     git commit -m "说明本次修改"
     git push origin main
     ```
2. **外部数据与图鉴更新（按需显式执行）**
   - 更新世界风味开放数据集快照（仅在需要同步上游数据时运行）：
     ```bash
     node scripts/build-world-food.mjs --fetch
     ```
     若仅基于本地快照重新整理索引，可运行 `node scripts/build-world-food.mjs`（数据无实质变动时会保留原 `generatedAt`，不会产生无效文件变更）。
   - 更新香料百科快照：
     ```bash
     node scripts/update-spice-wiki.mjs
     ```
   - 确认改动后按上述 Git 提交流程推送至 `main` 即可触发线上增量部署。
3. **版本回退（向前修复原则）**
   - 若已发布的线上版本存在问题，不要在控制台手动回滚历史部署（会被下一次 `main` 推送覆盖）。请在本地用 `git revert` 生成回退提交并推送，由 Netlify 自动重新构建上线：
     ```bash
     git log --oneline -n 10
     git revert <需要回退的提交哈希>
     git push origin main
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
