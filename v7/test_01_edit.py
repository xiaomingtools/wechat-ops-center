# -*- coding: utf-8 -*-
"""V7 模板编辑功能 实操验收（计算样式口径，修复后版本）。
验证：改色→预览计算样式即时变 / 保存→刷新保留 / 取消→回退 / 恢复默认→回落默认色。
结果写入 v7/ACCEPTANCE_results/01_edit.json
"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3101"
OUT = "v7/ACCEPTANCE_results"
os.makedirs(OUT, exist_ok=True)
res = {}

def rgb(page, sel="#tdViewport .td-frame"):
    return page.evaluate(f"getComputedStyle(document.querySelector('{sel}')||document.body).backgroundColor")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width":1440, "height":900})
    pg = ctx.new_page()
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(800)
    pg.evaluate("window.location.hash = '#designer'")
    pg.wait_for_timeout(900)

    # 初始默认背景（dark-tech --bg #0d1424 -> rgb(13,20,36)）
    bg0 = rgb(pg)

    # ── 1) 改色 → 预览计算样式即时变化 ──
    pg.locator('input[data-v="--bg"]').first.fill("#10203a")
    pg.wait_for_timeout(200)
    bg1 = rgb(pg)
    pg.locator('input[data-v="--panel"]').first.fill("#1a2740")
    pg.wait_for_timeout(150)
    pg.locator('input[data-v="--brand"]').first.fill("#ff5a3c")
    pg.wait_for_timeout(150)
    pg.locator('input[data-v="--text"]').first.fill("#fff0dd")
    pg.wait_for_timeout(150)
    res["1_realtime_change"] = {
        "test": "修改 --bg/--panel/--brand/--text 后中央预览计算样式是否即时变化",
        "frame_bg_default": bg0, "frame_bg_after_bg_change": bg1,
        "bg_realtime_changed": bg0 != bg1,
        "note": "预览区背景走 var(--bg)；body 设 inline --bg 后 computed background-color 立即改变",
    }

    # ── 2) 保存 → 刷新 → 保留 ──
    pg.click("#tdSave2")
    pg.wait_for_timeout(400)
    last = pg.evaluate("localStorage.getItem('v7ops.lastTemplate')")
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(800)
    pg.evaluate("window.location.hash = '#designer'"); pg.wait_for_timeout(900)
    bg_after_reload = pg.evaluate("document.body.style.getPropertyValue('--bg')")
    res["2_save_persist_refresh"] = {
        "test": "点保存后刷新页面，自定义配置是否仍保留",
        "lastTemplate": last, "body_bg_after_reload": bg_after_reload,
        "persisted": bg_after_reload.strip() == "#10203a",
    }

    # ── 3) 修改后取消 → 回到上次已保存 ──
    pg.locator('input[data-v="--bg"]').first.fill("#0000ff")
    pg.wait_for_timeout(150)
    pg.click("#tdCancel"); pg.wait_for_timeout(400)
    bg_cancel = pg.evaluate("document.body.style.getPropertyValue('--bg')")
    res["3_cancel_restore"] = {
        "test": "修改后点取消，是否回到上次已保存状态",
        "after_cancel_bg": bg_cancel, "restored": bg_cancel.strip() == "#10203a",
    }

    # ── 5) 恢复默认 → 回落 tokens.css 默认背景（验证修复：不再残留旧 inline）──
    pg.locator('[data-preset="dark-tech"]').first.click()
    pg.wait_for_timeout(400)
    inline_bg = pg.evaluate("document.body.style.getPropertyValue('--bg')")
    frame_bg = rgb(pg)
    res["5_reset_default"] = {
        "test": "点「恢复默认」预设，inline 覆盖是否被清除、预览回落默认色",
        "body_inline_bg_after_reset": repr(inline_bg), "frame_bg_after_reset": frame_bg,
        "inline_cleared": inline_bg.strip() in ("",),
        "frame_back_to_default": frame_bg == bg0,
    }

    b.close()

with open(os.path.join(OUT, "01_edit.json"), "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
print("SAVED ->", os.path.join(OUT, "01_edit.json"))
