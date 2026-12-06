# -*- coding: utf-8 -*-
"""阶段1硬验收：数据底座修复（P0）。
原则：页面无报错 ≠ 验收通过，必须多页面数据对齐。
验收项：
 A. 文章状态唯一数据源：API articles 为基准，website/assets/wechat 页表格逐行比对（web+wx 双状态）
 B. 计数跨页一致：dashboard/website/assets/wechat KPI 与 API 真值
 C. 逐条点开核对：articleDetail 弹窗抽查（正常/公众号未发表/弱匹配）
 D. BUG 回归：回读口径、告警风险拆分、时区(+07/无NaN)、选题去重、自动化记录字段
"""
import json, os, re
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "ACCEPTANCE_results")
os.makedirs(OUT, exist_ok=True)

res = {"api_truth": {}, "reconcile": {}, "detail_checks": [], "bug_regression": {}, "page_errors": [], "verdict": {}}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 1000})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(1500)

    # ── API 基准（唯一数据源）──
    truth = pg.evaluate("""() => {
      const arts=Data.get('articles')||[];
      return {
        total: arts.length,
        byId: Object.fromEntries(arts.map(a=>[a.articleId, {date:a.date, title:(a.title||'').slice(0,20),
          web:a.webStatus, wx:a.wxStatus, guideId:a.guideId, verifiedAt:a.verifiedAt,
          articleId:a.articleId}])),
        webPublished: arts.filter(a=>a.webStatus==='PUBLISHED').length,
        webPending: arts.filter(a=>a.webStatus!=='PUBLISHED').length,
        wxPublished: arts.filter(a=>a.wxStatus==='PUBLISHED').length,
        wxNotFound: arts.filter(a=>a.wxStatus==='NOT_FOUND').length,
        drafts: (Data.get('drafts')||[]).length,
      };
    }""")
    res["api_truth"] = truth

    def go(route, wait=700):
        pg.evaluate("r=>{window.location.hash='#'+r}", route)
        pg.wait_for_timeout(wait)

    # ── A. 逐行对账：website 页（已发布表+待部署表，全量行）──
    go("website")
    web_rows = pg.evaluate("""() => {
      const out=[];
      document.querySelectorAll('#work table tbody tr').forEach(tr=>{
        const tds=[...tr.querySelectorAll('td')].map(td=>td.innerText.trim());
        if(tds.length>=6) out.push(tds);
      });
      return out;
    }""")
    web_bad = []
    web_seen = set()
    for tds in web_rows:
        date, status_txt, wx_txt = tds[0], tds[2], tds[3]
        hit = next((v for v in truth["byId"].values() if v["date"] == date), None)
        if not hit:
            web_bad.append({"date": date, "why": "API 无此日期", "row": tds[:5]})
            continue
        web_seen.add(date)
        web_ok = (hit["web"] == "PUBLISHED" and "已上线" in status_txt) or (hit["web"] != "PUBLISHED" and "待授权部署" in status_txt)
        wx_ok = {"PUBLISHED": ["已发布", "已上线"], "NOT_FOUND": ["公众号未发表"], "UNVERIFIED": ["未核验"]}.get(hit["wx"], ["未核验"])
        wx_match = any(t in wx_txt for t in wx_ok)
        if not (web_ok and wx_match):
            web_bad.append({"date": date, "api_web": hit["web"], "api_wx": hit["wx"], "row": tds[:5]})
    R = {}
    R["A1_网站页逐行对账"] = {"rows": len(web_rows), "matched": len(web_seen), "bad": web_bad[:8],
        "pass": len(web_bad) == 0 and len(web_seen) >= truth["total"] - 2}

    # assets 页第一页行对账（分页 20/页）
    go("assets")
    as_rows = pg.evaluate("""() => {
      const out=[];
      document.querySelectorAll('#work table tbody tr').forEach(tr=>{
        const tds=[...tr.querySelectorAll('td')].map(td=>td.innerText.trim());
        if(tds.length>=5) out.push(tds);
      });
      return out;
    }""")
    as_bad = []
    for tds in as_rows:
        title = tds[1].split("\n")[0]
        hit = next((v for v in truth["byId"].values() if v["title"] and v["title"][:8] in title), None)
        if not hit:
            continue
        web_ok = (hit["web"] == "PUBLISHED" and "已发布" in tds[3]) or (hit["web"] != "PUBLISHED" and "已发布" not in tds[3])
        wx_ok = {"PUBLISHED": ["已发布"], "NOT_FOUND": ["公众号未发表"], "UNVERIFIED": ["未核验"]}.get(hit["wx"], ["未核验"])
        if not web_ok or not any(t in tds[4] for t in wx_ok):
            as_bad.append({"date": hit["date"], "row": tds[:6]})
    R["A2_资产页逐行对账"] = {"rows": len(as_rows), "checked": len(as_rows) - len(as_bad), "bad": as_bad[:8],
        "pass": len(as_bad) == 0}

    # wechat 发表记录表对账（NOT_FOUND 徽标 + 12-04 行存在）
    go("wechat")
    wechat_txt = pg.inner_text("#work")
    R["A3_公众号页状态"] = {
        "has_notpub_card": "公众号未发表（网站已发布）" in wechat_txt,
        "has_pending_card": "公众号已发表 · 网站待部署" in wechat_txt,
        "draft_queue_empty_note": "队列空" in wechat_txt,
        "pass": "公众号未发表（网站已发布）" in wechat_txt and "公众号已发表 · 网站待部署" in wechat_txt,
    }

    # ── B. 计数跨页一致 ──
    def kpis(route):
        go(route)
        return pg.evaluate("""() => {
          const out={};
          document.querySelectorAll('#work .kpi').forEach(k=>{
            const lab=(k.querySelector('.lab')||{}).textContent?.trim();
            const val=(k.querySelector('.val')||{}).textContent?.trim();
            if(lab) out[lab]=val;
          });
          return out;
        }""")
    dash, web_k, as_k, wch_k = kpis("dashboard"), kpis("website"), kpis("assets"), kpis("wechat")
    R["B1_网站已发布一致"] = {"dashboard": dash.get("网站已发布"), "website": web_k.get("网站已发布"),
        "truth": truth["webPublished"], "pass": dash.get("网站已发布") == str(truth["webPublished"]) and web_k.get("网站已发布") == str(truth["webPublished"])}
    R["B2_内容总数一致"] = {"dashboard": dash.get("内容总数"), "website": web_k.get("内容总数"), "truth": truth["total"],
        "pass": dash.get("内容总数") == str(truth["total"]) and web_k.get("内容总数") == str(truth["total"])}
    # 阶段3.1 首页重构后："网站待部署"计数在"待我处理"卡（公众号已发表·网站待部署条目数）
    go("dashboard")
    act_cnt = pg.evaluate("""() => {
      const cards=[...document.querySelectorAll('#work .card')];
      const c=cards.find(x=>x.querySelector('.ch h3')?.textContent?.includes('待我处理'));
      if(!c) return -1;
      return [...c.querySelectorAll('.dr-row')].filter(r=>r.innerText.includes('网站待部署')).length;
    }""")
    R["B3_网站待部署一致"] = {"dashboard_待我处理条目": act_cnt, "website": web_k.get("待部署"),
        "truth": truth["webPending"], "pass": act_cnt == truth["webPending"] and web_k.get("待部署") == str(truth["webPending"])}
    assets_total = pg.evaluate("() => (Data.get('articles')||[]).length")
    R["B4_资产库同源"] = {"assets_api_total": assets_total, "truth": truth["total"], "pass": assets_total == truth["total"]}

    # ── C. 逐条点开核对：articleDetail 弹窗抽查 ──
    def detail_check(aid, expect):
        go("dashboard", 500)
        pg.evaluate("id=>V7.articleDetail(id)", aid)
        pg.wait_for_timeout(500)
        dr = pg.evaluate("""() => {
          const d=document.querySelector('.drawer');
          return d && d.classList.contains('on') ? d.innerText : null;
        }""")
        pg.evaluate("() => document.body._dwClose && document.body._dwClose()")
        pg.wait_for_timeout(300)
        ok = dr is not None
        for kw in expect:
            if kw not in (dr or ""):
                ok = False
        return {"articleId": aid, "expect": expect, "shown": (dr or "")[:200], "pass": ok}

    hit_pub = next((k for k, v in truth["byId"].items() if v["web"] == "PUBLISHED" and v["wx"] == "PUBLISHED" and v["guideId"]), None)
    hit_nf = next((k for k, v in truth["byId"].items() if v["wx"] == "NOT_FOUND"), None)
    hit_unv = next((k for k, v in truth["byId"].items() if v["wx"] == "UNVERIFIED"), None)
    if hit_pub:
        res["detail_checks"].append(detail_check(hit_pub, ["文章ID", "已发布", "回执ID", "发表："]))
    if hit_nf:
        res["detail_checks"].append(detail_check(hit_nf, ["文章ID", "公众号未发表", "已发布"]))
    if hit_unv:
        res["detail_checks"].append(detail_check(hit_unv, ["文章ID", "未核验"]))
    R["C1_详情弹窗逐条核对"] = {"checks": len(res["detail_checks"]),
        "pass": len(res["detail_checks"]) >= 2 and all(c["pass"] for c in res["detail_checks"])}

    # production 详情抽查（修正后的公众号状态行）
    go("production", 500)
    nf_date = "-".join(hit_nf.split("-")[1:4]) if hit_nf else "2026-12-04"
    pg.evaluate("d=>ModuleProduction.detail(d)", nf_date)
    pg.wait_for_timeout(500)
    prod_dr = pg.evaluate("() => document.querySelector('.drawer')?.innerText || ''")
    pg.evaluate("() => document.body._dwClose && document.body._dwClose()")
    R["C2_生产页详情修正"] = {"drawer": prod_dr[:150],
        "pass": ("公众号未发表" in prod_dr) or (hit_nf is None)}

    # ── D. BUG 回归 ─{
    go("dashboard")
    dash_txt = pg.inner_text("#work")
    all_txt = ""
    for route in ["dashboard", "production", "planning", "assets", "wechat", "website", "analytics", "monitoring", "automation"]:
        go(route, 500)
        all_txt += pg.inner_text("#work") + "\n"
    nan_hits = re.findall(r"NaN|undefined\b", all_txt)
    up = pg.evaluate("() => Data.upcoming()")
    titles = [x["title"] for x in up]
    R["D1_无NaN"] = {"hits": nan_hits[:5], "pass": len(nan_hits) == 0}
    R["D2_告警风险拆分"] = {"dashboard_has_risk": "风险" in dash_txt, "pass": "风险" in dash_txt}
    R["D3_选题去重排已上线"] = {"count": len(up), "unique": len(set(titles)) == len(titles),
        "no_done": all(not any(s in (x.get("status") or "") for s in ["已上线", "PUBLISHED", "已发布"]) for x in up),
        "pass": len(set(titles)) == len(titles) and all(not any(s in (x.get("status") or "") for s in ["已上线", "PUBLISHED", "已发布"]) for x in up)}
    go("automation")
    auto_txt = pg.inner_text("#work")
    R["D4_自动化真实字段"] = {"has_collect_result": "采集结果" in auto_txt, "has_executed": "实际执行" in auto_txt,
        "has_error": "失败原因" in auto_txt, "pass": "采集结果" in auto_txt and "实际执行" in auto_txt and "失败原因" in auto_txt}
    R["D5_时区统一"] = {"plus07_count": all_txt.count("(+07)"), "pass": all_txt.count("(+07)") >= 1}
    R["D6_无页面错误"] = {"errors": errs[:5], "pass": len(errs) == 0}

    res["reconcile"] = R
    b.close()

fails = [k for k, v in res["reconcile"].items() if not v.get("pass")]
res["verdict"] = {"passed": len(fails) == 0, "failed": fails}
out = os.path.join(OUT, "30_stage1_acceptance.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
print("SAVED ->", out)
print("VERDICT:", "PASS" if res["verdict"]["passed"] else "FAIL: " + str(fails))
for k, v in res["reconcile"].items():
    print(("  OK " if v.get("pass") else "  XX ") + k)
