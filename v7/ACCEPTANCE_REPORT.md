# AI 内容运营中心 V7.0 · 模板设计中心完整功能验收报告

- 验收时间：2026-12-05 09:30–09:55 (GMT+7)
- 预览地址：`http://127.0.0.1:3101/`
- 服务进程：node PID **24440**，监听 `0.0.0.0:3101` + `[::]:3101`
- 验收方式：**真实驱动 Chromium（Playwright）逐项操作**，非"按钮存在即通过"；每个结论均有 `ACCEPTANCE_results/*.json` 原始证据。
- 约束遵守：只改 `v7/` 目录；未 Git 推送、未 Vercel 部署、未发布公众号；`v7` 服务保持运行在 3101。

---

## 一、模板编辑功能（证据 `01_edit.json`）

| # | 验收项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 改背景/侧边栏/卡片/主强调/辅助/字体色 → 中央预览即时变化 | ✅ 通过 | 改 `--bg` 后预览区 computed 背景由 `rgb(13,20,36)` 即时变 `rgb(16,32,58)`；`--panel/--brand/--text` 同理即时生效 |
| 2 | 点「保存」→ 刷新页面 → 配置仍保留 | ✅ 通过 | 保存后 `v7ops.lastTemplate=custom-...`；reload 后 body inline `--bg` 仍为 `#10203a` |
| 3 | 修改后点「取消」→ 回到上次已保存 | ✅ 改后取消 | 取消后 `--bg` 回到已保存的 `#10203a`，临时改动被丢弃 |
| 4 | 点「恢复默认」→ 恢复默认模板 | ✅ 通过（**修复后**） | 恢复默认后 body inline 覆盖被清除（`''`），预览区回落默认色 `rgb(13,20,36)` |

**修复 BUG-1（恢复默认残留）**：原 `TemplateStore.resetInlineVars()` 名不副实——只清内部记录 `_appliedVars={}`，**从不清除 `document.body.style` 上已设的 inline 变量**。导致"恢复默认/切预设"时上一次自定义配色残留，预览不回落。已重写为 `applyInline()`（先 `removeProperty` 上一批、再套新一批并精确追踪）+ `setInlineVar()`（编辑器增量编辑也纳入追踪）。

## 二、模板管理（证据 `02_mgmt.json`）

| # | 验收项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 新建模板并保存 | ✅ 通过 | `custom-...` 创建成功 |
| 2 | 复制已有模板 | ✅ 通过 | 复制后自定义模板数 +1 |
| 3 | 重命名模板 | ✅ 通过 | 名称更新为目标值 |
| 4 | 切换不同模板，看实际页面效果 | ✅ 改后通过 | 切换后 `TemplateStore.current()` 同步到目标模板 |
| 5 | 删除非默认模板 | ✅ 通过 | 走真实 modal「确认」按钮删除，该模板从列表消失 |
| 6 | 导出→导入→配置完整 | ✅ 通过 | 导出 bundle → 模拟该模板丢失 → 导入后 vars 逐字段一致 |
| 7a | 默认模板不能被误删 | ✅ 通过 | 预设模板 UI 无删除按钮；强删 custom 命名空间后 `dark-tech` 预设定义仍可恢复 |
| 7b | 异常导入不破坏已有模板 | ✅ 通过 | 非法 JSON 与"非 V7 包"均被拒绝（抛错），已有自定义模板集合前后不变 |

**修复 BUG-2（切换模板不生效）**：原 `_useCustom`/预设点选只调 `_applyAll()`（仅设 inline 变量），**未设 `document.body.dataset.theme`、未同步 `LASTKEY`**。后果：切"深色简约/浅色"等预设（差异化全靠 `[data-theme]` CSS 选择器）不生效；切换后刷新/恢复默认会回到错误模板。已让 `_useCustom`/`_restore`/`_save(apply)`/预设点选统一走 `TemplateStore.applyTheme()`（含 data-theme + inline 清除 + LASTKEY 同步）。

## 三、布局与设备预览（证据 `03_layout.json`）

| # | 验收项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 桌面/平板/手机三预览 | ✅ 通过 | `tdViewport.data-mode` 分别切换为 desktop/tablet/phone，frame 宽 550/768/375px |
| 2 | 1/2/3/4 列布局 | ✅ 通过 | 预览 KPI 栅格 `grid-template-columns` 正确变为 `repeat(1..4,1fr)` |
| 3 | 左侧导航模块 显示/隐藏/上下排序 | ✅ 改后通过 | 隐藏一个模块后**左侧真实导航** `nav-item` 由 11 → 10，排序上移/下移即时反映 |
| 4 | 预览布局与实际页面一致 | ✅ 通过 | 预览 frame 背景 `rgb(13,20,36)` == 实际 body 背景，同一套 CSS 变量驱动 |
| 5 | 不同屏幕尺寸横向溢出/遮挡/控件可操作 | ✅ 通过 | 1440 / 768 / 390 三档均 `hasHorizOverflow=false`，11 个导航项均可见可点 |

**修复 BUG-3（模块显隐/排序不作用真实导航）**：原 designer 右栏"模块显隐/排序"只改 designer 面板本地状态 `_modHidden/_modOrder`，**不作用于左侧真实导航**，与"左侧导航模块的显示/隐藏/上下排序"要求不符。已新增独立 `NavLayout`（localStorage 键 `v7ops.navLayout`，与业务数据隔离），`shell.js renderNav()` 按其排序与过滤隐藏模块，designer 的显隐/排序/恢复默认全部写 `NavLayout` 并调用 `renderNav()` 即时驱动真实导航。

## 四、全站 11 模块逐页验收（证据 `04_modules.json`）

| 模块 | 路由 | 渲染 | 导航可达 | 备注 |
|---|---|---|---|---|
| 经营驾驶舱 | #dashboard | ✅ | ✅ | 10 卡；粉丝/阅读/趋势空数据显示"数据不足" |
| 内容生产中心 | #production | ✅ | ✅ | 16 卡；无数据阶段显示"暂无" |
| 选题策划中心 | #planning | ✅ | ✅ | 正常 |
| 内容资产库 | #assets | ✅ | ✅ | 表格 40 篇 |
| 公众号运营 | #wechat | ✅ | ✅ | 6 卡 |
| 网站运营 | #website | ✅ | ✅ | 3 卡 |
| 数据分析 | #analytics | ✅ | ✅ | 7 卡；空趋势显示"数据不足"不伪造 |
| 系统监控 | #monitoring | ✅ | ✅ | 4 卡 |
| 自动化任务 | #automation | ✅ | ✅ | 4 卡 |
| 系统设置 | #settings | ✅ | ✅ | 5 卡，产品标识 V7.0 |
| 模板设计中心 | #designer | ✅ | ✅ | 5 卡 |

11 页全部 `rendered=true`，`nav_reachable=true`，全程 **0 pageerror**（`page_errors_all: []`）。最终回归（`06_final_regression.json`）再次确认 11 模块全 OK。

## 五、数据准确性与安全隔离（证据 `05_data.json` + 文件哈希）

**数据准确性（首页 KPI vs 真实 `/api/app`，全部一致，无虚构）**
| 指标 | 真实 API | 页面显示 | 一致 |
|---|---|---|---|
| 粉丝 | 15 | 15 | ✅ |
| 近30天阅读 | 421 | 421 | ✅ |
| 已发布(publishedCount) | 36 | 36 | ✅ |
| 待发布 | 7 | 7 | ✅ |
| 内容总数 | 40 | 40 | ✅ |
| 昨日阅读 | 12 | 12 | ✅ |

- 不虚构图表：数据分析页无历史趋势时渲染"数据不足"空态（`hasSvgChart=false, svgPoints=0`），不绘制误导性曲线。
- 模板配置独立保存在 `localStorage`（`v7ops.templates` / `v7ops.lastTemplate` / `v7ops.navLayout`），**v7 源码无任何写 `data/appdata.json` 的代码**（grep 全目录确认）。

**版本标识（第六点）**
- v7 全目录无 `V6.1` 字面量残留。唯一裸露后端版本的是经营驾驶舱"系统状态"卡副文本，已改为 **`预览 V7.0 · 后端 V6.1`**——产品标识统一为 V7.0，但真实后端版本号 V6.1 如实保留、**未修改任何后端数据字段**。
- `systemStatus.version`（后端真实值 V6.1）、`monitoring.js` 的"扫码恢复在 V6 触发"等属于真实后端数据与合理说明，保留不动。

**V6 是否保持原样**
- `git status`：无任何已跟踪文件被修改，`v7/` 为全新 untracked 目录。
- `src/server.mjs`（mtime 12-03）、`public/index.html`（mtime 12-04）本次操作前即未改动，哈希稳定。
- `data/appdata.json` 仅由 V6 服务自身在 :3001 生成/更新，v7 只读代理，不写入。
- **结论：V6 页面、原有后端、数据库、授权与发布逻辑均未变化。**

## 六、修改文件清单（仅 v7 目录）

**源码修复（3 文件）**
1. `v7/template-storage.js` — 重写 `applyTheme/applyInline/resetInlineVars`，新增 `setInlineVar`；新增独立 `NavLayout` 导航布局模块。
2. `v7/modules/template-designer.js` — `_applyVar/_applyAll` 走 `TemplateStore`；`_useCustom/_restore/_save` 走 `applyTheme`；`_paintModList`/`tdModReset` 写 `NavLayout` 并驱动真实导航。
3. `v7/shell.js` — `renderNav()` 按 `NavLayout` 排序与过滤隐藏模块。
4. `v7/modules/dashboard.js` — "系统状态"版本副文本改"预览 V7.0 · 后端 V6.1"。

**验收脚本与证据（新增，不影响运行）**
- `v7/test_01_edit.py` … `v7/test_06_final.py`
- `v7/ACCEPTANCE_results/01..06_*.json`（原始断言结果）

## 七、V7 最终预览地址与服务状态

- 地址：`http://127.0.0.1:3101/`
- 服务：node PID 24440，`GET / → 200`，`GET /api/health → 200`（上游 :3001 已连接）
- 状态：**持续运行中**，全部 11 模块可访问、数据来自真实 :3001 代理、只读拦截生效（写操作返回 405）。

## 八、遗留说明
- 3 个真实缺陷（恢复默认残留、切换不生效、模块显隐不作用导航）均已在 v7 内修复并回归验证；无未测试项。
- 若机器重启，需重新 `cd wechat-ops-center/v7 && node server.mjs` 拉起 3101（V7 为纯本地独立服务）。
