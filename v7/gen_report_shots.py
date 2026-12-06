# -*- coding: utf-8 -*-
"""为全面讲解报告截图：从正式入口 :3001 截取，与上线版本完全一致。
- 11 模块桌面视图（1440×900）
- 关键模块手机视图（390×844）
- 平板视图（768×1024）
- light 主题视图
输出：v7/report_shots/
"""
import os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "report_shots")
os.makedirs(OUT, exist_ok=True)

PAGES = [
    ("dashboard","01_dashboard","经营驾驶舱"),
    ("production","02_production","内容生产中心"),
    ("planning","03_planning","选题策划中心"),
    ("assets","04_assets","内容资产库"),
    ("wechat","05_wechat","公众号运营"),
    ("website","06_website","网站运营"),
    ("analytics","07_analytics","数据分析"),
    ("monitoring","08_monitoring","系统监控"),
    ("automation","09_automation","自动化任务"),
    ("settings","10_settings","系统设置"),
    ("designer","11_designer","模板设计中心"),
]

with sync_playwright() as p:
    b = p.chromium.launch()

    # ── 桌面：11 模块 ──
    ctx = b.new_context(viewport={"width":1440,"height":900}, device_scale_factor=1)
    pg = ctx.new_page()
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(1600)
    # 确保默认 dark-tech 主题（避免上次验收残留）
    pg.evaluate("TemplateStore.applyTheme('dark-tech')")
    pg.wait_for_timeout(300)
    for route, code, name in PAGES:
        pg.evaluate("r => { window.location.hash='#'+r; }", route)
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, "desktop_" + code + ".png"), full_page=True)
        print("shot desktop", code, name)
    ctx.close()

    # ── 手机：关键模块 ──
    ctx2 = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=1)
    pg2 = ctx2.new_page()
    pg2.goto(BASE + "/index.html", wait_until="networkidle")
    pg2.wait_for_timeout(1400)
    pg2.evaluate("TemplateStore.applyTheme('dark-tech')")
    for route, code, name in [("dashboard","01_dashboard","经营驾驶舱"),
                              ("production","02_production","内容生产中心"),
                              ("wechat","05_wechat","公众号运营"),
                              ("designer","11_designer","模板设计中心")]:
        pg2.evaluate("r => { window.location.hash='#'+r; }", route)
        pg2.wait_for_timeout(600)
        pg2.screenshot(path=os.path.join(OUT, "phone_" + code + ".png"), full_page=True)
        print("shot phone", code, name)
    ctx2.close()

    # ── 平板：驾驶舱 ──
    ctx3 = b.new_context(viewport={"width":768,"height":1024}, device_scale_factor=1)
    pg3 = ctx3.new_page()
    pg3.goto(BASE + "/index.html", wait_until="networkidle")
    pg3.wait_for_timeout(1400)
    pg3.evaluate("TemplateStore.applyTheme('dark-tech')")
    pg3.evaluate("window.location.hash='#dashboard'")
    pg3.wait_for_timeout(600)
    pg3.screenshot(path=os.path.join(OUT, "tablet_01_dashboard.png"), full_page=True)
    print("shot tablet dashboard")
    ctx3.close()

    # ── light 主题：驾驶舱 + 设计中心 ──
    ctx4 = b.new_context(viewport={"width":1440,"height":900}, device_scale_factor=1)
    pg4 = ctx4.new_page()
    pg4.goto(BASE + "/index.html", wait_until="networkidle")
    pg4.wait_for_timeout(1400)
    pg4.evaluate("TemplateStore.applyTheme('light')")
    pg4.wait_for_timeout(300)
    for route, code, name in [("dashboard","01_dashboard","经营驾驶舱"),
                              ("designer","11_designer","模板设计中心")]:
        pg4.evaluate("r => { window.location.hash='#'+r; }", route)
        pg4.wait_for_timeout(600)
        pg4.screenshot(path=os.path.join(OUT, "light_" + code + ".png"), full_page=True)
        print("shot light", code, name)
    ctx4.close()

    b.close()

print("DONE ->", OUT)
print("count:", len([f for f in os.listdir(OUT) if f.endswith('.png')]))
