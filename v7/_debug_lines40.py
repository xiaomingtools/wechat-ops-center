# -*- coding: utf-8 -*-
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(
        r"E:\自动盈利系统\公众号运营中心\.workbuddy\wx-profile", headless=True, viewport={"width":1440,"height":1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
    pg.wait_for_timeout(2500)
    token = pg.url.split("token=")[1].split("&")[0]
    pg.goto(f"https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin=40&count=10&token={token}",
            wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(2000)
    body = pg.inner_text("body")
    lines = [l.strip().replace("\xa0"," ") for l in body.split("\n") if l.strip()]
    print(json.dumps(lines[:36], ensure_ascii=False, indent=0))
    ctx.close()
