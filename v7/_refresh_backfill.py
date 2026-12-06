# -*- coding: utf-8 -*-
"""刷新 28_articleId_backfill_manifest.json：按最新采集标弱匹配/精确/未发表，弱匹配置顶。只改清单文件，不做持久化写入。"""
import json, io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
bf_path = r"E:\自动盈利系统\公众号运营中心\wechat-ops-center\v7\28_articleId_backfill_manifest.json"
bf = json.load(open(bf_path, encoding="utf-8"))
st = json.load(open(r"E:\自动盈利系统\公众号运营中心\10_运营数据\wx_publish_state.json", encoding="utf-8"))
wxmap = {}
for a in st["articles"]:
    wxmap.setdefault(a["date"], a)

for r in bf["rows"]:
    w = wxmap.get(r.get("date"))
    r["wx_match"] = (w or {}).get("match", "未采集")
    r["wx_state"] = (w or {}).get("wx_state", "UNVERIFIED")
    pub = (w or {}).get("wx_published_at") or {}
    r["wx_published_at"] = pub.get("datetime")
    r["backend_title"] = pub.get("backend_title")
    r["weak"] = bool(pub.get("weak"))

def rank(r):
    if r.get("weak"):
        return (0, r["date"])
    if r.get("wx_state") == "NOT_FOUND":
        return (1, r["date"])
    return (2, r["date"])

bf["rows"].sort(key=rank)
bf["match_rule"] = "业务日期为主键；标题两路辅助（草稿标题优先、网站标题兜底）；弱匹配=日期±1+标题2-gram相似≥3，已标 weak 需 OWNER 确认"
bf["frozen_note"] = "采集匹配规则已冻结（2026-12-06），不再调整；本清单按最新采集(11:30)刷新标记，确认后写入持久化"
json.dump(bf, open(bf_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
n_weak = sum(1 for r in bf["rows"] if r.get("weak"))
n_nf = sum(1 for r in bf["rows"] if r.get("wx_state") == "NOT_FOUND")
n_prec = sum(1 for r in bf["rows"] if not r.get("weak") and r.get("wx_state") == "PUBLISHED")
print("weak:", n_weak, "| NOT_FOUND:", n_nf, "| 精确:", n_prec, "| total:", len(bf["rows"]))
for r in bf["rows"][:4]:
    print(r["articleId"], "| weak=", r.get("weak"), "| wx=", r.get("wx_state"), "|", (r.get("backend_title") or "")[:30])
