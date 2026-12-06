# -*- coding: utf-8 -*-
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(
        r"E:\自动盈利系统\公众号运营中心\.workbuddy\wx-profile",
        headless=True, viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.goto("https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin=0&count=10",
            wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(4000)
    r2 = pg.evaluate("""()=>{
      const all=Array.from(document.querySelectorAll('div,li'));
      return all.filter(e=>{
        const t=e.textContent||'';
        return t.includes('已发表') && t.length<300 && e.querySelectorAll('div').length<8;
      }).slice(0,6).map(e=>({cls:(''+e.className).slice(0,60),txt:(e.textContent||'').trim().slice(0,200)}));
    }""")
    print("CONTAINERS", json.dumps(r2, ensure_ascii=False, indent=1)[:4000])
    ctx.close()
