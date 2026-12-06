# -*- coding: utf-8 -*-
"""只读遍历公众号后台发表记录全部页，逐篇匹配 7+1 标题。只读，不点任何编辑/发布控件。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))
NOW = datetime.datetime.now(TZ).isoformat()

TARGETS = [
    {"short": "公式不会写", "kw": ["公式不会写", "一句话帮你写出来", "AI 一句话"]},
    {"short": "AI还在充值", "kw": ["AI 还在充值", "AI还在充值", "免费 AI 装进", "免费AI装进", "装进你的电脑"]},
    {"short": "一条视频贵46倍", "kw": ["一条视频贵", "视频的真实成本账", "46 倍", "AI 视频的真实成本"]},
    {"short": "资料堆了一桌", "kw": ["资料堆了一桌", "答案出处在哪", "Gemini Notebook 的引用"]},
    {"short": "文件能打开", "kw": ["文件能打开", "预览却不行", "先分清这三件事"]},
    {"short": "复制第二段", "kw": ["复制第二段", "第一段就没了", "Win＋V", "Win+V", "把内容找回来"]},
    {"short": "截图工具怎么选", "kw": ["截图工具怎么选", "ShareX", "系统自带和"]},
    {"short": "报销PDF要拆开", "kw": ["报销PDF要拆开", "报销 PDF 要拆开", "一页页手动拖"]},
]

result = {"checked_at": NOW, "method": "只读遍历发表记录分页（begin 递增），逐页文本匹配 8 篇标题；不发表/不删除",
          "pages_scanned": 0, "all_titles": [], "matches": {}, "error": None}

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(3000)
        if "token=" not in pg.url:
            result["error"] = "登录态失效"
        else:
            # 取发表记录首菜单URL
            links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
            pl = next((x for x in links if "发表记录" in x["t"]), None)
            base = pl["h"] if pl else "/cgi-bin/appmsgpublish?sub=list&begin=0&count=10"
            if base.startswith("/"):
                base = "https://mp.weixin.qq.com" + base
            # 逐页遍历 begin=0,10,20...（最多 20 页防死循环）
            for begin in range(0, 200, 10):
                url = base.replace("begin=0", f"begin={begin}")
                pg.goto(url, wait_until="domcontentloaded", timeout=45000)
                pg.wait_for_timeout(1800)
                body = pg.inner_text("body")
                if "共发表了" not in body and begin > 0:
                    break
                # 提取可能的文章标题行（含中文问号/冒号的长句）
                for line in body.split("\n"):
                    line = line.strip()
                    if len(line) >= 8 and any(ch in line for ch in "？?：:") and "已发表" not in line:
                        result["all_titles"].append({"begin": begin, "title": line})
                hits = {t["short"]: [k for k in t["kw"] if k in body] for t in TARGETS}
                for short, kws in hits.items():
                    if kws and short not in result["matches"]:
                        result["matches"][short] = {"begin": begin, "keywords": kws,
                                                     "snippet": body[:1200]}
                result["pages_scanned"] += 1
                if begin > 0 and "下一页" not in body and "下一页" not in pg.content():
                    break
    except Exception as e:
        result["error"] = repr(e)[:300]
    finally:
        ctx.close()

out = OUT / "16_publish_history_verify.json"
json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "pages_scanned=", result["pages_scanned"], "titles=", len(result["all_titles"]))
print("matches:")
for t in TARGETS:
    m = result["matches"].get(t["short"])
    print(" ", t["short"], "->", ("已发表 @begin=%s kw=%s" % (m["begin"], m["keywords"])) if m else "未在发表记录找到")
