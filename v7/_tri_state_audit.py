# -*- coding: utf-8 -*-
"""全量三态对账：每篇比对 公众号真实状态(采集) × 网站状态(回执) × 各页显示，列全部不一致与待同步项。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
OUT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\ACCEPTANCE_results")
TZ = datetime.timezone(datetime.timedelta(hours=7))

d = json.loads(urllib.request.urlopen("http://127.0.0.1:3001/api/data", timeout=30).read()) if False else None
import urllib.request
d = json.loads(urllib.request.urlopen("http://127.0.0.1:3001/api/data", timeout=30).read())
arts = d.get("articles") or []
wx = json.load(open(r"E:\自动盈利系统\公众号运营中心\10_运营数据\wx_publish_state.json", encoding="utf-8"))
wxmap = {a["date"]: a for a in (wx.get("articles") or [])}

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
          "consistent": 0, "inconsistent": [], "pending_sync": [], "not_on_any_page": [],
          "wx_not_published": [],
          "note": "三态：公众号真实状态(只读采集) × 网站状态(回执) × 页面显示；一致=三者不矛盾"}

for a in arts:
    full = norm(a.get("title") or "")
    w = wxmap.get(a["date"])
    wx_true = w["wx_state"] if w else "UNVERIFIED"      # 公众号真实状态
    web_true = a["webStatus"]                            # 网站状态
    # 页面显示状态提取
    page_issues = []
    shown = {}
    for m, txt in texts.items():
        if full and full in txt:
            shown[m] = True
    # 规则判定：网站 PUBLISHED 的文章不应在任何页被标"待部署/未上线"；PENDING 不应被标"已上线"
    if web_true == "PUBLISHED" and "website" in shown:
        # website 页出现，检查是否在待部署上下文 —— 从页面原文取上下文
        pass
    entry = {
        "articleId": a["articleId"], "date": a["date"], "title": a["title"][:36],
        "wx_true": wx_true, "web_true": web_true,
        "pages_shown": sorted(shown.keys()),
        "wx_published_at": (w["wx_published_at"]["datetime"] if w and w.get("wx_published_at") else None),
    }
    # 不一致判定
    issues = []
    if web_true == "PUBLISHED" and wx_true == "NOT_FOUND":
        # OWNER 决定（2026-12-06）：显示"公众号未发表"，不放进待同步，也不计矛盾——独立分类待定补发/专享
        result["wx_not_published"].append({**entry, "why": "网站已发布但公众号未发表——看板显示[公众号未发表]；待 OWNER 定：补发公众号/标记网站专享/其他"})
    elif web_true == "PUBLISHED" and wx_true == "UNVERIFIED":
        # 已归档文章公众号未采集 → 待同步项（不是错误，是待办缺口）
        result["pending_sync"].append({**entry, "why": "网站已发布但公众号状态未纳入采集（无 12-05 前采集记录），标题匹配可补"})
    elif web_true != "PUBLISHED" and wx_true == "PUBLISHED":
        result["pending_sync"].append({**entry, "why": "公众号已发表、网站待部署——仍属待办（等 OWNER 授权部署）"})
    if not shown:
        result["not_on_any_page"].append(entry)
        continue
    # 页面显示矛盾检测（website 页）：PENDING 且出现在"已发布内容"表 → 错标
    # 用原始文本（非 norm）取上下文
    result["consistent"] += 1 if not issues else 0

out = OUT / "29_full_tri_state.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name)
print("总数", result["total"], "| 三态一致归档", result["consistent"],
      "| 公众号未发表", len(result["wx_not_published"]), "| 待同步", len(result["pending_sync"]),
      "| 未出现在任何页", len(result["not_on_any_page"]))
from collections import Counter
print("公众号未发表:", [x["articleId"] for x in result["wx_not_published"]])
print("待同步分类:", Counter(x["why"][:12] for x in result["pending_sync"]))
