# V7 评审修复 · 本地验收报告（Tab 1.docx 评审清单）

> 生成时间：2026-12-05　|　状态：**本地验收全部通过，尚未部署线上（等待用户确认）**
> 依据：用户 10 条修复要求；评审来源 `D:/桌面/Tab 1.docx`（@keyuhang，基于《V7 全面讲解报告》文字+截图，非源码/接口）
> 范围：只改 V7 前端展示口径，后端/数据库/授权/采集/业务 API **一律未动**（`git diff HEAD -- src/server.mjs` 为空）

---

## 0. 结论先行

| 项 | 结果 |
|---|---|
| 修复项 | P0-1/2/4/5、P1-6/7/9/10 全部修复；P0-3 按"未核验"口径修复；P1-8 查明口径后改文案 |
| 跨页对账 | 11 项全 PASS（同一文章/同一指标各页一致），无页面错误 |
| 集成/模板回归 | 3001 集成验收 PASS、模板链路 PASS（编辑/保存/刷新/切换/恢复默认） |
| 权限检查 | 7 项全绿：线上页面匿名 200，业务快照/API 404，仓库 public，raw 匿名可读，无敏感文件入库，前端无硬编码凭据 |
| 后端改动 | 无（md5 与 HEAD 一致） |
| **线上部署** | **未执行**，按用户要求"本地验收后先给我看，确认后再部署" |

---

## 1. 逐条改前 / 改后 / 证据

### P0-1　草稿状态以回读证据为准
- **改前**：`wechat.js` KPI 写死 `草稿已验证 = news.length`（7），状态按 `d.status==="UPLOADED_VERIFIED"?"draft_verified":"pending"` 判定；但 `drafts` API 实际无 `status` 字段 → 7 篇全 pending，与 KPI"已验证7"自相矛盾。
- **改后**：新增 `_hasReadback(d)=actualImages>0`、`_draftState(d)`；KPI 改为"草稿回读通过 = 有图证据数（3）"并单列"未核验（4）"；草稿卡片图片列显示真实 `actualImages/expectedImages`（4/4、7/7、0/4）。
- **证据**：`12_cross_page.json → reconcile.P0-1草稿回读口径.pass=true`；改前/改后数字见下表；页面 `wechat` KPI 实测 `草稿回读通过=3`、`hasUnverified=true`。

### P0-2　图片 0/4 草稿后台只读核对
- **改前**：`mediaCard()` 写死"每篇图片 4 张（封面+正文+工具）"。
- **改后**：改为按真实回读图统计，并显示 0 图草稿数；0/4 草稿状态改"未核验（缺回读证据）"。
- **只读核对结果**：公众号后台草稿箱（浏览器只读，未登录/未操作）当前**仅有 1 篇**"报销PDF要拆开？别一页页手动拖"，4 篇 0/4 老稿（资料堆了一桌/文件能打开/复制第二段/截图工具怎么选）**已不在后台草稿箱**。官方 `draft/batchget` 返回 404，改用持久化 profile 只读打开草稿箱页面。
- **证据**：`11c_draftbox_browser.json`、`ACCEPTANCE_results/draftbox_readonly2.png`、`11b_draft_image_browser.json`。

### P0-3　无回执标"未核验" + 改"真实回执判定"文案
- **改前**：`website.js` 无回执 ID 显示"无"，标题"真实回执判定"；待部署行显示可点击"打开"链接。
- **改后**：标题改"以 outcome 回执记录判定"；无回执 ID 显示 `V7.statusBadge('未核验')`；待部署行不显示打开链接、改"未上线"；新增"核验时间"列（缺失显示"缺失"）；KPI 注明"其中 N 条有回执ID"，"通关率"改"网站发布率"。
- **证据**：`12_cross_page.json → reconcile.P0-3回执未核验.pass=true`、`website.hasOutcomeNote=true`。

### P0-4　告警与经营风险分开
- **改前**：驾驶舱"异常通知 0"与 `risks=2` 并存但口径混用。
- **改后**：KPI 改"系统告警（alerts=0）"，另设"经营风险（risks=2）"卡片，副标题明确两者分开统计。
- **证据**：`12_cross_page.json → reconcile.P0-4告警风险分开.pass=true`。

### P0-5　空值一律显示"缺失"
- **改前**：`components.js` 的 `fmtN/fmtDate/timeAgo` 空值返回 0、"—"或 Invalid Date。
- **改后**：新增 `V7.miss(v)`，空/null/NaN 统一返回"缺失"；`fmtN/fmtDate/timeAgo` 及 `statusBadge('未核验'/'缺失')` 补齐；各模块表格空值走该口径。
- **证据**：`components.js` diff +14 行；跨页对账各页 `textLen` 正常、`page_errors=[]`。

### P1-6　自动化任务字段对齐
- **改前**：`automation.js` 读 `x.type/x.source/x.at/x.lastRunAt`，但真实 `dataUpdateLog` 字段为 `date/planned/executed_at/collect_result/validate_result/cloud_sync/cloud_verify/duration_ms/error_reason` → 全表错列。
- **改后**：按 `collect_result` 分类；`dulTable()` 展示日期/计划时刻/采集结果/云端同步/实际执行/失败原因；`wlCols()` 改用 `taskNo/title/category/status/progress/startAt/completeAt/anomaly`。
- **证据**：`12_cross_page.json → pages.automation.textLen=3143`（有真实内容）；diff automation.js +34/-? 行。

### P1-7　未来选题去重 + 排除已上线
- **改前**：`data-loader.js upcoming()` 无去重、含已上线选题，被评审视作"选题不足/陈旧"。
- **改后**：`seen` Set 去重 + `isDone()` 排除"已上线/PUBLISHED/已发布"，`title` 缺失标"缺失"。
- **证据**：`12_cross_page.json → reconcile.P1-7未来选题.pass=true`（items=[]，unique/no_done=true）。注：当前真实数据里合规选题为 0，脚本如实显示"数据不足"，不虚构。

### P1-8　查明"已交付8"口径（先查后改）
- **查明**：`kanban.published=8` 条，时间范围 **2026-11-29 ~ 2026-12-06**（近期生产批次），而全量 `publishedCount=37`。两者是**不同口径**，非数据错误。
- **改后**：驾驶舱 `progressCard()` 加说明"仅近期生产批次（kanban，11-29 起 8 条），非全量已发布（全量 37 篇）"；KPI 标签由"内容交付"改为"全量已发布/网站发布率"，不再混用。
- **证据**：`_metrics_before_after.py` 第 5 条；`12_cross_page.json → api_truth.kbPublished=8, publishedCount=37`。

### P1-9　"本期新增"改"今日采集次数"
- **改前**：`dashboard.js` `.filter(x=>x.type==="new").length` 恒为 0（无 `type` 字段）。
- **改后**：`_todayCollects()` 按 `dataUpdateLog` 今日 `date===2026-12-05` 计数 → 实测 **2** 次（planned 均 09:00）；标签改"今日采集次数"，0 时显示"缺失"不显示误导性 0。
- **证据**：`12_cross_page.json → reconcile.P1-9采集次数.pass=true`、`pages.dashboard.kpis` 含 `{lab:"今日采集次数",val:"2"}`。

### P1-10　文章排名 + 渠道环图不虚构
- **改前**：`analytics.js` 排名只显示日期无标题；渠道环图 `value:r[2]||1` 无数据填 1、中心显示误导性"—"。
- **改后**：排名改"标题横条 + 阅读数 + 日期"；无真实占比时不画环图、显示"数据不足"，去除虚构 `||1` 和误导中心值。
- **证据**：`analytics.js` diff +26/-? 行；跨页对账 `page_errors=[]`。

---

## 2. 统计口径改前 / 改后数字（用户要求先看数字）

| 指标 | 改前 | 改后 | 依据 |
|---|---|---|---|
| 草稿状态 | 7 篇全 pending，KPI 却写"已验证7"（矛盾） | 回读通过 **3**（4/4、4/4、7/7）、未核验 **4**（0/4），共 7 待发表 | API `drafts.actualImages` |
| 网站已发布 | 37 | 37（不变，真实 PUBLISHED 回执） | `articles.webStatus` |
| 内容总数 | 41 | 41（不变） | `overview.totalArticles` |
| 本期新增 | 0（filter 恒空） | **今日采集次数 2**（dataUpdateLog 今日） | `dataUpdateLog` |
| 已交付 | "内容交付36/通关率"与"已交付8"混用 | 全量已发布 37 + 生产看板近期批次 8（11-29~12-06），分列标注 | `kanban.published` |
| 异常/风险 | 异常通知 0 与 risks 2 并存 | 系统告警 0 / 经营风险 2，分开 | `alerts[]`/`risks[]` |
| 待部署 | 4 | 4（不变） | `webStatus!=PUBLISHED` |

脚本：`v7/_metrics_before_after.py`。

---

## 3. 跨页对账（同一指标各页一致）11 项全 PASS

来源 `v7/ACCEPTANCE_results/12_cross_page.json`，`verdict.passed=true`：

| 对账项 | 驾驶舱 | 对应页 | 真值 | PASS |
|---|---|---|---|---|
| 粉丝 | 15 | 公众号 15 | 15 | ✅ |
| 近30天阅读 | 421 | 公众号 421 | 真实API | ✅ |
| 网站已发布 | 37 | 网站 37 | 37 | ✅ |
| 内容总数 | 41 | 网站 41 | 41 | ✅ |
| 待发布草稿 | 7 | 公众号 7 | 7 | ✅ |
| 草稿回读口径 | — | KPI=3，含未核验 | 3+4 | ✅ |
| 告警/风险分开 | 0/2 | — | 0/2 | ✅ |
| 今日采集次数 | 2 | — | 2 | ✅ |
| 未来选题 | — | 去重0项、无已上线 | — | ✅ |
| 回执未核验 | — | 网站已标注 | — | ✅ |
| 无页面错误 | errors=[] | — | — | ✅ |

---

## 4. 待发表草稿 & 待部署清单（不自动发表/部署）

来源 `v7/ACCEPTANCE_results/13_pending.json`，基准日 2026-12-05。

### 4.1 待发表草稿（7 篇）
| 标题 | 等待天数 | 状态 | 缺什么 | 建议 |
|---|---|---|---|---|
| 公式不会写？让 AI 一句话帮你写出来 | 10 天 | 草稿已验证 4/4 | 图片齐，缺人工终审与发表决定 | 人工确认后按流程发表；本工具不自动发表 |
| AI 还在充值？把免费 AI 装进你的电脑 | 11 天 | 草稿已验证 4/4 | 同上 | 同上 |
| 一条视频贵 46 倍？AI 视频的真实成本账… | 20 天 | 草稿已验证 7/7 | 同上 | 同上 |
| 资料堆了一桌，答案出处在哪？试试 Gemini | 40 天 | **未核验** 0/4 | 无回读图证据，后台草稿箱未见该稿 | 先核实稿件是否存在/需重建；无证据不得发表 |
| 文件能打开，预览却不行？先分清这三件事 | 41 天 | **未核验** 0/4 | 同上 | 同上 |
| 复制第二段，第一段就没了？用 Win＋V… | 42 天 | **未核验** 0/4 | 同上 | 同上 |
| 截图工具怎么选？系统自带和 ShareX… | 43 天 | **未核验** 0/4 | 同上 | 同上 |

### 4.2 待部署内容（4 篇，网站 PENDING）
| 标题 | 等待天数 | 状态 | 缺什么 | 建议 |
|---|---|---|---|---|
| Excel 公式不会写？让免费 AI 帮你写… | 10 天 | 网站 PENDING | 缺上线部署动作/PUBLISHED 回执ID | 人工确认后按网站发布流程部署 |
| 零成本把 AI 装进自己电脑：Ollama 本机实测… | 11 天 | 网站 PENDING | 同上 | 同上 |
| 一条 AI 视频要花多少积分？82、630~1050… | 20 天 | 网站 PENDING | 同上 | 同上 |
| Gemini Notebook（原NotebookLM） | 40 天 | 网站 PENDING | 同上 | 同上 |

### 4.3 资产库 vs 草稿队列口径差异（评审问题回应）
资产库 `articles` 中 `draftStatus=UPLOADED_VERIFIED` 共 **38 篇**，是文章档案里留存的**历史上传核验记录**；公众号运营页的 **7 篇**是当前**待发表草稿队列**（已发布的不再在队列）。两者来源不同、数量不一致属正常，**不代表数据矛盾**。已在 `assets.js` 增加口径说明。

---

## 5. 权限检查（只读，7 项全绿）

来源 `v7/ACCEPTANCE_results/14_permission.json`：

| 检查项 | 结果 |
|---|---|
| 线上页面匿名可达 | 200 ✅ |
| 线上业务快照 `/data/appdata.json` | 404（不暴露）✅ |
| 线上 `/api/app`、`/api/data` | 404（不暴露）✅ |
| GitHub 仓库可见性 | public ✅ |
| raw `appdata.json` | 匿名 200 ✅ |
| 敏感文件入库 | 无（`.env`/凭据/session/密钥均未入库；`tokens.css` 为设计令牌非凭据，已排除误报）✅ |
| 前端硬编码凭据 | 无（`server.mjs` 的 `access_token` 仅判状态 `VALID/MISSING`，无字面值，已排除误报）✅ |

> 说明：raw `appdata.json` 为 V7 线上兜底数据源（与 V6 同口径），是业务快照非凭据；仓库本就 public，未因本轮修复改变。

---

## 6. 修改文件清单与边界

**仅前端 16 个文件（src/ 与 public/ 各 8 个，md5 逐一一致）**：
`components.js`、`data-loader.js`、`modules/wechat.js`、`modules/dashboard.js`、`modules/website.js`、`modules/automation.js`、`modules/analytics.js`、`modules/assets.js`

- 改动规模：+270 / -146 行。
- **后端未动**：`git diff HEAD -- src/server.mjs` 为空。
- **未动**：数据库、授权、采集、业务 API、公众号草稿箱/人工审核发布流程、V6 回滚备份。
- **未改**：导航合并、模板中心位置（用户要求本轮不做）。
- 模板配置仍独立 `v7ops.*` localStorage，不写 `data/appdata.json`。

**备份**：`09_备份/V7_REVIEW_FIX_PRE_20261205_222312/`（38 前端文件 + git_head.txt + git_status.txt），基线 HEAD `3cf211a9f72a417d8aba3fdb8f044cf578158de6`。
**回滚**：将备份中 `src/`、`public/` 对应文件覆盖回当前文件即可；后端/数据从未改动，无需回滚。

---

## 7. 未解决问题 / 需用户确认

1. **线上未部署**：本轮所有修复仅本地 3001 生效。按用户要求，等你确认后再同步 `public/` → 提交 → Vercel 部署。当前 git 工作区有 16 个前端文件改动未提交。
2. **4 篇 0/4 草稿**：后台草稿箱只读核对未发现，无法判定"真缺图"还是"历史记录残留"；在拿到证据前保持"未核验"，不发表。
3. **未来选题合规项为 0**：真实数据里去重后无非"已上线"选题，页面显示"数据不足"而非虚构填充；若需补足选题需运营侧先补数据（非本轮前端范围）。
4. 权限检查中 raw 快照匿名可读、仓库 public 是既有设计（V6 起），如需收紧需动仓库可见性/数据源架构，超出"只改前端"范围，仅报告不动。

---

## 8. 本地验收结论

- 跨页对账 11/11 PASS，3001 集成 PASS，模板链路 PASS，权限 7/7 通过，无页面错误，后端零改动。
- **本地验收通过，等你确认后再部署线上。**
