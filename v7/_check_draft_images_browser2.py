# -*- coding: utf-8 -*-
"""只读核对草稿箱：点击左侧'草稿箱'菜单，读取列表，不改任何状态。"""
import json, re, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
KEYWORDS = ["资料堆了一桌", "文件能打开", "复制第二段", "截图工具怎么选", "公式不会写"]

result = {"checked_at": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).isoformat(),
          "method": "浏览器后台左侧草稿箱菜单（只读，仅查看）", "note": ""}

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(3000)
        if "token=" not in pg.url:
            result["note"] = "登录态失效"
        else:
            # 找左侧草稿箱链接（只读点击导航）
            links = pg.eval_on_selector_all("a", """els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''})).filter(x=>x.t.includes('草稿箱'))""")
            result["draft_links"] = links[:5]
            if links:
                href = links[0]["h"]
                if href.startswith("/"):
                    href = "https://mp.weixin.qq.com" + href
                pg.goto(href, wait_until="domcontentloaded", timeout=45000)
                pg.wait_for_timeout(3500)
                body = pg.inner_text("body")
                result["url_tail"] = pg.url.split("token=")[0][-80:]
                result["body_len"] = len(body)
                result["body_head"] = body[:500]
                rows = pg.eval_on_selector_all("tr", """els=>els.map(r=>Array.from(r.querySelectorAll('th,td')).map(c=>(c.innerText||'').trim()).filter(Boolean))""")
                result["rows"] = rows[:30]
                # 用更宽松的文本匹配（草稿列表可能是div卡片）
                for kw in KEYWORDS:
                    result.setdefault("matched", []).append({"keyword": kw, "in_body": kw in body})
                pg.screenshot(path=str(OUT / "draftbox_readonly2.png"), full_page=True)
                result["note"] = "已只读打开草稿箱"
            else:
                result["note"] = "未找到草稿箱菜单链接"
    except Exception as e:
        result["note"] = "EXCEPTION " + repr(e)[:200]
    finally:
        ctx.close()

print(json.dumps(result, ensure_ascii=False, indent=1)[:4000])
with open(OUT / "11c_draftbox_browser.json", "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, indent=1)
