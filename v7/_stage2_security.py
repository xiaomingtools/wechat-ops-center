# -*- coding: utf-8 -*-
"""阶段2安全扫描：appdata 载荷 + git 历史 + 本地跟踪文件，凭据赋值字面量匹配。"""
import json, io, sys, re, subprocess, urllib.request
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

pats = [
    r"sk-[A-Za-z0-9]{20,}",
    r"ghp_[A-Za-z0-9]{20,}",
    r"gho_[A-Za-z0-9]{20,}",
    r"github_pat_[A-Za-z0-9_]{20,}",
    r"Bearer\s+[A-Za-z0-9._-]{20,}",
    r"(app_secret|appsecret|secret_key|api_key|apikey|password|passwd|access_token|client_secret)\s*[\"=:]\s*[\"\']?[A-Za-z0-9_\-]{16,}",
    r"[A-Za-z0-9._%+-]+@(?:qq|163|gmail|outlook|foxmail)\.[A-Za-z]{2,}",
    r"1[3-9]\d{9}",  # 手机号
]

def scan(name, blob):
    hits = []
    for p in pats:
        for m in re.findall(p, blob, flags=re.I)[:8]:
            hits.append(m[:50] if isinstance(m, str) else m[0][:50])
    print(f"{name}: {'命中 ' + str(hits) if hits else 'clean'}")
    return hits

all_clean = True

# 1. raw appdata（线上匿名可读的业务快照）
blob = urllib.request.urlopen("https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json", timeout=30).read().decode("utf-8")
d = json.loads(blob)
print("appdata 顶层键:", len(d))
all_clean &= not scan("raw appdata.json", blob)

# 2. git 全历史（赋值字面量，排除 tokens.css 误报与状态判断）
hist = subprocess.run(["git", "log", "-p", "--all", "-U0"], capture_output=True, text=True,
                      cwd=".", encoding="utf-8", errors="ignore").stdout
# 排除：tokens.css（设计令牌）、tokenCache 判断、id="token=" 之类
hist = re.sub(r"diff --git a/[^\n]*tokens\.css[^\n]*", "", hist)
all_clean &= not scan("git 历史(+行)", hist)

# 3. 当前跟踪文件全文
files = subprocess.run(["git", "ls-files"], capture_output=True, text=True, cwd=".",
                       encoding="utf-8", errors="ignore").stdout.split()
susp = [f for f in files if f.endswith((".env", ".ps1", ".mjs", ".py", ".ts", ".json", ".js"))]
comb = ""
for f in susp:
    try:
        comb += open(f, encoding="utf-8", errors="ignore").read()
    except Exception:
        pass
all_clean &= not scan("跟踪文件全文", comb)

print("\nVERDICT:", "CLEAN" if all_clean else "HIT")
