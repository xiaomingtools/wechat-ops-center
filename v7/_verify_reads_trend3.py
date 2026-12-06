# -*- coding: utf-8 -*-
"""只读：内容分析页 performance entries 找趋势接口，页面上下文 fetch 逐日数据。"""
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
            links = pg.eval_on_selector_all("a", "els=>els.map(e=>({t:(e.innerText||'').trim(),h:e.getAttribute('href')||''}))")
            ca = next((x for x in links if "内容分析" in x["t"]), None)
            href = ca["h"] if ca else "/misc/appmsganalysis?action=report&type=daily_v2"
            if href.startswith("/"): href = "https://mp.weixin.qq.com" + href
            pg.goto(href, wait_until="domcontentloaded", timeout=45000)
            pg.wait_for_timeout(4500)
            r = pg.evaluate("""async ()=>{
              const ents=performance.getEntriesByType('resource').map(e=>e.name).filter(u=>/tendency|stat|trend|analysis/i.test(u));
              const uniq=[...new Set(ents)].slice(0,10);
              const fetched=[];
              for(const u of uniq){
                try{
                  const r2=await fetch(u,{credentials:'include'});
                  const t=await r2.text();
                  if(t&&t.length>50) fetched.push({u:u.slice(0,140),status:r2.status,len:t.length,head:t.slice(0,1500)});
                }catch(e){fetched.push({u:u.slice(0,140),err:String(e).slice(0,80)});}
              }
              return {uniq,fetched};
            }""")
            res["urls"] = r["uniq"]
            res["fetched"] = r["fetched"][:8]
    except Exception as e:
        res["error"] = repr(e)[:250]
    finally:
        ctx.close()
out = OUT / "24_backend_tendency.json"
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED", out.name, "error=", res["error"])
print("urls:", json.dumps(res.get("urls", []), ensure_ascii=False)[:600])
for f in (res.get("fetched") or []):
    print("---", f.get("u"), f.get("status"), f.get("len"))
    print((f.get("head") or f.get("err") or "")[:600])
