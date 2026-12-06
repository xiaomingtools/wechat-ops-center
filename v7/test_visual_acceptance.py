# -*- coding: utf-8 -*-
"""V7.0 最终视觉验收：Playwright 真实浏览器 × 三档视口 × 11 模块。
- 每模块截「视口视图」与「完整内容」两类图，保存 v7/visual_shots/
- DOM 层检查：横向溢出、文本溢出、卡片高度异常、空状态、按钮可见性、
  导航可点击、图表空态、内容区高度/滚动
- 模板切换（light）后对关键模块复截，检查主题视觉统一性
结果写入 v7/ACCEPTANCE_results/07_visual.json
"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3101"
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "visual_shots")
RES = os.path.join(HERE, "ACCEPTANCE_results")
os.makedirs(SHOTS, exist_ok=True)
os.makedirs(RES, exist_ok=True)

PAGES = [
    ("dashboard", "经营驾驶舱"), ("production", "内容生产中心"),
    ("planning", "选题策划中心"), ("assets", "内容资产库"),
    ("wechat", "公众号运营"), ("website", "网站运营"),
    ("analytics", "数据分析"), ("monitoring", "系统监控"),
    ("automation", "自动化任务"), ("settings", "系统设置"),
    ("designer", "模板设计中心"),
]
VIEWPORTS = [
    ("desktop", {"width": 1440, "height": 900}),
    ("tablet", {"width": 768, "height": 1024}),
    ("phone", {"width": 390, "height": 844}),
]

# DOM 视觉检查：返回每模块的结构化指标（不修改 DOM）
CHECK_JS = r"""() => {
  const work = document.getElementById('work');
  const pageEl = work.querySelector('.page') || work;
  const wr = work.getBoundingClientRect();
  const KEYSEL = '.card,.kpi,.grid,.toolbar,.page-head,.empty,.seg,.chip,.badge,'+
                 '.tbl-wrap,.imgbox,button,.btn,h1,h2,h3,.ch,.pager';
  const inScrollable = el => {
    let p = el.parentElement;
    while (p && p !== work) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowX)) return true;  // 表格内横向滚动，属合理
      p = p.parentElement;
    }
    return false;
  };
  const over = [];
  pageEl.querySelectorAll(KEYSEL).forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width>0 && r.right > wr.right + 3 && el.offsetParent !== null && !inScrollable(el)) {
      over.push({t:el.tagName, c:String(el.className||'').slice(0,32), r:Math.round(r.right-wr.right)});
    }
  });
  const clipped = [];
  pageEl.querySelectorAll('h1,h2,h3,.lab,.val,.sub,.em-t,.em-s,.badge,.tag,.lbl').forEach(el => {
    if (el.children.length===0 && el.clientWidth>0 && el.scrollWidth > el.clientWidth+2) {
      clipped.push({t:el.tagName, txt:(el.textContent||'').trim().slice(0,28), over:el.scrollWidth-el.clientWidth});
    }
  });
  const cards = [...pageEl.querySelectorAll('.card,.kpi')]
    .filter(el=>!el.closest('.td-frame,.td-preview,[class*=td-frame]'))  // 排除设计器预览模拟器内的示意卡
    .map(el=>{ const r=el.getBoundingClientRect(); return {h:Math.round(r.height), w:Math.round(r.width)}; });
  const tiny = cards.filter(c=>c.h<28 || c.w<60);
  const huge = cards.filter(c=>c.h>1800);
  const btns = [...pageEl.querySelectorAll('button,.btn')];
  const hiddenBtns = btns.filter(b=>b.offsetWidth<4 || b.offsetHeight<4).length;
  const empties = [...pageEl.querySelectorAll('.empty .em-t')].map(x=>(x.textContent||'').trim());
  const navItems = [...document.querySelectorAll('#navScroll .nav-item')];
  const navClickable = navItems.filter(x=>typeof x.onclick==='function').length;
  const charts = pageEl.querySelectorAll('svg.chart,.chart').length;
  const svgShapes = pageEl.querySelectorAll('svg.chart path,svg.chart polyline,svg.chart rect,svg.chart circle').length;
  const docScrollW = document.documentElement.scrollWidth;
  const docClientW = document.documentElement.clientWidth;
  return {
    viewport: {w: window.innerWidth, h: window.innerHeight},
    workScrollW: work.scrollWidth, workClientW: work.clientWidth,
    workScrollH: work.scrollHeight, workClientH: work.clientHeight,
    docOverflowX: docScrollW - docClientW,
    contentHeight: Math.round(pageEl.getBoundingClientRect().height),
    overflowElems: over.slice(0,10), overflowCount: over.length,
    clippedTexts: clipped.slice(0,8), clippedCount: clipped.length,
    cardCount: cards.length, tinyCards: tiny, hugeCards: huge,
    btnCount: btns.length, hiddenBtns,
    emptyNotices: empties.slice(0,8),
    chartCount: charts, svgShapeCount: svgShapes,
    navItemCount: navItems.length, navClickable,
    title: (pageEl.querySelector('.page-head h1')||{}).textContent || '',
    textLen: (pageEl.textContent||'').trim().length,
  };
}"""

res = {"viewport_runs": {}, "theme_switch": {}, "page_errors": [], "summary": {}}

with sync_playwright() as p:
    browser = p.chromium.launch()
    for dev, vp in VIEWPORTS:
        ctx = browser.new_context(viewport=vp, device_scale_factor=1)
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/index.html", wait_until="networkidle")
        pg.wait_for_timeout(1000)
        run = {"viewport": vp, "pages": {}, "errors": []}
        for idx, (route, name) in enumerate(PAGES, 1):
            try:
                pg.evaluate("r => { window.location.hash = '#' + r; }", route)
                pg.wait_for_timeout(650)
                info = pg.evaluate(CHECK_JS)
                base = f"{dev}_{idx:02d}_{route}"
                # 视口视图（真实用户所见）
                pg.screenshot(path=os.path.join(SHOTS, base + "_view.png"))
                # 完整内容：临时展开内部滚动容器后全页截图
                pg.evaluate("""() => {
                  const w=document.getElementById('work'), a=document.getElementById('app'), b=document.body;
                  w.dataset._ov=w.style.overflow; w.dataset._h=w.style.height;
                  a.dataset._h=a.style.height; b.dataset._ov=b.style.overflow;
                  w.style.overflow='visible'; w.style.height='auto';
                  a.style.height='auto'; b.style.overflow='visible';
                }""")
                pg.wait_for_timeout(200)
                pg.screenshot(path=os.path.join(SHOTS, base + "_full.png"), full_page=True)
                pg.evaluate("""() => {
                  const w=document.getElementById('work'), a=document.getElementById('app'), b=document.body;
                  w.style.overflow=w.dataset._ov||''; w.style.height=w.dataset._h||'';
                  a.style.height=a.dataset._h||''; b.style.overflow=b.dataset._ov||'';
                }""")
                info["shots"] = {"view": base + "_view.png", "full": base + "_full.png"}
                run["pages"][name] = info
            except Exception as e:
                run["pages"][name] = {"error": str(e)}
        run["errors"] = errs
        res["viewport_runs"][dev] = run
        ctx.close()

    # ── 模板切换视觉统一性：light 主题下复截关键模块 ──
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()
    lerrs = []
    pg.on("pageerror", lambda e: lerrs.append(str(e)))
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(900)
    applied = pg.evaluate("""() => {
      if (typeof TemplateStore==='undefined') return {ok:false, reason:'TemplateStore missing'};
      const t = TemplateStore.applyTheme('light');
      return {ok:true, theme: document.body.dataset.theme,
              current: (typeof TemplateStore.current==='function')?TemplateStore.current():null,
              bodyBg: getComputedStyle(document.body).backgroundColor};
    }""")
    res["theme_switch"]["applied"] = applied
    tpages = {}
    for route, name in [("dashboard","经营驾驶舱"),("production","内容生产中心"),
                        ("analytics","数据分析"),("designer","模板设计中心")]:
        try:
            pg.evaluate("r => { window.location.hash = '#' + r; }", route)
            pg.wait_for_timeout(600)
            snap = pg.evaluate("""() => ({
              theme: document.body.dataset.theme,
              bodyBg: getComputedStyle(document.body).backgroundColor,
              cardBg: (()=>{const c=document.querySelector('.card,.kpi');return c?getComputedStyle(c).backgroundColor:null})(),
              title: (document.querySelector('.page-head h1')||{}).textContent||''
            })""")
            shot = "light_desktop_" + route + ".png"
            pg.screenshot(path=os.path.join(SHOTS, shot))
            tpages[name] = dict(snap, shot=shot)
        except Exception as e:
            tpages[name] = {"error": str(e)}
    res["theme_switch"]["pages"] = tpages
    res["theme_switch"]["errors"] = lerrs
    browser.close()

# ── 汇总判定 ──
issues = []
for dev, run in res["viewport_runs"].items():
    for name, info in run["pages"].items():
        if "error" in info:
            issues.append(f"[{dev}/{name}] 截图异常: {info['error']}")
            continue
        if info.get("overflowCount", 0) > 0:
            issues.append(f"[{dev}/{name}] 横向溢出 {info['overflowCount']} 处")
        if info.get("docOverflowX", 0) > 2:
            issues.append(f"[{dev}/{name}] 文档横向滚动 {info['docOverflowX']}px")
        if info.get("tinyCards"):
            issues.append(f"[{dev}/{name}] 卡片高度异常 {len(info['tinyCards'])} 个")
        if info.get("hiddenBtns", 0) > 0:
            issues.append(f"[{dev}/{name}] 不可见按钮 {info['hiddenBtns']} 个")
        if info.get("navClickable", 0) < info.get("navItemCount", 0):
            issues.append(f"[{dev}/{name}] 导航项不可点击 {info['navItemCount']-info['navClickable']} 个")
        if info.get("textLen", 0) < 200:
            issues.append(f"[{dev}/{name}] 内容过少({info['textLen']}字)，疑似空白")
    if run["errors"]:
        issues.append(f"[{dev}] pageerror: {run['errors'][:3]}")
if res["theme_switch"].get("errors"):
    issues.append("light 主题 pageerror: " + str(res["theme_switch"]["errors"][:3]))
bgs = set(v.get("bodyBg") for v in res["theme_switch"].get("pages", {}).values() if "bodyBg" in v)
if len(bgs) > 1:
    issues.append("light 主题各模块 body 背景不一致: " + str(bgs))
res["summary"] = {"issues": issues, "issue_count": len(issues),
                  "shots_dir": "v7/visual_shots"}

out = os.path.join(RES, "07_visual.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
print("SAVED ->", out)
print("ISSUES:", len(issues))
for x in issues:
    print(" -", x)
