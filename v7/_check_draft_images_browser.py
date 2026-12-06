# -*- coding: utf-8 -*-
"""只读核对草稿箱图片数：用持久化登录态打开草稿箱列表页，仅截图+读文本。
不点击编辑/发表/删除，不改任何状态。凭证不出本地。
"""
import json, re, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
OUT.mkdir(parents=True, exist_ok=True)
KEYWORDS = ["资料堆了一桌", "文件能打开", "复制第二段", "截图工具怎么选"]

result = {"checked_at": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).isoformat(),
          "method": "浏览器后台草稿箱列表页（只读）", "pages": [], "matched": [], "note": ""}

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True,
                                               viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(3000)
        m = re.search(r"token=(\d+)", pg.url)
        if not m:
            result["note"] = "登录态失效：首页 URL 无 token，无法只读核对"
        else:
            t = m.group(1)
            # 草稿箱列表：type=2 草稿；action=list_ex
            cands = [
                f"https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=list&type=2&token={t}&lang=zh_CN",
                f"https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&token={t}&lang=zh_CN",
            ]
            for u in cands:
                try:
                    pg.goto(u, wait_until="domcontentloaded", timeout=45000)
                    pg.wait_for_timeout(3500)
                    body = pg.inner_text("body")
                    result["pages"].append({"url": pg.url.split("token=")[0] + "token=***", "len": len(body),
                                            "has_draft": "草稿" in body})
                    if "草稿" in body and len(body) > 300:
                        # 抓表格行
                        rows = pg.eval_on_selector_all("tr", """els=>els.map(r=>Array.from(r.querySelectorAll('th,td')).map(c=>(c.innerText||'').trim()).filter(Boolean))""")
                        result["tables"] = rows[:40]
                        for kw in KEYWORDS:
                            hits = [r for r in rows if any(kw in cell for cell in r)]
                            result["matched"].append({"keyword": kw, "found": bool(hits), "rows": hits[:2]})
                        pg.screenshot(path=str(OUT / "draftbox_readonly.png"), full_page=True)
                        result["note"] = "已只读打开草稿箱并截图"
                        break
                except Exception as e:
                    result["pages"].append({"url": u.split("token=")[0], "error": repr(e)[:150]})
    except Exception as e:
        result["note"] = "EXCEPTION " + repr(e)[:200]
    finally:
        ctx.close()

print(json.dumps(result, ensure_ascii=False, indent=1))
with open(OUT / "11b_draft_image_browser.json", "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, indent=1)
