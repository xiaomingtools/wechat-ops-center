# -*- coding: utf-8 -*-
"""浏览器实测所有时间图表 X 轴标签顺序（左→右），判断是否左旧右新。只读。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
TZ = datetime.timezone(datetime.timedelta(hours=7))

# 各模块的路由（从 shell.js 约定）
MODULES = ["dashboard", "analytics", "production", "monitoring"]

result = {"checked_at": datetime.datetime.now(TZ).isoformat(), "charts": []}

def date_key(s):
    s = (s or "").strip()
    m = re.search(r"(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        return tuple(int(x) for x in m.groups())
    m = re.search(r"^(\d{1,2})-(\d{1,2})$", s)  # MM-DD
    if m:
        return (2026, int(m.group(1)), int(m.group(2)))
    m = re.search(r"(\d{1,2})月(\d{1,2})", s)
    if m:
        return (2026, int(m.group(1)), int(m.group(2)))
    return None

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    pg = browser.new_page(viewport={"width": 1440, "height": 1100})
    for mod in MODULES:
        try:
            pg.goto(f"{BASE}/#{mod}", wait_until="networkidle", timeout=30000)
            pg.wait_for_timeout(1200)
        except Exception:
            pg.goto(f"{BASE}/", wait_until="domcontentloaded", timeout=30000)
            pg.evaluate(f"(m)=>{{location.hash=m}}", mod)
            pg.wait_for_timeout(1500)
        # 也尝试点击导航
        nav = pg.query_selector_all(f'[data-route="{mod}"], a[href="#{mod}"]')
        for x in nav:
            try:
                x.click(); pg.wait_for_timeout(800); break
            except Exception:
                pass
        # 抓所有 svg.chart 的标题+标签
        charts = pg.evaluate("""()=>Array.from(document.querySelectorAll('svg.chart')).map((svg,i)=>{
            const card=svg.closest('.card');
            const h=card?card.querySelector('h3'):null;
            const texts=Array.from(svg.querySelectorAll('text')).map(t=>(t.textContent||'').trim());
            return {i,title:h?(h.textContent||'').trim():'',labels:texts};
        })""")
        for c in charts:
            labels = c["labels"]
            dks = [date_key(x) for x in labels]
            valid = [d for d in dks if d]
            direction = "未知"
            if len(valid) >= 2 and all(valid[i] is not None for i in range(len(valid))):
                if valid[0] < valid[-1]:
                    direction = "左旧右新 ✅"
                elif valid[0] > valid[-1]:
                    direction = "左新右旧 ❌"
                else:
                    direction = "同日/无法判定"
            result["charts"].append({"module": mod, "title": c["title"], "labels": labels,
                                      "direction": direction, "date_keys": [str(x) for x in dks]})
    browser.close()

out = OUT / "17_chart_direction.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name)
for c in result["charts"]:
    print(f"[{c['module']}] {c['title']}: {c['direction']}  labels(前6)={c['labels'][:6]}")
