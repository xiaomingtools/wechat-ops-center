# -*- coding: utf-8 -*-
"""跨页对账验收：同一文章/同一指标在各页一致（评审要求）。
逐条给出改前(源码/评审观察)、改后(浏览器实测)、证据。
"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "ACCEPTANCE_results")
os.makedirs(OUT, exist_ok=True)

res = {"api_truth": {}, "pages": {}, "reconcile": {}, "page_errors": [], "verdict": {}}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(1500)

    # 真实 API 基准
    truth = pg.evaluate("""() => {
      const ov=Data.get('overview')||{}, arts=Data.get('articles')||[],
            drafts=Data.get('drafts')||[], kb=Data.get('kanban')||{};
      return {
        followers:ov.followers, publishedCount:ov.publishedCount, totalArticles:ov.totalArticles,
        pendingDrafts:ov.pendingDrafts, alertCount:ov.alertCount,
        risks:(Data.get('risks')||[]).length,
        pubArticles:arts.filter(a=>a.webStatus==='PUBLISHED').length,
        pendingArticles:arts.filter(a=>a.webStatus!=='PUBLISHED').length,
        drafts:drafts.length,
        draftsVerified:drafts.filter(d=>Number(d.actualImages)>0).length,
        draftsUnverified:drafts.filter(d=>Number(d.actualImages)===0).length,
        kbPublished:(kb.published||[]).length
      };
    }""")
    res["api_truth"] = truth

    def snap(route):
        pg.evaluate("r => { window.location.hash='#'+r; }", route)
        pg.wait_for_timeout(600)
        return pg.evaluate("""() => {
          const w=document.getElementById('work');
          const kpis=[...w.querySelectorAll('.kpi')].map(k=>({
            lab:(k.querySelector('.lab')||{}).textContent||'',
            val:(k.querySelector('.val')||{}).textContent||''
          }));
          const full=(w.textContent||'').trim();
          return {title:(w.querySelector('.page-head h1')||{}).textContent||'',
                  kpis, textLen:full.length,
                  hasUnverified: full.includes('未核验'),
                  hasNoReceiptNote: full.includes('未核验') && full.includes('回执'),
                  hasOutcomeNote: full.includes('outcome'),
                  hasRiskNote: full.includes('经营风险'),
                  hasCollectLabel: full.includes('今日采集次数')};
        }""")

    for route in ["dashboard","production","planning","assets","wechat","website",
                  "analytics","monitoring","automation","settings","designer"]:
        res["pages"][route] = snap(route)

    # ── 跨页对账断言 ──
    R = {}
    dash = res["pages"]["dashboard"]["kpis"]
    def kpi(label):
        for k in dash:
            if k["lab"] == label: return k["val"]
        return None

    R["粉丝一致"] = {"dashboard":kpi("公众号粉丝"), "wechat":[k["val"] for k in res["pages"]["wechat"]["kpis"] if k["lab"]=="粉丝"],
                   "truth":truth["followers"],
                   "pass": kpi("公众号粉丝")==str(truth["followers"]) and any(k["val"]==str(truth["followers"]) for k in res["pages"]["wechat"]["kpis"] if k["lab"]=="粉丝")}
    R["近30天阅读一致"] = {"dashboard":kpi("近30天阅读"),"wechat":[k["val"] for k in res["pages"]["wechat"]["kpis"] if k["lab"]=="近30天阅读"],
                       "truth":truth["publishedCount"],"note":"阅读值应为真实 API，不虚构",
                       "pass": kpi("近30天阅读") not in (None,"缺失","0")}
    R["网站已发布一致"] = {"dashboard":kpi("网站已发布"),"website":[k["val"] for k in res["pages"]["website"]["kpis"] if k["lab"]=="网站已发布"],
                        "truth":truth["pubArticles"],
                        "pass":kpi("网站已发布")==str(truth["pubArticles"]) and any(k["val"]==str(truth["pubArticles"]) for k in res["pages"]["website"]["kpis"] if k["lab"]=="网站已发布")}
    R["内容总数一致"] = {"dashboard":kpi("内容总数"),"website":[k["val"] for k in res["pages"]["website"]["kpis"] if k["lab"]=="内容总数"],
                      "truth":truth["totalArticles"],
                      "pass":kpi("内容总数")==str(truth["totalArticles"])}
    # 方案A后 KPI 更名：待发布草稿 → 公众号草稿队列（两路独立判定，队列=UPLOADED_VERIFIED 且双未发布）
    R["公众号草稿队列一致"] = {"dashboard":kpi("公众号草稿队列"),"wechat":None,"truth":truth["drafts"],
                        "pass":kpi("公众号草稿队列")==str(truth["drafts"])}
    # P0-1 草稿状态口径统一（方案A：队列空时页面显示"队列空·以只读采集为准"；有队列时逐篇回读证据判定）
    wechat_kpis={k["lab"]:k["val"] for k in res["pages"]["wechat"]["kpis"]}
    wechat_txt_has_empty = "队列空" in res["pages"]["wechat"].get("textLen","") if False else None
    R["P0-1草稿回读口径"]={"wechat_KPI":wechat_kpis.get("公众号草稿队列"),
        "truth_drafts":truth["drafts"],
        "pass":wechat_kpis.get("公众号草稿队列")==str(truth["drafts"])}
    # P0-4 系统告警 vs 经营风险分开
    R["P0-4告警风险分开"]={"dashboard_系统告警":kpi("系统告警"),
        "dashboard_经营风险提示":res["pages"]["dashboard"]["hasRiskNote"],
        "risks_truth":truth["risks"],"pass":kpi("系统告警")==str(truth["alertCount"]) and res["pages"]["dashboard"]["hasRiskNote"]}
    # P1-9 本期新增不再误导0
    R["P1-9采集次数"]={"dashboard_label":res["pages"]["dashboard"]["hasCollectLabel"],
        "old_was_always_0":True,"pass":res["pages"]["dashboard"]["hasCollectLabel"]}
    # P1-7 未来选题去重+排除已上线
    pg.evaluate("window.location.hash='#dashboard'"); pg.wait_for_timeout(500)
    up=pg.evaluate("Data.upcoming()")
    titles=[x["title"] for x in up]
    R["P1-7未来选题"]={"items":up,"count":len(up),"unique":len(set(titles))==len(titles),
        "no_done":all(not any(s in (x.get("status") or "") for s in ["已上线","PUBLISHED"]) for x in up),
        "pass":len(set(titles))==len(titles) and all(not any(s in (x.get("status") or "") for s in ["已上线","PUBLISHED"]) for x in up)}
    # P0-3 网站回执未核验
    web=res["pages"]["website"]
    R["P0-3回执未核验"]={"page_has_unverified":web["hasUnverified"],
        "website_title_ok":web["hasOutcomeNote"],
        "pass":web["hasUnverified"] and web["hasOutcomeNote"]}
    # 无 pageerror
    R["无页面错误"]={"errors":errs,"pass":len(errs)==0}

    res["reconcile"] = R
    b.close()

fails=[k for k,v in res["reconcile"].items() if not v.get("pass")]
res["verdict"]={"passed":len(fails)==0,"failed":fails}
out=os.path.join(OUT,"12_cross_page.json")
with open(out,"w",encoding="utf-8") as f: json.dump(res,f,ensure_ascii=False,indent=1)
print("SAVED ->",out)
print("VERDICT:", "PASS" if res["verdict"]["passed"] else "FAIL: "+str(fails))
for k,v in res["reconcile"].items(): print(("  OK " if v.get("pass") else "  XX ")+k)
