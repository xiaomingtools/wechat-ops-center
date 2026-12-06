# -*- coding: utf-8 -*-
import json
d = json.load(open("v7/_appdata_check.json", encoding="utf-8"))

print("=== P1-7 未来选题重复核实 ===")
tw = d.get("thisWeekPlan") or {}
print("today:", tw.get("today", {}).get("title"), tw.get("today", {}).get("status"))
print("tomorrow:", tw.get("tomorrow", {}).get("title"), tw.get("tomorrow", {}).get("status"))
for u in tw.get("upcoming", []):
    print("upcoming:", u.get("date"), u.get("title"), u.get("status"))
print("--- Data.upcoming() 合并后 ---")
out = []
for u in tw.get("upcoming", []):
    out.append((u.get("date"), u.get("title"), u.get("status")))
if tw.get("today") and tw["today"].get("title"):
    out.append((tw["today"].get("date", "今日"), tw["today"]["title"], tw["today"].get("status"), "isToday"))
if tw.get("tomorrow") and tw["tomorrow"].get("title"):
    out.append((tw["tomorrow"].get("date", "明日"), tw["tomorrow"]["title"], tw["tomorrow"].get("status"), "isTomorrow"))
for x in out:
    print("  ", x)

print("\n=== P0-5 短日期字段（可能导致NaN）===")
for key in ["drafts", "publishHistory", "workLog", "dataUpdateLog", "alerts", "risks"]:
    arr = d.get(key) or []
    bad = []
    for x in arr:
        if not isinstance(x, dict):
            continue
        for k, v in x.items():
            if isinstance(v, str) and ("at" in k.lower() or "date" in k.lower()) and v and len(v) < 10:
                bad.append((k, v))
    print(key, "短日期字段:", bad[:6])

print("\n=== 待办清单数据 ===")
for x in (d.get("drafts") or []):
    print("草稿", x.get("date"), "img", str(x.get("actualImages")) + "/" + str(x.get("expectedImages")), x.get("title", "")[:30])
for a in (d.get("articles") or []):
    if a.get("webStatus") != "PUBLISHED":
        print("待部署", a.get("date"), a.get("title", "")[:30], "guideId=", a.get("guideId"), "url=", a.get("websiteUrl"))
