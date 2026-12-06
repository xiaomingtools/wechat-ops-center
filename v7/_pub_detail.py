# -*- coding: utf-8 -*-
"""只读精确核对发表记录：逐页解析 body 文本，提取每条发表的时间+标题原文+页码，截图。"""
import json, datetime, re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
SHOTS = OUT / "pub_shots"; SHOTS.mkdir(exist_ok=True)
TZ = datetime.timezone(datetime.timedelta(hours=7))
NOW = datetime.datetime.now(TZ).isoformat()

# 看板 7 篇标题（用于逐篇匹配）
BOARD = [
    {"short": "公式不会写", "kw": ["公式不会写", "一句话帮你写出来"]},
    {"short": "AI还在充值", "kw": ["AI 还在充值", "AI还在充值", "装进你的电脑"]},
    {"short": "一条视频贵46倍", "kw": ["一条视频贵", "视频的真实成本账", "46 倍"]},
    {"short": "资料堆了一桌", "kw": ["资料堆了一桌", "答案出处在哪"]},
    {"short": "文件能打开", "kw": ["文件能打开", "预览却不行"]},
    {"short": "复制第二段", "kw": ["复制第二段", "第一段就没了", "Win＋V", "Win+V"]},
    {"short": "截图工具怎么选", "kw": ["截图工具怎么选", "ShareX"]},
]

TIME_RE = re.compile(r"^(昨天|前天|今天|星期[一二三四五六日]|周[一二三四五六日]|\d{1,2}月\d{1,2}日|\d{4}-\d{2}-\d{2})\s+\d{1,2}:\d{2}$")
DATE_SHORT_RE = re.compile(r"^\d{1,2}-\d{1,2}$")

result = {"checked_at": NOW, "method": "只读遍历发表记录14页，解析时间+标题原文；截图存 pub_shots/",
          "pages_scanned": 0, "records": [], "board_match": {}}

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
    pg.wait_for_timeout(3000)
    logged = "token=" in pg.url
    result["logged_in"] = logged
    if logged:
        for begin in range(0, 200, 10):
            url = f"https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin={begin}&count=10"
            pg.goto(url, wait_until="domcontentloaded", timeout=45000)
            pg.wait_for_timeout(2000)
            body = pg.inner_text("body")
            if "共发表了" not in body and begin > 0:
                break
            lines = [l.strip() for l in body.split("\n") if l.strip()]
            # 解析：时间行 → 后面'已发表' → 标题行
            cur_time = None
            for i, line in enumerate(lines):
                if TIME_RE.match(line):
                    cur_time = line
                if line == "已发表":
                    # 标题：已发表后第一个非空、非数字计数、非"开启留言"的行
                    for j in range(i + 1, min(i + 4, len(lines))):
                        t = lines[j]
                        if t and t != "已发表" and not re.match(r"^\d+$", t) and "开启留言" not in t and "已自动" not in t and "去查看" not in t:
                            result["records"].append({"time": cur_time, "title": t, "page_begin": begin})
                            break
            result["pages_scanned"] += 1
            pg.screenshot(path=str(SHOTS / f"page_begin_{begin}.png"), full_page=True)
            if begin > 0 and "下一页" not in body:
                break
    ctx.close()

# 逐篇匹配看板标题
for b in BOARD:
    hits = [r for r in result["records"] if any(k in r["title"] for k in b["kw"])]
    result["board_match"][b["short"]] = hits

out = OUT / "18_pub_detail.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "pages=", result["pages_scanned"], "records=", len(result["records"]))
for b in BOARD:
    hits = result["board_match"][b["short"]]
    if hits:
        h = hits[0]
        print(f"{b['short']}: 时间={h['time']} 标题原文={h['title'][:40]} 页码begin={h['page_begin']} 命中{len(hits)}条")
    else:
        print(f"{b['short']}: 未匹配")
