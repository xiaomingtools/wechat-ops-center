# -*- coding: utf-8 -*-
"""articleId 历史回填清单（给用户确认，确认后才写入数据文件）。"""
import json, urllib.request
d = json.loads(urllib.request.urlopen("http://127.0.0.1:3001/api/data", timeout=30).read())
arts = d.get("articles") or []
wx = json.load(open(r"E:\自动盈利系统\公众号运营中心\10_运营数据\wx_publish_state.json", encoding="utf-8"))
wxmap = {a["date"]: a for a in (wx.get("articles") or [])}

manifest = {
    "generated_at": "2026-12-06",
    "id_rule": "art-<业务日期>-<当日序号两位>，运行时已生效；确认后写入 manifest/daily_drafts 做持久化锚点",
    "match_rule": "业务日期为主键；标题仅作同日消歧辅助（草稿标题与网站标题可能不同）",
    "rows": [],
    "no_archive_drafts": [],  # articles 无档案的草稿（10-23/24/25）
}
for a in arts:
    w = wxmap.get(a["date"])
    manifest["rows"].append({
        "articleId": a["articleId"], "date": a["date"],
        "site_title": a["title"][:36],
        "draft_title": (w["draft_title"][:36] if w else None),
        "webStatus": a["webStatus"], "wxStatus": a["wxStatus"],
        "wx_published_at": (w["wx_published_at"]["datetime"] if w and w.get("wx_published_at") else None),
        "matched": bool(w),
    })
# 缺档草稿（在 wx_publish_state 但不在 articles）
arch_dates = {a["date"] for a in arts}
for date, w in wxmap.items():
    if date not in arch_dates:
        manifest["no_archive_drafts"].append({
            "date": date, "draft_title": w["draft_title"], "wx_state": w["wx_state"],
            "wx_published_at": (w["wx_published_at"]["datetime"] if w.get("wx_published_at") else None),
            "suggested_articleId": f"art-{date}-01",
            "note": "articles 无此业务日期档案（早于建档起点 10-26），建议补档或以草稿文件为锚",
        })
out = r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\28_articleId_backfill_manifest.json"
json.dump(manifest, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out)
print("articles 行:", len(manifest["rows"]), "| 缺档草稿:", len(manifest["no_archive_drafts"]))
for r in manifest["rows"][:6]:
    print(" ", r["articleId"], r["date"], r["webStatus"], r["wxStatus"], r["site_title"][:20])
for r in manifest["no_archive_drafts"]:
    print(" 缺档:", r["date"], r["draft_title"][:24], r["wx_state"])
