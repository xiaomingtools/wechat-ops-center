# MEMORY.md — wechat-ops-center 项目记忆

> 长期记忆。会话结束前回显"本次新增"条目。

## 架构决策
- **2026-11-27 V6.0 升级**：单一载荷 `appData`（44 键）并入 `/api/data`、`/api/app`，5 项新能力（opsCalendar/articleLifecycle/experiments+experiences/businessGoals/驾驶舱问答）全部走此路径，不新增独立端点。
- **2026-11-30 登录态诚实引导**：`wxLoginState` 取 session `status.json` 与每小时 `wx_auth_check.py` 写 `auth_status.json` 中**更保守**的一侧；NETWORK_ERROR 不算过期（避免网络抖动误判）。未提交工作区改动 102 行待提交。
- **2026-12-02 V6.1 数据质量升级**（D1–D10 已落地）：
  - D1：server.mjs 顶层数据改 `loadAll()` 在 `collect()` 内每次请求实时重读（修总览/系统监控快照错位）
  - D2：渠道占比读快照 `wxContent.channels`（推荐 65.1%/搜一搜 30.9%），null 语义不记 0%；周报无 `this_week` 字段
  - D3：100/500 门槛标注"来源：2026-11 官方运营专员口径，未核实最新官方政策"（TM_GATE_NOTE）
  - D4：`publish_cloud.ps1` 成功路径调 `write_net_status.js` 刷新 `net_sync_status.json`（与 `wx_network_retry.py` 同口径 4 字段 biz 哈希）；`wx_observation_check.py` 云一致性改实时回读云端 raw + cloud_verify 同口径指纹，不盲信陈旧 `net_sync_status.final_state`
  - D5：`wx_auth_check.py` 探测到"确认失效↔登录"真实转换时追加写 `auth_history.jsonl`（AUTH_RECOVERED/AUTH_LOST），网络/浏览器/未知抖动不记
  - D7/§5：`articleLifecycle` 一对一贪心匹配（±1天+标题显著词）回填真实 30 天阅读，9 命中/27 待补采/1 未分配
  - D9：daily_brief.js 章节重编号（一~十一）+ 十、流量来源变化 + 十一、数据缺失说明
  - D10：weekly_review.js 四、分类表现对比 + 五、文章 Top/Flop（基于真实 reads30d）
  - §10/#10：`dataBrief` 加 `localVersion`/`cloudVersion`/`cloudVersionNote`，6 个数据类别各带 `source`
- **THEME_KEY 不得改**：`localStorage` 键固定为 `v5_ops_theme`（历史保留），V5→V6 未改键，用户已存主题不受影响。

## 数据源（父目录 `E:\自动盈利系统\公众号运营中心\10_运营数据/`）
- `wechat_backend/snapshot-YYYY-MM-DD.json`：Playwright 登录态后台快照（粉丝/阅读/流量结构）
- `follower_watch.json`：14 粉丝/100 目标（2026-12-02 09:08 检查）
- `wx_session/status.json` + `wx_api/auth_status.json`（小时级真实探测）：登录态双源
- `weekly_review/*.json`、`weekly_resolution/*.json`、`content_plan/*.json`、`daily_brief/*.json`、`data_update_log/*.json`：复盘/决议/计划/简报/更新台账
- `article-performance.csv`：**9 月历史 33 行**（P01–P35），与 11 月 manifest 零重叠，`wechat_reads` 全 UNAVAILABLE；生命周期对应"待补采"，不得当作现状数据

## 踩坑
- **PowerShell 5.1**：`curl` 别名 `Invoke-WebRequest` 参数不兼容；中文字典 `Start-Process` 报"PATH 关键字"错；`$PSScriptRoot` 兜底；`[System.Net.WebClient].DownloadData` 取 UTF-8；`cmd /c "git show >file"` 保字节；`vercel` CLI 横幅写 stderr 误判退出码 1。
- **:3001 端口**：旧 `server.mjs` 进程残留会导致读旧代码；重启前 `Get-NetTCPConnection -LocalPort 3001 -State Listen` → `Stop-Process` 杀旧 PID。
- **后台任务**：`Start-Process` + `Out-File` 管道化会让服务随任务结束被带走；需长期驻留时用独立 PowerShell 工具 + `Start-Process -PassThru` 拉起，不要绑任务进程树。
- **git push 偶发 exit 128**：瞬态网络/凭据；手动 `git push origin main` 可成，非代码缺陷。
- **raw GitHub CDN 缓存 ~20s**：push 后 `raw.githubusercontent.com` 立即读仍是旧版本；以 `git show HEAD:data/appdata.json` 为准。
- **V7 窄屏表格撑破卡片（CSS Grid）**：grid 子项默认 `min-width:auto`，表格 min-content 会把卡片撑出内容区，致 `.tbl-wrap` 的 `overflow:auto` 失效、页面级横向溢出。修复：`.grid>*{min-width:0}`（v7/base.css）。视觉验收脚本 `v7/test_visual_acceptance.py` 判定页面级溢出须用 `workScrollWidth vs clientWidth`，并排除 `overflow-x:auto/scroll` 祖先内的合理滚动元素，勿把表格内滚动误判为溢出。
- **2026-12-05 V7.0 正式上线**：V7 前端(src/public 入口)已替换 V6.1 单文件入口，commit `fbf98b8`+`3cf211a`，基线 `084d29f`。后端 `src/server.mjs` 未动。上线 commit 仅含 src/public 前端文件 + vercel.json；`v7/`(预览基线)、`09_备份/`、`*.bak`、测试脚本均不入库。备份：`09_备份/V7_UPGRADE_PRE_20261205_162305/`。交付报告 `V7_正式上线交付报告.md`。
- **Vercel 多文件静态站点坑**：`vercel.json` builds 用 `public/index.html` 作为 `@vercel/static` 只打包该单文件，public/ 下 css/js 全 404。必须改 `public/**` 通配。线上 `/api/*` 历史 404（V6 即如此），V7 `data-loader.js` 在 `/api/app` 非 200 时回退 raw GitHub `appdata.json`（与 V6 线上同口径），`Data.source` 标记 local/cloud。
- **3001 服务重启（长期驻留）**：旧进程 `Stop-Process` 杀掉后，用 PowerShell `Start-Process -FilePath <node绝对路径> -ArgumentList "src/server.mjs" -WorkingDirectory <项目根> -RedirectStandardOutput/Error -PassThru -WindowStyle Hidden` 独立拉起，勿绑 bash 任务进程树（否则随任务结束被回收）。附 shell 快照注入大量 env 会干扰 bash 内联 python 引号，复杂验证脚本写成独立 .py 文件执行。
- **V7 全面讲解报告**：`V7_全面讲解报告.html`（自包含单文件，2.48MB，截图 base64 内嵌，17 张图）。生成链：`v7/gen_report_shots.py`（从正式入口 :3001 截 11 模块桌面+手机/平板/light 共 18 张到 `v7/report_shots/`）→ `v7/build_report.py`（读图转 base64 + 模块讲解数据渲染 HTML）→ `v7/verify_report.py`（浏览器验渲染/图片/目录）。图片用 `loading="lazy"`，验证图片加载须滚动全页触发后再查 naturalWidth，否则视口外图假阳性。

## 回滚基线
- `v4-rollback-2026-11-26`（aa5a6e0）
- `v5.2-rollback-2026-11-27`（db47f1b，V6 工作前）
- `v6.0-stable-2026-11-28`（V6.0 稳定版）
- 数据目录备份：`E:\自动盈利系统\公众号运营中心\10_运营数据.bak-20261127-v6`

## 用户长期偏好（跨项目，勿改）
- 纯免费、不绑卡、不订阅；付费云（R2 等）改免费替代（D1/仓库静态）
- 网站线 FROZEN（14 类对象，含 `E:\workbuddy\网站\tool-archive` 及 tool-archive 关联）；集团侧遇网站引用只读/记录/标记，禁止修改/迁移/部署；未来对接须另立 WEB-INTEGRATION 任务并单独批准
- 盼山品牌：中文「盼山」/「盼山 AI 小说公司」/「盼山 AI 小说公司 V3」；「盘山」是旧称禁止再作正式名称；技术标识 `panshan`/`PANSHAN_*` 不改；历史审计证据保留旧称

## 项目验收口径
- 以真实运行结果为准：curl `:3001` / 云端 UI / raw GitHub / git HEAD 四处一致
- 数据真实性：不伪造 0/趋势/目标；缺失标 待补采/待观察/未接入；区分 real/zero_real/no_data/not_connected/stale/unknown/pending

## 2026-12-05 V7 评审修复（Tab 1.docx @keyuhang，仅本地待确认部署）
- 范围：只改 16 个前端文件（src/public 各 8：components/data-loader/wechat/dashboard/website/automation/analytics/assets），后端 server.mjs 零改动；HEAD 仍 `3cf211a`（改动未提交）。备份 `09_备份/V7_REVIEW_FIX_PRE_20261205_222312/`。
- 关键口径修复：草稿状态以回读图证据 `actualImages>0` 判定（回读通过3/未核验4，非旧逻辑全 pending）；网站无回执标"未核验"、标题"真实回执判定"→"以 outcome 回执记录判定"；告警(alerts0)/经营风险(risks2)分开；"本期新增"→"今日采集次数"(按 dataUpdateLog date=今日=2)；"已交付8"是 kanban 近期批次 11-29~12-06，全量 publishedCount=37，两者不同口径；渠道环图无真实占比不画（去 `value||1`）；自动化任务读真实字段 collect_result/executed_at 而非 type/at。
- 资产库 `draftStatus=UPLOADED_VERIFIED` 38 篇 = 历史上传核验档案；公众号运营 7 篇 = 当前待发表草稿队列，来源不同不矛盾（assets.js 已加说明）。
- 4 篇 0/4 老草稿后台草稿箱只读核对未找到（官方 draft/batchget 404，改用浏览器只读 profile），当前草稿箱仅 1 篇，标"未核验"不发表。
- 跨页对账脚本 `v7/test_cross_page.py` → `12_cross_page.json` 11/11 PASS；集成 `08_3001_integration.json`、模板 `09_3001_template.json` 重跑 PASS；权限 `14_permission.json` 7/7 绿；待办 `13_pending.json`。
- 报告 `v7/REVIEW_FIX_LOCAL_REPORT.md`。**线上未部署，等待用户确认**；用户确认后同步 public→提交→Vercel。
- 权限检查误报排除经验：`tokens.css` 因文件名含 token 被正则命中（实为 CSS 设计令牌）；`server.mjs` 的 `access_token` 仅 `tokenCache.access_token?"VALID":"MISSING"` 判状态，无字面值——扫描须匹配"赋值字面量"而非关键词出现。

## 2026-12-06 第二轮核对（重大口径纠正，待用户确认后端/权限方案）
- **7 篇"待发表"其实 7 篇都已在公众号发表**（后台发表记录14页逐篇核对，11-26~10-23；草稿箱仅 1 篇"报销PDF要拆开"）。前端按回读图/后端 drafts 判定"待发表"是错的。改前"待发表7"→以公众号后台为准真实"待发表1"。
- **后端根因（未改，等确认）**：`src/server.mjs` 第288/371行 `drafts`/`pendingDrafts` 筛选 `d.status==="UPLOADED_VERIFIED" && !isPublished(webRec[date],d)`；`isPublished()`(31行)只认网站回执 `webRec[date].outcome==="PUBLISHED"`，不查公众号发表记录；公众号发表结果从未回写 daily_drafts.status → 已发表文章因网站侧非 PUBLISHED 永远留队列。报销PDF因网站已 PUBLISHED 被排除，故不在7篇。方案A(采集回写+后端+数据结构)/B(最小改后端判定口径)待选。
- 趋势图三处 bug 已修：dashboard 三趋势数据源新在前要 `.reverse()` 才左旧右新；`trendCard` 把 `total` 字段映射成 `value` 否则粉丝趋势误显示数据不足；`lineChart` 标签 `.slice(5)` 会把 "12-01"(5字符)切空，改短标签不切。
- 阅读趋势真实源是 `dailyBriefs[i].overview.yesterdayReads`（10天逐日阅读 12/0/28...），不是 workLog（无 reads 字段）。已改 dashboard+analytics。
- 本期新增恢复为本周新增内容（articles.date 周一至今=7），采集次数移到同步卡片单独成项。
- 权限结论改"有暴露"：raw appdata.json 匿名200（44键经营数据，无真实凭据）、仓库public、git历史无凭据。方案(仓库私有/受保护数据源/页面访问控制)待确认，未改仓库设置。
- 报告 `v7/REVIEW_FIX_ROUND2_REPORT.md`；公众号补抓逐页截图时登录态失效，发表记录证据为逐页文本 snippet 非截图。

## 2026-12-06 第三轮（方案待确认 + 已执行口径修正）
- **方案A（发表状态回写）已设计待用户确认**：新增 wx_publish_collect.py 只读采集 + server.mjs isPublished 拆 wx/web 两路 + articleId=`art-<日期>-<序号>` 全链路 + daily_drafts 新增 wx_state/wx_published_at/wx_verified_at（旧字段不动）+ UNVERIFIED 兜底显示"未核验（上次核验…）"。详见 `v7/ROUND3_PLAN_AND_RESULTS.md` §一。确认前不动后端。
- **权限方案待确认**：仓库转私有 + appdata.json 随 Vercel 部署打包（免费路径）；Vercel Pro 密码保护付费排除；线上看板数据将改为"随部署更新"非实时。
- **已修**：7 篇草稿改标"状态待同步"（wechat KPI+dashboard KPI+assets 说明条，注明 2026-12-05 后台核对时间）；`V7.fmtTime7()` 统一 UTC+7（+0700/Z 两格式通吃，文件名字段勿转）；阅读趋势横轴按数据所属日期（dailyBrief D 的值属 D-1 天）。
- **昨日阅读口径已核实**：dailyBrief(date=D).yesterdayReads = D-1 天阅读人数(UV)。用后台"下载数据明细"导出 xls（xlrd 解析）抽 4 组核对 4✅1❌（12-04 简报采集得 0 vs 后台 16，历史缺陷无法补采）。后台逐日阅读 UV 可从内容分析页"下载数据明细"获取，渠道合计≈2×UV 勿混淆。
- **全量 41 篇逐篇跨页对账 0 真实不一致**；对账脚本须用完整规范化标题匹配，前 10 字符会撞车（Gemini 两篇）。
- 7 天选题已拟待审；登录态有效期间抓紧做后台核对；需扫码时直接提醒用户（用户约定）。
