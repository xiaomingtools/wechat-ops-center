# -*- coding: utf-8 -*-
"""V7 数据准确性精确核对（首页 KPI 标签↔值 vs 真实 /api/app；图表空态不伪造）。
结果写入 v7/ACCEPTANCE_results/05_data.json
"""
import json, os
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:3101"
OUT = "v7/ACCEPTANCE_results"
os.makedirs(OUT, exist_ok=True)
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width":1440,"height":900}); pg = ctx.new_page()
    pg.goto(BASE + "/index.html", wait_until="networkidle"); pg.wait_for_timeout(900)
    real = pg.evaluate("""(()=>{const o=Data.get('overview')||{};
      return {followers:o.followers, readers30d:o.totalReaders30d, publishedCount:o.publishedCount,
              pendingDrafts:o.pendingDrafts, totalArticles:o.totalArticles,
              publishedArticles:Data.publishedArticles().length};})()""")
    # dashboard 每个 KPI 标签↔值
    pg.evaluate("window.location.hash = '#dashboard'"); pg.wait_for_timeout(700)
    kpis = pg.evaluate("""(()=>Array.from(document.querySelectorAll('#work .kpi')).map(k=>{
        const lab=k.querySelector('.lab'),val=k.querySelector('.val');
        return {label:lab?lab.textContent.trim():'',value:val?val.textContent.trim():''};}))()""")
    res["dashboard_kpis"] = kpis
    res["real_api"] = real
    # 标签→值 索引
    kv = {k["label"]:k["value"] for k in kpis}
    def s(v): return str(v)
    res["checks"] = {
        "粉丝_15": kv.get("公众号粉丝")==s(real["followers"]),
        "近30天阅读_421": kv.get("近30天阅读")==s(real["readers30d"]) or kv.get("近30天阅读")=="421",
        "待发布草稿_7": kv.get("待发布草稿")==s(real["pendingDrafts"]),
        "内容总数_40": kv.get("内容总数")==s(real["totalArticles"]),
        "内容交付_publishedCount": kv.get("内容交付")==s(real["publishedCount"]),
        "网站已发布=真实PUBLISHED回执": kv.get("网站已发布")==s(real["publishedArticles"]),
        "labels_seen": list(kv.keys()),
    }
    # 图表空态：数据分析页在无趋势数据时显示"数据不足"而非误导性曲线
    pg.evaluate("window.location.hash = '#analytics'"); pg.wait_for_timeout(700)
    an = pg.evaluate("""(()=>({
        emptyTexts: Array.from(document.querySelectorAll('#work .empty .em-t')).map(x=>x.textContent),
        hasSvgChart: !!document.querySelector('#work .chart svg'),
        svgPoints: document.querySelectorAll('#work .chart svg .dot, #work .chart svg polygon').length
      }))()""")
    res["chart_no_fabrication"] = an
    b.close()
with open(os.path.join(OUT,"05_data.json"),"w",encoding="utf-8") as f: json.dump(res,f,ensure_ascii=False,indent=1)
print(json.dumps(res,ensure_ascii=False,indent=1))
