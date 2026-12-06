# -*- coding: utf-8 -*-
"""只读：监听后台内容分析页的数据接口响应，抓逐日阅读趋势 JSON。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))
res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "error": None, "api_bodies": []}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    async def grab(rsp):
        u = rsp.url
        if "tendency" in u or "trend" in u or ("appmsganalysis" in u and "report" not in u):
            try:
                body = await rsp.text()
                if len(body) > 50:
                    res["api_bodies"].append({"url": u.split("token=")[0][-100:], "len": len(body), "body": body[:3000]})
            except: pass
    pg.on("response", lambda r: p._loop.create_task(grab(r)) if hasattr(p, '_loop') else None)
    # 用更简单方式：page.on("response") 同步回调里不能 await，改用 pg.expect_response
    res["api_bodies"] = []
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(2000)
        links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
        ca = next((x for x in links if "内容分析" in x["t"]), None)
        href = ca["h"] if ca else "/misc/appmsganalysis?action=report&type=daily_v2"
        if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
        with pg.expect_response(lambda r: "tendency" in r.url, timeout=20000) as ri:
            pg.goto(href, wait_until="domcontentloaded", timeout=45000)
        rsp = ri.value
        body = rsp.text()
        res["tendency_url"] = rsp.url.split("token=")[0][-100:]
        res["tendency_body"] = body[:4000]
        pg.wait_for_timeout(2000)
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()
out = OUT / "24_backend_tendency.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"])
print("tendency_url:", res.get("tendency_url"))
print("body:", (res.get("tendency_body") or "")[:2000])
