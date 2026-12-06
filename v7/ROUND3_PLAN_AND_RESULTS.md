# V7 第三轮：方案确认件 + 本轮执行结果

> 生成：2026-12-06　|　状态：**方案 A 与权限方案仅设计待确认；第 2/4/5/6 项已改/已核；未部署线上；全程只读后台（本轮登录态有效，未需要扫码）**

---

## 一、方案 A：公众号发表状态回写（等你确认后动手）

### 1.1 改动清单（确认后执行）
| # | 文件 | 改动 | 性质 |
|---|---|---|---|
| 1 | 新增 `tools/wx_publish_collect.py`（或并入 09:00 采集任务） | 用现有浏览器 profile **只读**拉取后台发表记录 + 草稿箱，逐篇写回状态；每次成功核对写 `wx_verified_at` | 新增采集（只读拉取，不发表/不删除） |
| 2 | `src/server.mjs` | `isPublished()` 拆为 `isWebPublished(webRec)` 与 `isWxPublished(wxRec)`；`drafts`/`pendingDrafts` 筛选改为"UPLOADED_VERIFIED 且未在公众号发表记录且网站未发布"；新增 `articleId` 生成与全链路引用 | 后端（仅发表状态链路） |
| 3 | `10_运营数据/daily_drafts/*.json` | 逐篇新增字段（见 1.2），旧字段一律不动 | 数据（只增不改） |
| 4 | 前端 `wechat.js/dashboard.js/assets.js` | 公众号与网站状态**分列显示**（公众号态/网站态）；采集失败或登录失效显示"未核验（上次核验 HH:MM）" | 前端 |

### 1.2 数据结构变化（只新增，不改旧字段）
```jsonc
// daily_drafts/YYYY-MM-DD.json 每篇新增：
{
  "articleId": "art-20261125-01",     // 唯一ID：art-<业务日期>-<当日序号>；articles/drafts/publishHistory/articleLifecycle/workLog/opsCalendar 全链路引用
  "wx_state": "PUBLISHED",            // PUBLISHED(在发表记录) / IN_DRAFTBOX(在草稿箱) / UNVERIFIED(采集失败或登录失效)
  "wx_published_at": "2026-11-26 09:xx (+07)",  // 发表记录上的时间；未发表为 null
  "wx_verified_at": "2026-12-06 10:xx (+07)"    // 最近一次成功核对时间；UNVERIFIED 时保留上次成功值并显示
}
// appdata.json：articles[] 增 articleId + wxStatus；drafts[] 增 wxState/wxPublishedAt/wxVerifiedAt
```

### 1.3 判定规则（公众号与网站彻底分开）
- **公众号待发表** = `UPLOADED_VERIFIED 且 wx_state≠PUBLISHED 且 无网站PUBLISHED排除`；`wx_state=PUBLISHED` → 移出待办队列，显示"已发表（时间）"
- **网站待部署** = 现行 `webRec.outcome!==PUBLISHED`，**完全独立**判定，互不推断
- **未核验兜底** = 采集失败/登录失效 → `wx_state=UNVERIFIED`，页面显示"未核验（上次核验 <wx_verified_at>）"，**绝不沿用旧状态当当前待办**

### 1.4 回滚办法
- 改前备份：`09_备份/WX_PUBLISH_BACKLINK_PRE_<时间戳>/`（server.mjs + 全部 daily_drafts + data/appdata.json + git HEAD 记录）
- 新字段为纯新增，旧代码自动忽略 → 回滚 = ① 恢复 server.mjs 旧文件 ② 数据目录覆盖回备份 ③（可选）打 tag `wx-backlink-rollback`
- 采集脚本失败只写 UNVERIFIED，不破坏任何现有数据

### 1.5 验收标准（确认后按此验收）
1. drafts 从 7 → **1**（仅"报销PDF要拆开"）；7 篇显示"已发表"+发表时间+核对时间
2. 报销PDF显示"在草稿箱"+ 2026-12-05 核对时间
3. 网站状态不变（37 已发布 / 4 待部署）；公众号/网站两列分开展示
4. 模拟登录失效 → 显示"未核验（上次核验 …）"而非沿用旧状态
5. 后端 md5 diff 仅 server.mjs 一处；git diff 审查后单独提交

---

## 二、权限：仓库转私有 + 受保护数据源（等你确认后执行）

### 2.1 现状（有暴露）
- GitHub 仓库 public；`raw.githubusercontent.com/.../data/appdata.json` 匿名 200（44 键经营数据：账号、发布回执、收入阶段、风险、授权历史等；无凭据）
- 线上 Vercel 看板 = 静态前端 + raw 兜底取数，匿名可访问

### 2.2 执行步骤（确认后按序执行）
| 步骤 | 动作 | 影响 |
|---|---|---|
| 1 | GitHub 仓库 Settings → 改 **Private**（保留 git 历史） | raw 匿名读立即失效；线上看板 raw 兜底断 → 页面只剩框架无数据 |
| 2 | 数据改随部署打包：Vercel build 时从本地/私有源拉 `appdata.json` 进部署产物，线上改为读部署内 `/data/appdata.json`（同源静态） | 数据更新节奏 = 部署节奏（不再实时）；页面展示"数据截至 X 次部署" |
| 3 | （可选，页面也保密）Vercel Function 加简单口令校验中间件（免费额度内） | 匿名访客不可见；看板需口令 |
| 4 | 同步链调整：`publish_cloud.ps1` 改推私有源 + 触发部署 | 本地→线上仍自动，仅多一步部署 |

### 2.3 免费约束下的取舍（按你的免费优先偏好）
- ❌ Vercel Password Protection：**Pro 付费**，排除
- ✅ 部署打包数据（方案 2）：免费、简单；代价是数据非实时
- ⚠️ Cloudflare Access（免费 50 用户）：需域名迁 CF，动作大，暂不推荐
- 结论建议：**步骤 1+2 必做，步骤 3 由你决定**（经营数据不再公开可读；页面是否加口令看你）

---

## 三、本轮已执行结果

### 3.1 第 2 项：7 篇标"状态待同步"✅
- 公众号运营页：KPI 改"状态待同步 7"（副标题注明后台已发表待回写）；每篇状态徽标"状态待同步"；顶部核对说明条（含 2026-12-05 22:31 +07 核对时间、报销PDF草稿箱核对 22:26）
- 驾驶舱 KPI"待发布草稿 7"→"草稿状态待同步 7"，注明非当前待办
- assets 页口径说明同步更新（旧"待发表草稿队列"表述作废）

### 3.2 第 4 项：昨日阅读日期核实 + 横轴修正 + 后台抽样核对 ✅
- **语义确认**：`dailyBrief(date=D).yesterdayReads` = **D-1 天的阅读人数（UV 去重口径）**
- 图表横轴已改为数据所属日期（D-1），实测显示 11-29~12-05
- **后台核对（导出后台 30 天逐日明细 `tendency_*.xls`，只读）**：
  - 12-06 brief→12-05 阅读 12 = 后台 UV 12 ✅
  - 12-05 brief→12-04 阅读 12 = 后台 UV 12 ✅
  - 12-03 brief→12-02 阅读 28 = 后台 UV 28 ✅
  - 12-02 brief→12-01 阅读 16 = 后台 UV 16 ✅
  - 12-04 brief→12-03 阅读 **0 ≠ 后台 16 ❌**（12-04 简报生成时采集得 0，历史数据缺陷，"昨日"窗口已过无法补采；如实保留并标注）
- 结论：口径正确（UV、D-1 天）；历史 1 天为采集缺陷非口径错误

### 3.3 第 5 项：时间统一 UTC+7 ✅
- 新增 `V7.fmtTime7()`（+0700 与 Z 两种原始格式统一转 UTC+7 显示）
- monitoring 时间线、dashboard 同步卡片、automation"实际执行"列全部统一；文件名类字段（最近快照/最近报告）保持原样不误转
- 实测：`最近数据捕获 17分钟前 · 2026-12-06 09:07 (+07)` 等全部带 (+07) 标注

### 3.4 第 6 项：全部 41 篇逐篇跨页对账 ✅
- 完整标题规范化匹配（修正初版脚本 Gemini 两篇关键词撞车误报）
- 结果：**41/41 全部跨页出现，37 直接一致，4 篇 PENDING 出现在 website 页经精确判定均为"待授权部署/未上线"正确标注 → 0 条真实不一致**
- dashboard/production/planning/assets/wechat/website/analytics 七页 page_errors=0
- 证据：`26_full_cross_page.json` + `_check4.py` 输出

### 3.5 第 7 项：7 天选题（供你审，不自动写入）📋
依据：现有 41 篇类别分布（ai-office×14/computer×7/file-pdf×4/comparison×4…）与标题风格（实测/横评/避坑+具体数字）；已避开已有选题（书签迁移、会议纪要、周报AI、Win+V、PDF压缩/拆分、商品图、合同OCR、U盘、Excel去重/公式、AI算账、年终总结、报销PDF）。

| 日期 | 类别 | 拟题 |
|---|---|---|
| 12-07 一 | ai-office | Word 目录页码错乱怎么修？AI 重建目录实测，页码逐条核对 |
| 12-08 二 | file-pdf | PDF 转 Word 谁不失真？3 款免费工具横评，表格与公式实测 |
| 12-09 三 | computer | 微信聊天记录换机迁移实测：电脑备份 vs 手机直传，图片谁不丢 |
| 12-10 四 | ai-office | 手写笔记拍照转电子档：3 款免费识别实测，公式表格谁认得出 |
| 12-11 五 | comparison | Excel 数据总结别全信 AI？同一份销售表实测，AI 能否发现算错的数据 |
| 12-12 六 | ai-creative | 视频字幕一键提取实测：本地免费工具 vs 在线工具，准确率与隐私 |
| 12-13 日 | computer | 手机照片传电脑 5 种方式实测：数据线/微信/局域网，谁最快不压画质 |

### 3.6 第 8 项：扫码提醒
本轮公众号登录态全程有效（含发表记录、草稿箱、内容分析、明细导出），**未需要扫码**。已记录约定：后续任何后台核对遇登录失效会立即提醒你扫码，不自动重试绕过。

---

## 四、本轮改动文件（仅前端 6 个，src+public 同步）

`components.js`（fmtTime7/状态待同步徽标/日期标签）、`modules/wechat.js`（KPI+说明条）、`modules/dashboard.js`（KPI 口径+阅读趋势横轴+同步卡）、`modules/analytics.js`（阅读横轴）、`modules/monitoring.js`（UTC+7）、`modules/automation.js`（执行时间）、`modules/assets.js`（口径说明）
- 后端 `server.mjs` 未动（方案 A 待确认）；登录态、仓库设置、线上均未动

## 五、等你确认的 3 件事
1. **方案 A**（第一节）确认后执行发表状态回写
2. **权限方案**（第二节）：步骤 1+2 是否执行；步骤 3 页面口令要不要
3. **7 天选题**（3.5）：审定/修改后我再写入计划（或由你按原流程安排）
