import json, time, sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3101"
OUT = "v7/screenshots"
import os
os.makedirs(OUT, exist_ok=True)

routes = [
    ("", "00_home"),
    ("#dashboard", "01_dashboard"),
    ("#production", "02_production"),
    ("#planning", "03_planning"),
    ("#assets", "04_assets"),
    ("#wechat", "05_wechat"),
    ("#website", "06_website"),
    ("#analytics", "07_analytics"),
    ("#monitoring", "08_monitoring"),
    ("#automation", "09_automation"),
    ("#settings", "10_settings"),
    ("#designer", "11_designer"),
]

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width":1440,"height":900})
    page = ctx.new_page()
    page.goto(BASE+"/index.html", wait_until="networkidle")
    page.wait_for_timeout(1500)
    # collect any page errors
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))

    for route, name in routes:
        page.evaluate("window.location.hash = %s" % json.dumps(route))
        page.wait_for_timeout(900)
        pg = page.query_selector(".page") or page
        pg.screenshot(path=OUT + "/" + name + ".png")
        print("shot", name)

    # designer: switch to tablet + phone preview
    try:
        page.evaluate("window.location.hash = '#designer'")
        page.wait_for_timeout(900)
        for tab, label in [("tablet","td_tablet"),("phone","td_phone")]:
            btn = page.query_selector('[data-pv="%s"]' % tab)
            if btn:
                btn.click(); page.wait_for_timeout(500)
            vp = page.query_selector("#tdViewport")
            if vp: vp.screenshot(path=OUT + "/" + label + ".png")
            print("shot", label)
        btn = page.query_selector('[data-pv="desktop"]')
        if btn: btn.click()
    except Exception as e:
        print("designer sub-shot err", e)

    # responsive views (mobile)
    ctx2 = browser.new_context(viewport={"width":390,"height":844})
    p2 = ctx2.new_page()
    p2.goto(BASE+"/index.html", wait_until="networkidle")
    p2.wait_for_timeout(1200)
    p2.evaluate("window.location.hash = '#dashboard'")
    p2.wait_for_timeout(800)
    p2.screenshot(path=OUT + "/resp_dashboard_mobile.png", full_page=True)
    print("shot resp_dashboard_mobile")

    print("PAGE_ERRORS:", json.dumps(errs[:20], ensure_ascii=False))
    browser.close()
print("DONE")
