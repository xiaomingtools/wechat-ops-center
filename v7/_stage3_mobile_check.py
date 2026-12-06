# -*- coding: utf-8 -*-
"""390px 移动端验证：无横向溢出、底部导航、表格卡片化。"""
import io, sys, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "ACCEPTANCE_results", "stage1_shots")

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 390, "height": 844})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:3001/", wait_until="networkidle", timeout=30000)
    pg.wait_for_timeout(900)
    m = pg.evaluate("""() => ({
      bodyScrollW: document.body.scrollWidth,
      navPos: getComputedStyle(document.querySelector('.nav')).position,
      topOverflow: document.querySelector('.topbar').scrollWidth > 390,
      workOverflow: document.getElementById('work').scrollWidth > 392
    })""")
    print("dashboard:", m, "| errors:", errs[:2])
    pg.screenshot(path=os.path.join(SHOTS, "mobile_390_dashboard.png"))
    for route in ["website", "assets"]:
        pg.evaluate("r=>{window.location.hash='#'+r}", route)
        pg.wait_for_timeout(700)
        m2 = pg.evaluate("""() => ({
          workOverflow: document.getElementById('work').scrollWidth > 392,
          cardRows: [...document.querySelectorAll('.tbl-wrap table tbody tr')].filter(t=>getComputedStyle(t).display==='block').length,
          bodyScrollW: document.body.scrollWidth
        })""")
        print(route, ":", m2)
        pg.screenshot(path=os.path.join(SHOTS, f"mobile_390_{route}.png"))
    b.close()
