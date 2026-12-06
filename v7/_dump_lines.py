import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context(r"E:\自动盈利系统\公众号运营中心\.workbuddy\wx-profile",headless=True,viewport={"width":1440,"height":1100})
    pg=ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.goto("https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin=0&count=10",wait_until="domcontentloaded",timeout=45000)
    pg.wait_for_timeout(3500)
    body=pg.inner_text("body")
    lines=[l.strip() for l in body.split("\n") if l.strip()]
    print(json.dumps(lines[:40],ensure_ascii=False,indent=1))
    ctx.close()
