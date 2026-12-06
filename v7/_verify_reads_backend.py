# -*- coding: utf-8 -*-
"""只读核对公众号后台阅读数据，抽3天与 dailyBriefs.yesterdayReads 对比。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))

res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "method": "只读打开公众号后台数据分析页，抓阅读序列",
       "logged_in": False, "pages": {}, "error": None}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(3000)
        res["logged_in"] = "token=" in pg.url
        if not res["logged_in"]:
            res["error"] = "登录态失效，需扫码"
        else:
            links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
            data_menu = [x for x in links if any(w in x["t"] for w in ["数据分析", "内容分析", "用户分析"])]
            res["data_menus"] = data_menu[:8]
            for label, keys in [("内容分析", ["内容分析"]), ("用户分析", ["用户分析"])]:
                target = next((x for x in data_menu if label in x["t"]), None)
                if not target:
                    res["pages"][label] = {"found": False}
                    continue
                href = target["h"]
                if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
                pg.goto(href, wait_until="domcontentloaded", timeout=45000)
                pg.wait_for_timeout(4000)
                body = pg.inner_text("body")
                res["pages"][label] = {"found": True, "url_tail": pg.url.split("token=")[0][-80:],
                                       "body_len": len(body), "body": body[:3000]}
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()

out = OUT / "21_backend_reads.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "logged_in=", res["logged_in"], "error=", res["error"])
for label, v in res["pages"].items():
    print(label, "found=", v.get("found"), "len=", v.get("body_len"))
    if v.get("body"): print("  ", repr(v["body"][:500]))
