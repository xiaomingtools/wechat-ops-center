# -*- coding: utf-8 -*-
"""V7 最终回归：确认所有代码改动未破坏任何模块 + 版本标识统一 + 服务状态。
结果写入 v7/ACCEPTANCE_results/06_final_regression.json
"""
import json, os, subprocess
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:3101"
OUT = "v7/ACCEPTANCE_results"
os.makedirs(OUT, exist_ok=True)
rids = ["dashboard","production","planning","assets","wechat","website",
        "analytics","monitoring","automation","settings","designer"]
res = {"pages": {}, "errors": [], "version_labels": {}}
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={"width":1440,"height":900}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(900)
    all_ok = True
    for rid in rids:
        pg.evaluate(f"window.location.hash = '#{rid}'")
        pg.wait_for_timeout(500)
        rendered = pg.evaluate("document.getElementById('work').textContent.trim().length>100")
        res["pages"][rid] = "OK" if rendered else "FAIL"
        all_ok = all_ok and rendered
    # 版本标识：页面不应裸露 V6.1，产品标识应为 V7.0
    pg.evaluate("window.location.hash = '#dashboard'")
    pg.wait_for_timeout(400)
    res["version_labels"] = pg.evaluate("""(()=>{
      const dash=document.getElementById('work').textContent;
      return {
        dashboard_has_V7_0: dash.indexOf('预览 V7.0')>=0 || dash.indexOf('V7.0')>=0,
        dashboard_bare_V6_1: dash.indexOf('V6.1')>=0 && dash.indexOf('后端 V6.1')<0, // 裸露 V6.1(非'后端 V6.1'标注)才算残留
      };
    })()""")
    pg.evaluate("window.location.hash = '#settings'")
    pg.wait_for_timeout(400)
    res["version_labels"]["settings_product_V7"] = pg.evaluate(
        "document.getElementById('work').textContent.indexOf('V7.0（预览）')>=0")
    res["errors"] = errs
    res["all_modules_render"] = all_ok
    b.close()

# 服务与端口（用 urllib 实测可达性，避免 netstat 编码问题）
import urllib.request
try:
    code = urllib.request.urlopen(BASE + "/", timeout=8).getcode()
except Exception as e:
    code = "ERR:" + str(e)
res["service"] = {"http_3101_code": code, "port_3101_reachable": code == 200}
with open(os.path.join(OUT,"06_final_regression.json"),"w",encoding="utf-8") as f:
    json.dump(res,f,ensure_ascii=False,indent=1)
print(json.dumps(res,ensure_ascii=False,indent=1))
print("SAVED ->", os.path.join(OUT,"06_final_regression.json"))
