# -*- coding: utf-8 -*-
"""全量文章逐篇跨页对账：41 篇 × 各模块页面，列出所有不一致。只读。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
TZ = datetime.timezone(datetime.timedelta(hours=7))

truth = json.load(Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\_appdata_check.json").open(encoding="utf-8"))
arts = truth.get("articles") or []

def short_kw(title):
    t = re.sub(r"[？?：:，,。！!]", "", title or "")
    return t[:10]

MODULES = ["dashboard", "production", "planning", "assets", "wechat", "website", "analytics"]
result = {"checked_at": datetime.datetime.now(TZ).isoformat(), "total_articles": len(arts),
          "mismatches": [], "matched": 0, "not_shown": [], "page_errors": []}

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 1000})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
    texts = {}
    for m in MODULES:
        pg.goto(BASE + "/", wait_until="networkidle", timeout=30000)
        pg.evaluate("(m)=>{location.hash='#'+m}", m)
        pg.wait_for_timeout(700)
        texts[m] = pg.inner_text("#work")
    result["page_errors"] = errs
    b.close()

for a in arts:
    title = a.get("title") or ""
    kw = short_kw(title)
    if not kw:
        continue
    hits = {}
    for m, txt in texts.items():
        if kw in txt:
            # 抓标题所在行及后续2行状态上下文
            lines = [l.strip() for l in txt.split("\n") if l.strip()]
            ctxs = []
            for i, l in enumerate(lines):
                if kw in l:
                    ctxs.append(" | ".join(lines[i:i+3])[:120])
            hits[m] = ctxs[:2]
    entry = {"title": title[:40], "date": a.get("date"), "webStatus_truth": a.get("webStatus"),
             "draftStatus_truth": a.get("draftStatus"), "appearances": hits}
    # 判定不一致：truth=PUBLISHED 但某页显示 待部署/未上线/状态待同步；truth=PENDING 但显示 已上线
    issues = []
    if not hits:
        entry["issue"] = "未在任何对账页出现"
        result["not_shown"].append(entry["title"])
        continue
    for m, ctxs in hits.items():
        for c in ctxs:
            if a.get("webStatus") == "PUBLISHED" and any(w in c for w in ["待部署", "未上线", "PENDING"]):
                issues.append(f"{m}: 显示待部署/未上线但真实已发布")
            if a.get("webStatus") != "PUBLISHED" and any(w in c for w in ["已上线", "已发布网站"]):
                issues.append(f"{m}: 显示已上线但真实 PENDING")
            if a.get("draftStatus") == "UPLOADED_VERIFIED" and m == "wechat" and "状态待同步" not in c and any(w in c for w in ["已发表", "PUBLISHED"]):
                issues.append(f"{m}: 公众号显示已发表但档案为已上传核验(需后台回写)")
    entry["issues"] = issues
    if issues:
        result["mismatches"].append(entry)
    else:
        result["matched"] += 1

out = OUT / "26_full_cross_page.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "| 总篇数", result["total_articles"], "| 一致", result["matched"],
      "| 不一致", len(result["mismatches"]), "| 未出现", len(result["not_shown"]), "| errors", len(result["page_errors"]))
for mm in result["mismatches"][:20]:
    print("❌", mm["title"][:28], "|", "; ".join(mm["issues"]))
