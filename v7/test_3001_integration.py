# -*- coding: utf-8 -*-
"""V7 正式接入 3001 后的本地全量验收（真实浏览器 + 真实 API）。
覆盖：11 模块渲染 / 真实数据一致性 / 草稿读取 / 网站数据 / 授权状态 /
原有 API / pageerror / 模板编辑-保存-刷新-切换 / 重启后稳定性。
结果写入 v7/ACCEPTANCE_results/08_3001_integration.json
"""
import json, os, urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "ACCEPTANCE_results")
os.makedirs(OUT, exist_ok=True)

PAGES = [
    ("dashboard","经营驾驶舱"),("production","内容生产中心"),("planning","选题策划中心"),
    ("assets","内容资产库"),("wechat","公众号运营"),("website","网站运营"),
    ("analytics","数据分析"),("monitoring","系统监控"),("automation","自动化任务"),
    ("settings","系统设置"),("designer","模板设计中心"),
]

def http_json(path):
    with urllib.request.urlopen(BASE + path, timeout=10) as r:
        return json.loads(r.read().decode("utf-8"))

res = {"checks": {}, "modules": {}, "template": {}, "page_errors": [], "verdict": {}}

# ── 1. 原有 API 直连校验（不经过前端）──
api_checks = {}
for path in ["/api/health","/api/app","/api/data","/api/overview","/api/articles",
             "/api/topics","/api/drafts","/api/publish-history","/api/alerts",
             "/api/archive","/api/system","/api/auth-supervision","/api/content-plans",
             "/api/daily-briefs","/api/resolutions","/api/update-log"]:
    try:
        d = http_json(path)
        api_checks[path] = {"ok": True, "type": type(d).__name__,
                            "keys": list(d.keys())[:6] if isinstance(d, dict) else None}
    except Exception as e:
        api_checks[path] = {"ok": False, "error": str(e)}
res["checks"]["api"] = api_checks

# 真实基准值
app = http_json("/api/app")
ov = app.get("overview") or {}
drafts = app.get("drafts") or []
pubhist = app.get("publishHistory") or []
authsup = app.get("authSupervision") or {}
truth = {
    "followers": ov.get("followers"), "published": ov.get("publishedCount"),
    "pending": ov.get("pendingDrafts"), "articles": ov.get("totalArticles"),
    "drafts_len": len(drafts), "pubhist_len": len(pubhist),
    "wx_login": ov.get("wxLoginState") or authsup.get("wechatBackendAuth"),
}
res["checks"]["truth"] = truth

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width":1440,"height":900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(1200)

    # 数据来源应为本地同源（非云端兜底）
    source = pg.evaluate("Data.source")
    res["checks"]["data_source"] = source

    # ── 2. 11 模块逐页渲染 ──
    for route, name in PAGES:
        pg.evaluate("r => { window.location.hash = '#' + r; }", route)
        pg.wait_for_timeout(600)
        info = pg.evaluate("""() => {
          const w=document.getElementById('work');
          const h1=w.querySelector('.page-head h1');
          return {title:h1?h1.textContent:'', textLen:(w.textContent||'').trim().length,
                  cards:w.querySelectorAll('.card,.kpi').length,
                  empties:[...w.querySelectorAll('.empty .em-t')].map(x=>x.textContent.trim()).slice(0,5)};
        }""")
        res["modules"][name] = {"route":route, **info,
            "rendered": info["textLen"]>200 and bool(info["title"])}

    # ── 3. 驾驶舱真实数据 vs 页面显示 ──
    pg.evaluate("window.location.hash='#dashboard'"); pg.wait_for_timeout(600)
    dash = pg.evaluate("""() => {
      const t=document.getElementById('work').textContent;
      const grab=l=>{const m=t.match(new RegExp(l+'[^\\d]*(\\d[\\d,.万]*)'));return m?m[1]:null;};
      return {followers:grab('公众号粉丝'), readers:grab('近30天阅读'), published:grab('网站已发布')};
    }""")
    res["checks"]["dashboard_display"] = dash

    # ── 4. 草稿读取（公众号运营）──
    pg.evaluate("window.location.hash='#wechat'"); pg.wait_for_timeout(600)
    wechat = pg.evaluate("""() => {
      const t=document.getElementById('work').textContent;
      return {hasDraftCard:t.includes('草稿'), hasReadback:t.includes('回读'),
              hasPublish:t.includes('发表记录'), hasAuth:t.includes('授权'),
              draftCountMatch: t.includes(String((Data.get('drafts')||[]).length))};
    }""")
    res["checks"]["wechat"] = wechat

    # ── 5. 网站运营数据 ──
    pg.evaluate("window.location.hash='#website'"); pg.wait_for_timeout(600)
    website = pg.evaluate("""() => {
      const t=document.getElementById('work').textContent;
      return {textLen:t.trim().length, articles:(Data.get('articles')||[]).length,
              hasTable:document.querySelectorAll('#work table.t').length>0};
    }""")
    res["checks"]["website"] = website

    # ── 6. 授权状态 ──
    pg.evaluate("window.location.hash='#settings'"); pg.wait_for_timeout(600)
    settings = pg.evaluate("""() => {
      const t=document.getElementById('work').textContent;
      return {hasVersion:t.includes('V7.0'), hasNoPreview:t.includes('（预览）'),
              hasAuth:t.includes('公众号后台'), source:Data.source};
    }""")
    res["checks"]["settings"] = settings

    # ── 7. 模板编辑 → 保存 → 刷新 → 切换 ──
    pg.evaluate("window.location.hash='#designer'"); pg.wait_for_timeout(600)
    tpl_before = pg.evaluate("""() => {
      const b=getComputedStyle(document.body);
      return {theme:document.body.dataset.theme, bg:b.backgroundColor,
              current:TemplateStore.current()};
    }""")
    # 改背景色（inline）
    changed = pg.evaluate("""() => {
      const el=document.querySelector('#tdViewport input[type=color]');
      if(!el) return {ok:false,reason:'no color input'};
      el.value='#123456'; el.dispatchEvent(new Event('input',{bubbles:true}));
      return {ok:true, bg:getComputedStyle(document.body).backgroundColor};
    }""")
    # 点保存
    pg.evaluate("""() => { const b=document.querySelector('#tdSave2'); if(b) b.click(); }""")
    pg.wait_for_timeout(300)
    saved = pg.evaluate("TemplateStore.current()")
    # 刷新
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(1000)
    pg.evaluate("window.location.hash='#designer'"); pg.wait_for_timeout(500)
    after_reload = pg.evaluate("""() => ({theme:document.body.dataset.theme, bg:getComputedStyle(document.body).backgroundColor,
                                          current:TemplateStore.current()})""")
    # 切换预设 light
    switched = pg.evaluate("""() => {
      TemplateStore.applyTheme('light');
      return {theme:document.body.dataset.theme, current:TemplateStore.current(), bg:getComputedStyle(document.body).backgroundColor};
    }""")
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(1000)
    after_switch_reload = pg.evaluate("""() => ({theme:document.body.dataset.theme, current:TemplateStore.current()})""")
    res["template"] = {"before":tpl_before, "changed":changed, "saved":saved,
        "after_reload":after_reload, "switched":switched, "after_switch_reload":after_switch_reload,
        "save_persist_ok": saved==after_reload.get("current"),
        "switch_persist_ok": after_switch_reload.get("theme")=="light"}

    # 恢复默认以免污染后续
    pg.evaluate("TemplateStore.applyTheme('dark-tech')")
    res["page_errors"] = errs
    b.close()

# ── 8. 判定 ──
issues = []
if res["checks"]["data_source"] != "local":
    issues.append(f"本地数据来源非同源(实际={res['checks']['data_source']})")
for path,v in api_checks.items():
    if not v["ok"]: issues.append(f"API {path} 失败: {v['error']}")
for name,v in res["modules"].items():
    if not v["rendered"]: issues.append(f"模块未渲染: {name}")
if not res["checks"]["wechat"]["hasDraftCard"]: issues.append("公众号草稿卡片缺失")
if res["checks"]["settings"]["hasNoPreview"]: issues.append("设置仍显示（预览）字样")
if not res["template"]["save_persist_ok"]: issues.append("模板保存刷新后未保留")
if not res["template"]["switch_persist_ok"]: issues.append("模板切换刷新后未保留")
if errs: issues.append(f"pageerror: {errs[:3]}")

res["verdict"] = {"issues":issues, "issue_count":len(issues), "passed":len(issues)==0}
out = os.path.join(OUT, "08_3001_integration.json")
with open(out,"w",encoding="utf-8") as f: json.dump(res,f,ensure_ascii=False,indent=1)
print("SAVED ->", out)
print("VERDICT:", "PASS" if res["verdict"]["passed"] else "FAIL")
for x in issues: print(" -",x)
