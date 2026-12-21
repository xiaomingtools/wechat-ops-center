"""Independent WeChat console status bridge. Local profile; only enum/timestamp to GitHub."""
import datetime as dt, html, json, os, pathlib, re, secrets, subprocess, sys, tempfile, threading, time, urllib.parse, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(os.environ.get("LOCALAPPDATA", str(pathlib.Path.home()))) / "AIToolResearch" / "WeChatAuthBridge"
PORT = 38471
URL = "https://mp.weixin.qq.com/"
REPO = "https://github.com/xiaomingtools/wechat-ops-center.git"
STATUS_FILE = "data/wechat_auth_live.json"
BRANCH = "refs/heads/wechat-auth-live"
TASK = "AIToolResearch_WeChatAuthBridge"
STOP, LOGIN = threading.Event(), threading.Event()
LOCK = threading.Lock()
CSRF = secrets.token_urlsafe(32)
def utc():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")
STATE = {"state":"UNKNOWN","checked_at":None,"sync":"尚未核验","detail":"等待启动"}
LABELS = {"LOGGED_IN":"已登录", "LOGGED_OUT":"未登录", "UNKNOWN":"未确认"}
def classify(url, body):
    """No cookie/url query extraction, no guessing from title alone."""
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or u.hostname != "mp.weixin.qq.com":
        return "UNKNOWN", "不是已核验的官方公众号后台页面"
    if any(x in body for x in ("访问受限","访问过于频繁","操作过于频繁","请完成安全验证","验证失败","系统繁忙","网络异常")):
        return "UNKNOWN", "平台限制或网络异常，请人工查看；不会绕过"
    if any(x in body for x in ("选择公众号","选择账号","请选择要登录的账号")):
        return "UNKNOWN", "等待选择公众号账号"
    login_text = any(x in body for x in ("扫码登录","微信扫一扫","请使用微信扫描二维码","请使用微信扫码","扫一扫登录"))
    if login_text and (u.path in ("","/") or "login" in u.path.lower()):
        return "LOGGED_OUT","官方页面显示扫码登录"
    # Official console navigation, plus a recognized login-only route.
    nav = sum(x in body for x in ("草稿箱","发表记录","用户管理","内容管理","数据统计","统计分析","公众号设置","素材管理","内容与互动"))
    if (u.path.startswith("/cgi-bin/home") or u.path.startswith("/cgi-bin/frame") or u.path.startswith("/cgi-bin/appmsg")) and nav >= 2 and not login_text:
        return "LOGGED_IN","已核验官方公众号后台"
    return "UNKNOWN","页面未提供足够的登录证据"
def git(args, folder, timeout=60):
    result = subprocess.run(["git","-c","core.hooksPath="+str(ROOT/"empty-hooks"),"-c","submodule.recurse=false","-C",str(folder),*args], capture_output=True,text=True,encoding="utf-8",errors="replace",timeout=timeout)
    if result.returncode:
        raise RuntimeError("Git 操作未成功（请确认本机 GitHub 写权限与网络）")
    return result.stdout.strip()
def publish(payload):
    """One file, no checked-out source, no token, no force push."""
    ROOT.mkdir(parents=True,exist_ok=True)
    (ROOT/"empty-hooks").mkdir(exist_ok=True)
    for attempt in range(2):
        with tempfile.TemporaryDirectory(prefix="wx-auth-",dir=ROOT) as tmp:
            folder=pathlib.Path(tmp)
            try:
                git(["init","-q"],folder)
                git(["fetch","--no-tags","--depth=1",REPO,BRANCH],folder)
                parent=git(["rev-parse","FETCH_HEAD"],folder)
                git(["read-tree",parent],folder)
                p=folder/STATUS_FILE
                p.parent.mkdir(parents=True,exist_ok=True)
                p.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
                git(["add","--",STATUS_FILE],folder)
                tree=git(["write-tree"],folder)
                diff=git(["diff","--cached","--name-only",parent],folder)
                if diff != STATUS_FILE:
                    if not diff: return True
                    raise RuntimeError("提交包含非授权文件，已停止")
                commit=git(["-c","user.name=AI Tool Research Status","-c","user.email=ops-status@users.noreply.github.com","commit-tree",tree,"-p",parent,"-m","Update verified WeChat login observation"],folder)
                git(["push",REPO,commit+":"+BRANCH],folder)
                return True
            except (RuntimeError,subprocess.TimeoutExpired,OSError):
                if attempt == 1: return False
                time.sleep(2)
    return False
def observe(page):
    try:
        body=page.locator("body").inner_text(timeout=10000)
        return classify(page.url,body)
    except Exception:
        return "UNKNOWN","页面无法核验"
def launch(p,headed):
    opts={"user_data_dir":str(ROOT/"browser-profile"),"headless":not headed,"no_viewport":True,"timeout":30000}
    # Only installed browser channels. Do not alter fingerprint/security controls.
    for channel in ("chrome","msedge"):
        try:
            return p.chromium.launch_persistent_context(channel=channel,**opts)
        except Exception:
            continue
    raise RuntimeError("没有可用的 Chrome 或 Edge 浏览器")
def worker():
    from playwright.sync_api import sync_playwright
    sent_state, sent_time = None,0
    next_probe=0
    with sync_playwright() as p:
        while not STOP.is_set():
            is_login=LOGIN.is_set()
            if not is_login and time.monotonic()<next_probe:
                STOP.wait(0.5); continue
            LOGIN.clear()
            ctx=None
            try:
                ctx=launch(p,headed=is_login)
                page=ctx.pages[0] if ctx.pages else ctx.new_page()
                page.goto(URL,wait_until="domcontentloaded",timeout=30000)
                state,detail=observe(page)
                # The operator performs the official login manually. No captcha automation.
                if is_login:
                    deadline=time.monotonic()+300
                    while time.monotonic()<deadline and not STOP.is_set():
                        state,detail=observe(page)
                        if state=="LOGGED_IN" or "平台限制" in detail: break
                        time.sleep(2)
                elif state=="UNKNOWN" and "平台限制" not in detail:
                    time.sleep(2);state,detail=observe(page)
            except Exception:
                state,detail="UNKNOWN","浏览器无法完成核验"
            finally:
                if ctx:
                    try: ctx.close()
                    except Exception: pass
            checked=utc()
            with LOCK: STATE.update(state=state,checked_at=checked,detail=detail,sync="正在同步")
            # State changes are sent immediately. Same state heartbeat at most every 20 minutes.
            now=time.monotonic()
            if state!=sent_state or now-sent_time>=1200 or is_login:
                payload={"schema":"wechat_auth_live_v1","source":"owner_browser_probe","state":state,"checked_at":checked,"published_at":utc()}
                ok=publish(payload)
                if ok: sent_state,sent_time=state,now
                with LOCK: STATE["sync"]="云端同步成功" if ok else "GitHub 同步失败；请检查本机 Git 权限"
            else:
                with LOCK: STATE["sync"]="已核验；等待下一次定期心跳"
            # Explicit platform limits halt automatic probes until the operator initiates login.
            next_probe=now+(86400 if "平台限制" in detail else 120)
def page_html():
    with LOCK: s=dict(STATE)
    e=html.escape
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="8"><title>AI工具研究所 · 专用微信登录</title><style>body{{font-family:system-ui,sans-serif;background:#f3f6f6;color:#173a41;margin:0;padding:24px}}main{{max-width:580px;margin:30px auto;background:white;border:1px solid #dce6e5;border-radius:18px;padding:26px}}button,a{{display:inline-block;background:#137a69;color:white;border:0;border-radius:8px;padding:12px 16px;text-decoration:none;font-size:15px;cursor:pointer}}.muted{{color:#60747a;font-size:13px}}p{{line-height:1.6}}</style><main><h1>微信专用授权</h1><h2>{e(LABELS.get(s["state"],"未确认"))}</h2><p>{e(s["detail"])}</p><p class="muted">最后核验：{e(str(s["checked_at"] or "待核验"))}<br>同步：{e(s["sync"])}</p><form method="post" action="/login"><input type="hidden" name="csrf" value="{CSRF}"><button>打开微信官方扫码页面</button></form><p>请在专用浏览器窗口完成扫码。登录有效后自动回传状态，不会上传 Cookie、令牌、草稿或公众号内容。</p><a href="https://wechat-ops-center.vercel.app/" target="_blank" rel="noopener">返回原经营指挥中心</a></main></html>"""
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def okhost(self): return self.headers.get("Host","") in (f"127.0.0.1:{PORT}",f"localhost:{PORT}")
    def send(self,status,body,typ="text/html; charset=utf-8"):
        self.send_response(status);self.send_header("Content-Type",typ);self.send_header("Cache-Control","no-store");self.send_header("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");self.send_header("X-Frame-Options","DENY");self.end_headers();self.wfile.write(body.encode())
    def do_GET(self):
        if not self.okhost(): return self.send(403,"Forbidden")
        if self.path=="/": return self.send(200,page_html())
        return self.send(404,"Not found")
    def do_POST(self):
        if not self.okhost() or self.path!="/login" or self.headers.get("Origin") not in (f"http://127.0.0.1:{PORT}",f"http://localhost:{PORT}"):return self.send(403,"Forbidden")
        length=int(self.headers.get("Content-Length",0))
        if length<1 or length>512:return self.send(400,"Bad request")
        body=urllib.parse.parse_qs(self.rfile.read(length).decode("utf-8","replace"))
        if not secrets.compare_digest(body.get("csrf",[""])[0],CSRF):return self.send(403,"Forbidden")
        LOGIN.set()
        with LOCK: STATE.update(detail="正在打开专用微信官方页面，请在弹出的浏览器中扫码")
        self.send_response(303);self.send_header("Location","/");self.end_headers()
def serve():
    ROOT.mkdir(parents=True,exist_ok=True)
    try: server=ThreadingHTTPServer(("127.0.0.1",PORT),Handler)
    except OSError: return
    threading.Thread(target=worker,daemon=True).start()
    try: server.serve_forever()
    except KeyboardInterrupt: STOP.set()
def setup():
    ROOT.mkdir(parents=True,exist_ok=True)
    # Only registers this dedicated task; existing WorkBuddy tasks remain untouched.
    from shutil import copy2
    target=ROOT/"bridge.py"
    if pathlib.Path(__file__).resolve()!=target.resolve(): copy2(__file__,target)
    # Run current user's Python environment, no elevation.
    pythonw=pathlib.Path(sys.executable).with_name("pythonw.exe")
    if not pythonw.exists():pythonw=pathlib.Path(sys.executable)
    action=f'"{pythonw}" "{target}" --serve'
    result=subprocess.run(["schtasks","/Create","/TN",TASK,"/TR",action,"/SC","ONLOGON","/IT","/F"],capture_output=True,text=True)
    if result.returncode:
        print("无法注册独立登录启动任务；请检查 Windows 任务计划权限。未启动后台程序。")
        return
    result=subprocess.run(["schtasks","/Run","/TN",TASK],capture_output=True)
    if result.returncode:
        print("任务启动未成功，请检查 Windows 任务计划。")
        return
    time.sleep(2)
    webbrowser.open(f"http://127.0.0.1:{PORT}/")
    print("本地核验程序已请求启动。请在该页面完成一次专用微信扫码。")
if __name__=="__main__":
    if "--serve" in sys.argv: serve()
    elif "--setup" in sys.argv: setup()
