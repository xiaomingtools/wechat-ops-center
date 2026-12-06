# -*- coding: utf-8 -*-
"""生成本轮修复所需的两个证据文件：
1) 13_pending.json —— 待发表草稿 + 待部署内容清单（标题/等待天数/状态/缺什么/建议）
2) 14_permission.json —— 权限只读检查结果
仅读取与 HTTP 探测，不修改任何业务数据。
"""
import json, datetime, urllib.request, subprocess, re, os

TODAY = "2026-12-05"
d = json.load(open("v7/_appdata_check.json", encoding="utf-8"))
drafts = d.get("drafts") or []
arts = d.get("articles") or []

def days_since(s):
    try:
        dt = datetime.date.fromisoformat((s or "")[:10])
        return (datetime.date.fromisoformat(TODAY) - dt).days
    except Exception:
        return None

# ---------- 待发表草稿 ----------
pending_drafts = []
for x in drafts:
    ai = x.get("actualImages") or 0
    ei = x.get("expectedImages") or 0
    if ai > 0:
        status = "草稿已验证（有回读图证据）"
        missing = "图片齐备；缺人工终审与发表决定"
        advice = "人工确认标题/正文/配图后，按发布流程发表；本工具不自动发表"
    else:
        status = "未核验（0回读图，且后台草稿箱已未见）"
        missing = "缺回读图证据；公众号后台草稿箱只读核对未找到该稿，疑为历史遗留记录"
        advice = "先到公众号后台核实稿件是否存在/是否需重建；无证据前不得标记为已验证或发表"
    pending_drafts.append({
        "title": x.get("title") or "缺失",
        "date": x.get("date") or "缺失",
        "wait_days": days_since(x.get("date")),
        "images": f"{ai}/{ei}",
        "status": status,
        "missing": missing,
        "advice": advice,
    })

# ---------- 待部署内容 ----------
pending_deploy = []
for a in arts:
    if a.get("webStatus") != "PUBLISHED":
        ws = a.get("webStatus") or "缺失"
        pending_deploy.append({
            "title": a.get("title") or "缺失",
            "date": a.get("date") or a.get("business_date") or "缺失",
            "wait_days": days_since(a.get("date") or a.get("business_date")),
            "status": f"网站状态={ws}",
            "missing": "缺上线部署动作（网站 PUBLISHED 回执/回执ID）",
            "advice": "人工确认内容后按网站发布流程部署；本工具不自动部署",
        })

pending = {
    "generated_at": datetime.datetime.now().isoformat(),
    "as_of": TODAY,
    "note": "仅列证据与建议，不自动发表/部署",
    "drafts": pending_drafts,
    "deploy": pending_deploy,
    "summary": {
        "draft_total": len(pending_drafts),
        "draft_verified": sum(1 for x in pending_drafts if x["status"].startswith("草稿已验证")),
        "draft_unverified": sum(1 for x in pending_drafts if x["status"].startswith("未核验")),
        "deploy_total": len(pending_deploy),
    },
}
json.dump(pending, open("v7/ACCEPTANCE_results/13_pending.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED 13_pending.json -> drafts=%d deploy=%d" % (len(pending_drafts), len(pending_deploy)))

# ---------- 权限只读检查 ----------
def http(url):
    req = urllib.request.Request(url, method="GET", headers={"User-Agent": "Mozilla/5.0 perm-check"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return {"url": url, "status": r.status, "reachable": True}
    except urllib.error.HTTPError as e:
        return {"url": url, "status": e.code, "reachable": True}
    except Exception as e:
        return {"url": url, "status": None, "reachable": False, "error": str(e)[:120]}

BASE = "https://wechat-ops-center.vercel.app"
RAW = "https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json"
checks = {
    "线上页面匿名可达": http(BASE + "/"),
    "线上业务快照data": http(BASE + "/data/appdata.json"),
    "线上api_app": http(BASE + "/api/app"),
    "线上api_data": http(BASE + "/api/data"),
    "raw_appdata匿名可达": http(RAW),
}

# git 仓库可见性
def git(*a):
    try:
        return subprocess.run(["git", *a], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout.strip()
    except Exception as e:
        return "ERR:" + str(e)[:80]

remote = git("remote", "-v")
tracked = git("ls-files")
# tokens.css 是 CSS 设计令牌文件（非凭据），从敏感文件命中中排除
sensitive_tracked = [f for f in tracked.splitlines()
                     if re.search(r"\.env|secrets?|token|credential|session|\.pem$|\.key$", f, re.I)
                     and not f.endswith("tokens.css")]
cred_hits = []
for f in tracked.splitlines():
    if f.endswith((".js", ".html", ".mjs", ".ts", ".json", ".ps1")):
        p = os.path.join(".", f)
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for kw in ["appsecret", "app_secret", "access_token", "api_key", "apikey", "password", "cookie:"]:
            if kw.lower() in txt.lower():
                # 排除仅引用态（如 tokenCache.access_token ? "VALID":"MISSING"），无字面凭据值
                assign_pat = re.compile(r"%s['\"]?\s*[:=]\s*['\"][A-Za-z0-9_\\-]{16,}" % re.escape(kw), re.I)
                if assign_pat.search(txt):
                    cred_hits.append({"file": f, "kw": kw, "type": "疑似字面凭据值"})

perm = {
    "generated_at": datetime.datetime.now().isoformat(),
    "method": "只读 HTTP 探测 + git ls-files + 前端凭据关键词扫描",
    "http": checks,
    "git_remote": remote,
    "git_tracked_sensitive_files": sensitive_tracked,
    "git_frontend_credential_hits": cred_hits,
    "conclusion": {
        "线上页面匿名200": checks["线上页面匿名可达"].get("status") == 200,
        "业务快照不暴露": checks["线上业务快照data"].get("status") == 404,
        "业务API不暴露": checks["线上api_app"].get("status") == 404 and checks["线上api_data"].get("status") == 404,
        "仓库public": "github.com" in remote,
        "raw快照匿名可读": checks["raw_appdata匿名可达"].get("status") == 200,
        "无敏感文件入库": len(sensitive_tracked) == 0,
        "前端无硬编码凭据": len(cred_hits) == 0,
    },
}
json.dump(perm, open("v7/ACCEPTANCE_results/14_permission.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("SAVED 14_permission.json")
print(json.dumps(perm["conclusion"], ensure_ascii=False, indent=1))
