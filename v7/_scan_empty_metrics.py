# -*- coding: utf-8 -*-
"""扫描各模块显示"数据不足/缺失/0"的卡片，判断是否因字段名错误导致。只读。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
TZ = datetime.timezone(datetime.timedelta(hours=7))

MODULES = ["dashboard", "analytics", "production", "planning", "assets", "wechat",
           "website", "monitoring", "automation", "settings", "designer"]

result = {"checked_at": datetime.datetime.now(TZ).isoformat(), "modules": {}}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    pg = browser.new_page(viewport={"width": 1440, "height": 1100})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:150]))
    for mod in MODULES:
        pg.goto(f"{BASE}/", wait_until="networkidle", timeout=30000)
        pg.evaluate("(m)=>{location.hash='#'+m}", mod)
        pg.wait_for_timeout(900)
        r = pg.evaluate("""()=>{
          const cards=Array.from(document.querySelectorAll('.card'));
          const empty=cards.map(c=>{
            const h=c.querySelector('h3'); const title=h?(h.textContent||'').trim():'(无标题)';
            const em=c.querySelector('.empty');
            const emTxt=em?(em.textContent||'').trim().replace(/\\s+/g,' ').slice(0,80):null;
            const zeros=Array.from(c.querySelectorAll('.kpi .val')).filter(v=>v.textContent.trim()==='0').length;
            return {title,empty:emTxt,zeros};
          }).filter(x=>x.empty||x.zeros);
          return {empty};
        }""")
        result["modules"][mod] = r["empty"]
    result["page_errors"] = errs
    browser.close()

out = OUT / "19_empty_metrics_scan.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "page_errors=", len(result["page_errors"]))
for mod, cards in result["modules"].items():
    if cards:
        print(f"[{mod}]")
        for c in cards:
            print(f"   {c['title']}: empty={c['empty']} zeros={c['zeros']}")
