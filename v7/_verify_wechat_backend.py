# -*- coding: utf-8 -*-
"""只读核对公众号后台：草稿箱 + 发表记录，逐篇匹配 8 篇标题。
只读，不发表、不删除、不点任何编辑/发布控件。
"""
import json, datetime, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))
NOW = datetime.datetime.now(TZ).isoformat()

# 8 篇待核对（7 篇待发表 + 草稿箱里的"报销PDF要拆开"）
TARGETS = [
    {"short": "公式不会写", "kw": ["公式不会写", "一句话帮你写出来"]},
    {"short": "AI还在充值", "kw": ["AI 还在充值", "AI还在充值", "免费 AI 装进", "免费AI装进"]},
    {"short": "一条视频贵46倍", "kw": ["一条视频贵", "视频的真实成本账", "46 倍"]},
    {"short": "资料堆了一桌", "kw": ["资料堆了一桌", "答案出处在哪"]},
    {"short": "文件能打开", "kw": ["文件能打开", "预览却不行"]},
    {"short": "复制第二段", "kw": ["复制第二段", "第一段就没了", "Win＋V", "Win+V"]},
    {"short": "截图工具怎么选", "kw": ["截图工具怎么选", "ShareX"]},
    {"short": "报销PDF要拆开", "kw": ["报销PDF要拆开", "报销 PDF", "一页页手动拖"]},
]

def classify(body, kwlist):
    return any(k in body for k in kwlist)

result = {
    "checked_at": NOW,
    "method": "浏览器只读打开公众号后台草稿箱 + 发表记录两个列表，逐篇文本匹配；不发表/不删除/不点编辑",
    "targets": [],
    "backend": {},
}

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(3500)
        logged = "token=" in pg.url
        result["backend"]["logged_in"] = logged
        result["backend"]["home_url_tail"] = pg.url.split("token=")[0][-90:]
        if not logged:
            result["backend"]["note"] = "登录态失效，无法核对"
        else:
            # 抓左侧所有菜单链接，定位草稿箱与发表记录
            links = pg.eval_on_selector_all("a", """els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))""")
            result["backend"]["menu_links"] = [x for x in links if any(w in x["t"] for w in ["草稿箱", "发表记录", "已发表", "内容管理"])][:12]

            pages = {}
            for label, keys in [("草稿箱", ["草稿箱"]), ("发表记录", ["发表记录"])]:
                target = next((x for x in links if label in x["t"]), None)
                if not target:
                    pages[label] = {"found_menu": False}
                    continue
                href = target["h"]
                if href.startswith("/"):
                    href = "https://mp.weixin.qq.com" + href
                pg.goto(href, wait_until="domcontentloaded", timeout=45000)
                pg.wait_for_timeout(4000)
                body = pg.inner_text("body")
                # 提取文章标题行：公众号草稿/发表列表通常是 div，含标题文本
                pages[label] = {
                    "found_menu": True,
                    "url_tail": pg.url.split("token=")[0][-90:],
                    "body_len": len(body),
                    "body": body[:4000],
                    "matched": {t["short"]: classify(body, t["kw"]) for t in TARGETS},
                }
                pg.screenshot(path=str(OUT / f"verify_{'draft' if label=='草稿箱' else 'published'}.png"), full_page=True)
            result["backend"]["pages"] = pages
    except Exception as e:
        result["backend"]["error"] = repr(e)[:300]
    finally:
        ctx.close()

# 汇总逐篇结论
pages = result["backend"].get("pages", {})
draft_page = pages.get("草稿箱", {})
pub_page = pages.get("发表记录", {})
for t in TARGETS:
    in_draft = draft_page.get("matched", {}).get(t["short"], False)
    in_pub = pub_page.get("matched", {}).get(t["short"], False)
    if in_draft and not in_pub:
        state = "在草稿箱"
    elif in_pub:
        state = "已发表"
    elif in_draft and in_pub:
        state = "草稿箱+发表记录均出现"
    else:
        state = "找不到"
    result["targets"].append({
        "short": t["short"],
        "keywords": t["kw"],
        "state": state,
        "in_draft": in_draft,
        "in_published": in_pub,
        "checked_at": NOW,
        "evidence": f"草稿箱匹配={in_draft}, 发表记录匹配={in_pub}; 截图 verify_draft.png / verify_published.png",
    })

out = OUT / "15_wechat_backend_verify.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name)
print(json.dumps({k["short"]: k["state"] for k in result["targets"]}, ensure_ascii=False, indent=1))
print("logged_in:", result["backend"].get("logged_in"))
