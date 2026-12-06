# -*- coding: utf-8 -*-
"""V7 布局与设备预览 实操验收。
结果写入 v7/ACCEPTANCE_results/03_layout.json
"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3101"
OUT = "v7/ACCEPTANCE_results"
os.makedirs(OUT, exist_ok=True)
res = {}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width":1440, "height":900})
    pg = ctx.new_page()
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(700)
    pg.evaluate("window.location.hash = '#designer'")
    pg.wait_for_timeout(800)

    # ── 1) 桌面/平板/手机三预览 ──
    modes = {}
    for m in ("desktop", "tablet", "phone"):
        pg.click(f'[data-pv="{m}"]')
        pg.wait_for_timeout(200)
        modes[m] = {
            "viewport_data_mode": pg.evaluate("document.getElementById('tdViewport').dataset.mode"),
            "frame_width": pg.evaluate("(()=>{const f=document.querySelector('#tdViewport .td-frame');return f?getComputedStyle(f).width:'none';})()"),
        }
    res["1_device_preview"] = {"modes": modes,
        "desktop_mode_ok": modes["desktop"]["viewport_data_mode"] == "desktop",
        "tablet_mode_ok": modes["tablet"]["viewport_data_mode"] == "tablet",
        "phone_mode_ok": modes["phone"]["viewport_data_mode"] == "phone"}

    # ── 2) 1/2/3/4 列布局 ──
    cols = {}
    for c in (1, 2, 3, 4):
        pg.click(f'[data-g="{c}"]')
        pg.wait_for_timeout(150)
        js_grid = """(()=>{
          const els=Array.from(document.querySelectorAll('#tdViewport .td-frame div[style]'));
          const e=els.find(x=>{const s=x.getAttribute('style')||'';return s.indexOf('grid-template-columns:repeat(')>=0;});
          if(!e)return 'none';
          const m=e.getAttribute('style').match(/grid-template-columns:repeat\\([0-9]+/);
          return m?m[0]:'none';
        })()"""
        cols[c] = pg.evaluate(js_grid)
    res["2_grid_layout"] = {"cols": cols,
        "col1_ok": "repeat(1" in (cols[1] or ""), "col4_ok": "repeat(4" in (cols[4] or "")}

    # ── 3) 左侧导航模块显隐/上下排序（实测是否作用于实际页面）──
    nav_count_before = pg.evaluate("document.querySelectorAll('#navScroll .nav-item').length")
    mod_visible_before = pg.evaluate("(()=>{const m=document.querySelector('#tdModList [data-mh]');return m?m.checked:null;})()")
    # 隐藏第一个模块
    pg.evaluate("(()=>{const c=document.querySelector('#tdModList [data-mh]');c.checked=false;c.onchange();})()")
    pg.wait_for_timeout(200)
    # 上移第二个
    pg.evaluate("(()=>{const b=document.querySelector('#tdModList [data-dn]');if(b)b.click();})()")
    pg.wait_for_timeout(200)
    # 看左侧真实导航是否因此减少/重排（若只改 designer 本地状态，则 .nav 不变）
    nav_count_after_hide = pg.evaluate("document.querySelectorAll('#navScroll .nav-item').length")
    res["3_nav_module_toggle_sort"] = {
        "nav_count_before": nav_count_before, "nav_count_after_hide": nav_count_after_hide,
        "real_nav_affected_by_toggle": nav_count_before != nav_count_after_hide,
        "note": "若 real_nav_affected_by_toggle=false，说明模块显隐/排序仅是 designer 面板本地状态，未作用于左侧真实导航"
    }

    # ── 4) 预览布局与实际页面一致性 ──
    # 切回桌面，比对预览 frame 与真实 work 区是否用同一套变量
    consistency = pg.evaluate("""(()=>{
      const frame=document.querySelector('#tdViewport .td-frame');
      const work=document.getElementById('work');
      const fv=frame?getComputedStyle(frame).backgroundColor:null;
      const wv=getComputedStyle(work).backgroundColor;
      const bodybg=getComputedStyle(document.body).backgroundColor;
      return {preview_frame_bg:fv, work_bg:wv, body_bg:bodybg, consistent:(fv===bodybg || wv===bodybg)};
    })()""")
    res["4_preview_real_consistency"] = consistency

    # ── 5) 不同屏幕尺寸横向溢出/遮挡/控件可操作 ──
    def overflow_check(width, height, hash_route="#dashboard"):
        ctx2 = b.new_context(viewport={"width":width, "height":height})
        p2 = ctx2.new_page()
        p2.goto(BASE + "/index.html", wait_until="networkidle")
        p2.wait_for_timeout(600)
        p2.evaluate("window.location.hash = " + json.dumps(hash_route))
        p2.wait_for_timeout(800)
        r = p2.evaluate("""()=>{
          const de=document.documentElement;
          const app=document.getElementById('app');
          const btns=[...document.querySelectorAll('#navScroll .nav-item')].filter(x=>x.offsetWidth>0);
          return {docScrollW:de.scrollWidth, docClientW:de.clientWidth,
                  appScrollW:app?app.scrollWidth:0, appClientW:app?app.clientWidth:0,
                  hasHorizOverflow: de.scrollWidth>de.clientWidth+2,
                  navClickable: btns.length};
        }""")
        ctx2.close()
        return r
    res["5_screen_size_overflow"] = {
        "desktop_1440": overflow_check(1440, 900),
        "tablet_768": overflow_check(768, 1024),
        "phone_390": overflow_check(390, 844),
    }
    b.close()

with open(os.path.join(OUT, "03_layout.json"), "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
print("SAVED ->", os.path.join(OUT, "03_layout.json"))
