# -*- coding: utf-8 -*-
"""只读核对：公众号草稿箱真实图片数 vs 看板显示的 0/4。
仅调用官方 draft/batchget（纯查询），不发表、不修改、不删除任何草稿。
凭证从本地 wx.env 读取，不打印、不写云端。
"""
import sys, json, datetime
sys.path.insert(0, r"E:\自动盈利系统\公众号运营中心\automation")
from wx_api_token import api_post

# 看板里 0/4 的 4 篇草稿（business_date + 标题关键词）
TARGET = [
    ("2026-10-26", "资料堆了一桌"),
    ("2026-10-25", "文件能打开"),
    ("2026-10-24", "复制第二段"),
    ("2026-10-23", "截图工具怎么选"),
]

result = {"checked_at": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).isoformat(),
          "method": "官方 API draft/batchget（只读查询）", "targets": [], "note": ""}

try:
    # 拉取草稿箱全部（分页）
    all_items = []
    offset = 0
    while True:
        d = api_post("draft/batchget", {"offset": offset, "count": 20, "no_content": 0})
        if d.get("errcode") not in (0, None):
            result["note"] = f"API错误 errcode={d.get('errcode')} errmsg={d.get('errmsg')}"
            break
        items = d.get("item", [])
        all_items.extend(items)
        total = d.get("total_count", 0)
        offset += len(items)
        if not items or offset >= total:
            break
    result["draftbox_total"] = len(all_items)

    for date, kw in TARGET:
        hit = None
        for it in all_items:
            news = (it.get("content") or {}).get("news_item", [])
            title = news[0].get("title", "") if news else ""
            if kw in title:
                # 统计正文图片：cover + content 里的 img
                cover = news[0].get("thumb_url", "") or news[0].get("thumb_media_id", "")
                content = news[0].get("content", "")
                import re
                imgs = re.findall(r"<img[^>]+src=", content or "")
                hit = {"title": title, "has_cover": bool(cover),
                       "content_img_count": len(imgs),
                       "total_media": (1 if cover else 0) + len(imgs)}
                break
        result["targets"].append({"board_date": date, "keyword": kw, "found_in_draftbox": bool(hit), **(hit or {})})
except Exception as e:
    result["note"] = "EXCEPTION " + repr(e)[:200]

print(json.dumps(result, ensure_ascii=False, indent=1))
with open("v7/ACCEPTANCE_results/11_draft_image_check.json", "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, indent=1)
