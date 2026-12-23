# 营销看板（operation-dashboard）

一个 DSH 插件：在左侧栏打开「营销看板」，集中查看**公众号**与**知乎**的数据，包括账号指标、每篇文章数据、环比/同比、顶部建议，并可按表格「作者」列查看每位团队成员的营销数据。首次使用会在看板内引导完成飞书 CLI 配置与授权，授权成功后自动同步。

仓库自带 `sources.json`（含两个飞书工作簿的链接和表格标识），插件安装后默认使用它，同事授权飞书后即可自动同步。该文件请只在内部仓库共享。

## 数据来源

| 平台 | 飞书工作簿中的表 |
|---|---|
| 公众号 | `公众号`、`公众号-账号概览`、`公众号-分析洞察` |
| 知乎 | `知乎`、`知乎-账号概览`、`知乎-分析洞察` |

Host 端通过本机 `lark-cli`（飞书 CLI，需已登录授权）读取表格：先用 `sheets +workbook-info` 校验工作簿并按表名取 sheet id，再用 `sheets +csv-get` 拉取六张表的 CSV。CLI 路径按以下顺序探测：环境变量 `MARKETING_LARK_CLI` → `~/.workbuddy/binaries/node/cli-connector-packages/lib/node_modules/@larksuite/cli/bin/lark-cli` → `~/.npm-global/bin` → `~/.local/bin` → `/opt/homebrew/bin` → `/usr/local/bin` → PATH。

## 配置数据源

1. 默认使用仓库自带的 `sources.json`，无需额外配置。
2. 如需更换工作簿，可直接修改仓库 `sources.json`；也可以把同结构文件放到 `$DSH_HOME/marketing-dashboard/sources.json`（默认 `~/.dsh/marketing-dashboard/sources.json`），它会覆盖内置配置。
3. 环境变量 `MARKETING_SOURCES_JSON` 优先级最高，可传整段 JSON。
4. `sources.example.json` 是空白模板，使用 `REPLACE_*` 占位符；同步前必须把平台信息补全。未配置完整时，面板会提示数据源配置不完整。
5. 修改配置后重载 DSH 插件。

## 首次使用（飞书授权引导）

1. 安装飞书 CLI：在终端执行 `npx @larksuite/cli@latest install`（或 `npm install -g @larksuite/cli`），然后回到看板点「重新检测」。
2. 点「配置飞书」：插件会启动 `lark-cli config init --new`，在卡片里给出飞书配置链接，在飞书页面完成应用配置。
3. 配置完成后插件自动进入授权：给出授权链接和授权码，在飞书页面完成授权。
4. 授权成功后插件自动触发一次同步，完成后直接显示看板；之后按正常周期自动同步。

同事的飞书账号需要有已配置工作簿的阅读权限，否则授权成功但同步会失败，需要先在飞书里把文档分享给该账号。

授权相关接口（仅本机回环访问）：
- `GET /marketing-dashboard-api/onboarding?force=1` — 检测飞书 CLI/配置/授权状态
- `POST /marketing-dashboard-api/onboarding/start` — 启动配置或授权流程

## 检查更新

标题旁显示当前插件版本号和「检查更新」按钮。插件打开时会检查 GitHub 仓库 `shuzitansuo/operation-dashboard` 的 `main` 分支；远端 `package.json` 版本更高时，按钮上出现红点。点击「检查更新」会下载并覆盖插件文件（不覆盖本机 `$DSH_HOME/marketing-dashboard/data.json` 和本地数据源覆盖配置），随后自动触发 DSH 热重载并刷新页面。

发版流程：修改 `package.json` 的 `version`，提交并推送到 `main`，其他人的看板下次检查更新时会出现红点。检查更新接口（仅本机回环访问）：
- `GET /marketing-dashboard-api/update/check` — 检查远端版本
- `POST /marketing-dashboard-api/update/install` — 检查并自动安装新版

## 同步与存储

- 默认每 **6 小时**自动同步一次（环境变量 `MARKETING_SYNC_MINUTES` 可改，最小 5 分钟）。启动后约 0.8 秒会做一次检查；页面打开时如数据未同步也会在后台触发。
- 同步失败（如飞书接口连接被重置）后约 **2 分钟**会自动重试，直到成功；也可以在面板点「立即同步」。
- 未完成飞书配置/授权时不会发起同步，避免首次打开就出现无意义的报错；授权流程完成后自动切换为同步中并刷新看板。
- 面板右上角「立即同步」按钮触发一次完整同步（`POST /marketing-dashboard-api/sync`）。
- 数据保存在 `$DSH_HOME/marketing-dashboard/data.json`（默认 `~/.dsh/marketing-dashboard/data.json`），包含最新完整快照和去重后的历史快照（仅在数据变化时追加，保留 800 天，最多 2000 条）。
- 接口（仅本机回环访问）：
  - `GET /marketing-dashboard-api/data` — 看板数据
  - `POST /marketing-dashboard-api/sync` — 立即同步并返回新数据

## 看板内容

1. **建议**：公众号、知乎各一句可执行建议，加一条综合建议，直接给出下一步可做的动作。
2. **公众号**：6 项账号 KPI（含环比/同比）、文章阅读趋势柱状图（未稳定数据标注虚线）、流量来源占比、文章明细表（含作者列与较上篇环比）、飞书洞察建议。
3. **知乎**：6 项账号 KPI（含环比/同比）、阅读节奏（7 天日均 vs 30 天日均 + 提速/放缓）、内容类型对比、近期互动（7 天 vs 30 天）、文章明细（按类型筛选）、飞书洞察建议。
4. **成员**：按两份明细表的「作者」列统计每位成员的发文数、文章阅读合计、阅读占比、篇均阅读、互动/互动率、较上次变化、最高阅读文章与分析建议；含成员阅读贡献图和可筛选的成员文章明细表。成员指标只汇总文章明细中的阅读与互动，账号整体数据无法分摊到个人；未填写作者的文章归入「未标注作者」。
5. **说明**：
   - **环比** = 与上一次数据变化快照相比；首次同步只有基线，下一轮起出现环比。
   - **同比** = 与约 365 天前（±60 天窗口）的快照相比；需要积累约 12 个月快照，之前显示 `—`。
   - 表格内标注「数据未稳定」的最新篇，在图表/明细中保持中性提示，避免误导。
   - 洞察建议直接展示飞书表格「分析洞察」里的内容（来源：表格自身分析）。

## 表格结构假设

解析对列名/缺失数据做了容错，但表格如有大改需同步调整 `index.js` 中的表头映射：

- 公众号明细表：`期数、类型、发布日期、发布时间、标题、作者、阅读、点赞、分享、在看、留言、点赞率、分享率、在看率、留言率、原创、观察`
- 公众号-账号概览：`账号整体指标` 区块（标签/数值）与 `流量来源` 区块
- 知乎-账号概览：`账号概览`（指标/数值/说明）、`时间维度`（最近7天/最近30天/累计）、`内容类型对比`（回答/文章/合计）
- 知乎明细表：`发布日期、类型、作者、标题、阅读、赞同、收藏`
- 分析洞察：首列 `1. 标题`，第二列为建议正文

## 开发与测试

- `node --check index.js && node --check client.js`
- Host 解析函数已导出，可用真实 CSV 做离线测试。例如：

```js
import { parseCsvRecords, parsePlatform } from './index.js'
```

- 检查数据源配置解析：

```bash
MARKETING_SOURCES_JSON="$(cat sources.example.json)" node -e "import('./index.js').then(m => console.log(m.readSourcesConfig()))"
```

## 限制

- 需要本机 `lark-cli` 已登录并可读取已配置的两份飞书工作簿。
- 首次使用 `config init --new` 需要在飞书页面创建/配置一个应用，需要当前飞书账号有相应权限；如果公司限制创建应用，需管理员提供应用配置。
- 同事的飞书账号需要有已配置工作簿的阅读权限，否则授权成功但同步会失败并提示错误。
- 同比依赖本地历史快照累积，无法从表格直接得到。
- 每篇文章的环比来自上次快照；表格只保存最新值，历史值由本插件逐次快照留存。
- 成员维度只统计文章明细中的阅读与互动，不包含账号级指标；未标注作者的文章不会被忽略，会单独列为「未标注作者」。
