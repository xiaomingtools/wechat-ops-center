# -*- coding: utf-8 -*-
"""浏览器实测所有时间图表（含粉丝趋势）+ 截图。只读。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
SHOTS = OUT / "chart_shots"; SHOTS.mkdir(exist_ok=True)
TZ = datetime.timezone(datetime.timedelta(hours=7))

def dkey(s):
    s = (s or "").strip()
    m = re.match(r"(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m: return tuple(int(x) for x in m.groups())
    m = re.match(r"^(\d{1,2})-(\d{1,2})$", s)
    if m: return (2026, int(m.group(1)), int(m.group(2)))
    return None

result = {"checked_at": datetime.datetime.now(TZ).isoformat(), "charts": []}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    pg = browser.new_page(viewport={"width": 1440, "height": 1100})
    # 直接用 hash 路由逐个模块
    for mod in ["dashboard", "analytics"]:
        pg.goto(f"{BASE}/", wait_until="networkidle", timeout=30000)
        pg.evaluate("(m)=>{location.hash='#'+m}", mod)
        pg.wait_for_timeout(1500)
        # 遍历每张卡片，找标题含趋势/发布的
        cards = pg.evaluate("""()=>Array.from(document.querySelectorAll('.card')).map((c,i)=>{
            const h=c.querySelector('h3'); const title=h?(h.textContent||'').trim():'';
            const svg=c.querySelector('svg.chart');
            const labels=svg?Array.from(svg.querySelectorAll('text')).map(t=>(t.textContent||'').trim()):null;
            const empty=c.querySelector('.empty,.chart-empty,[data-empty]');
            return {i,title,labels,hasSvg:!!svg,emptyText:empty?(empty.textContent||'').trim().slice(0,40):null};
        })""")
        for c in cards:
            title = c["title"]
            if not any(w in title for w in ["趋势", "粉丝增长", "发布"]):
                continue
            labels = c["labels"] or []
            keys = [dkey(x) for x in labels]
            valid = [k for k in keys if k]
            direction = "N/A"
            if len(valid) >= 2:
                direction = "左旧右新 ✅" if valid[0] < valid[-1] else ("左新右旧 ❌" if valid[0] > valid[-1] else "同日/无法判定")
            entry = {"module": mod, "title": title, "hasSvg": c["hasSvg"],
                     "emptyText": c["emptyText"], "labels": labels, "direction": direction}
            result["charts"].append(entry)
            # 截图该卡片
            try:
                card_el = pg.query_selector_all(".card")[c["i"]]
                card_el.screenshot(path=str(SHOTS / f"{mod}_chart_{c['i']}.png"))
                entry["shot"] = f"chart_shots/{mod}_chart_{c['i']}.png"
            except Exception as e:
                entry["shot_err"] = str(e)[:80]
        pg.screenshot(path=str(SHOTS / f"{mod}_full.png"), full_page=True)
    browser.close()

out = OUT / "17b_chart_direction.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name)
for c in result["charts"]:
    print(f"[{c['module']}] {c['title']}: {c['direction']} hasSvg={c['hasSvg']} labels={c['labels'][:8]} shot={c.get('shot')}")
