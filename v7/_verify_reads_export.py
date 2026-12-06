# -*- coding: utf-8 -*-
"""只读：内容分析页点'下载数据明细'，捕获导出文件（逐日阅读明细）。"""
import json, datetime, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
DL = OUT / "backend_export"; DL.mkdir(exist_ok=True)
TZ = datetime.timezone(datetime.timedelta(hours=7))
res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "error": None, "files": []}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, viewport={"width": 1440, "height": 1100},
                                               accept_downloads=True)
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(2500)
        if "token=" not in pg.url:
            res["error"] = "登录态失效，需扫码"
        else:
            links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
            ca = next((x for x in links if "内容分析" in x["t"]), None)
            href = ca["h"] if ca else "/misc/appmsganalysis?action=report&type=daily_v2"
            if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
            pg.goto(href, wait_until="domcontentloaded", timeout=45000)
            pg.wait_for_timeout(4000)
            # 找下载按钮
            cand = pg.query_selector_all("text=下载数据明细") + pg.query_selector_all("a:has-text('下载')")
            res["download_btns"] = len(cand)
            if cand:
                with pg.expect_download(timeout=20000) as dl_info:
                    cand[0].click()
                dl = dl_info.value
                dest = DL / (dl.suggested_filename or "export.csv")
                dl.save_as(str(dest))
                res["files"].append({"name": dest.name, "size": dest.stat().st_size,
                                     "head": dest.read_text(encoding="utf-8", errors="ignore")[:1200]})
            else:
                res["error"] = "未找到下载按钮"
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()
out = OUT / "25_backend_export.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"], "files=", [(f["name"], f["size"]) for f in res["files"]])
for f in res["files"]: print(f["head"][:800])
