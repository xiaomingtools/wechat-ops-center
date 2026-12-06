# -*- coding: utf-8 -*-
"""线上 Vercel V7 真实浏览器验收：raw 兜底取数 + 11 模块 + 模板 + 无报错。
结果写入 v7/ACCEPTANCE_results/10_vercel.json
"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "https://wechat-ops-center.vercel.app"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "ACCEPTANCE_results")
os.makedirs(OUT, exist_ok=True)

PAGES = [
    ("dashboard","经营驾驶舱"),("production","内容生产中心"),("planning","选题策划中心"),
    ("assets","内容资产库"),("wechat","公众号运营"),("website","网站运营"),
    ("analytics","数据分析"),("monitoring","系统监控"),("automation","自动化任务"),
    ("settings","系统设置"),("designer","模板设计中心"),
]

res = {"modules": {}, "checks": {}, "template": {}, "page_errors": [], "verdict": {}}

with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1440, "height": 900})
    pg = c.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/", wait_until="networkidle", timeout=45000)
    pg.wait_for_timeout(2500)

    source = pg.evaluate("Data.source")
    ov = pg.evaluate("Data.get('overview')||{}")
    res["checks"]["source"] = source
    res["checks"]["overview"] = {k: ov.get(k) for k in
        ["followers","publishedCount","pendingDrafts","totalArticles","wxLoginState"]}

    for route, name in PAGES:
        pg.evaluate("r => { window.location.hash='#'+r; }", route)
        pg.wait_for_timeout(600)
        info = pg.evaluate("""() => {
          const w=document.getElementById('work'); const h1=w.querySelector('.page-head h1');
          return {title:h1?h1.textContent:'', textLen:(w.textContent||'').trim().length,
                  cards:w.querySelectorAll('.card,.kpi').length};
        }""")
        res["modules"][name] = {"route":route, **info,
            "rendered": info["textLen"]>200 and bool(info["title"])}

    # 模板切换
    pg.evaluate("window.location.hash='#designer'"); pg.wait_for_timeout(600)
    pg.evaluate("TemplateStore.applyTheme('light')"); pg.wait_for_timeout(200)
    light = pg.evaluate("({theme:document.body.dataset.theme,current:TemplateStore.current()})")
    pg.reload(wait_until="networkidle", timeout=45000); pg.wait_for_timeout(2000)
    light_after = pg.evaluate("({theme:document.body.dataset.theme,current:TemplateStore.current()})")
    res["template"] = {"light":light, "light_after_reload":light_after,
        "switch_persist_ok": light_after["theme"]=="light"}

    res["page_errors"] = errs
    b.close()

issues = []
if res["checks"]["source"] != "cloud":
    issues.append(f"线上数据来源非云端兜底(实际={res['checks']['source']})")
if not res["checks"]["overview"].get("followers"):
    issues.append("线上未取到真实数据")
for name, v in res["modules"].items():
    if not v["rendered"]: issues.append(f"模块未渲染: {name}")
if not res["template"]["switch_persist_ok"]: issues.append("线上模板切换刷新后未保留")
if errs: issues.append(f"pageerror: {errs[:3]}")

res["verdict"] = {"issues":issues, "issue_count":len(issues), "passed":len(issues)==0}
out = os.path.join(OUT, "10_vercel.json")
with open(out,"w",encoding="utf-8") as f: json.dump(res,f,ensure_ascii=False,indent=1)
print("SAVED ->", out)
print("VERDICT:", "PASS" if res["verdict"]["passed"] else "FAIL")
for x in issues: print(" -",x)
