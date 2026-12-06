# -*- coding: utf-8 -*-
"""补验 3001 正式入口的模板编辑→保存→刷新→切换→恢复默认完整链路。"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
HERE = os.path.dirname(os.path.abspath(__file__))
res = {}

with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1440, "height": 900})
    pg = c.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(1000)
    pg.evaluate("window.location.hash='#designer'")
    pg.wait_for_timeout(700)

    before = pg.evaluate("getComputedStyle(document.body).backgroundColor")
    changed = pg.evaluate("""() => {
      const el=document.querySelector('#work input[type=color][data-v="--bg"]');
      if(!el) return {ok:false};
      el.value='#123456'; el.dispatchEvent(new Event('input',{bubbles:true}));
      return {ok:true, bg:getComputedStyle(document.body).backgroundColor};
    }""")
    pg.evaluate("() => { const b=document.querySelector('#tdSave2'); if(b) b.click(); }")
    pg.wait_for_timeout(300)
    saved = pg.evaluate("TemplateStore.current()")
    savedBg = pg.evaluate("getComputedStyle(document.body).backgroundColor")

    pg.reload(wait_until="networkidle")
    pg.wait_for_timeout(1000)
    pg.evaluate("window.location.hash='#designer'")
    pg.wait_for_timeout(600)
    afterReload = pg.evaluate("""() => ({bg:getComputedStyle(document.body).backgroundColor,
                                          current:TemplateStore.current()})""")

    pg.evaluate("TemplateStore.applyTheme('light')")
    pg.wait_for_timeout(200)
    lightBg = pg.evaluate("getComputedStyle(document.body).backgroundColor")
    pg.reload(wait_until="networkidle")
    pg.wait_for_timeout(1000)
    lightAfter = pg.evaluate("""() => ({theme:document.body.dataset.theme,
                                         bg:getComputedStyle(document.body).backgroundColor})""")

    pg.evaluate("TemplateStore.applyTheme('dark-tech')")
    pg.wait_for_timeout(200)
    resetBg = pg.evaluate("getComputedStyle(document.body).backgroundColor")

    res = {
        "before": before, "changed": changed, "saved": saved, "savedBg": savedBg,
        "afterReload": afterReload, "lightBg": lightBg, "lightAfter": lightAfter,
        "resetBg": resetBg,
        "edit_ok": bool(changed.get("ok")) and changed.get("bg") != before,
        "save_ok": savedBg == changed.get("bg"),
        "persist_ok": afterReload["bg"] == savedBg and afterReload["current"] == saved,
        "switch_ok": lightBg != savedBg and lightAfter["theme"] == "light" and lightAfter["bg"] == lightBg,
        "reset_ok": resetBg != lightBg,
        "page_errors": errs,
    }
    b.close()

out = os.path.join(HERE, "ACCEPTANCE_results", "09_3001_template.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
print("SAVED ->", out)
