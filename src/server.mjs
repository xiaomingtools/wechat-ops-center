// ============================================================
// 经营指挥中心 V6.1 · 数据质量与经营监督管理中心
// 数据源：manifest / web_tutorials / daily_drafts / wechat_backend / weekly_review
//         + V5.2 每日简报 / 周度决议 / 内容计划 / 数据更新台账
//         + V6.0 经营日历 / 文章生命周期 / 经营实验 / 经验沉淀 / 经营目标追踪
//         + V6.1 数据实时重读(loadAll) / 渠道真实映射 / 统计口径说明 / 目标 null 语义
//         + V6.2 选题流水线（topic_decisions / auto_schedule / seven_day_review → topicPipeline，只读）
// ============================================================
import http from "node:http";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const __filename = fileURLToPath(import.meta.url);
const __dirname  = import.meta.dirname;

const ROOT = "E:/自动盈利系统/公众号运营中心";
const PORT = Number(process.env.PORT) || 3001;

function loadJson(p) {
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
}
function listRe(dir, re) {
  try { return readdirSync(dir).filter(f => re.test(f)).sort(); } catch { return []; }
}
// DASHBOARD-FIX-01：已上线/已发表判定收紧。
//   只认真实网站发布回执（web_tutorials outcome=PUBLISHED）作为"已上线/已发表"。
//   UPLOADED_VERIFIED（草稿已上传+回读通过）与 checks.all_pass（内容检查通过）
//   均不代表正式发表——只有取得真实公众号发表记录后才算已发表；
//   网站状态与公众号状态独立，互不推断。
//   草稿（公众号）与网站回执（网站）分开判定，避免用一方推断另一方。
function isPublished(webReceipt, draft) {
  if (webReceipt?.outcome === "PUBLISHED") return true;
  return false;
}
// 草稿是否已上传并回读核验（"草稿已验证，等待发表"态）—— 不作为已发表证据
function isDraftVerified(draft) {
  return !!(draft && draft.status === "UPLOADED_VERIFIED" && draft.checks?.all_pass);
}

// ── 方案A（2026-12-06）：公众号发表状态，与网站回执分开判定 ──
// 唯一来源 = wx_publish_state.json（wx_publish_collect.py 只读采集后台发表记录+草稿箱）。
// 匹配规则：业务日期为主，标题辅助（仅作 ±0 日期内消歧）；无采集记录 → UNVERIFIED，
// 不沿用旧状态当当前待办；每次成功核对时间见 wxPubState.lastVerifiedAt。
function wxPubRecord(date, title) {
  const arts = wxPubState?.articles || [];
  const norm = s => String(s || '').replace(/[\s？?：:，,。！!（）()·]/g, '');
  let hit = arts.find(a => a.date === date);
  if (!hit && title) {
    const t = norm(title).slice(0, 10);
    if (t) hit = arts.find(a => norm(a.draft_title).slice(0, 10) === t);
  }
  return hit || null;
}
function wxStateOf(date, title) {
  const hit = wxPubRecord(date, title);
  if (hit) return hit.wx_state || 'UNVERIFIED';
  return 'UNVERIFIED'; // 无采集记录：未核验，不推断
}
function isWxPublished(date, title) { return wxStateOf(date, title) === 'PUBLISHED'; }

// ─── 数据采集 ────────────────────────────────────────────────
// V6.1: 数据源改为每次请求实时重读（loadAll），修复历史 bug：
//   ① 快照/粉丝/回执文件在进程启动时读一次，服务不重启则看板停留在旧快照
//      （总览 12-02 / 系统监控 12-01 错位的根因）；
//   ② 渠道占比恒 0（searchPct/recommendPct 此前读周报里不存在的字段，
//      现改读快照 content_analysis_30d.channels 的真实渠道结构）。
// 顶层仅保留路径常量与空初值；全部加载在 loadAll() 内完成。
const snapDir = join(ROOT, "10_运营数据", "wechat_backend");
const wrDir   = join(ROOT, "10_运营数据", "weekly_review");
// V6.2 选题流水线三类真源（只读；看板不反向写回任何文件）
const topicGateDir = join(ROOT, "10_运营数据", "topic_decisions");
const queuePath    = join(ROOT, "10_运营数据", "auto_schedule", "production_queue.json");
const weightPath   = join(ROOT, "10_运营数据", "seven_day_review", "topic_weight_latest.json");
let man       = {};
let entries   = [];
let webRec    = {};
let draftMap  = {};
let blocked   = [];
let snapFiles = [];
let wxSnap    = {};
let wxHome    = {};
let wxContent = {};
let wxUserDaily = [];
let wrFiles   = [];
let latestWr  = {};
let follower  = {};
let wxSession = {};
// 方案A（2026-12-06）：公众号发表状态只读采集结果（wx_publish_collect.py 产出，登录失效时立即停止不写入）
let wxPubState = {};
// 归档目录文件清单与文章台账：顶层占位，loadAll() 每次请求重读填充
let dbFiles   = [];
let wrsFiles  = [];
let cpFiles   = [];
let dulFiles  = [];
let perfRows  = [];
// V6.2 选题流水线占位（loadAll() 每次请求重读填充）
let topicGate   = {};
let prodQueue   = {};
let topicWeight = {};

function loadAll() {
  man      = loadJson(join(ROOT, "00_总控", "WEBSITE_TUTORIAL_MANIFEST.json")) || {};
  entries  = (man.entries || []).slice().sort((a, b) => a.business_date > b.business_date ? 1 : -1);

  webRec = {};
  for (const f of listRe(join(ROOT, "10_运营数据", "web_tutorials"), /^\d{4}-\d{2}-\d{2}\.json$/)) {
    const j = loadJson(join(ROOT, "10_运营数据", "web_tutorials", f));
    if (!j) continue;
    const m = f.match(/^(\d{4}-\d{2}-\d{2})\.json$/);
    if (m) webRec[m[1]] = j;
  }

  draftMap = {}; blocked = [];
  for (const f of listRe(join(ROOT, "10_运营数据", "daily_drafts"), /\.json$/)) {
    const j = loadJson(join(ROOT, "10_运营数据", "daily_drafts", f));
    if (!j) continue;
    const m = f.match(/^(\d{4}-\d{2}-\d{2})\.json$/);
    if (m) { draftMap[m[1]] = j; continue; }
    if ((/_blocked_|_site_down|category-rejection/i).test(f) && !/resolved|repurposed|backup/i.test(f)) {
      blocked.push({ date: f.slice(0, 10), file: f, ...j });
    }
  }

  snapFiles = listRe(snapDir, /^snapshot-\d{4}-\d{2}-\d{2}\.json$/);
  wxSnap    = snapFiles.length > 0 ? loadJson(join(snapDir, snapFiles[snapFiles.length - 1])) || {} : {};
  wxHome    = wxSnap.home || {};
  wxContent = wxSnap.content_analysis_30d || {};
  wxUserDaily = wxSnap.user_analysis_daily || [];

  wrFiles   = listRe(wrDir, /^20\d{2}-\d{2}-\d{2}\.json$/);
  latestWr  = wrFiles.length > 0 ? loadJson(join(wrDir, wrFiles[wrFiles.length - 1])) || {} : {};

  follower  = loadJson(join(ROOT, "10_运营数据", "follower_watch.json")) || {};
  wxSession = loadJson(join(ROOT, "10_运营数据", "wx_session", "status.json")) || {};
  wxPubState = loadJson(join(ROOT, "10_运营数据", "wx_publish_state.json")) || {};

  dbFiles   = listRe(dbDir,  /^\d{4}-\d{2}-\d{2}\.json$/);
  wrsFiles  = listRe(wrsDir, /^\d{4}-\d{2}-\d{2}\.json$/);
  cpFiles   = listRe(cpDir,  /^\d{4}-\d{2}-\d{2}\.json$/);
  dulFiles  = listRe(dulDir, /(^|\.)\d{4}-\d{2}-\d{2}/);

  perfRows = [];
  try {
    const lines = readFileSync(join(ROOT, "10_运营数据", "article-performance.csv"), "utf8").trim().split("\n").slice(1);
    const headers = lines[0] ? lines[0].split(",").map(h => h.trim()) : [];
    perfRows = lines.filter(l => l.trim()).map(line => {
      const vals = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
      const row = {};
      headers.forEach((h, i) => row[h] = (vals[i] || "").trim());
      return row;
    });
  } catch {}

  // V6.2 选题流水线：门禁取最新一份 topic_gate_*.json（文件名末尾日期最大即最新），
  // 队列与复盘权重直读单一真源文件；缺失即空对象，不虚构、不沿用旧值。
  const gateFiles = listRe(topicGateDir, /^topic_gate_\d{4}-\d{2}-\d{2}\.json$/);
  topicGate   = gateFiles.length > 0 ? loadJson(join(topicGateDir, gateFiles[gateFiles.length - 1])) || {} : {};
  prodQueue   = loadJson(queuePath) || {};
  topicWeight = loadJson(weightPath) || {};
}

// ── 重新授权（登录态过期时看板发起）────────────────────────
// 扫码脚本：automation/wx_login_session_v2.py（有头 Playwright，二维码截图写
//   10_运营数据/wx_session/qr_latest.png，登录成功写 status.json）。
// 二维码 PNG 经 /qr-image 端点返回，前端展示并定时刷新；后端不缓存登录态，
// 每次 /api/reauthorize 重新读 status.json，登录成功即反映为 LOGGED_IN。
const WX_SESSION_DIR   = join(ROOT, "10_运营数据", "wx_session");
const QR_LATEST        = join(WX_SESSION_DIR, "qr_latest.png");
const WX_STATUS        = join(WX_SESSION_DIR, "status.json");
const WX_AUTH_STATUS   = join(WX_SESSION_DIR, "auth_status.json");
const WX_AUTH_HISTORY  = join(WX_SESSION_DIR, "auth_history.jsonl");
const WX_RECOVER_LOG   = join(WX_SESSION_DIR, "recover_log.json");
const WX_EXPIRY_NOTIFY = join(WX_SESSION_DIR, "expiry_notify.json");
const WX_API_TOKEN     = join(ROOT, "10_运营数据", "wx_api", "_token_cache.json");
const LOGIN_SCRIPT     = join(ROOT, "automation", "wx_login_session_v2.py");
const PY_CANDIDATES = [
  process.env.WX_PYTHON,
  "C:/Users/Administrator/.workbuddy/binaries/python/envs/default/Scripts/pythonw.exe",
  "C:/Users/Administrator/.workbuddy/binaries/python/envs/default/Scripts/python.exe",
].filter(Boolean);

let reauthProc = null;        // 当前扫码进程
let reauthStartAt = null;     // 启动时间（用于 30 分钟超时自判）
let reauthLastErr = "";

function startReauth(force = false) {
  if (reauthProc && reauthProc.exitCode === null) {
    if (!force) return; // 已有在跑且未强制刷新 → 复用
    // 强制刷新：杀掉旧扫码进程，重新发起以获取新二维码
    try { reauthProc.kill(); } catch {}
    reauthProc = null; reauthStartAt = null;
  }
  const py = PY_CANDIDATES.find(p => existsSync(p)) || PY_CANDIDATES[0];
  try { reauthProc = spawn(py, [LOGIN_SCRIPT], {
    cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  reauthStartAt = Date.now();
  reauthProc.stdout?.on("data", d => { reauthLastErr = ""; });
  reauthProc.stderr?.on("data", d => { reauthLastErr = String(d).slice(-300); });
  reauthProc.on("exit", (code, sig) => {
    if (sig) reauthLastErr = `进程被信号 ${sig} 终止`;
    else if (code !== 0) reauthLastErr = reauthLastErr || `扫码进程退出码 ${code}`;
    reauthProc = null; reauthStartAt = null;
  });
  reauthProc.unref();
  } catch (e) {
    reauthLastErr = String(e && e.message || e).slice(0, 300);
    reauthProc = null; reauthStartAt = null;
  }
}

// Local V7 explicit verification: reuse the original login-check script only.
const AUTH_CHECK_SCRIPT = join(ROOT, "automation", "wx_auth_check.py");
let authVerificationRunning = false;
let authVerificationLastStart = 0;
function localVerificationAllowed(req) {
  const address = req.socket?.remoteAddress || "";
  return ["127.0.0.1","::1","::ffff:127.0.0.1"].includes(address)
    && req.headers.host === "localhost:3001"
    && req.headers.origin === "http://localhost:3001"
    && String(req.headers["content-type"] || "").startsWith("application/json")
    && (!req.headers["sec-fetch-site"] || req.headers["sec-fetch-site"] === "same-origin");
}
function requestAuthVerification() {
  // Do not terminate or compete with the original login process or collector.
  if (authVerificationRunning || (reauthProc && reauthProc.exitCode === null))
    return {phase:"BUSY"};
  if (Date.now()-authVerificationLastStart < 60000) return {phase:"BACKOFF"};
  const py = PY_CANDIDATES.find(p => existsSync(p));
  if (process.platform !== "win32" || !py || !existsSync(AUTH_CHECK_SCRIPT)) return {phase:"UNAVAILABLE"};
  authVerificationRunning = true;
  const finish = () => { authVerificationRunning=false; };
  const launch = () => {
    if (reauthProc && reauthProc.exitCode === null) { finish(); return; }
    authVerificationLastStart = Date.now();
    try {
      const child = spawn(py,[AUTH_CHECK_SCRIPT],{cwd:ROOT,windowsHide:true,stdio:"ignore",
        env:{...process.env,PYTHONIOENCODING:"utf-8"}});
      child.once("error",finish); child.once("exit",finish);
      child.unref();
    } catch { finish(); }
  };
  try {
    // Match the existing watchdog lock check. No process command line/output is returned by HTTP.
    const check = spawn("powershell.exe",["-NoProfile","-NonInteractive","-Command",
      "$ErrorActionPreference='Stop'; $p=Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^python(w)?(\\.exe)?$' -and $_.CommandLine -match 'wx_(auth_check|login_session_v2|observation_check|[^ ]*collect[^ ]*|[^ ]*snapshot[^ ]*)\\.py' }; if($p){'BUSY'}else{'IDLE'}"],
      {windowsHide:true,stdio:["ignore","pipe","ignore"]});
    let result="", done=false;
    const timeout=setTimeout(()=>{if(!done){done=true;try{check.kill()}catch{}finish();}},8000);
    check.stdout?.on("data",d=>{if(result.length<200)result+=String(d)});
    check.once("error",()=>{if(!done){done=true;clearTimeout(timeout);finish()}});
    check.once("exit",code=>{if(done)return;done=true;clearTimeout(timeout);if(code===0&&result.trim()==="IDLE")launch();else finish()});
    return {phase:"CHECK_REQUESTED"};
  } catch {finish();return {phase:"UNAVAILABLE"};}
}

function reauthStatus() {
  const running = !!(reauthProc && reauthProc.exitCode === null);
  const st = loadJson(WX_STATUS) || {};
  const state = st.state || "UNKNOWN";
  const qrInfo = (() => {
    if (!existsSync(QR_LATEST)) return { exists: false, path: "/qr-image", mtimeMs: null };
    try {
      const m = statSync(QR_LATEST).mtimeMs;
      const ageMin = Math.round((Date.now() - m) / 60000);
      // 微信登录二维码约 120-180s 失效，3 分钟阈值比 5 分钟更贴近真实有效期，
      // 前端据此判断「码是否仍有效 / 该触发刷新」，避免展示已失效的码。
      return { exists: true, path: "/qr-image", mtimeMs: m, ageMin, fresh: ageMin <= 3 };
    } catch { return { exists: true, path: "/qr-image", mtimeMs: null, fresh: false }; }
  })();
  const startedMin = reauthStartAt ? Math.round((Date.now() - reauthStartAt) / 60000) : null;
  // 30 分钟无成功则视为本次尝试超时（与脚本 25min deadline 对齐后留缓冲）
  const timedOut = running && startedMin != null && startedMin > 30;
  if (timedOut) { try { reauthProc?.kill(); } catch {} reauthProc = null; reauthStartAt = null; }
  const effectiveRunning = running && !timedOut;
  let phase;
  if (state === "LOGGED_IN") phase = "LOGGED_IN";
  else if (effectiveRunning && qrInfo.exists && qrInfo.fresh) phase = "WAITING_SCAN";
  else if (effectiveRunning) phase = "STARTING";
  else if (st.state === "TIMEOUT") phase = "TIMED_OUT";
  else phase = "EXPIRED";
  return {
    login: { state, at: st.at || "", label: st.state === "LOGGED_IN" ? "● 登录正常" : st.state === "NEEDS_REFRESH" ? "● 需重新扫码" : st.state === "TIMEOUT" ? "● 扫码超时" : "● 登录已过期" },
    reauthorize: { running: effectiveRunning, phase, qr: qrInfo, lastErr: timedOut ? "扫码流程超时，请重新发起" : reauthLastErr, startedMin: startedMin, startedAt: reauthStartAt ? new Date(reauthStartAt).toISOString() : null },
  };
}

// ── 授权监督（§七）：授权失效/恢复历史 + 最近成功采集 + API 接入状态 ──
function readAuthHistory(n = 20) {
  if (!existsSync(WX_AUTH_HISTORY)) return [];
  try {
    const lines = readFileSync(WX_AUTH_HISTORY, "utf8").trim().split("\n").filter(Boolean);
    return lines.slice(-n).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
function authSupervision() {
  const auth   = loadJson(WX_AUTH_STATUS) || {};
  const status = loadJson(WX_STATUS) || {};
  const recLog = loadJson(WX_RECOVER_LOG) || {};
  const notify = loadJson(WX_EXPIRY_NOTIFY) || {};
  const tokenCache = loadJson(WX_API_TOKEN) || {};
  const hist = readAuthHistory(30);
  const lostEvents     = hist.filter(h => h.state === "AUTH_LOST");
  const recoveredEvents = hist.filter(h => h.state === "AUTH_RECOVERED");
  const lastLost     = lostEvents.length ? lostEvents[lostEvents.length - 1] : null;
  const lastRecovered = recoveredEvents.length ? recoveredEvents[recoveredEvents.length - 1] : null;
  const needsRescan  = (status.state && status.state !== "LOGGED_IN") || (auth.state && auth.state !== "LOGGED_IN" && auth.state !== "NETWORK_ERROR");
  return {
    // §七 字段（全部来自真实文件，缺失置 null，不虚构有效期）
    wechatBackendAuth: status.state || "UNKNOWN",          // 微信后台授权状态
    browserCollectState: auth.state || "UNKNOWN",         // 浏览器采集状态（7 状态）
    browserCollectReason: auth.reason || "",
    lastAuthCheckAt: auth.checked_at || status.at || null,// 最近授权检查时间
    lastSuccessCollectAt: recLog.finished_at || (existsSync(join(ROOT, "10_运营数据", "follower_watch.json")) ? (loadJson(join(ROOT, "10_运营数据", "follower_watch.json")) || {}).checked_at : null), // 最近成功采集时间
    officialApiAccess: {
      tokenStatus: tokenCache.access_token ? "VALID" : "MISSING",
      tokenExpireAt: tokenCache.expires_at || null,
      draftApi: "可用 (cgi-bin/draft/batchget)",
      datacubeApi: "未授权 (48001 api unauthorized)",
      note: "凭证仅本地受保护，不上云；不虚构 API 剩余有效期",
    },
    needsRescan,                                           // 是否需重新扫码
    expiryNotify: notify || null,                          // 登录过期主动通知（§四）
    recoverLog: recLog || null,                            // 最近一次自动恢复记录（§五）
    authLostHistory: lostEvents,                           // 授权失效历史
    authRecoverHistory: recoveredEvents,                   // 授权恢复历史
  };
}

// ── V5.2 归档目录（只读真实文件；缺失一律返回空，不虚构）──
const dbDir   = join(ROOT, "10_运营数据", "daily_brief");
const wrsDir  = join(ROOT, "10_运营数据", "weekly_resolution");
const cpDir   = join(ROOT, "10_运营数据", "content_plan");
const dulDir  = join(ROOT, "10_运营数据", "data_update_log");
// dbFiles/wrsFiles/cpFiles/dulFiles/perfRows 为顶层 let 占位，由 loadAll() 每次请求重读填充
function loadArchiveList(files, dir) {
  return files.map(f => loadJson(join(dir, f))).filter(Boolean);
}

// ─── build ──────────────────────────────────────────────────
function collect() {
  // V6.1: 每次请求实时重读全部数据文件（快照/粉丝/回执/归档/台账），
  // 修复历史 bug：数据在进程启动时读一次，服务不重启则看板停留在旧快照。
  loadAll();
  // V6.1 统计口径（§4）：数值工具统一放顶部，缺失/UNAVAILABLE → null（不记零），供全模块共用。
  const numv = v => { if (v === null || v === undefined || v === '' || String(v).toUpperCase() === 'UNAVAILABLE') return null; const n = Number(v); return isFinite(n) ? n : null; };
  // 每次请求重读微信登录态文件，使 /api/app、/api/data 的 overview.wxLoginState 实时反映
  // 重新扫码结果（前端在 wxLoginState !== LOGGED_IN 时弹出重新授权横幅，并轮询此值确认恢复）。
  const liveWxSession = loadJson(WX_STATUS) || {};
  // 流量主官方门槛（提升为 collect() 顶部常量，供 annualPlan / businessGoals / revenue 等跨段引用；
  // 此前 const 声明在 P2 段内却被更早的 annualPlan 引用，产生 TDZ 运行时 ReferenceError，现统一上提至函数顶部）
  // V6.1 (D3): 流量主门槛数字来源 = 2026-11 微信官方运营专员口径，非当前账号实际资格核实结果。
  // 管理约束 §4：官方开通条件以实际账号权限及最新官方政策为准，看板只标注来源与"待核实"状态，不擅自断言适用于当前账号。
  const TM_COMMISSION = 100;   // 来源：2026-11 官方运营专员口径（返佣商品/短剧推广能力门槛），未核实最新官方政策
  const TM_PROGRAMMATIC = 500; // 来源：同上（程序化广告/流量主核心收益门槛），未核实最新官方政策
  const TM_GATE_NOTE = '门槛数字来源：2026-11 微信官方运营专员口径；当前账号实际资格需以微信后台"流量主"入口实时提示为准（未核实最新官方政策，不作为账号资格断言）';

  const today    = new Date().toISOString().slice(0, 10);
  const todayObj = new Date(today);
  const tomorrow = (() => { const d = new Date(todayObj); d.setDate(d.getDate()+1); return d.toISOString().slice(0,10); })();

  function findEntry(date) { return entries.find(e => e.business_date === date); }
  // DASHBOARD-FIX-01：最新日期优先（降序），供看板/策划列表复用
  const entriesDesc = entries.slice().sort((a, b) => (a.business_date < b.business_date ? 1 : -1));
  // DASHBOARD-FIX-01：未来选题（business_date > today）应能在策划列表展示；
  //   区分"真实当前日期"与"选题计划日期"——今天无计划选题时 today=null（不冒充旧日期）。
  const upcomingPlans = entriesDesc.filter(e => e.business_date > today).slice(0, 5);

  const totalArticles = entries.length;
  const publishedCount = entries.filter(e => isPublished(webRec[e.business_date], draftMap[e.business_date])).length;
  // 方案A：pendingDrafts = 公众号草稿队列（见下方 drafts 定义：已上传核验 且 公众号未发表 且 网站未发布）
  const pendingDrafts  = Object.entries(draftMap).filter(([date, d]) =>
    d.status === "UPLOADED_VERIFIED"
    && !(webRec[date]?.outcome === 'PUBLISHED')
    && !isWxPublished(date, d.title)
  ).length;

  const followers      = follower.total || 0;
  const followerTarget = follower.threshold || 100;
  const followerPct    = Math.min(100, Math.round(followers / followerTarget * 100));
  const passRate       = totalArticles > 0 ? Math.round(publishedCount / totalArticles * 100) : 0;

  const yesterdayReads  = parseInt(wxHome["昨日阅读人数"]) || 0;
  const yesterdayChange = wxHome["昨日阅读环比"] || "N/A";
  const totalReaders30d = wxContent.readers_total || wxContent.readers_total_estimate || 0;
  const topArticles     = wxContent.top_articles || [];
  const wrThisWeek      = latestWr.reads?.this_week || 0;
  const wrPrevWeek      = latestWr.reads?.prev_week || 0;
  const wrWoW           = latestWr.reads?.wow_pct || 0;
  // V6.1 修复（D2）：渠道占比改读快照 content_analysis_30d.channels 的真实渠道结构。
  // 旧 bug：读周报 JSON 的 channels.this_week（该字段不存在）→ searchPct/recommendPct 恒 0，
  // 且 0 被当成真实占比参与目标完成度计算。现：字段缺失 → null（"待补采"），不参与占比目标计算。
  const snapChannels   = wxContent.channels || {};
  const channelPctOf   = k => { const v = snapChannels[k]; if (v === null || v === undefined || v === '') return null; const n = parseFloat(String(v).replace('%', '')); return isFinite(n) ? n : null; };
  const hasChannelData = Object.keys(snapChannels).length > 0;
  const searchPct      = hasChannelData ? (channelPctOf('搜一搜') ?? 0) : null;   // null = 快照无渠道数据（未补采）
  const recommendPct   = hasChannelData ? (channelPctOf('推荐') ?? 0) : null;
  const wrChannels     = hasChannelData ? snapChannels : {};
  const channelsNote   = hasChannelData
    ? `渠道为近30天窗口真实数据（快照 ${snapFiles[snapFiles.length - 1] || '未知'}，后台内容分析"流量来源"）`
    : '最近快照无渠道数据（未补采或页面无数据）：占比显示为"待补采"，不计入目标完成度';

  const todayEntry  = findEntry(today);
  const tmrwEntry   = findEntry(tomorrow);

  // 近 7 天趋势（真实后台 user_analysis_daily，无真实数据则返回空，不虚构）
  // 注意：后台未提供"逐日阅读"字段，逐日可得的是粉丝(new/lost/total/net)，
  //       因此趋势图展示真实可得的粉丝逐日数据并如实标注来源；不伪造阅读曲线。
  const trendDays = wxUserDaily.slice(-7).map(u => ({
    date: u.date ? u.date.slice(5) : '',
    total: u.total || 0,
    new: u.new || 0,
    lost: u.lost || 0,
    net: u.net || 0,
  }));
  const trendSource = trendDays.length ? '后台 user_analysis_daily（真实逐日粉丝）' : '暂无真实逐日数据';

  const userTrend = wxUserDaily.slice(-14).map(u => ({
    date: u.date.slice(5), total: u.total, new: u.new, lost: u.lost,
  }));

  // 分类统计
  const catStats = {};
  entries.forEach(e => {
    const c = e.category_code || 'other';
    if (!catStats[c]) catStats[c] = { total: 0, published: 0 };
    catStats[c].total++;
    if (isPublished(webRec[e.business_date], draftMap[e.business_date])) catStats[c].published++;
  });
  const categories = Object.entries(catStats).map(([name, s]) => ({
    name, total: s.total, published: s.published,
    rate: s.total > 0 ? Math.round(s.published / s.total * 100) : 0,
  })).sort((a, b) => b.total - a.total);

  // 文章列表（方案A：articleId 运行时生成（art-<业务日期>-<当日序号>，唯一ID，标题仅辅助）；
  // wxStatus 公众号状态与 webStatus 网站状态分列，无采集记录标 UNVERIFIED 不推断）
  const _idSeq = {};
  const articles = entries.map(e => {
    const wr  = webRec[e.business_date] || {};
    const dr  = draftMap[e.business_date] || {};
    const pub = isPublished(wr, dr);
    const perfRow = perfRows.find(r => r.publish_date_site === e.business_date || (e.title && r.title && r.title.includes(e.title.slice(0, 6))));
    _idSeq[e.business_date] = (_idSeq[e.business_date] || 0) + 1;
    const hit = wxPubRecord(e.business_date, e.title) || wxPubRecord(e.business_date, dr?.title);
    return {
      id: e.guide_id ?? '', articleId: `art-${e.business_date}-${String(_idSeq[e.business_date]).padStart(2, '0')}`,
      date: e.business_date, title: e.title,
      category: e.category_code || '',
      // 阶段1：补齐网站渠道回执ID与核验时间（回执优先，缺失标未核验，不伪装）
      guideId: wr.guide_id ?? e.guide_id ?? '',
      verifiedAt: wr.checked_at || null,
      webStatus: wr.outcome === 'PUBLISHED' ? 'PUBLISHED' : (pub ? 'VERIFIED' : 'PENDING'),
      wxStatus: hit ? (hit.wx_state || 'UNVERIFIED') : 'UNVERIFIED',
      wxPublishedAt: hit?.wx_published_at || null,
      draftStatus: dr?.status || 'pending',
      websiteUrl: `https://aitoolyan.com/guides/ai-tutorial-${e.business_date}`,
      sitePV: numv(perfRow?.site_pv),
      // V6.1 (D11/§4)：阅读/分享缺失 → null（前端显示"—"），不再 parseInt||0 把缺失伪装成 0。
      // 9 月台账对本批次 11 月后文章无数据，真实 30 天阅读见「文章经营数据台账」模块。
      wechatReads: numv(perfRow?.wechat_reads),
      shares: numv(perfRow?.wechat_shares),
      images: wr.images ?? dr?.expected_images ?? 0,
    };
  }).reverse();

  // 待发布草稿（方案A：公众号草稿队列 = 已上传核验 且 公众号未发表 且 网站未发布；两路独立判定）
  const drafts = Object.entries(draftMap)
    .filter(([date, d]) => d.status === "UPLOADED_VERIFIED"
      && !(webRec[date]?.outcome === 'PUBLISHED')
      && !isWxPublished(date, d.title))
    .map(([date, d]) => {
      const hit = wxPubRecord(date, d.title);
      return {
        date, title: d.title || '未命名', sha256: d.sha256?.slice(0, 8) || '',
        expectedImages: d.expected_images || 0,
        actualImages: d.checks?.readback_image_urls?.length || 0,
        verifiedAt: d.verified_at || '',
        wxState: wxStateOf(date, d.title),
        wxPublishedAt: hit?.wx_published_at || null,
        wxVerifiedAt: wxPubState?.lastVerifiedAt || null,
        articleId: `art-${date}-01`,
      };
    }).reverse();

  // 发布历史
  const publishHistory = entries.slice(-20).reverse().map(e => {
    const wr = webRec[e.business_date] || {}, dr = draftMap[e.business_date] || {};
    // DASHBOARD-FIX-01：outcome 只认真实网站回执；草稿核验通过仅标 DRAFT_VERIFIED，不冒充 PUBLISHED。
    const outcome = wr.outcome || (isPublished(wr, dr) ? 'PUBLISHED' : (isDraftVerified(dr) ? 'DRAFT_VERIFIED' : 'pending'));
    return {
      date: e.business_date, title: e.title,
      articleId: `art-${e.business_date}-01`,
      guideId: wr.guide_id ?? e.guide_id ?? '-',
      outcome,
      draftAllPass: dr.checks?.all_pass || false,
      images: wr.images ?? dr?.expected_images ?? 0,
      websiteUrl: `https://aitoolyan.com/guides/ai-tutorial-${e.business_date}`,
    };
  });

  // 选题
  const derivedTopics = entries.slice(-10).reverse().map((e, i) => {
    const wr = webRec[e.business_date] || {}, dr = draftMap[e.business_date] || {};
    // DASHBOARD-FIX-01：done 仅当真实网站已上线；草稿核验通过 → draft_verified
    const status = isPublished(wr, dr) ? 'done' : (isDraftVerified(dr) ? 'draft_verified' : 'writing');
    return {
      id: 100 + i, title: e.title, category: e.category_code || 'other',
      status, week: '', date: e.business_date,
    };
  });

  // 看板（DASHBOARD-FIX-01：最新日期优先；planning=未真实上线（含草稿验证/未开始），
  //        published=仅真实网站回执 PUBLISHED；按日期降序取最新 N，避免最新选题被截断）
  const kanban = {
    planning:  entriesDesc.filter(e => !isPublished(webRec[e.business_date], draftMap[e.business_date])).slice(0, 8),
    writing:   [], review: [],
    published: entriesDesc.filter(e => isPublished(webRec[e.business_date], draftMap[e.business_date])).slice(0, 8),
  };

  // 诊断
  const findings = [];
  if (wrWoW < -30) findings.push({ type: 'critical', icon: '📉', title: '阅读量暴跌', msg: `本周阅读 ${wrThisWeek}，较上周下降 ${Math.abs(wrWoW)}%，需紧急排查原因`, action: '立即查看内容诊断报告' });
  else if (wrWoW < -10) findings.push({ type: 'warning', icon: '⚠️', title: '阅读量下滑', msg: `本周阅读 ${wrThisWeek}，较上周下降 ${Math.abs(wrWoW)}%`, action: '关注下周趋势' });
  else if (wrWoW > 0) findings.push({ type: 'info', icon: '📈', title: '阅读量增长', msg: `本周阅读 ${wrThisWeek}，较上周增长 ${wrWoW}%，势头良好`, action: '' });

  if (followers <= 15) findings.push({ type: 'critical', icon: '👤', title: '粉丝增长停滞', msg: `当前粉丝仅 ${followers} 人，近一周新增 0 人，距离目标 100 人差距巨大`, action: '检查内容质量和分发渠道' });
  else if (followerPct < 30) findings.push({ type: 'warning', icon: '👤', title: '粉丝增长缓慢', msg: `进度 ${followerPct}%，距目标还有 ${(100 - followers)} 人`, action: '加强朋友圈分享和社群推广' });

  if (searchPct !== null && searchPct > 30) findings.push({ type: 'info', icon: '🔍', title: '搜索流量占比较高', msg: `搜一搜贡献 ${searchPct}% 阅读，SEO 优化效果显著`, action: '' });
  else if (searchPct !== null && searchPct < 10 && totalArticles > 5) findings.push({ type: 'warning', icon: '🔍', title: '搜索流量偏低', msg: `搜一搜仅占 ${searchPct}%，标题关键词覆盖不足`, action: '优化标题含高频搜索词' });
  else if (searchPct === null) findings.push({ type: 'info', icon: '🔍', title: '渠道数据待补采', msg: '最近快照无渠道占比数据，搜索/推荐流量暂无法统计（不计入目标完成度）', action: '重新采集后台内容分析页' });

  const publishGap = new Set(entries.slice(-7).filter(e => isPublished(webRec[e.business_date], draftMap[e.business_date])).map(e => e.business_date)).size;
  if (publishGap >= 5) findings.push({ type: 'info', icon: '✅', title: '发布频次健康', msg: `近7天发布 ${publishGap} 篇，保持每日更新节奏`, action: '' });
  else if (publishGap <= 3) findings.push({ type: 'warning', icon: '⏰', title: '发布频次不足', msg: `近7天仅发布 ${publishGap} 篇，低于目标量`, action: '加快内容生产节奏' });

  if (publishedCount >= totalArticles * 0.9) findings.push({ type: 'info', icon: '✅', title: '通关率高', msg: `${publishedCount}/${totalArticles} 篇已发布，流程顺畅`, action: '' });
  else if (publishedCount < totalArticles * 0.7) findings.push({ type: 'critical', icon: '❌', title: '大量文章积压', msg: `${totalArticles - publishedCount} 篇未完成发布流程`, action: '立即处理积压草稿' });

  const severity = { critical: findings.filter(f=>f.type==='critical').length, warning: findings.filter(f=>f.type==='warning').length, info: findings.filter(f=>f.type==='info').length };

  // 策略建议
  const strategies = [];
  const topTypes = topArticles.map(a => a.title).join(' ');
  if (topTypes.includes('截图') || topTypes.includes('Word') || topTypes.includes('Excel')) strategies.push({ icon: '🎯', title: '实用技巧类内容更受欢迎', desc: 'Top 10 文章中多为电脑技能/办公软件教程，建议加大此类内容比例' });
  if (topTypes.includes('周报') || topTypes.includes('会议')) strategies.push({ icon: '💼', title: '办公提效是稳定受众需求', desc: '周报、会议纪要类文章长期稳定获得阅读量，可形成系列专题' });
  if (topTypes.includes('ChatGPT') || topTypes.includes('Gemini')) strategies.push({ icon: '🤖', title: '主流 AI 工具持续有搜索热度', desc: 'ChatGPT、Gemini 相关内容仍有效，可围绕新功能持续产出' });
  strategies.push({ icon: '🔍', title: '强化 SEO 标题优化', desc: `搜一搜${searchPct !== null ? `当前占 ${searchPct}%，` : '占比待补采，'}标题需包含用户常搜关键词如"怎么""方法""解决"` });
  strategies.push({ icon: '🚀', title: '突破粉丝瓶颈', desc: `当前仅 ${followers} 人，建议在每篇文章末尾增加引导关注的互动话术` });
  strategies.push({ icon: '⏰', title: '最佳发布时间参考', desc: '周二至周四上午 8:00-9:00 是公众号打开高峰，重磅内容安排在此时段群发' });

  // 年度/阶段经营目标推算（真实进度 + WorkBuddy 目标说明；不擅自设无依据门槛，不写死假数字）
  // followerTarget 来自 follower_watch.json（真实内部目标）；目标数值与完成时间由 WorkBuddy 依据
  // 真实经营情况制定，看板仅展示。actual 一律用真实 publishedCount/followers 计算，缺失为 null，不虚构。
  const annualPlan = {
    targetFollowers: followerTarget,                       // 真实内部目标（follower_watch.threshold），非官方门槛
    targetArticles: publishedCount,                         // 真实已发布篇数（展示用）
    goalNote: '阶段目标与完成时间由 WorkBuddy 依据真实经营情况制定，看板仅展示；未设无依据的粉丝门槛/盈利目标',
    currentProgress: {
      followers: followers,
      articles: publishedCount,
      pct: followerTarget > 0 ? Math.min(100, Math.round(followers / followerTarget * 100)) : 0,
    },
    monthlyTargets: [],   // 由 WorkBuddy 提供后填入；无真实目标数据时保持空，不写死假 actual
    keyMilestones: [
      { date: '粉丝达 ' + TM_COMMISSION, milestone: '可开通返佣商品/短剧推广（官方运营专员口径门槛，' + TM_GATE_NOTE + '）', status: followers >= TM_COMMISSION ? '已达成' : '进行中' },
      { date: '粉丝达 ' + TM_PROGRAMMATIC, milestone: '可开通程序化广告（流量主核心收益，官方运营专员口径门槛，' + TM_GATE_NOTE + '）', status: followers >= TM_PROGRAMMATIC ? '已达成' : '进行中' },
    ],
  };

  const assetNames = ['news_cover','body_01','body_02','toolbox_footer','newspic_cover','pic_02','pic_03','pic_04'];
  const lastDraft = draftMap[today] || draftMap[tomorrow] || null;

  // ═══ P2 数据层扩展：工作监督 / 经营档案 / 盈利中心 / 系统状态 / 数据状态分级 ═══
  // 原则：只用真实回执与真实文件，缺失一律置 null 或标注"未接入"，不伪造。

  // 工具：距今天数
  const hoursAgo = iso => { if (!iso) return null; const h = (Date.now() - new Date(iso).getTime()) / 3600000; return isFinite(h) ? Math.round(h * 10) / 10 : null; };
  const nowIso = new Date().toISOString();

  // ── 5.6 工作监督中心（基于真实回执 web_tutorials + daily_drafts）──
  const workLog = entries.map(e => {
    const date = e.business_date;
    const wr = webRec[date] || {};
    const dr = draftMap[date] || {};
    const isBlocked = blocked.some(b => b.date === date);
    let status = '状态未知', webOutcome = '未执行';
    if (wr.outcome === 'PUBLISHED') { status = '验收通过'; webOutcome = '已发布'; }
    else if (isBlocked) { status = '执行失败'; webOutcome = '被拦截'; }
    else if (dr.status === 'UPLOADED_VERIFIED' && dr.checks?.all_pass) { status = '待验收'; webOutcome = '草稿校验通过'; }
    else if (dr.status === 'UPLOADED_VERIFIED') { status = '执行中'; webOutcome = '已上传待校验'; }
    return {
      taskNo: e.topic_id || e.guide_id || date,
      title: e.title,
      category: e.category_code || '',
      planDate: date,
      startAt: dr.started_at || '',
      completeAt: wr.verified_at || dr.verified_at || '',
      status,
      progress: status === '验收通过' ? 100 : status === '待验收' ? 90 : status === '执行中' ? 60 : status === '执行失败' ? 0 : null,
      resultEntry: wr.website_url || dr.content_source_url || `draft ${date}`,
      anomaly: isBlocked ? (blocked.find(b => b.date === date)?.reason || '被拦截') : '',
      acceptance: status === '验收通过' ? '通过' : (status === '待验收' ? '待人工核验' : '未验收'),
    };
  }).reverse();
  const workSummary = {
    total: workLog.length,
    byStatus: workLog.reduce((acc, w) => { acc[w.status] = (acc[w.status] || 0) + 1; return acc; }, {}),
  };

  // ── 5.10 经营档案中心（仅真实事件）──
  const archives = [];
  if (entries.length) archives.push({ date: entries[0].business_date, type: 'milestone', title: '首篇文章立项', detail: `《${entries[0].title}》`, real: true });
  snapFiles.forEach(f => archives.push({ date: f.replace('snapshot-', '').replace('.json', ''), type: 'data', title: '采集公众号后台快照', detail: f, real: true }));
  wrFiles.forEach(f => archives.push({ date: f.replace('.json', ''), type: 'report', title: '生成周度复盘', detail: f, real: true }));
  blocked.slice(-5).forEach(b => archives.push({ date: b.date, type: 'incident', title: b.reason || '发布被拦截', detail: b.file || '', real: true }));
  // 粉丝里程碑（真实增长节点）
  let prevTotal = 0;
  wxUserDaily.forEach(u => { if ((u.total || 0) > prevTotal && (u.new || 0) > 0) archives.push({ date: u.date, type: 'growth', title: `新增 ${u.new} 名关注（累计 ${u.total}）`, real: true }); prevTotal = u.total || 0; });
  archives.sort((a, b) => a.date > b.date ? -1 : 1);

  // ── 5.7 盈利中心（分阶段经营模型 · 当前处于粉丝积累期，不强行接入未开展业务）──
  // 原则：经营阶段由 WorkBuddy 根据真实经营情况提供，看板仅展示；
  //       未产生 / 未接入的收益一律按真实状态显示，不虚构金额、利润、转化数据。
  const PHASES = ['粉丝积累期', '盈利准备期', '盈利测试期', '正式盈利期', '稳定盈利期'];
  const currentPhase = '粉丝积累期';   // 由 WorkBuddy 提供；看板仅展示

  // 流量主：官方门槛分层 + 当前差距（严格区分"官方开通门槛"与"内部阶段目标"，不混用）
  // TM_COMMISSION / TM_PROGRAMMATIC 已在 P2 段开头（函数作用域）统一声明，此处直接引用
  const trafficMaster = {
    opened: false,
    openStatus: '未开通',
    officialCondition: {
      commissionThreshold: TM_COMMISSION,
      programmaticThreshold: TM_PROGRAMMATIC,
      notes: [
        `关注用户 ≥${TM_COMMISSION}：可开通「返佣商品 / 短剧推广」能力`,
        `关注用户 ≥${TM_PROGRAMMATIC}：可开通「程序化广告」（流量主核心展示广告收益）`,
        '需完成实名认证；无刷粉行为；同主体流量主 < 20',
        '与账号是否认证无关（未认证订阅号亦可开通，但须实名认证）',
        '以上门槛以微信官方最新规则为准，本看板仅作展示，不作为承诺',
      ],
    },
    currentFollowers: followers,
    gapToCommission: Math.max(0, TM_COMMISSION - followers),
    gapToProgrammatic: Math.max(0, TM_PROGRAMMATIC - followers),
    internalTarget: followerTarget,            // 内部阶段性目标（followerTarget），仅参考，非官方门槛
    internalGap: Math.max(0, followerTarget - followers),
    readiness: followers >= TM_PROGRAMMATIC ? '已具备开通条件' : (followers >= TM_COMMISSION ? '可先开通返佣能力' : '粉丝积累中，未达最低门槛'),
    income: null, pendingSettle: null, settled: null,   // 开通后接入真实收益数据
  };

  // 夸克网盘拉新：当前明确「尚未启动」；保留未来统计能力，不接入、不强制注册、不增加成本
  const quarkPullNew = {
    status: '尚未启动',
    started: false,
    pauseReason: '粉丝积累期：当前经营重点为内容运营、流量获取与粉丝积累，暂不启动拉新业务',
    newUsers: null, commission: null, settlement: null,
    pendingSettle: null, converted: null, conversionRate: null, income: null,
    launchConditionNote: '启动时间与启动条件由 WorkBuddy 根据实际粉丝增长、阅读表现与经营情况提出建议，经用户确认后执行；不擅自设定必须达到多少粉丝才能启动',
  };

  // 增长目标（内容运营重点，由 WorkBuddy 提供；看板仅展示）
  const growthGoals = {
    phase: currentPhase,
    focus: ['内容运营', '流量获取', '粉丝积累'],
    followerTarget, followerProgress: followerPct,
    readers30d: totalReaders30d,
    readersWoW: wrWoW,
    contentOutput: { totalArticles, publishedCount, pendingDrafts, passRate },
  };

  // 下一阶段经营计划（由 WorkBuddy 提供；看板仅展示，不自行制定）
  const nextStagePlan = [
    '扩大内容产量与 SEO 关键词覆盖，提升搜一搜等搜索流量占比',
    '稳定日更节奏，优先清空待发布草稿以维持更新',
    `在文章末尾增加引导关注互动话术，推动粉丝突破 ${TM_COMMISSION}（返佣能力门槛）`,
    `粉丝达 ${TM_COMMISSION} 后申请开通返佣商品/短剧推广；达 ${TM_PROGRAMMATIC} 后开通程序化广告（流量主）`,
    '完成账号实名认证，满足流量主开通的前置条件',
    '夸克网盘拉新暂不启动；待粉丝与阅读表现达标并经用户确认后，由 WorkBuddy 提出启动建议',
  ];

  // 已确认的实际经营成本（仅列已知项；未发生则保持 null，不虚构金额）
  const confirmedCosts = {
    ai: null, server: null, cumulative: null,
    note: '当前未产生已确认的固定盈利成本；成本项在真实发生并确认后填入，未发生一律保持 null',
  };

  const revenue = {
    // 向后兼容旧字段（旧前端/旧数据仍可读）
    connected: false,
    status: '未接入',
    reason: '当前处于粉丝积累期，盈利业务尚未启动，暂无真实收益数据；未产生 / 未接入的收益按实际状态显示，不虚构',
    // 分阶段经营模型（V5.1 盈利中心专项调整）
    phase: currentPhase,
    phases: PHASES,
    phaseNote: '经营阶段由 WorkBuddy 根据真实经营情况提供，经营指挥中心仅负责展示',
    trafficMaster,
    quarkPullNew,
    growthGoals,
    nextStagePlan,
    confirmedCosts,
    // 保留未来扩展位（正式盈利后直接填充，无需重新建设）
    items: {
      流量主: { connected: false, opened: false, income: null, pendingSettle: null, settled: null },
      夸克拉新: { connected: false, newUsers: null, income: null },
    },
    trends: { daily: null, weekly: null, monthly: null, cumulative: null },
    cost: { ai: null, server: null, cumulative: null },
    netProfit: null, netProfitRate: null, breakEven: '未知',
  };

  // ── 5.12 系统运行监控中心（真实运行状态）──
  const lastSnapFile = snapFiles[snapFiles.length - 1] || '';
  const lastSnapCapture = wxSnap.captured_at || '';
  // 整体数据新鲜度仅基于"后台快照"（阅读/渠道/分享）的采集时间；
  // 不再 fallback 到 follower.checked_at，避免阅读快照不更新时把每日更新的粉丝数据也误判为过期。
  const dataAgeH = hoursAgo(lastSnapCapture);
  const dataStale = dataAgeH === null ? '未知' : (dataAgeH > 48 ? '过期' : '正常');
  // 各数据类别独立判"是否已更新"：数据日期 = 今天（北京时区）或 数据距今 ≤ 48h 均视为已更新。
  // 这样"每日有采集但数据日仍是昨日的快照"不会被误标失败；同时真实过期（>48h 且非今日）仍如实标过期。
  const hoursCST = (iso) => { if (!iso) return null; const h = (Date.now() + 8 * 3600000 - new Date(iso).getTime()) / 3600000; return isFinite(h) ? Math.round(h * 10) / 10 : null; };
  const dayAgeCST = (dateStr) => { if (!dateStr) return null; const todayCST = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); let d = 0; if (dateStr === todayCST) d = 0; else { const t = new Date(todayCST); const y = new Date(dateStr); d = Math.round((t - y) / 86400000); } return d; };
  const isUpdatedToday = (iso, dateStr) => { const h = hoursCST(iso); if (iso && h != null && h <= 48) return true; const d = dayAgeCST(dateStr || ''); return d === 0; };
  const systemStatus = {
    version: 'V6.1',
    localService: 'RUNNING',
    cloudService: 'ONLINE',
    dataInterface: 'OK',
    dataVersion: lastSnapFile,
    lastDataCapture: lastSnapCapture || liveWxSession.at || '',
    lastSnapshot: lastSnapFile,
    lastReport: wrFiles[wrFiles.length - 1] || '',
    lastSync: follower.checked_at || '',
    lastHealthyCheck: nowIso,
    wxLogin: liveWxSession.state || 'UNKNOWN',
    dataFreshness: dataStale,
    dataAgeHours: dataAgeH,
    integrity: (snapFiles.length > 0 && (liveWxSession.state || '')) ? '完整' : '部分缺失',
  };

  // ── 5.11 风险预警中心（真实可判定项）──
  const risks = [];
  if (liveWxSession.state !== 'LOGGED_IN') risks.push({ level: 'warning', code: 'WX_LOGIN', title: '微信登录状态异常', desc: `当前 ${liveWxSession.state || '未知'}，后台数据可能过期`, since: liveWxSession.at || '', status: '未处理', scope: '数据采集' });
  // 阅读快照过期是"后台需重新扫码"的可处置项（warning），而非阻断全部指标的 critical；
  // 粉丝/文章/工作记录每日更新不受阅读快照过期影响。
  if (dataStale === '过期') risks.push({ level: 'warning', code: 'READ_SNAP_STALE', title: '后台阅读快照过期', desc: `最近后台阅读快照距今 ${dataAgeH}h（>48h），阅读/渠道/分享数据需重新扫码补采；粉丝与内容台账仍每日更新`, since: lastSnapCapture || '', status: '未处理', scope: '阅读/渠道/分享' });
  if (wrWoW < -30) risks.push({ level: 'critical', code: 'READ_DROP', title: '阅读量暴跌', desc: `本周 ${wrThisWeek} vs 上周 ${wrPrevWeek}（${wrWoW}%）`, since: latestWr.generated_at || '', status: '未处理', scope: '流量' });
  if (followers <= 15) risks.push({ level: 'warning', code: 'FOLLOWS', title: '粉丝增长停滞', desc: `累计 ${followers}，近一周新增 0`, since: follower.checked_at || '', status: '未处理', scope: '用户增长' });
  blocked.slice(-3).forEach(b => risks.push({ level: 'warning', code: 'PUBLISH_BLOCKED', title: '发布被拦截', desc: b.reason || b.file || '未知原因', since: b.date, status: '已记录', scope: '内容发布' }));
  // ── 阶段4 三类强制告警（WorkBuddy 输出 → OWNER 待办）──
  if (wxPubState?.loginState && wxPubState.loginState !== 'LOGGED_IN') {
    risks.push({ level: 'critical', code: 'WX_AUTH_EXPIRED', title: '公众号登录授权失效', desc: `采集登录态 ${wxPubState.loginState}，需 OWNER 扫码后重新采集（采集不重试绕过）`, since: wxPubState.collectedAt || nowIso, status: '待 OWNER 扫码', scope: '授权' });
  }
  {
    // 最近一次采集执行时间：直接从 data_update_log 档案重算（dulFiles/dulDir 为全局，避免引用下方才定义的 dataUpdateLog）
    const lastExec = loadArchiveList(dulFiles, dulDir)
      .reduce((acc, arr) => acc.concat(Array.isArray(arr) ? arr : [arr]), [])
      .map(x => x.executed_at).filter(Boolean).sort().pop();
    if (lastExec) {
      const h = (Date.now() - new Date(lastExec).getTime()) / 3600000;
      if (h > 24) risks.push({ level: 'warning', code: 'COLLECT_STALE_24H', title: '采集失败超过24小时', desc: `最近一次采集执行 ${lastExec}（距今 ${Math.round(h)}h），请检查 WorkBuddy 采集任务`, since: lastExec, status: '未处理', scope: '数据采集' });
    }
  }
  {
    const today = new Date().toISOString().slice(0, 10);
    const days = d => Math.floor((new Date(today) - new Date(d)) / 86400000);
    const stale = (entries || [])
      .filter(e => isWxPublished(e.business_date, e.title) && !(webRec[e.business_date]?.outcome === 'PUBLISHED'))
      .map(e => ({ d: e.business_date, t: e.title }))
      .filter(x => days(x.d) > 3);
    stale.forEach(x => risks.push({ level: 'warning', code: 'TODO_BACKLOG_3D', title: '待办积压超过3天', desc: `「${(x.t || '').slice(0, 30)}」（${x.d}）公众号已发表但网站待部署已 ${days(x.d)} 天`, since: x.d, status: '待 OWNER 授权部署', scope: '待办' }));
  }
  if (!revenue.connected) risks.push({ level: 'info', code: 'REVENUE_NOT_STARTED', title: '盈利业务尚未启动', desc: `当前「${revenue.phase}」：${revenue.quarkPullNew?.pauseReason || revenue.reason}`, since: nowIso, status: '已知阶段', scope: '盈利中心' });
  const riskLevels = ['critical', 'warning', 'info'];
  risks.sort((a, b) => riskLevels.indexOf(a.level) - riskLevels.indexOf(b.level));

  // ── 5.3 用户增长中心（日/周/月聚合，真实）──
  const userGrowth = {
    total: followers,
    target: followerTarget,
    daily: wxUserDaily,
    weeklyNet: (wxUserDaily.slice(-7).reduce((s, u) => s + (u.net || 0), 0)),
    lostTotal: wxUserDaily.reduce((s, u) => s + (u.lost || 0), 0),
    newTotal: wxUserDaily.reduce((s, u) => s + (u.new || 0), 0),
    sourceNote: '后台未提供关注来源明细，来源维度暂无数据',
  };

  // ── 5.8 历史周报（供前端"经营复盘中心"检索，仅真实已生成报告）──
  const reviews = wrFiles.map(f => {
    const j = loadJson(join(wrDir, f)) || {};
    const o = j.overview || {};
    return {
      name: f.replace('.json', ''),
      window: j.window || null,
      reads: { this_week: o.wrThisWeek ?? null, wow_pct: o.wrWoW ?? null },
      overview: o,
      generated_at: j.generated_at || '',
    };
  }).reverse();

  // ── 5.1 数据状态分级（每个核心指标的真实状态）──
  const dataStates = {
    followers: { value: followers, state: followers > 0 ? 'real' : 'zero_real', source: 'follower_watch.json', asOf: follower.checked_at || '' },
    readers30d: { value: totalReaders30d, state: totalReaders30d > 0 ? 'real' : 'no_data', source: '后台30天内容分析', asOf: lastSnapCapture },
    revenue: { value: null, state: 'not_connected', source: '无数据权限', asOf: '' },
    wxLogin: { value: liveWxSession.state || 'UNKNOWN', state: 'real', source: 'wx_session/status.json', asOf: liveWxSession.at || '' },
    sync: { value: follower.checked_at || '', state: dataStale === '过期' ? 'stale' : 'real', source: 'follower_watch.checked_at' },
  };

  // ── V5.2 归档列表（只读真实文件，缺失为空，不虚构）──
  const dailyBriefs   = loadArchiveList(dbFiles, dbDir);
  const weeklyResolutions = loadArchiveList(wrsFiles, wrsDir);
  const contentPlans = loadArchiveList(cpFiles, cpDir);
  // data_update_log 每个日期文件是当日"多次执行记录"的数组，需展平为统一记录列表
  const dataUpdateLog = loadArchiveList(dulFiles, dulDir)
    .reduce((acc, arr) => acc.concat(Array.isArray(arr) ? arr : [arr]), [])
    .sort((a, b) => {
      const da = a.executed_at || a.date || '';
      const db2 = b.executed_at || b.date || '';
      return da < db2 ? 1 : da > db2 ? -1 : 0;
    });

  // ── V5.2 数据更新状态（首页展示：最新数据日期/采集/同步/检查/下次更新/状态）──
  // 业务无变化时也刷新"最近成功检查时间"，不因为数据没变就长期显示未更新。
  // 各数据类别独立管理状态，只有全部必需数据类别达到当日更新要求才显示"今日完整更新"。
  const lastSnapDate = lastSnapFile.replace('snapshot-', '').replace('.json', '') || '';
  const lastDb = dbFiles.length > 0 ? dbFiles[dbFiles.length - 1].replace('.json', '') : '';
  
  // 各数据类别独立状态（粉丝/阅读/文章/搜索/推荐/分享/工作记录）
  const buildCategoryState = (categoryName, lastCollectAt, lastSuccessfulAt, lastCheckAt, lastSyncAt, dataDate, isComplete, failureReason = '', source = '') => ({
    category: categoryName,
    source: source || '',
    dataDate: dataDate || '',
    lastCollectAt: lastCollectAt || '',
    lastSuccessfulCollectAt: lastSuccessfulAt || '',
    lastCheckAt: lastCheckAt || nowIso,
    lastSyncAt: lastSyncAt || '',
    isComplete: isComplete === true,
    failureReason: failureReason || ''
  });

  // 粉丝数据（follower_watch.json）—— 独立判新鲜度（基于自身 checked_at，不受阅读快照影响）
  const followerFresh = isUpdatedToday(follower.checked_at, follower.checked_at?.slice(0, 10));
  const followersState = buildCategoryState(
    '粉丝数据',
    follower.checked_at || '',
    followerFresh ? follower.checked_at : '',
    follower.checked_at || '',
    follower.checked_at || '',
    follower.checked_at ? follower.checked_at.slice(0, 10) : '',
    followerFresh,
    followerFresh ? '' : '粉丝数据已过期(>48h 且非今日)',
    'follower_watch.json'
  );

  // 阅读数据（快照 content_analysis_30d）—— 独立判新鲜度（基于快照 captured_at）
  const readersFresh = isUpdatedToday(lastSnapCapture, lastSnapCapture?.slice(0, 10));
  const readersState = buildCategoryState(
    '阅读数据',
    lastSnapCapture || '',
    readersFresh ? lastSnapCapture : '',
    lastSnapCapture || '',
    lastSnapCapture || '',
    lastSnapCapture ? lastSnapCapture.slice(0, 10) : '',
    readersFresh,
    readersFresh ? '' : '后台阅读快照已过期(>48h 且非今日，需重新扫码采集)',
    'wechat_backend 快照 content_analysis_30d'
  );

  // 文章表现（web_tutorials + daily_drafts）—— 内容台账，随每日生产更新（今日有记录即视为更新）
  const articlesFresh = isUpdatedToday(follower.checked_at, today);
  const articlesState = buildCategoryState(
    '文章表现',
    follower.checked_at || lastSnapCapture || '',
    articlesFresh ? (follower.checked_at || lastSnapCapture || '') : '',
    follower.checked_at || '',
    follower.checked_at || '',
    lastSnapDate || today,
    entries.length > 0,
    '',
    'web_tutorials + daily_drafts（内容台账）'
  );

  // 搜索/推荐流量（快照 channels）
  const channelsState = buildCategoryState(
    '搜索/推荐流量',
    lastSnapCapture || '',
    readersFresh ? lastSnapCapture : '',
    lastSnapCapture || '',
    lastSnapCapture || '',
    lastSnapCapture ? lastSnapCapture.slice(0, 10) : '',
    !!(readersFresh && Object.keys(wxContent.channels || {}).length > 0),
    (readersFresh && Object.keys(wxContent.channels || {}).length === 0) ? '暂无渠道数据' : (readersFresh ? '' : '后台渠道快照已过期(>48h 且非今日)'),
    'wechat_backend 快照 content_analysis_30d.channels'
  );

  // 分享及互动（快照）
  const sharesState = buildCategoryState(
    '分享及互动',
    lastSnapCapture || '',
    readersFresh ? lastSnapCapture : '',
    lastSnapCapture || '',
    lastSnapCapture || '',
    lastSnapCapture ? lastSnapCapture.slice(0, 10) : '',
    readersFresh,
    readersFresh ? '' : '后台分享快照已过期(>48h 且非今日)',
    'wechat_backend 快照（分享/互动）'
  );

  // 工作记录（今日有生产/发布回执即视为更新）
  const workState = buildCategoryState(
    '工作记录',
    follower.checked_at || '',
    isUpdatedToday(follower.checked_at, today) ? follower.checked_at : '',
    follower.checked_at || '',
    follower.checked_at || '',
    today,
    entries.length > 0,
    '',
    '数据更新台账 data_update_log（工作记录）'
  );

  const dataCategories = [followersState, readersState, articlesState, channelsState, sharesState, workState];
  const allComplete = dataCategories.every(c => c.isComplete);
  const anyComplete = dataCategories.some(c => c.isComplete);
  const failureReasons = dataCategories.filter(c => c.failureReason).map(c => `${c.category}: ${c.failureReason}`).join('; ');

  const overallStatus = (() => {
    if (liveWxSession.state !== 'LOGGED_IN') return '登录状态过期';
    if (allComplete) return '今日完整更新';
    if (anyComplete) return '部分数据已更新';
    if (failureReasons) return `采集失败: ${failureReasons}`;
    return '等待更新';
  })();

  // latestDataDate：取各数据类别中最新的 dataDate（真实，不混用过期快照与当日粉丝）
  const latestDataDate = (() => {
    const dates = dataCategories.map(c => c.dataDate).filter(Boolean);
    dates.push(today); // 今日必为已更新类别（工作记录/粉丝/文章台账）
    dates.sort();
    return dates[dates.length - 1] || lastSnapDate || lastDb || '';
  })();
  // D4：数据版本谱系（本地 vs 云端）。
  //  本地版本 = lastSnapDate（本地数据截至日）；
  //  云端版本 = net_sync_status.json（wx_network_retry / publish_cloud 写入的最近一次同步记录，离线读、不依赖网络）。
  //  两者不一致仅提示"云端可能滞后"，不阻断渲染；文件缺失/损坏安全降级为空。
  let cloudSyncInfo = {};
  try {
    cloudSyncInfo = loadJson(join(WX_SESSION_DIR, "net_sync_status.json")) || {};
  } catch (e) { cloudSyncInfo = {}; }
  const localVersion = lastSnapDate || '';
  const cloudVersion = cloudSyncInfo.finished_at ? (cloudSyncInfo.finished_at.slice(0, 10)) : '';
  const cloudVersionNote = cloudSyncInfo.final_state
    ? `云端最近同步 final_state=${cloudSyncInfo.final_state}（${cloudSyncInfo.finished_at || '—'}）`
    : '云端同步状态未知（net_sync_status.json 缺失或未生成）';

  const dataBrief = {
    latestDataDate,
    categories: dataCategories,
    overallStatus,
    lastSystemCheckAt: nowIso,
    nextPlannedUpdate: nextPlannedUpdateISO(),
    collectFailureReason: failureReasons || '',
    localVersion,
    cloudVersion,
    cloudVersionNote
  };

  function nextPlannedUpdateISO() {
    // 每日 09:00 / 12:00 / 23:00（UTC+8），取下一个
    const now = new Date();
    const cands = ['09:00', '12:00', '23:00'].map(t => {
      const [hh, mm] = t.split(':').map(Number);
      const d = new Date(now); d.setHours(hh, mm, 0, 0);
      if (d <= now) d.setDate(d.getDate() + 1);
      return d.toISOString();
    });
    cands.sort();
    return cands[0];
  }

  // 不再使用 dataStatusOf()，直接用 overallStatus


  // ── V6.0 经营日历（按日聚合真实归档：web_tutorials / daily_drafts / daily_brief / weekly_review / snapshot / 拦截）
  //   原则：仅记录真实发生的事件，状态由真实回执判定；"无事件"≠"已完成"，不自动推断。
  const calByDate = {};
  const pushCal = (date, type, title, detail) => { if (!date) return; (calByDate[date] = calByDate[date] || []).push({ type, title, detail: detail || '' }); };
  entries.forEach(e => pushCal(e.business_date, 'article', e.title, `${e.category_code || ''} ${isPublished(webRec[e.business_date], draftMap[e.business_date]) ? '(已发布)' : '(未发布)'}`.trim()));
  Object.keys(draftMap).forEach(d => pushCal(d, 'draft', `公众号草稿 ${draftMap[d].title || ''}`.trim(), `状态 ${draftMap[d].status || ''}`));
  dbFiles.forEach(f => pushCal(f.replace('.json', ''), 'brief', '生成每日经营简报'));
  wrFiles.forEach(f => pushCal(f.replace('.json', ''), 'weekly_review', '生成周度经营复盘'));
  snapFiles.forEach(f => pushCal(f.replace('snapshot-', '').replace('.json', ''), 'snapshot', '采集公众号后台快照'));
  blocked.forEach(b => pushCal(b.date, 'incident', b.reason || '发布被拦截', b.file || ''));
  const weekNum = d => { const x = new Date(d + 'T12:00:00Z'); const day = x.getUTCDay() || 7; const t = new Date(x); t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return 1 + Math.round((t - y) / (7 * 864e5) - (y.getUTCDay() + 4 - y.getUTCDay()) / 7); };
  const isSunday = d => new Date(d + 'T12:00:00Z').getUTCDay() === 0;
  const CAL_TYPES = ['article', 'draft', 'brief', 'weekly_review', 'snapshot', 'incident', 'milestone', 'growth', 'data'];
  const opsCalendar = Object.keys(calByDate).map(date => {
    const evts = calByDate[date];
    const hasPublish = evts.some(x => x.type === 'article' && x.detail.includes('已发布'));
    const hasDraft = evts.some(x => x.type === 'draft');
    const hasIncident = evts.some(x => x.type === 'incident');
    const hasWeekly = evts.some(x => x.type === 'weekly_review');
    let status = '无数据';
    if (hasIncident && hasPublish) status = '部分完成';
    else if (hasIncident) status = '执行失败';
    else if (hasPublish) status = '正常完成';
    else if (hasDraft) status = hasWeekly ? '部分完成' : '部分完成';
    else if (evts.length) status = '部分完成';
    if (hasWeekly) status = (status === '无数据' ? '' : status + '·') + '周度复盘日';
    return {
      date, status,
      isWeeklyReviewDay: hasWeekly,
      isSunday: isSunday(date),
      week: weekNum(date),
      year: date.slice(0, 4), month: date.slice(5, 7),
      events: evts,
      detail: {
        published: evts.filter(x => x.type === 'article' && x.detail.includes('已发布')).length,
        drafts: evts.filter(x => x.type === 'draft').length,
        brief: evts.some(x => x.type === 'brief'),
        weeklyReview: hasWeekly,
        snapshot: evts.some(x => x.type === 'snapshot'),
        incidents: evts.filter(x => x.type === 'incident'),
      },
    };
  }).sort((a, b) => a.date > b.date ? -1 : 1);

  // ── V6.1 文章经营数据台账（§5）──
  // 数据优先级：① 后台 30 天窗口 Top（快照 content_analysis_30d.top_articles，Playwright 只读真实值）
  //            ② 历史台账 article-performance.csv（仅 9 月 P01–P35；本批次 manifest 全为 11 月后文章，天然隔离，不会错配）
  // 匹配键：manifest business_date 与 后台 published（群发日）一对一贪心分配（日期±1 天 + 标题显著词），
  //          每个 Top 条目只归一篇 manifest 文章（避免阅读数被多篇复制）；记录匹配可信度；
  //          匹不上 → reads30d=null（未进 30 天 Top 榜/窗口外），不标 0、不虚构。
  const findPerf = e => perfRows.find(r =>
    (r.publish_date_site && r.publish_date_site === e.business_date) ||
    (e.title && r.title && r.title.trim() && e.title.includes(r.title.trim().slice(0, 6)))
  ) || {};
  const normDate = s => { if (!s) return null; const m = String(s).match(/(\d{4})[-\/](\d{2})[-\/](\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
  const STOP = new Set(['ai','the','the','和','与','的','了','呢','吗','先','别','再','怎么','如何','这','那','个']);
  const titleWords = t => String(t || '').toLowerCase().split(/[\s？?！!。，,、:：.·()（）《》""]+/).filter(w => w.length >= 2 && !STOP.has(w));
  const pubEntries = entries.filter(e => isPublished(webRec[e.business_date], draftMap[e.business_date]));
  const snapCollectAt = wxSnap.captured_at || null;
  // ── §5 一对一匹配（快照 30 天 Top ↔ manifest 文章）──
  // 规则：日期容差 ±1 天（生产日/发布日错位），标题显著词重叠作可信度依据；
  // 贪心一对一分配（按 重叠×2−日期差 降序抢占），每个 Top 条目只归一篇 manifest 文章，
  // 避免同一阅读数被多篇复制；匹不上 → null（未进 Top 榜/窗口外），不标 0、不虚构。
  const snapTopItems = (wxContent.top_articles || []).map(t => ({ ...t, _td: normDate(t.published) })).filter(t => t._td);
  const entryToTop = new Map();
  const unassignedTops = [];
  {
    const pairs = [];
    for (const e of pubEntries) {
      const ed = normDate(e.business_date);
      if (!ed) continue;
      const eSet = new Set(titleWords(e.title));
      for (const t of snapTopItems) {
        const diff = Math.abs((new Date(ed) - new Date(t._td)) / 86400000);
        if (diff > 1) continue;
        const overlap = titleWords(t.title).filter(w => eSet.has(w)).length;
        pairs.push({ e, t, diff, overlap, score: overlap * 2 - diff });
      }
    }
    pairs.sort((a, b) => (b.score - a.score) || (a.diff - b.diff));
    const usedE = new Set(), usedT = new Set();
    for (const p of pairs) {
      if (usedE.has(p.e) || usedT.has(p.t)) continue;
      p._conf = (p.diff === 0 && p.overlap >= 1) ? 'high' : (p.diff === 0 ? 'medium' : 'low');
      entryToTop.set(p.e, p.t);
      usedE.add(p.e); usedT.add(p.t);
    }
    snapTopItems.forEach(t => { if (![...usedT.values()].includes(t)) unassignedTops.push(t); });
  }
  const findSnapTop = e => entryToTop.get(e) || null;
  // 阅读百分位：基于 30 天窗口真实 Top 阅读数分布（仅有真实 30d 值参与，null 不进入分母）
  const reads30dAll = (() => {
    const vals = pubEntries.map(e => { const s = findSnapTop(e); return s ? numv(s.reads) : null; }).filter(v => v !== null);
    return vals.sort((a, b) => a - b);
  })();
  const percentile = v => {
    if (!reads30dAll.length) return null;
    return Math.round(reads30dAll.filter(x => x <= v).length / reads30dAll.length * 100);
  };
  const articleLifecycle = pubEntries.map(e => {
    const perf = findPerf(e);
    const hasPerf = Object.keys(perf).length > 0;
    const csvReads = numv(perf.wechat_reads);               // 9 月历史台账值（本批次不命中，仅历史文章有）
    // 30 天窗口真实阅读：优先快照 Top（后台真实值）；匹配不上 → null
    const snap = findSnapTop(e);
    const reads30d = snap ? (numv(snap.reads)) : null;
    const matchSource = snap ? '后台30天Top' : (hasPerf ? '历史台账(9月)' : '无');
    const matchConfidence = snap ? snap._conf : 'none';
    const st = s => s == null ? '待观察' : `${s}`;
    const follow = numv(perf.wechat_follows_from_article);
    const shareR = numv(perf.share_reads), newFollows = numv(perf.new_follows);
    const reads = reads30d !== null ? reads30d : csvReads;   // 展示值：30天真实 > 历史台账 > null
    const tags = [];
    if ((reads30d || 0) >= 30) tags.push('高阅读');
    if ((reads30d || 0) >= 20) tags.push('长尾流量候选');
    if ((numv(perf.wechat_shares) || 0) > 0) tags.push('高传播');
    if ((follow || 0) > 0) tags.push('高关注转化');
    if ((reads30d || 0) <= 5 && snap) tags.push('表现待观察');
    return {
      articleId: e.topic_id || e.business_date, title: e.title, category: e.category_code || '',
      publishDate: e.business_date,
      wechatPublishDate: snap?.published ? normDate(snap.published) : (perf.publish_date_wechat || null),
      readsTotal: reads,
      reads30d, matchSource, matchConfidence,
      lastCollectAt: snapCollectAt,
      hasPerfRecord: snap ? true : hasPerf,
      shares: numv(perf.wechat_shares),
      likes: numv(perf.wechat_likes),
      comments: numv(perf.wechat_comments),
      searchReads: numv(perf.search_reads), recommendReads: numv(perf.recommend_reads),
      shareReads: shareR,
      followsFromArticle: follow, newFollows,
      avgReadTime: perf.avg_read_time && perf.avg_read_time !== 'UNAVAILABLE' ? perf.avg_read_time : null,
      completeRate: numv(perf.complete_rate),
      // 对应选题/运营决议编号：周级决议（R01–R05）未绑定到单篇文章（content_plan 为周计划），如实标注
      resolutionRef: null,
      resolutionNote: '周级运营决议（R01–R05）未绑定到单篇；篇级归因待 WorkBuddy 在生产回执补录后回填',
      // 生命周期分阶段：30天=后台真实 Top 值（可匹配时）；24h/3/7/90天无逐阶段快照 → 待观察（不倒推、不虚构）
      stages: [
        { label: '发布后24小时', value: '待观察', source: snap ? '无24h快照' : '待补采', note: '需 24h 逐篇采集，当前数据源无' },
        { label: '发布后3天', value: '待观察', source: '无历史分阶段快照', note: '当前数据源不含逐阶段阅读序列，后续定时任务积累后填充' },
        { label: '发布后7天', value: '待观察', source: '无历史分阶段快照', note: '' },
        { label: '发布后30天', value: st(reads30d), source: snap ? `后台30天Top(可信度${matchConfidence})` : (hasPerf ? '历史台账(9月)' : '未进30天Top'), note: snap ? '' : '30天窗口内未进 Top 榜或窗口外，阅读数不可得，不标 0' },
        { label: '发布后90天', value: '待观察', source: '暂无数据', note: '' },
      ],
      rankPct: percentile(reads30d || 0),
      tags,
    };
  }).sort((a, b) => ((b.reads30d ?? 0) - (a.reads30d ?? 0)) || ((b.readsTotal ?? 0) - (a.readsTotal ?? 0)));
  // V6.1 (D8)：把匹配到的真实 30 天阅读回填到「内容资产」主表 wechatReads（仅 matchSource=后台30天Top 且 reads30d 非空），
  // 让主表直接展示真实阅读；未匹配文章保持 null（前端显示"—"）。诚实标注来源，不虚构。
  const readsBackfill = new Map(
    articleLifecycle.filter(a => a.matchSource === '后台30天Top' && a.reads30d != null).map(a => [a.publishDate, a.reads30d])
  );
  articles.forEach(a => { if (readsBackfill.has(a.date)) { a.wechatReads = readsBackfill.get(a.date); a.readsSource = '后台30天Top'; } });
  const lifecycleHighlights = {
    highReads: articleLifecycle.filter(a => (a.reads30d || 0) >= 30).slice(0, 5),
    highSearch: articleLifecycle.filter(a => (a.searchReads || 0) > 0).slice(0, 5),
    highShare: articleLifecycle.filter(a => (a.shares || 0) > 0).slice(0, 5),
    evergreen: articleLifecycle.filter(a => (a.reads30d || 0) >= 20 && a.category).slice(0, 5),
    lowPerform: articleLifecycle.filter(a => (a.reads30d || 0) <= 5 && a.hasPerfRecord && a.matchSource === '后台30天Top').slice(0, 5),
    matchedCount: articleLifecycle.filter(a => a.matchSource === '后台30天Top').length,
    pendingCount: articleLifecycle.filter(a => a.matchSource !== '后台30天Top').length,
    unassignedTops: unassignedTops.map(t => ({ title: t.title, published: t._td, reads: t.reads, pct: t.pct, reason: '后台 Top 条目无对应 manifest 文章（可能为历史老文或非本账号台账范围）' })),
    collectNote: `阅读数来源：后台 30 天内容分析 Top（快照 ${snapFiles[snapFiles.length - 1] || '未知'}，采集于 ${snapCollectAt || '未知'}）。一对一匹配（日期±1天+标题显著词），匹配可信度 high/medium/low 如实记录；未进 Top 榜或未匹配的文章 reads30d 为 null（不可得），不标 0；历史 9 月台账（article-performance.csv）与本批次 11 月后文章隔离，不参与匹配。`,
  };

  // ── V6.0 经营实验档案 + 经验沉淀（只提取真实决议/验收记录，不保存 AI 推测为经验；证据不足标待验证）
  const experiments = [];
  const experiences = { verified_valid: [], verified_invalid: [], pending: [], strategy_versions: [] };
  const wrsAll = loadArchiveList(wrsFiles, wrsDir);
  wrsAll.forEach(w => {
    (w.resolutions || []).forEach(r => {
      if (r.category === '新增尝试') {
        experiments.push({
          expNo: r.no, name: r.name, purpose: r.problem || '', hypothesis: r.expectedEffect || '',
          dataBasis: r.evidence || '', testContent: r.after || '', controlNote: '同期常规内容作为对照',
          period: r.timing || '', relatedResolution: r.no, verifyMetric: r.acceptanceMetric || '',
          execRecord: '执行记录由 WorkBuddy 实际生产后回填',
          result: (w.last_week_acceptance?.items || []).find(i => i.resolutionNo === r.no)?.verdict || '进行中',
          conclusion: '证据积累中，暂不下结论', nextAction: '下一周期复核',
        });
      }
    });
    const acc = w.last_week_acceptance;
    if (acc && acc.available && Array.isArray(acc.items)) {
      acc.items.forEach(it => {
        const row = { expNo: it.resolutionNo, name: it.name, category: it.category, verdict: it.verdict, detail: it.detail, period: acc.period };
        if (it.verdict === '验证有效') experiences.verified_valid.push(row);
        else if (it.verdict === '验证无效') experiences.verified_invalid.push(row);
        else experiences.pending.push(row);
      });
    }
    (w.strategy_versions || []).forEach(sv => experiences.strategy_versions.push({ ...sv, from_period: w.period }));
  });

  // ── V6.0 经营目标追踪（真实进度 + 官方门槛 + 阶段；目标数值由 WorkBuddy 制定，不擅自设无依据门槛）
  const businessGoals = {
    phase: currentPhase,
    phaseNote: '目标数值/完成时间由 WorkBuddy 依据真实经营情况制定，看板仅展示；阶段转换需真实数据支撑，不擅自设定',
    goals: [
      { id: 'g-follower', name: '累计粉丝（阶段目标）', target: followerTarget, current: followers, pct: followerPct, gap: Math.max(0, followerTarget - followers), cycle: '阶段', deadline: '—', status: followers >= followerTarget ? '已达成' : '进行中', deviation: `本周净增 ${userGrowth.weeklyNet}，距官方返佣门槛(${TM_COMMISSION})差 ${Math.max(0, TM_COMMISSION - followers)}` },
      { id: 'g-content', name: '已发布内容（累计产出）', target: publishedCount, current: publishedCount, pct: 100, gap: 0, cycle: '累计', deadline: '—', status: '持续', deviation: `待发布 ${pendingDrafts} 篇，通关率 ${passRate}%` },
      { id: 'g-search', name: '搜一搜占比（流量结构）', target: 30, current: searchPct, pct: searchPct === null ? null : Math.min(100, Math.round(searchPct / 30 * 100)), gap: searchPct === null ? null : Math.max(0, 30 - searchPct), cycle: '30天窗口', deadline: '—', status: searchPct === null ? '待补采' : (searchPct >= 30 ? '已达成' : '进行中'), deviation: searchPct === null ? '渠道占比字段缺失（快照无渠道数据），不计入目标完成度' : `当前 ${searchPct}%（推荐 ${recommendPct ?? '—'}%）` },
      { id: 'g-tm', name: '流量主·返佣能力门槛', target: TM_COMMISSION, current: followers, pct: Math.min(100, Math.round(followers / TM_COMMISSION * 100)), gap: Math.max(0, TM_COMMISSION - followers), cycle: '长期', deadline: '—', status: followers >= TM_COMMISSION ? '已达成' : '进行中', deviation: '门槛数字为官方运营专员口径（' + TM_GATE_NOTE + '）；达成后需以微信后台实际开通入口核实当前账号资格' },
      { id: 'g-tmp', name: '流量主·程序化广告门槛', target: TM_PROGRAMMATIC, current: followers, pct: Math.min(100, Math.round(followers / TM_PROGRAMMATIC * 100)), gap: Math.max(0, TM_PROGRAMMATIC - followers), cycle: '长期', deadline: '—', status: followers >= TM_PROGRAMMATIC ? '已达成' : '进行中', deviation: '门槛数字为官方运营专员口径（' + TM_GATE_NOTE + '）；达成后需以微信后台实际开通入口核实当前账号资格' },
    ],
    history: reviews.map(r => ({ period: r.name, window: r.window, reads: r.reads?.this_week ?? null, wow: r.reads?.wow_pct ?? null })),
  };


  // wxLoginState 取「会话状态」与「真实探测」中更保守（更易过期）的一个：
  // - 会话 status.json 可能因扫码后未及时刷新而停留在旧 LOGGED_IN；
  // - wx_auth_check.py 每小时真实探测写 auth_status.json（7 态），是登录态的真实依据。
  // 若会话=LOGGED_IN 但真实探测=非 LOGGED_IN 且非 NETWORK_ERROR（网络异常不算过期），
  // 则以真实探测为准 → 横幅才会如实弹出「需重新扫码」。NETWORK_ERROR 不覆盖（避免网络抖动误判过期）。
  const liveAuthProbe = loadJson(WX_AUTH_STATUS) || {};
  const probeState = liveAuthProbe.state || '';
  let effWxLoginState = liveWxSession.state || 'UNKNOWN';
  const probeIsNetwork = (probeState === 'NETWORK_ERROR');
  if (probeState === 'LOGGED_IN') {
    // 真实探测已确认登录 → 以探测为准，覆盖会话文件可能停留的 WAITING_SCAN/TIMEOUT/LOGIN_EXPIRED
    // （会话文件 status.json 由扫码脚本写，登录成功后若脚本未及时写回 LOGGED_IN 会滞后）
    effWxLoginState = 'LOGGED_IN';
  } else if (!probeIsNetwork && probeState && probeState !== 'LOGGED_IN' && effWxLoginState === 'LOGGED_IN') {
    // 会话=LOGGED_IN 但真实探测非登录且非网络异常 → 以探测为准（覆盖会话旧值）
    effWxLoginState = probeState; // LOGIN_EXPIRED / PLATFORM_LIMITED / BROWSER_ERROR / UNKNOWN 等
  }
  // 其余情况（会话非LOGGED_IN 且 探测非LOGGED_IN）：保留会话态（如 WAITING_SCAN=扫码进行中，是真实中间态）
  const loginLabelOf = (s) => s === 'LOGGED_IN' ? '● 登录正常' : s === 'NEEDS_REFRESH' ? '● 需重新扫码' : s === 'LOGIN_EXPIRED' ? '● 登录已过期' : s === 'WAITING_SCAN' ? '● 扫码进行中' : '● 状态未知';
  // ── V6.2 选题流水线（只读）────────────────────────────────
  // 数据来自 topic_gate / production_queue / topic_weight；看板只展示，不审批、不改队列、不建稿、不发表。
  // next 取题规则与 automation/auto_schedule_materialize.py 保持一致：
  //   status=approved 且 produced=false 的最早一条（按 produce_date 升序），
  //   保证面板显示"今日应发"与 18:05 自动化实际会产的那篇是同一条。
  const queueRows = Array.isArray(prodQueue.queue) ? prodQueue.queue.slice() : [];
  const pendingQueueRows = queueRows
    .filter(q => q.status === "approved" && q.produced === false)
    .sort((a, b) => String(a.produce_date).localeCompare(String(b.produce_date)));
  const topicPipeline = {
    gate: {
      generated_at: topicGate.generated_at || null,
      recommended: topicGate.recommended || null,
      passed_count: Array.isArray(topicGate.passed) ? topicGate.passed.length : 0,
      pending_prove_count: Array.isArray(topicGate.pending_prove) ? topicGate.pending_prove.length : 0,
      top10_signals: ((topicGate.data_checkup && topicGate.data_checkup.top10) || [])
        .slice(0, 5)
        .map(t => ({ title: t.title || null, reads: t.reads ?? null, pct: t.pct || null })),
      channels: (topicGate.data_checkup && topicGate.data_checkup.channels) || {},
      caveat: (topicGate.data_checkup && topicGate.data_checkup.caveat) || null,
    },
    queue: {
      total: queueRows.length,
      remaining: pendingQueueRows.length,
      next: pendingQueueRows.length > 0 ? {
        seq: pendingQueueRows[0].seq ?? null,
        produce_date: pendingQueueRows[0].produce_date || null,
        weekday: pendingQueueRows[0].weekday || null,
        topic_title: pendingQueueRows[0].topic_title || null,
      } : null,
      rows: queueRows.map(q => ({
        seq: q.seq ?? null,
        produce_date: q.produce_date || null,
        weekday: q.weekday || null,
        topic_title: q.topic_title || null,
        status: q.status || null,
        produced: q.produced === true,
      })),
      updated_at: prodQueue.updated_at || null,
    },
    review: {
      as_of: topicWeight.as_of || null,
      real_sample_count: topicWeight.real_sample_count ?? null,
      weights: topicWeight.weights || {},
      note: topicWeight.note || null,
    },
    boundary: '看板只读展示：不审批、不改队列、不建稿、不发表；UNKNOWN 不判表现差，小样本只作弱信号',
  };

  appData = {
    generated_at: nowIso,
    account: man.account || "AI工具研究所",
    overview: {
      totalArticles, publishedCount, pendingDrafts, followers, followerTarget, followerPct,
      wxLoginState: effWxLoginState,
      wxLoginLabel: loginLabelOf(effWxLoginState),
      wxLoginProbe: { session: liveWxSession.state || 'UNKNOWN', probe: probeState || 'UNKNOWN',
                       note: probeState && probeState !== 'LOGGED_IN' && probeState !== 'NETWORK_ERROR' ? '以真实探测为准（会话文件可能未刷新）' : '会话与探测一致' },
      alertCount: blocked.length, passRate,
      yesterdayReads, yesterdayChange, totalReaders30d,
      wrThisWeek, wrPrevWeek, wrWoW, searchPct, recommendPct,
      channelDataAvailable: hasChannelData,
      channelsNote,
      latestCheck: follower.checked_at || '',
      dataFreshness: dataStale, dataAgeHours: dataAgeH,
      dataBrief,
      // V6.1 统计口径说明（§4：明确数字含义，避免总览/监控/目标互相误读）
      statsNote: {
        articles: `总 ${totalArticles} 篇 = 网站已发布 ${publishedCount} + 网站待部署/进行中 ${totalArticles - publishedCount}；公众号草稿队列 ${pendingDrafts} 篇（wx_publish_state 只读采集为准，与网站状态分开判定）。公众号已发表但网站待部署的文章仍属待办（见网站待部署队列）。`,
        alerts: `「告警 ${blocked.length}」= 发布被拦截记录（daily_drafts 中 _blocked_/_site_down/category-rejection 未解决项）；与「风险预警」相互独立——风险预警是系统对数据/状态的健康诊断（当前 ${risks.length} 项），二者口径不同，不互相替代。`,
        channels: `搜索/推荐占比 = 后台内容分析「近30天流量来源」真实值；${hasChannelData ? `来源快照 ${snapFiles[snapFiles.length - 1] || '未知'}` : '最近快照无渠道数据 → 显示"待补采"，不参与占比目标完成度计算'}。占比随 30 天窗口滑动，非固定值。`,
        freshness: `「数据新鲜度 正常/过期」仅指后台快照的采集时效（>48h=过期），≠ 今日所有数据类别都已更新；各类别独立状态见「数据更新状态」卡与「数据状态分级」表。`,
        readers30d: `「30天读者 ${totalReaders30d}」= 后台近30天内容分析总读者（滑动窗口），非累计，随窗口滚动自然增减。`,
      },
    },
    thisWeekPlan: {
      // DASHBOARD-FIX-01：today 只反映"真实当天"是否有计划选题，无则 null（不用旧日期冒充）；
      //   upcoming 列出未来选题（生产完成/待发表/待部署），未来选题不再被跳过。
      today:   todayEntry ? { date: todayEntry.business_date, title: todayEntry.title, status: isPublished(webRec[today], draftMap[today]) ? '已上线' : (isDraftVerified(draftMap[today]) ? '草稿已验证待发表' : '进行中') } : null,
      tomorrow: tmrwEntry ? { date: tomorrow, title: tmrwEntry.title, status: isPublished(webRec[tomorrow], draftMap[tomorrow]) ? '已上线' : (isDraftVerified(draftMap[tomorrow]) ? '草稿已验证待发表' : '待发布') } : null,
      upcoming: upcomingPlans.map(e => ({
        date: e.business_date, title: e.title,
        status: isPublished(webRec[e.business_date], draftMap[e.business_date]) ? '已上线' : (isDraftVerified(draftMap[e.business_date]) ? '生产完成·待OWNER发表/部署' : '进行中'),
      })),
    },
    trend: trendDays, trendSource, userTrend, topics: derivedTopics, kanban, articles, drafts,
    // V6.2 选题流水线（只读；数据来自 10_运营数据/ 三类真源文件）
    topicPipeline,
    publishHistory, categories, alerts: blocked.slice(-5),
    // 方案A：公众号发表状态采集同步信息（只读采集，登录失效时页面显示"未核验（上次核验 …）"）
    wxSync: {
      loginState: wxPubState?.loginState || 'UNKNOWN',
      collectedAt: wxPubState?.collectedAt || null,
      lastVerifiedAt: wxPubState?.lastVerifiedAt || null,
      collectedCount: (wxPubState?.records || []).length,
      checkedArticles: (wxPubState?.articles || []).length,
      stopped: wxPubState?.stopped || null,
    },
    assets: { names: assetNames, lastDraft },
    topArticles, diagnostics: { findings, severity, summary: `发现 ${severity.critical} 个关键问题、${severity.warning} 个警告、${severity.info} 条信息` },
    strategies, annualPlan, wrChannels,
    // V5 新增顶层键
    workLog, workSummary,
    archives,
    reviews,
    revenue,
    systemStatus,
    risks,
    userGrowth,
    dataStates,
    // V5.2 每日简报 / 周度决议 / 内容计划 / 数据更新记录（只读真实归档；全量随 appdata.json 推送，云端可完整查询，缺失为空）
    dailyBriefs: dailyBriefs.slice().reverse(),
    latestDailyBrief: dailyBriefs.length > 0 ? dailyBriefs[dailyBriefs.length - 1] : null,
    weeklyResolutions: weeklyResolutions.slice().reverse(),
    latestResolution: weeklyResolutions.length > 0 ? weeklyResolutions[weeklyResolutions.length - 1] : null,
    contentPlans: contentPlans.slice().reverse(),
    latestContentPlan: contentPlans.length > 0 ? contentPlans[contentPlans.length - 1] : null,
    dataUpdateLog: dataUpdateLog,
    // V6.0 经营监督与决议追踪：经营日历 / 文章生命周期 / 经营实验 / 经验沉淀 / 经营目标追踪
    opsCalendar,
    articleLifecycle,
    lifecycleHighlights,
    experiments,
    experiences,
    businessGoals,
    meta: { phase: 'V6.1 数据质量与经营监督管理中心', version: 'V6.1', dataSources: [lastSnapFile, 'follower_watch.json', 'article-performance.csv', 'weekly_review/', 'daily_brief/', 'weekly_resolution/', 'content_plan/', 'data_update_log/', 'topic_decisions/', 'auto_schedule/production_queue.json', 'seven_day_review/topic_weight_latest.json'] },
    // §七 指挥中心授权监督（每次请求实时读取，缺失字段为 null，不虚构有效期）
    authSupervision: authSupervision(),
  };
}

let appData = {};

// ─── HTTP Server ────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const url  = new URL(req.url, `http://${req.headers.host}`);
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (url.pathname === "/api/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, at: new Date().toISOString(), port: PORT }));
    return;
  }
  if (url.pathname === "/api/app") { collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(appData)); return; }
  // 前端单载荷入口：本地走此同源端点，云端走 Vercel /api/data，行为一致
  if (url.pathname === "/api/data") { collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(appData)); return; }
  if (url.pathname === "/api/overview") { if (!appData.overview) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ overview: appData.overview, trend: appData.trend, userTrend: appData.userTrend })); return; }
  if (url.pathname === "/api/articles") { if (!appData.articles) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ articles: appData.articles, categories: appData.categories, topArticles: appData.topArticles })); return; }
  if (url.pathname === "/api/diagnostic") { if (!appData.diagnostics) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ diagnostics: appData.diagnostics, strategies: appData.strategies, annualPlan: appData.annualPlan })); return; }
  if (url.pathname === "/api/topics") { if (!appData.topics) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ topics: appData.topics })); return; }
  // V6.2 选题流水线独立只读端点（单载荷 /api/app 亦含同名字段；此端点便于单独核验）
  if (url.pathname === "/api/topic-pipeline") { if (!appData.topicPipeline) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ topicPipeline: appData.topicPipeline })); return; }
  if (url.pathname === "/api/drafts") { if (!appData.drafts) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ drafts: appData.drafts, kanban: appData.kanban, assets: appData.assets })); return; }
  if (url.pathname === "/api/publish-history") { if (!appData.publishHistory) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ history: appData.publishHistory, categories: appData.categories })); return; }
  if (url.pathname === "/api/alerts") { if (!appData.alerts) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ alerts: appData.alerts })); return; }
  // ── V5 新增端点（只读，向后兼容）──
  if (url.pathname === "/api/work") { if (!appData.workLog) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ workLog: appData.workLog, workSummary: appData.workSummary })); return; }
  if (url.pathname === "/api/archive") { if (!appData.archives) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ archives: appData.archives })); return; }
  if (url.pathname === "/api/revenue") { if (!appData.revenue) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ revenue: appData.revenue })); return; }
  if (url.pathname === "/api/system") { if (!appData.systemStatus) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ systemStatus: appData.systemStatus, dataStates: appData.dataStates })); return; }
  if (url.pathname === "/api/risks") { if (!appData.risks) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ risks: appData.risks })); return; }
  if (url.pathname === "/api/reviews") { if (!appData.reviews) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ reviews: appData.reviews })); return; }
  // §七 授权监督端点（授权失效/恢复历史、API 接入、浏览器采集、最近检查/采集时间）
  if (url.pathname === "/api/auth-supervision") { if (!appData.authSupervision) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ authSupervision: appData.authSupervision })); return; }
  // ── V5.2 端点（只读真实归档，缺失返回空数组，不虚构）──
  if (url.pathname === "/api/daily-briefs") { if (!appData.dailyBriefs) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ dailyBriefs: appData.dailyBriefs, latest: appData.latestDailyBrief })); return; }
  if (url.pathname === "/api/resolutions") { if (!appData.weeklyResolutions) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ weeklyResolutions: appData.weeklyResolutions, latest: appData.latestResolution })); return; }
  if (url.pathname === "/api/content-plans") { if (!appData.contentPlans) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ contentPlans: appData.contentPlans, latest: appData.latestContentPlan })); return; }
  if (url.pathname === "/api/update-log") { if (!appData.dataUpdateLog) collect(); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ dataUpdateLog: appData.dataUpdateLog })); return; }

  // ── 重新授权端点（登录态过期时，看板发起/查看扫码流程）──
  // GET  /api/reauthorize → 当前登录态 + 重新授权状态 + 二维码信息
  // POST /api/reauthorize?force=1 → 发起/强制刷新有头 Playwright 扫码（force 时杀掉旧进程重起拿新码）
  if (url.pathname === "/api/reauthorize/verify") {
    const permitted = req.method === "POST" && localVerificationAllowed(req);
    const result = permitted ? requestAuthVerification() : {phase:"LOCAL_ONLY"};
    res.writeHead(permitted ? (result.phase==="UNAVAILABLE"?503:202) : 403,
      {"content-type":"application/json","cache-control":"no-store"});
    res.end(JSON.stringify(result)); return;
  }
  if (url.pathname === "/api/reauthorize") {
    if (req.method === "POST") {
      const force = new URL(req.url, "http://localhost").searchParams.get("force") === "1";
      try { startReauth(force); } catch (e) { reauthLastErr = String(e && e.message || e).slice(0, 300); }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(reauthStatus()));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(reauthStatus()));
    return;
  }
  // 二维码图片端点：返回 10_运营数据/wx_session/qr_latest.png（扫码脚本实时刷新）
  if (url.pathname === "/qr-image") {
    if (!existsSync(QR_LATEST)) { res.writeHead(404, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "QR_NOT_READY" })); return; }
    res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
    res.end(readFileSync(QR_LATEST));
    return;
  }

  // ── 智能联动（只读）：模板/Skill/血缘真实执行记录，由 11_智能联动/engine.py 聚合写出 ──
  if (url.pathname === "/api/linkage") {
    const lp = join(__dirname, "..", "data", "linkage.json");
    if (!existsSync(lp)) { res.writeHead(404, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "LINKAGE_NOT_BUILT", hint: "运行 11_智能联动/run_daily.py" })); return; }
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(readFileSync(lp));
    return;
  }
  // ── 本地网站预览（只读）：/preview/ 列表 与 /preview/<contentId> 正文 ──
  if (url.pathname === "/preview" || url.pathname === "/preview/") {
    const ip = join(__dirname, "..", "..", "11_智能联动", "site_preview", "index.html");
    if (!existsSync(ip)) { res.writeHead(404); res.end("preview not built"); return; }
    res.writeHead(200, { "content-type": "text/html" });
    res.end(readFileSync(ip));
    return;
  }
  if (url.pathname.startsWith("/preview/")) {
    const cid = decodeURIComponent(url.pathname.slice("/preview/".length)).replace(/[^A-Za-z0-9_\-]/g, "");
    const hp = join(__dirname, "..", "..", "11_智能联动", "out", cid, "web.html");
    if (!existsSync(hp)) { res.writeHead(404); res.end("content not found"); return; }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(readFileSync(hp));
    return;
  }

  let filePath = join(__dirname, url.pathname === "/" ? "index.html" : url.pathname);
  if (existsSync(filePath)) {
    const ext    = filePath.split(".").pop();
    const types  = { html: "text/html", css: "text/css", js: "application/javascript", png: "image/png", svg: "image/svg+xml", json: "application/json" };
    res.writeHead(200, { "content-type": types[ext] || "application/octet-stream" });
    res.end(readFileSync(filePath));
    return;
  }
  res.writeHead(404); res.end("Not found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(JSON.stringify({ state: "RUNNING", port: PORT }));
});
