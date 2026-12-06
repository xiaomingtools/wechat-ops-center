# 安全加固本地校验清单（事后核对项）

> 生成：2026-12-06 ｜ 实施路径：路径一（继续使用 Vercel 自带域名 `wechat-ops-center.vercel.app`）
> 本文件供 OWNER 在浏览器完成 GitHub / Vercel 设置后逐项核对。**AI 不登录账号、不点击网页按钮、不操作 GitHub/Vercel 后台。**

---

## 一、现状确认（本地项目，只读核对）

| 项 | 结果 |
|---|---|
| 项目根目录 | `E:\自动盈利系统\公众号运营中心\wechat-ops-center` ✓ |
| 前端看板版本 | V7.0（`public/index.html` 标题与导航标识）✓ |
| 后端版本标识 | `src/server.mjs` 内 `meta.version='V6.1'`（历史元数据，本次按约束不改） |
| `vercel.json` | 静态构建 `public/**` + `data/**`（数据随部署打包）+ `pages/api/*.ts`；路由含 `/data/(.*)` → `/data/$1`；**本次未改动** |
| 业务逻辑 / API / 前端页面 | **未改动**；看板只读定位不变 |
| 本机 `:3001` | 保持原有全部能力，免密本机访问 |

---

## 二、公开数据源依赖说明（加固前 → 加固后）

- **加固前**：线上看板 `/api/app` 在 Vercel 无后端（404）→ 前端回退读取公开 raw 链接：
  `https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json`
  该链接匿名 200，任何人都可读取业务快照（无凭据/Cookie，但含经营数据）。
- **加固后（预期）**：GitHub 仓库转私有 → **raw 外部访问返回 404**（未登录/无权限）。线上 Vercel 部署改为依赖 `data/appdata.json` 随部署打包的部署内同源数据（本次已确认 `vercel.json` 含 `data/**` 构建与 `/data/(.*)` 路由，且预览部署验证同源读取 200、45 键完整）。
- **注意**：`data-loader.js` 保留 raw 兜底逻辑用于兼容旧部署；仓库私有后该兜底自然失效，不构成数据泄露（raw 已 404）。

---

## 三、事后核对项（OWNER 手动设置完成后逐项打勾）

- [ ] **1. raw 数据源失效**：无痕浏览器打开 `https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json` → 返回 **404**（若仍 200，说明仓库未真正转私有或缓存未刷新）
- [ ] **2. 本机免密访问**：浏览器打开 `http://localhost:3001/` → 正常打开看板，数据完整，无需任何登录
- [ ] **3. 线上账号鉴权**：无痕浏览器打开 `https://wechat-ops-center.vercel.app/` → **跳转 Vercel 登录页**；不登录无法进入看板；登录 OWNER 的 Vercel 账号后可正常查看
- [ ] **4. 保护范围覆盖全部部署**：Vercel 项目 Settings → Deployment Protection 中 Vercel Authentication 的作用范围为 **All Deployments**（不是仅 Production）
- [ ] **5. 重新部署已完成**：触发一次重新部署后构建状态 Ready，线上页面数据可读
- [ ] **6. 只读红线不变**：看板仍无写文件、无自动审批、无自动发布能力；所有写操作仍需 OWNER 在公众号后台/网站后台手动执行

---

## 四、红线重申

- **看板依旧是只读查看中心**：不具备写文件能力、不具备自动发布能力、不具备自动审批能力。
- 外部账号网页操作（GitHub 仓库可见性、Vercel Deployment Protection）**必须由 OWNER 本人浏览器手动执行**；AI 仅处理本地项目代码、校验脚本与本地逻辑。
- 不实现 Password Protection 付费密码模式；采用免费 Vercel Authentication 账号鉴权方案。
- 成本红线：零付费、不绑卡、不订阅。

---

*关联：`人工网页操作清单.md`（点击步骤）、`upgrade_roadmap.md`（升级清单）、`PLATFORM_FULL_REPORT_20261206.md`（平台整体报告）。*
