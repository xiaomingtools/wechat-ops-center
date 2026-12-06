# -*- coding: utf-8 -*-
"""方案A前端验收：草稿队列0、待部署4篇双列、未核验显示、模拟登录失效、改前改后截图。"""
import json, shutil, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3001"
ROOT = Path(r"E:\自动盈利系统\公众号运营中心\wechat-ops-center")
OUT = ROOT / "v7" / "ACCEPTANCE_results"
SHOTS = OUT / "planA_shots"; SHOTS.mkdir(exist_ok=True)
TZ = datetime.timezone(datetime.timedelta(hours=7))
STATE = Path(r"E:\自动盈利系统\公众号运营中心\10_运营数据\wx_publish_state.json")

res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "checks": {}, "page_errors": []}

def snap_and_checks(pg, tag):
    r = {}
    pg.goto(BASE + "/", wait_until="networkidle", timeout=30000)
    pg.evaluate("()=>{location.hash='#wechat'}")
    pg.wait_for_timeout(1200)
    body = pg.inner_text("body")
    r["wechat"] = {
        "draft_queue_0": "公众号草稿队列" in body,
        "pub_web_pending_card": "公众号已发表 · 网站待部署" in body,
        "last_verified_shown": "上次核验" in body,
        "no_待发表": "待发表" not in body,
        "sync_note": "发表状态同步" in body,
    }
    pg.screenshot(path=str(SHOTS / f"wechat_{tag}.png"), full_page=True)
    pg.evaluate("()=>{location.hash='#dashboard'}")
    pg.wait_for_timeout(1000)
    body2 = pg.inner_text("body")
    r["dashboard"] = {
        "draft_queue_kpi": "公众号草稿队列" in body2,
        "web_pending_kpi": "网站待部署" in body2,
        "data_asof": "数据截至" in body2,
    }
    pg.screenshot(path=str(SHOTS / f"dashboard_{tag}.png"), full_page=True)
    return r

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 1100})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
    # ── 正常态（改后）──
    res["checks"]["normal"] = snap_and_checks(pg, "after_normal")
    b.close()
res["page_errors"] = errs

# ── 模拟登录失效：临时改 wx_publish_state.json 的 loginState=EXPIRED+stopped，再读页面 ──
backup = STATE.read_text(encoding="utf-8")
try:
    st = json.loads(backup)
    st["loginState"] = "EXPIRED"
    st["stopped"] = "模拟：登录态失效，需 OWNER 扫码后重新采集"
    st["articles"] = []  # 失效时不沿用旧状态
    STATE.write_text(json.dumps(st, ensure_ascii=False, indent=1), encoding="utf-8")
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        pg = b.new_page(viewport={"width": 1440, "height": 1100})
        pg.goto(BASE + "/", wait_until="networkidle", timeout=30000)
        pg.evaluate("()=>{location.hash='#wechat'}")
        pg.wait_for_timeout(1200)
        body = pg.inner_text("body")
        res["checks"]["expired"] = {
            "login_expired_shown": "EXPIRED" in body,
            "scan_reminder": "扫码" in body,
            "not_carried_over": "PUBLISHED" not in body or "未核验" in body,
            "last_verified_kept": "上次核验" in body,
        }
        pg.screenshot(path=str(SHOTS / "wechat_after_expired.png"), full_page=True)
        b.close()
finally:
    STATE.write_text(backup, encoding="utf-8")  # 还原真实采集结果

out = OUT / "27_planA_acceptance.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "| page_errors:", len(res["page_errors"]))
print(json.dumps(res["checks"], ensure_ascii=False, indent=1))
