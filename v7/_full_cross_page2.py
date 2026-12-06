# -*- coding: utf-8 -*-
"""全量对账复核：用完整标题匹配，修正 Gemini 撞车；并核查 11 篇未出现原因。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
TZ = datetime.timezone(datetime.timedelta(hours=7))
truth = json.load(Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\_appdata_check.json").open(encoding="utf-8"))
arts = truth.get("articles") or []

def norm(t):
    return re.sub(r"[\s？?：:，,。！!（）()·]", "", t or "")

MODULES = ["dashboard", "production", "planning", "assets", "wechat", "website", "analytics"]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 1000})
    texts = {}
    for m in MODULES:
        pg.goto(BASE + "/", wait_until="networkidle", timeout=30000)
        pg.evaluate("(m)=>{location.hash='#'+m}", m)
        pg.wait_for_timeout(700)
        texts[m] = norm(pg.inner_text("#work"))
    b.close()

result = {"checked_at": datetime.datetime.now(TZ).isoformat(), "total": len(arts),
          "mismatches": [], "matched": 0, "not_shown": [], "note": "完整标题规范化匹配"}
for a in arts:
    full = norm(a.get("title") or "")
    if not full: continue
    hits = {}
    for m, txt in texts.items():
        if full in txt: hits[m] = True
    issues = []
    if not hits:
        result["not_shown"].append(a.get("title"))
        continue
    if a.get("webStatus") == "PUBLISHED":
        if not hits.get("website"):
            issues.append("真实PUBLISHED但website页未出现（可能在待部署表/分页外）")
        for m in hits:
            if m == "website": continue
            if full in texts[m]:
                pass  # 其他页出现本身不算错，状态词由上下文判定复杂，此处只对 website 判状态
    else:
        if hits.get("website"):
            # website 页出现且可能标已上线 → 检查该标题是否在"已发布内容"表（粗判：若 website 文本中标题后紧跟"已上线"则报）
            issues.append("真实PENDING但出现在website页，需人工确认是否被标已上线")
    if issues:
        result["mismatches"].append({"title": a.get("title"), "date": a.get("date"),
                                     "webStatus": a.get("webStatus"), "issues": issues})
    else:
        result["matched"] += 1

out = OUT / "26_full_cross_page.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED | 总", result["total"], "| 一致", result["matched"], "| 不一致", len(result["mismatches"]), "| 未出现", len(result["not_shown"]))
for mm in result["mismatches"]: print("❌", mm["title"][:36], mm["webStatus"], "|", "; ".join(mm["issues"]))
print("未出现:")
for t in result["not_shown"]: print("  -", t[:40])
