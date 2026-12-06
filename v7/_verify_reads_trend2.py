# -*- coding: utf-8 -*-
"""只读：后台内容分析页上下文内 fetch 逐日阅读趋势接口（同源带凭据），抽3天核对。"""
import json, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(r"E:\自动盈利系统\公众号运营中心")
PROFILE = ROOT / ".workbuddy" / "wx-profile"
OUT = ROOT / "wechat-ops-center" / "v7" / "ACCEPTANCE_results"
TZ = datetime.timezone(datetime.timedelta(hours=7))
res = {"checked_at": datetime.datetime.now(TZ).isoformat(), "error": None}
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, viewport={"width": 1440, "height": 1100})
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        pg.goto("https://mp.weixin.qq.com/", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(2500)
        if "token=" not in pg.url:
            res["error"] = "登录态失效，需扫码"
        else:
            # 从 home 页提取 token
            token = pg.url.split("token=")[1].split("&")[0]
            links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
            ca = next((x for x in links if "内容分析" in x["t"]), None)
            href = ca["h"] if ca else f"/misc/appmsganalysis?action=report&type=daily_v2&token={token}"
            if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
            # 在内容分析页上下文里探测页面 JS 变量（图表数据通常挂在 window）
            pg.goto(href, wait_until="domcontentloaded", timeout=45000)
            pg.wait_for_timeout(4000)
            r = pg.evaluate("""()=>{
              const out={keys:[],cand:[]};
              for(const k of Object.keys(window)){
                try{
                  const v=window[k];
                  if(v&&typeof v==='object'&&(k.toLowerCase().includes('data')||k.toLowerCase().includes('chart')||k.toLowerCase().includes('trend'))){
                    out.keys.push(k);
                    const s=JSON.stringify(v);
                    if(s&&s.length>50&&s.length<200000&&/read|阅读/.test(s)) out.cand.push({k,len:s.length,s:s.slice(0,1200)});
                  }
                }catch(e){}
              }
              return out;
            }""")
            res["win_keys"] = r["keys"][:25]
            res["candidates"] = r["cand"][:6]
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()
out = OUT / "24_backend_tendency.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"])
print("keys:", res.get("win_keys"))
for c in (res.get("candidates") or []):
    print("CAND", c["k"], c["len"], c["s"][:300])
