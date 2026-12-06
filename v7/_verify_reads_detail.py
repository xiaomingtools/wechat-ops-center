# -*- coding: utf-8 -*-
"""只读：后台内容分析页点击"最近 7 天"，抓逐日阅读明细表，抽3天核对。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))

res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "method": "只读点击内容分析-最近7天，抓明细表", "error": None}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(2000)
        # 直接进内容分析
        pg.goto("https://mp.weixin.qq.com/cgi-bin/content_analysis?action=index", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3000)
        body = pg.inner_text("body")
        res["url"] = pg.url.split("token=")[0][-90:]
        res["body_head"] = body[:1500]
        # 点击"最近 7 天"
        clicked = False
        for sel in ["text=最近 7 天", "text=最近7天"]:
            el = pg.query_selector(sel)
            if el:
                el.click(); clicked = True; pg.wait_for_timeout(2500); break
        res["clicked_7d"] = clicked
        body2 = pg.inner_text("body")
        res["body_after_7d"] = body2[:2000]
        # 抓表格
        tables = pg.eval_on_selector_all("table", """els=>els.map(t=>Array.from(t.querySelectorAll('tr')).map(r=>Array.from(r.querySelectorAll('th,td')).map(c=>(c.innerText||'').trim()).filter(Boolean)))""")
        res["tables"] = [t[:12] for t in tables if t][:6]
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()

out = OUT / "22_backend_reads_7d.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"], "clicked=", res.get("clicked_7d"))
print("tables:", json.dumps(res.get("tables", []), ensure_ascii=False)[:1500])
