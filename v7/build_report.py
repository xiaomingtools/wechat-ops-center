# -*- coding: utf-8 -*-
"""生成自包含 HTML 全面讲解报告：截图 base64 内嵌，单文件可直接打开/分享。
输出：wechat-ops-center/V7_全面讲解报告.html
"""
import os, base64

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SHOTS = os.path.join(HERE, "report_shots")

def img(code):
    p = os.path.join(SHOTS, code + ".png")
    with open(p, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    return f'data:image/png;base64,{b64}'

# 模块数据：(锚点, 编号, 名称, 副标题, 截图code, 功能要点list, 关键指标dict)
MODULES = [
    ("dashboard","01","经营驾驶舱","经营全局一览 · 真实 KPI · 异常与待办",
     "desktop_01_dashboard",
     ["顶部 12 项 KPI：粉丝、近30天阅读、网站已发布、内容总数、待发布草稿等，全部取自真实后端载荷",
      "今日待办 / 内容生产进度 / 渠道运营状态 / 未来选题 / 最近发布 / 最近异常 / 数据同步状态七大看板",
      "图表无历史数据时如实显示「数据不足 · 暂无历史数据，无法绘制趋势」，不编造曲线",
      "系统状态卡显示「AI 内容运营中心 V7.0 · 数据后端 V6.1」，版本标识与真实后端分离"],
     [("公众号粉丝","15"),("近30天阅读","421"),("网站已发布","36"),("内容总数","40"),("待发布草稿","7")]),
    ("production","02","内容生产中心","策划 → 制作 → 审核 → 已交付 四阶段工作流（只读）",
     "desktop_02_production",
     ["按四阶段工作流组织内容生产全链路，只读展示各阶段真实状态",
      "呈现内容从选题到交付的流转，不做任何写操作",
      "数据缺失阶段如实标注，不以虚构进度填充"],
     [("工作流阶段","4"),("数据性质","只读")]),
    ("planning","03","选题策划中心","月历 / 周历 / 列表 · 未来选题真实读取",
     "desktop_03_planning",
     ["月历、周历、列表三种视图查看选题排期",
      "未来选题从真实 content_plan 读取，含今日/明日/未来排期",
      "已有选题命中搜索可快速跳转，无结果如实显示空态"],
     [("视图模式","3 种"),("数据来源","真实计划")]),
    ("assets","04","内容资产库","文章档案 · 图片素材 · 封面管理 · 版本记录",
     "desktop_04_assets",
     ["文章档案库：全部已归档文章，可按分类/关键词筛选",
      "图片素材与封面管理：图片预览保持原始比例不变形",
      "关联公众号与网站状态，区分两者回执，互不推断"],
     [("文章总数","40"),("图片预览","保持比例")]),
    ("wechat","05","公众号运营","草稿 · 回读验证 · 发表记录 · 粉丝阅读 · 授权状态",
     "desktop_05_wechat",
     ["草稿回读验证：media_id + 图片 + 标题一致性校验，只读",
      "发表记录：仅真实公众号发表由 OWNER 记录；网站 PUBLISHED 仅算网站侧，二者独立",
      "粉丝与阅读数据：周度真实值 + 周环比；授权与采集状态单独成区",
      "保留人工审核发布流程，本中心无任何自动发表入口"],
     [("已验证草稿","7"),("登录态","LOGGED_IN"),("草稿回读","只读")]),
    ("website","06","网站运营","aitoolyan.com 教程 · 真实回执判定（只读，不自动部署）",
     "desktop_06_website",
     ["网站教程真实回执判定：仅 outcome=PUBLISHED 算已上线，待部署内容单独列出",
      "线上页面检查与文章清单，数据来自真实 web_tutorials",
      "不自动部署、不推断公众号发表状态，二者严格分开"],
     [("已发布","36"),("自动部署","无")]),
    ("analytics","07","数据分析","真实数据 · 无历史则标数据不足，不伪造曲线",
     "desktop_07_analytics",
     ["粉丝增长趋势 / 阅读量趋势 / 内容发布趋势三组图表",
      "渠道表现、周度经营、月度经营、文章表现排名（Top 10 · 30天阅读）",
      "无历史数据的图表统一显示数据不足空态，绝不虚构趋势线"],
     [("图表组","3"),("空态策略","如实标注")]),
    ("monitoring","08","系统监控","授权 / 采集 / 同步 / 异常（只读，扫码恢复在 V6 触发）",
     "desktop_08_monitoring",
     ["授权状态、采集状态、数据同步状态、最近执行时间集中展示",
      "最近错误/风险与异常恢复记录，均来自真实探测日志",
      "扫码恢复操作明确提示需在 V6 本地 :3001 触发，本模块只读不改授权"],
     [("监控维度","4"),("扫码恢复","V6 触发")]),
    ("automation","09","自动化任务","实际存在的任务与运行记录（只读审计）",
     "desktop_09_automation",
     ["展示实际存在的定时任务与数据采集/同步任务，只读审计",
      "最近执行记录与任务健康状态，来自真实 workLog",
      "生产执行记录按真实时间戳呈现，不虚构任务"],
     [("数据性质","只读审计")]),
    ("settings","10","系统设置","真实存在的能力入口（只读）· 不虚构权限/配置",
     "desktop_10_settings",
     ["系统信息：产品 V7.0、真实数据版本、本地服务状态、账号",
      "页面偏好/显示配置：当前模板、存储方式（独立 localStorage，与业务数据隔离）",
      "主题模板预设一键切换；现有连接状态真实展示（数据来源区分本地/云端快照）",
      "不展示虚假的权限管理或配置写入口"],
     [("产品版本","V7.0"),("模板存储","localStorage")]),
    ("designer","11","模板设计中心","实时视觉编辑 · 模板管理 · 安全预览（独立前端存储，隔离业务数据）",
     "desktop_11_designer",
     ["三栏布局：左=模板与参数、中=实时预览（桌面/平板/手机）、右=组件与布局属性",
      "可编辑页面背景、侧边栏、卡片、主强调色、辅助色、字体颜色，修改即时反映到预览",
      "模板管理：新建、复制、重命名、切换、删除、导出导入；默认模板保护、异常导入防护",
      "导航模块显示/隐藏与上下排序实时驱动真实左侧导航",
      "未保存修改仅本次会话生效（临时预览），保存才写 localStorage；数据不写业务库"],
     [("编辑维度","6+"),("设备预览","3 档"),("存储隔离","是")]),
]

def section(m):
    aid, num, name, sub, code, points, metrics = m
    plist = "".join(f"<li>{p}</li>" for p in points)
    mlist = "".join(f'<div class="metric"><span class="mk">{k}</span><span class="mv">{v}</span></div>' for k,v in metrics)
    return f'''
    <section class="mod" id="{aid}">
      <div class="mod-head">
        <div class="mod-num">{num}</div>
        <div><h2>{name}</h2><p class="mod-sub">{sub}</p></div>
      </div>
      <figure class="shot">
        <img loading="lazy" src="{img(code)}" alt="{name}截图">
        <figcaption>{name} · 正式入口 :3001 实拍</figcaption>
      </figure>
      <div class="mod-body">
        <div class="mod-col">
          <h3>功能讲解</h3>
          <ul class="points">{plist}</ul>
        </div>
        <div class="mod-col">
          <h3>关键指标</h3>
          <div class="metrics">{mlist}</div>
        </div>
      </div>
    </section>'''

nav_items = "".join(f'<a href="#{m[0]}"><span>{m[1]}</span>{m[2]}</a>' for m in MODULES)
sections = "".join(section(m) for m in MODULES)

HTML = f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI 内容运营中心 V7.0 · 全面讲解报告</title>
<style>
:root{{
  --bg:#0b1220;--panel:#121c33;--card:#141f38;--line:#2a3a5c;--line2:#38507c;
  --text:#eaf1ff;--text2:#a9b8d6;--text3:#7891c3;--brand:#4f8bff;--accent:#7b6bff;
  --cyan:#22d3ee;--ok:#34d399;--warn:#fbbf24;--grad:linear-gradient(135deg,#4f8bff,#7b6bff);
}}
*{{margin:0;padding:0;box-sizing:border-box}}
body{{font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--text);line-height:1.7;font-size:15px}}
.wrap{{max-width:1120px;margin:0 auto;padding:0 24px}}
/* 顶部 */
.hero{{background:radial-gradient(1200px 500px at 50% -10%,rgba(79,139,255,.22),transparent),var(--bg);border-bottom:1px solid var(--line);padding:64px 0 44px}}
.hero .tag{{display:inline-block;font-size:12px;letter-spacing:2px;color:var(--cyan);border:1px solid var(--line2);border-radius:20px;padding:4px 14px;margin-bottom:20px}}
.hero h1{{font-size:40px;font-weight:800;letter-spacing:-.5px;line-height:1.25}}
.hero h1 .g{{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}}
.hero .lead{{color:var(--text2);font-size:16px;margin-top:14px;max-width:760px}}
.hero .meta{{display:flex;gap:12px;flex-wrap:wrap;margin-top:26px}}
.hero .meta span{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 15px;font-size:13px;color:var(--text2)}}
.hero .meta b{{color:var(--text);font-weight:700}}
/* 目录 */
.toc{{position:sticky;top:0;z-index:50;background:rgba(11,18,32,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}}
.toc .wrap{{display:flex;gap:6px;overflow-x:auto;padding-top:12px;padding-bottom:12px}}
.toc a{{white-space:nowrap;font-size:12.5px;color:var(--text2);text-decoration:none;padding:6px 12px;border:1px solid transparent;border-radius:8px;transition:.2s}}
.toc a:hover{{color:var(--text);background:var(--card);border-color:var(--line)}}
.toc a span{{color:var(--brand);font-weight:700;margin-right:5px}}
/* 通用 section */
.block{{padding:50px 0;border-bottom:1px solid var(--line)}}
.block h2.sec{{font-size:26px;font-weight:800;margin-bottom:8px;display:flex;align-items:center;gap:12px}}
.block h2.sec::before{{content:"";width:5px;height:24px;border-radius:4px;background:var(--grad)}}
.block .desc{{color:var(--text2);margin-bottom:26px;max-width:820px}}
/* 概览卡 */
.overview{{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px}}
.ov{{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px}}
.ov .k{{font-size:12px;color:var(--text3);letter-spacing:.5px}}
.ov .v{{font-size:28px;font-weight:800;margin:8px 0 4px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}}
.ov .s{{font-size:12px;color:var(--text2)}}
/* 架构 */
.arch{{display:grid;grid-template-columns:1fr 1fr;gap:18px}}
.arch .box{{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:22px}}
.arch .box h3{{font-size:16px;margin-bottom:12px;color:var(--cyan)}}
.arch .box ul{{list-style:none}}
.arch .box li{{padding:7px 0;border-bottom:1px dashed var(--line);font-size:13.5px;color:var(--text2)}}
.arch .box li:last-child{{border:none}}
.arch .box li b{{color:var(--text)}}
/* 模块 */
.mod{{padding:46px 0;border-bottom:1px solid var(--line)}}
.mod-head{{display:flex;gap:16px;align-items:center;margin-bottom:20px}}
.mod-num{{font-size:15px;font-weight:800;color:var(--brand);background:var(--card);border:1px solid var(--line2);width:46px;height:46px;display:flex;align-items:center;justify-content:center;border-radius:12px;flex:none}}
.mod-head h2{{font-size:25px;font-weight:800}}
.mod-sub{{color:var(--text3);font-size:13px;margin-top:2px}}
.shot{{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:10px;margin-bottom:20px;overflow:hidden}}
.shot img{{width:100%;display:block;border-radius:8px;border:1px solid var(--line)}}
.shot figcaption{{text-align:center;font-size:12px;color:var(--text3);padding:10px 0 2px}}
.mod-body{{display:grid;grid-template-columns:1.6fr 1fr;gap:24px}}
.mod-col h3{{font-size:14px;color:var(--cyan);margin-bottom:12px;letter-spacing:.5px}}
.points{{list-style:none}}
.points li{{position:relative;padding:8px 0 8px 22px;color:var(--text2);font-size:14px;border-bottom:1px dashed var(--line)}}
.points li:last-child{{border:none}}
.points li::before{{content:"▸";position:absolute;left:2px;color:var(--brand);font-weight:700}}
.metrics{{display:flex;flex-direction:column;gap:10px}}
.metric{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 15px;display:flex;justify-content:space-between;align-items:center}}
.mk{{font-size:12.5px;color:var(--text3)}}
.mv{{font-size:15px;font-weight:700;color:var(--ok)}}
/* 设备/主题 */
.gallery{{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}}
.gal{{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:10px}}
.gal img{{width:100%;display:block;border-radius:8px;border:1px solid var(--line);max-height:620px;object-fit:contain;object-position:top;background:#0a101c}}
.gal p{{text-align:center;font-size:12.5px;color:var(--text2);padding:10px 0 2px}}
/* 真实性 */
.truth{{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--ok);border-radius:12px;padding:22px}}
.truth h3{{font-size:17px;margin-bottom:12px;color:var(--ok)}}
.truth ul{{list-style:none}}
.truth li{{padding:8px 0;color:var(--text2);font-size:14px}}
.truth li b{{color:var(--text)}}
/* 页脚 */
.foot{{padding:36px 0;text-align:center;color:var(--text3);font-size:12.5px}}
.foot b{{color:var(--brand)}}
@media(max-width:860px){{
  .arch,.mod-body,.gallery{{grid-template-columns:1fr}}
  .hero h1{{font-size:28px}}
}}
</style>
</head>
<body>

<div class="hero">
  <div class="wrap">
    <div class="tag">PRODUCT GUIDE · V7.0</div>
    <h1>AI 内容运营中心 <span class="g">V7.0</span><br>全面功能讲解</h1>
    <p class="lead">从经营驾驶舱到模板设计中心，逐一讲解 11 个功能模块的真实能力、数据来源与使用方式。所有截图取自正式入口 :3001，与线上部署版本一致。</p>
    <div class="meta">
      <span>定位：<b>经营查看 / 监督中心（只读）</b></span>
      <span>本地：<b>http://127.0.0.1:3001</b></span>
      <span>线上：<b>wechat-ops-center.vercel.app</b></span>
      <span>报告日期：<b>2026-12-05</b></span>
    </div>
  </div>
</div>

<nav class="toc"><div class="wrap">{nav_items}</div></nav>

<div class="wrap">

  <section class="block" id="overview">
    <h2 class="sec">系统概览</h2>
    <p class="desc">V7 是微信公众号「AI工具研究所」的经营查看中心。它把分散在多个数据源的真实经营信息，聚合成一个统一、只读、可视化的工作台。下面是当前真实业务数据的快照。</p>
    <div class="overview">
      <div class="ov"><div class="k">公众号粉丝</div><div class="v">15</div><div class="s">目标 100 · 15%</div></div>
      <div class="ov"><div class="k">近30天阅读</div><div class="v">421</div><div class="s">滑动窗口</div></div>
      <div class="ov"><div class="k">网站已发布</div><div class="v">36</div><div class="s">真实回执判定</div></div>
      <div class="ov"><div class="k">内容总数</div><div class="v">40</div><div class="s">全量归档</div></div>
      <div class="ov"><div class="k">待发布草稿</div><div class="v">7</div><div class="s">等待 OWNER 发表</div></div>
      <div class="ov"><div class="k">登录态</div><div class="v">在线</div><div class="s">LOGGED_IN</div></div>
    </div>
  </section>

  <section class="block" id="arch">
    <h2 class="sec">架构与数据边界</h2>
    <p class="desc">V7 只做「看」与「监督」，不做「写」与「执行」。后端、数据库、授权、采集与业务 API 全部沿用原有 V6.1 系统，V7 仅替换前端呈现层。</p>
    <div class="arch">
      <div class="box">
        <h3>数据从哪里来</h3>
        <ul>
          <li><b>本地 3001：</b>同源 /api/app，后端实时 collect 真实数据</li>
          <li><b>线上 Vercel：</b>/api 不可用时回退已提交的 raw 业务快照（与 V6 同口径）</li>
          <li><b>数据源：</b>后台快照、粉丝观测、草稿、教程回执、周报、简报、计划等真实 JSON</li>
          <li><b>缺失处理：</b>如实标注待补采 / 数据不足，不填 0、不造趋势</li>
        </ul>
      </div>
      <div class="box">
        <h3>边界与隔离</h3>
        <ul>
          <li><b>只读：</b>11 模块均为只读呈现，无自动发表、无自动部署</li>
          <li><b>人工发布：</b>公众号草稿由 OWNER 人工审核发表，本中心不代发</li>
          <li><b>模板隔离：</b>模板/主题存独立 localStorage，不写业务数据库</li>
          <li><b>版本分离：</b>产品版本 V7.0 与真实后端版本 V6.1 分别标注</li>
        </ul>
      </div>
    </div>
  </section>

  <section class="block" id="modules">
    <h2 class="sec">11 个功能模块详解</h2>
    <p class="desc">逐一打开每个模块，配真实截图与功能讲解。点击顶部目录可快速跳转。</p>
  </section>

  {sections}

  <section class="block" id="devices">
    <h2 class="sec">多设备与主题适配</h2>
    <p class="desc">V7 支持桌面 / 平板 / 手机三档自适应布局，并提供深色与浅色主题。以下内容在窄屏下自动重排为单列，表格在卡片内横向滚动，不产生页面级溢出。</p>
    <div class="gallery">
      <div class="gal"><img loading="lazy" src="{img('tablet_01_dashboard')}" alt="平板驾驶舱"><p>平板 768×1024 · 经营驾驶舱</p></div>
      <div class="gal"><img loading="lazy" src="{img('phone_01_dashboard')}" alt="手机驾驶舱"><p>手机 390×844 · 经营驾驶舱</p></div>
      <div class="gal"><img loading="lazy" src="{img('phone_05_wechat')}" alt="手机公众号运营"><p>手机 390×844 · 公众号运营（表格区内滚动）</p></div>
      <div class="gal"><img loading="lazy" src="{img('phone_11_designer')}" alt="手机模板设计中心"><p>手机 390×844 · 模板设计中心</p></div>
      <div class="gal"><img loading="lazy" src="{img('light_01_dashboard')}" alt="浅色驾驶舱"><p>浅色主题 · 经营驾驶舱</p></div>
      <div class="gal"><img loading="lazy" src="{img('light_11_designer')}" alt="浅色模板设计中心"><p>浅色主题 · 模板设计中心</p></div>
    </div>
  </section>

  <section class="block" id="truth">
    <h2 class="sec">数据真实性与安全</h2>
    <div class="truth">
      <h3>✓ 已验证的真实性口径</h3>
      <ul>
        <li><b>页面 KPI 与真实 API 完全一致：</b>粉丝 15 / 阅读 421 / 已发布 36 / 内容 40 / 待发布 7。</li>
        <li><b>不虚构图表：</b>无历史数据的图表显示「数据不足」空态，不绘制误导性趋势线。</li>
        <li><b>发布状态严格区分：</b>网站 PUBLISHED 只算网站侧，公众号发表需真实回执，二者互不推断。</li>
        <li><b>模板配置隔离：</b>存于独立 localStorage（v7ops.*），不写 data/appdata.json，与业务数据完全隔离。</li>
        <li><b>无自动发表：</b>公众号发布由 OWNER 人工决定，系统不提供任何自动发表入口。</li>
        <li><b>验收全通过：</b>11 模块 × 3 视口 + 模板链路 + 16 个 API，本地与线上均 PASS，0 页面错误。</li>
      </ul>
    </div>
  </section>

  <div class="foot">
    <p>AI 内容运营中心 V7.0 · 全面讲解报告　|　预览地址 <b>http://127.0.0.1:3001/</b>　|　线上 <b>wechat-ops-center.vercel.app</b></p>
    <p style="margin-top:6px">截图取自正式入口 :3001 · 生成于 2026-12-05 · 自包含单文件报告</p>
  </div>

</div>
</body>
</html>'''

out = os.path.join(ROOT, "V7_全面讲解报告.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(HTML)
print("SAVED ->", out)
print("SIZE  ->", round(os.path.getsize(out)/1024/1024, 2), "MB")
