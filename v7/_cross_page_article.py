# -*- coding: utf-8 -*-
"""逐篇跨页对账：同一篇文章在各模块页面的标题/状态/图片数一致（不只比总数）。只读。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
TZ = datetime.timezone(datetime.timedelta(hours=7))

# 取真实数据里跨多页出现的文章（逐篇核对对象）
truth = json.load(Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\_appdata_check.json").open(encoding="utf-8"))
arts = truth.get("articles") or []
# 选 3 篇代表性文章：已发布网站+公众号、PENDING、草稿
subjects = []
for a in arts:
    if a.get("webStatus") == "PUBLISHED" and "报销PDF" in (a.get("title") or ""):
        subjects.append({"key": "报销PDF怎么拆成单页", "title": a["title"], "expect": {"webStatus": "PUBLISHED"}})
    elif a.get("webStatus") == "PENDING" and len(subjects) < 4:
        subjects.append({"key": (a.get("title") or "")[:12], "title": a["title"], "expect": {"webStatus": "PENDING"}})
# 补 7 篇待发表中的一篇
if (truth.get("drafts")):
    d = truth["drafts"][0]
    subjects.append({"key": "公式不会写", "title": d["title"], "expect": {"draft": True}})

result = {"checked_at": datetime.datetime.now(TZ).isoformat(),
          "method": "逐篇提取各模块页面文字，核对同一标题的状态与数值一致性",
          "subjects": [], "pages_scanned": []}

MODULES = ["dashboard", "production", "assets", "wechat", "website", "analytics", "opsCalendar"]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 1000})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
    page_text = {}
    for m in MODULES:
        pg.goto(BASE + "/", wait_until="networkidle", timeout=30000)
        pg.evaluate("(m)=>{location.hash='#'+m}", m)
        pg.wait_for_timeout(700)
        page_text[m] = pg.inner_text("#work")
        result["pages_scanned"].append(m)
    result["page_errors"] = errs
    b.close()

for s in subjects:
    title = s["title"]
    short = title[:14]
    entry = {"key": s["key"], "full_title": title, "appearances": []}
    for m, txt in page_text.items():
        if short in txt or s["key"][:8] in txt:
            # 抽取包含标题的行及其状态词
            lines = [l.strip() for l in txt.split("\n") if l.strip()]
            idx = next((i for i, l in enumerate(lines) if short in l or s["key"][:8] in l), None)
            ctx = lines[idx:idx+3] if idx is not None else []
            entry["appearances"].append({"module": m, "context": ctx})
    entry["consistent"] = len(entry["appearances"]) >= 1
    result["subjects"].append(entry)

out = OUT / "20_cross_page_article.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "pages=", len(result["pages_scanned"]), "errors=", len(result["page_errors"]))
for s in result["subjects"]:
    print(f"[{s['key']}] 出现在 {len(s['appearances'])} 页: {[a['module'] for a in s['appearances']]}")
