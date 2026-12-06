# -*- coding: utf-8 -*-
"""只读：内容分析页从菜单进入，抓'最近7天'逐日阅读明细，抽3天核对。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))
res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "method": "只读菜单进入内容分析，抓最近7天/30天明细", "error": None}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(2500)
        links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
        ca = next((x for x in links if "内容分析" in x["t"]), None)
        href = ca["h"] if ca else "/misc/appmsganalysis?action=report&type=daily_v2"
        if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
        pg.goto(href, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        res["url_tail"] = pg.url.split("token=")[0][-80:]
        # 打印所有可点的时间按钮
        btns = pg.eval_on_selector_all("a,button,span,li", """els=>els.filter(e=>/最近\\s*7\\s*天|最近\\s*30\\s*天|昨日/.test(e.textContent||'')&&(e.textContent||'').length<12).map(e=>({tag:e.tagName,txt:(e.textContent||'').trim()})).slice(0,12)""")
        res["time_buttons"] = btns
        # 点最近7天
        clicked = False
        for sel in ["text=最近 7 天", "text=最近7天"]:
            el = pg.query_selector(sel)
            if el:
                try: el.click(); clicked = True; pg.wait_for_timeout(3000); break
                except: pass
        res["clicked_7d"] = clicked
        body = pg.inner_text("body")
        res["body"] = body[:3500]
        # 抓详细表格（若有）
        tables = pg.eval_on_selector_all("table", """els=>els.map(t=>Array.from(t.querySelectorAll('tr')).map(r=>Array.from(r.querySelectorAll('th,td')).map(c=>(c.innerText||'').trim()).filter(Boolean)))""")
        res["tables"] = [t[:15] for t in tables if t][:5]
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()
out = OUT / "22_backend_reads_7d.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"], "clicked=", res.get("clicked_7d"), "buttons=", res.get("time_buttons"))
print("tables:", json.dumps(res.get("tables", []), ensure_ascii=False)[:1200])
