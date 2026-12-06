# -*- coding: utf-8 -*-
"""统计口径改前/改后数字对比（用户要求先给数字）。"""
import json
d = json.load(open("v7/_appdata_check.json", encoding="utf-8"))
ov = d.get("overview") or {}
arts = d.get("articles") or []
drafts = d.get("drafts") or []
kb = d.get("kanban") or {}
dul = d.get("dataUpdateLog") or []

print("=== 统计口径改前/改后 ===")
print("1. 草稿状态")
print("   改前: 7篇全显示 pending（因 API drafts 无 status 字段），KPI 却写'草稿已验证7' → 矛盾")
verified = sum(1 for x in drafts if (x.get("actualImages") or 0) > 0)
novalid = sum(1 for x in drafts if (x.get("actualImages") or 0) == 0)
print(f"   改后: 按回读图证据 → 有回读图 {verified} 篇（标'草稿已验证'）, 0/4 图 {novalid} 篇（标'未核验'）, 共 {len(drafts)} 篇待发表")
for x in drafts:
    print(f"     {x.get('date')} {x.get('actualImages')}/{x.get('expectedImages')} {x.get('title','')[:24]}")
print(f"2. 网站已发布: 改前/改后均 {len([a for a in arts if a.get('webStatus')=='PUBLISHED'])}（真实 PUBLISHED 回执，不变）")
print(f"3. 内容总数: 改前/改后均 {ov.get('totalArticles')}（不变）")
print("4. 本期新增")
print(f"   改前: 0（dataUpdateLog 无 type=new 字段，filter 永远空）")
today = "2026-12-05"
today_logs = [x for x in dul if x.get("date") == today]
print(f"   改后: 按 dataUpdateLog 今日(date={today})实际成功采集 {len(today_logs)} 条；'本期新增'语义不清→改为明确标签，不再显示误导性0")
print(f"   今日台账 planned: {[x.get('planned') for x in today_logs]}")
pub = kb.get("published") or []
dates = [x.get("business_date", "") for x in pub]
print(f"5. 已交付(kanban.published): {len(pub)} 篇, 时间范围 {min(dates)} ~ {max(dates)}")
print("   改前: 文案'内容交付36(通关率)' 与 已交付8 混用 → 两个口径")
print("   改后: 分别标注 — 内容交付(全量 publishedCount)={}, 生产看板已交付(近期生产批次8条,11-29起)".format(ov.get("publishedCount")))
print(f"6. 异常: 改前 异常通知={ov.get('alertCount')}(alerts[]) 但 risks={len(d.get('risks') or [])} 条")
print("   改后: 拆分 — 系统告警(alerts)=0, 经营风险(risks)=2（分开显示，不再矛盾）")
print(f"7. 待部署: {len([a for a in arts if a.get('webStatus')!='PUBLISHED'])} 篇（不变）")
