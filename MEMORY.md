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
