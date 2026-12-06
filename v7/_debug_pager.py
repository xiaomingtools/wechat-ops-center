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
    for begin in [0, 10, 20]:
        url = f"https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin={begin}&count=10&token={token}"
        pg.goto(url, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(2000)
        body = pg.inner_text("body")
        content = pg.content()
        print(f"begin={begin} | body_len={len(body)} | 共发表了={'共发表了' in body} | body含下一页={'下一页' in body} | content含下一页={'下一页' in content}")
        import re
        m = re.search(r"共发表了\s*(\d+)", body)
        if m: print("   总数:", m.group(1))
        tail = [l.strip() for l in body.split("\n") if l.strip()][-6:]
        print("   尾部行:", tail)
    ctx.close()
