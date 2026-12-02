# AGENTS.md — wechat-ops-center 项目约束

## 项目
- **名称**：经营指挥中心（wechat-ops-center），"AI工具研究所" 微信公众号运营查看/监督中心
- **定位（永久红线）**：WorkBuddy 是经营执行中心，本系统只是经营**查看**中心（只读/监督/追踪/归档）。不得变成 AI 工作平台或任务执行系统。
- **仓库**：`E:\自动盈利系统\公众号运营中心\wechat-ops-center`（GitHub: `xiaomingtools/wechat-ops-center`）
- **独立于冻结的网站线**：`E:\workbuddy\网站\tool-archive` 等 14 类网站线对象 FROZEN，本项目与其完全隔离；遇网站引用只读/记录/标记，禁止修改/迁移/部署。

## 技术栈（零依赖优先）
- 本地：Node 原生（`src/server.mjs` 零依赖 HTTP 服务，:3001，实时读 `10_运营数据/` JSON/CSV）
  - **V6.1（D1）**：顶层数据改为 `loadAll()` 在 `collect()` 内每次请求实时重读，修复"总览 12-02 与系统监控 12-01 快照错位"
  - **V6.1（D2）**：渠道占比读快照 `wxContent.channels`（非周报无字段的 `this_week`），null 语义不记 0%
  - **V6.1（D7/§5）**：`articleLifecycle` 一对一贪心匹配（±1天+标题显著词）回填真实 30 天阅读，9 篇命中、27 篇待补采、1 篇 9 月老文归 unassignedTops
- 前端：单文件 `public/index.html`（原生 HTML/CSS/JS，自绘 SVG 图，localStorage 主题键 `THEME_KEY` 不得改名）
- 云端：Vercel（`vercel.json` 构建 `public/index.html` + `pages/api/*.ts`），固定网址 `https://wechat-ops-center.vercel.app/`，raw GitHub 兜底
- 同步：`publish_cloud.ps1`（幂等，剔除 generated_at 比对指纹；PS5.1 坑用 `$PSScriptRoot`/`WebClient`/`cmd /c git show`）
  - **V6.1（D4）**：核验成功路径追加 `write_net_status.js` 刷新 `net_sync_status.json`（与 `wx_network_retry.py` 同口径 biz 哈希），避免该状态文件长期停在旧日期

## 目录约定
- 数据源：父级 `E:\自动盈利系统\公众号运营中心\10_运营数据/`（ROOT 硬编码于 server.mjs）
  - wechat_backend/snapshot-*.json（后台快照，含 content_analysis_30d.channels + top_articles）、follower_watch.json、wx_session/、weekly_review/、weekly_resolution/、content_plan/、daily_brief/、data_update_log/、web_tutorials/、daily_drafts/、article-performance.csv
- 产出：`data/appdata.json`（单一载荷 44 键，经 /api/data、/api/app 返回；`articleLifecycle`/`lifecycleHighlights`/`dataBrief.localVersion`/`cloudVersion` 均在载荷内）
- 脚本：daily_brief.js / weekly_review.js / weekly_ops.js（数据驱动，证据不足标"证据不足"，不编造）
  - **V6.1（D9）**：daily_brief.js 章节重编号（一~十一，删重复"当前主要问题"）+ 十、流量来源变化 + 十一、数据缺失与待补采说明
  - **V6.1（D10）**：weekly_review.js 四、分类表现对比 + 五、文章 Top/Flop（基于 articleLifecycle 真实 reads30d，null 标"待补采"）

## 数据真实性红线（违反即事故）
- 不伪造 0 值/趋势/目标；缺失标 待补采/待观察/未接入/未连接；区分 real/zero_real/no_data/not_connected/stale/unknown/pending
- **V6.1**：渠道为后台「近 30 天」滚动窗口，**非周环比**，不做跨周对比（避免虚构）；搜索/推荐字段缺失不得计 0% 目标完成度（null→待补采）
- 不得把 article-performance.csv（9 月历史，与 11 月后 manifest 零重叠）当作现状数据
- 转化类指标只在数据源支持时计算

## 运维红线
- 不新增付费服务、不启动夸克网盘拉新、不改权限/安全/DB、不自动发布文章、不重复创建定时任务（周任务复用 fad76827 周日 20:00；每日 09/12/23 点既有任务）
- 本地服务重启：先杀 3001 旧进程再 `node src/server.mjs`（旧进程占端口会导致读旧代码）
- **V6.1（D5）**：`wx_auth_check.py` 探测到"确认失效↔登录"真实转换时追加写 `auth_history.jsonl`（AUTH_RECOVERED/AUTH_LOST）；网络/浏览器/未知类抖动不记，修复 11-30 会话自然恢复无 RECOVERED 记录断链
- **V6.1（D4）**：`wx_observation_check.py` 云一致性实时回读云端 raw + cloud_verify 同口径 biz 指纹，不盲信可能陈旧的 `net_sync_status.final_state`

## 回滚基线
- tag `v4-rollback-2026-11-26`、`v5.2-rollback-2026-11-27`(db47f1b)、`v6.0-stable-2026-11-28`、`v6.1-audit-2026-12-02`(69a8cc9)
- 数据目录备份：`10_运营数据.bak-20261127-v6`、`10_运营数据.bak-20261202-v61`

## 验收口径
- 以真实运行结果为准（curl :3001 / 云端 UI / raw GitHub / git HEAD 四处一致），不凭文档或页面存在判定完成
- **V6.1**：验收须用真实浏览器检查本地+云端页面；§8 邮件/扫码闭环的模拟测试与自然过期验证分开记录；D12(8 个过期 once 任务批量 PAUSED)/D13(发布日志纳入 09:00) 属任务状态变更，须用户批准，不擅自执行
