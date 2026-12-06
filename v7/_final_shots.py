# -*- coding: utf-8 -*-
"""改后截图：11 模块 × 电脑端(1440) + 手机端(390)，输出 v7/final_shots/。只读。"""
import os, datetime, json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
ROOT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center")
OUT = ROOT / "v7" / "final_shots"
DESK = OUT / "desktop"; MOBILE = OUT / "mobile"
DESK.mkdir(parents=True, exist_ok=True); MOBILE.mkdir(parents=True, exist_ok=True)

PAGES = [
    ("dashboard","01_dashboard"), ("production","02_production"), ("planning","03_planning"),
    ("assets","04_assets"), ("wechat","05_wechat"), ("website","06_website"),
    ("analytics","07_analytics"), ("monitoring","08_monitoring"), ("automation","09_automation"),
    ("settings","10_settings"), ("designer","11_designer"),
]
TZ = datetime.timezone(datetime.timedelta(hours=7))
manifest = {"generated_at": datetime.datetime.now(TZ).isoformat(), "shots": []}

with sync_playwright() as p:
    b = p.chromium.launch()
    for label, vp, folder in [("desktop", {"width":1440,"height":900}, DESK),
                              ("mobile", {"width":390,"height":844}, MOBILE)]:
        ctx = b.new_context(viewport=vp, device_scale_factor=1)
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:100]))
        pg.goto(BASE + "/index.html", wait_until="networkidle")
        pg.wait_for_timeout(1500)
        pg.evaluate("TemplateStore.applyTheme('dark-tech')")
        for route, name in PAGES:
            pg.evaluate("(r)=>{location.hash='#'+r}", route)
            pg.wait_for_timeout(750)
            path = folder / f"{name}.png"
            pg.screenshot(path=str(path), full_page=True)
            manifest["shots"].append({"label": label, "route": route, "file": str(path.relative_to(ROOT))})
        manifest.setdefault("page_errors", {})[label] = errs
        ctx.close()
    b.close()

json.dump(manifest, open(OUT / "manifest.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", len(manifest["shots"]), "shots; errors:", {k:len(v) for k,v in manifest["page_errors"].items()})
