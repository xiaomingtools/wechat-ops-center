# -*- coding: utf-8 -*-
"""只读：从后台内容分析页源码/接口提取逐日阅读数组。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))
res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "error": None}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    api_hits = []
    def on_resp(rsp):
        u = rsp.url
        if any(w in u for w in ["analysis", "report", "read", "trend"]) and "mp.weixin.qq.com" in u:
            api_hits.append({"url": u.split("token=")[0][-110:], "status": rsp.status})
    pg.on("response", on_resp)
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(2000)
        links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
        ca = next((x for x in links if "内容分析" in x["t"]), None)
        href = ca["h"] if ca else "/misc/appmsganalysis?action=report&type=daily_v2"
        if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
        pg.goto(href, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(4000)
        res["api_hits"] = api_hits[:20]
        # 查页面JS变量里的逐日数据
        src = pg.content()
        m = re.findall(r"(?:reads|read_num|readUser|readuser|data_list|categories)\s*[:=]\s*(\[[^\]]{20,600}\])", src)
        res["js_arrays"] = m[:8]
        # 找含数字的日期序列片段
        m2 = re.findall(r"2026-1[12]-\d{2}[^\n]{0,120}", src)
        res["date_fragments"] = m2[:10]
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()
out = OUT / "23_backend_reads_source.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"])
print("api_hits:", json.dumps(res.get("api_hits", []), ensure_ascii=False)[:800])
print("js_arrays:", json.dumps(res.get("js_arrays", []), ensure_ascii=False)[:600])
