# -*- coding: utf-8 -*-
import os
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
f = "file:///" + os.path.join(ROOT, "V7_全面讲解报告.html").replace("\\", "/")

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1280, "height": 900})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f, wait_until="load")
    pg.wait_for_timeout(1500)
    print("标题:", pg.title())
    print("图片总数:", pg.evaluate("document.querySelectorAll('img').length"))
    broken = pg.evaluate("[...document.images].filter(i=>!i.complete||i.naturalWidth===0).length")
    print("加载失败图片:", broken)
    print("模块section数:", pg.evaluate("document.querySelectorAll('section.mod').length"))
    print("目录链接数:", pg.evaluate("document.querySelectorAll('nav.toc a').length"))
    print("pageerror:", errs)
    pg.screenshot(path=os.path.join(HERE, "report_shots", "_preview_top.png"))
    pg.click('nav.toc a[href="#designer"]')
    pg.wait_for_timeout(600)
    print("跳转后hash:", pg.evaluate("location.hash"))
    b.close()
