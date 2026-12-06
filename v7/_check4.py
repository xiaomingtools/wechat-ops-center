# -*- coding: utf-8 -*-
"""精确判定4篇PENDING在website页的实际状态标注。"""
import re, json
from playwright.sync_api import sync_playwright

TITLES = ["Excel 公式不会写", "零成本把 AI 装进自己电脑", "一条 AI 视频要花多少积分", "Gemini Notebook（原NotebookLM）"]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 1000})
    pg.goto("http://127.0.0.1:3001/", wait_until="networkidle", timeout=30000)
    pg.evaluate("()=>{location.hash='#website'}")
    pg.wait_for_timeout(1000)
    html = pg.evaluate("()=>document.getElementById('work').innerHTML")
    text = pg.inner_text("#work")
    b.close()

for t in TITLES:
    i = text.find(t)
    if i < 0:
        print("❌", t, "未出现"); continue
    ctx = text[i:i+140].replace("\n", " | ")
    marked_online = "已上线" in ctx
    print(("⚠️" if marked_online else "✅"), t[:24], "→", ctx[:110])
