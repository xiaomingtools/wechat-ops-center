# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(headless=True); pg = b.new_page(viewport={"width":1440,"height":1000})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:100]))
    pg.goto("http://127.0.0.1:3001/", wait_until="networkidle", timeout=30000)
    pg.evaluate("()=>{location.hash='#wechat'}"); pg.wait_for_timeout(1200)
    body = pg.inner_text("body")
    print("=== wechat 页 ===")
    print("状态待同步:", body.count("状态待同步"), "| 旧文案'待发表':", body.count("待发表"))
    for line in body.split("\n"):
        if "后台核对" in line or "报销PDF" in line: print(" ", line[:110])
    pg.evaluate("()=>{location.hash='#dashboard'}"); pg.wait_for_timeout(1000)
    labels = pg.evaluate("""()=>{const c=Array.from(document.querySelectorAll('.card')).find(c=>/阅读趋势/.test((c.querySelector('h3')||{}).textContent||''));return c?Array.from(c.querySelectorAll('svg.chart text')).map(t=>t.textContent.trim()):[]}""")
    print("阅读趋势横轴(数据所属日期):", labels)
    pg.evaluate("()=>{location.hash='#monitoring'}"); pg.wait_for_timeout(1000)
    mbody = pg.inner_text("body")
    print("=== monitoring 时间(UTC+7) ===")
    for line in mbody.split("\n"):
        if "最近" in line and "·" in line: print(" ", line[:85])
    print("page_errors:", errs[:3])
    b.close()
