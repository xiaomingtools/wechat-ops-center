/* Local V7 login recovery: delegates to the existing V6 /api/reauthorize.
 * Never run a request when hosted on the cloud or embedded in another page.
 * No QR image, cookie, credentials, browser profile or raw error text is read/rendered.
 */
const V7LocalWechatRecovery = (() => {
  const MAX_AGE = 75 * 60 * 1000;
  const MAX_WAIT = 30 * 60 * 1000;
  let active = null;
  const time = v => { const x = Date.parse(v || ""); return Number.isFinite(x) ? x : 0; };
  const fresh = (v, now) => { const x = time(v); return x > 0 && x <= now + 5*60000 && now-x <= MAX_AGE; };
  const local = (loc = window.location, framed = window.top !== window.self) =>
    !framed && loc.protocol === "http:" && loc.hostname === "localhost" && loc.port === "3001";
  function probe(as = {}, now = Date.now()) {
    const state = String(as.browserCollectState || "").toUpperCase();
    if (!fresh(as.lastAuthCheckAt, now)) return {kind:"muted", label:"未核验 / 历史状态", state:"UNKNOWN", at:0};
    const at = time(as.lastAuthCheckAt);
    if (state === "LOGGED_IN") return {kind:"ok",label:"浏览器登录已核验",state,at};
    if (/^(LOGIN_EXPIRED|NEEDS_REFRESH|NEEDS_SCAN|NEEDS_RESCAN|LOGGED_OUT|NOT_LOGGED_IN|QR_REQUIRED|SESSION_EXPIRED|AUTH_LOST|EXPIRED)$/.test(state))
      return {kind:"crit",label:"浏览器登录需重新扫码",state:"NEEDS_SCAN",at};
    if (state === "WAITING_SCAN") return {kind:"warn",label:"等待扫码",state,at};
    if (state === "NETWORK_ERROR") return {kind:"warn",label:"网络检测异常（不代表登录过期）",state,at};
    return {kind:"muted",label:"浏览器登录待核验",state:"UNKNOWN",at};
  }
  function token(as = {}) {
    const s = String(as.officialApiAccess?.tokenStatus || "").toUpperCase();
    return s === "VALID" ? "有缓存（未实时核验）" : s === "MISSING" ? "未发现缓存" : "待核验";
  }
  function panel(isLocal) {
    return '<div class="card" id="wxLocalRecovery" style="margin-bottom:14px"><div class="ch"><h3>微信公众号后台登录</h3></div>'+
      '<div id="wxLocalState" role="status" aria-live="polite" style="font-weight:700;margin:6px 0">读取状态…</div>'+
      '<p class="muted" id="wxLocalMessage" style="margin:8px 0;line-height:1.6"></p>'+
      (isLocal ? '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="wxLocalStart" disabled>重新扫码登录</button><button type="button" class="btn sm" id="wxLocalCheck">核验登录状态</button></div>' :
       '<div class="muted">请在运行经营中心的 Windows 电脑打开本地正式入口，在系统监控中扫码。云端不发起扫码，也不读取本地登录凭据。</div>')+'</div>';
  }
  async function request(method, fetcher = fetch, isLocal = local()) {
    if (!isLocal || !["GET","POST"].includes(method)) throw Error("LOCAL_ONLY");
    const c = new AbortController(), timeout = setTimeout(()=>c.abort(),8000);
    try {
      const r = await fetcher("/api/reauthorize", {method, cache:"no-store", credentials:"omit", redirect:"error", signal:c.signal,
        headers: method==="POST"?{"Accept":"application/json","Content-Type":"application/json"}:{"Accept":"application/json"},
        ...(method==="POST"?{body:"{}"}:{})});
      if (!r.ok || !(r.headers.get("content-type")||"").includes("application/json")) throw Error("API_UNAVAILABLE");
      const d = await r.json();
      if (!d || typeof d.reauthorize?.running!=="boolean" || typeof d.login?.state!=="string") throw Error("BAD_RESPONSE");
      return {running:d.reauthorize.running, phase:String(d.reauthorize.phase||""),
        loginState:d.login.state, loginAt:time(d.login.at), startedAt:time(d.reauthorize.startedAt), error:!!d.reauthorize.lastErr};
    } finally { clearTimeout(timeout); }
  }
  async function verify(fetcher = fetch, isLocal = local()) {
    if(!isLocal) throw Error("LOCAL_ONLY");
    const c=new AbortController(), timeout=setTimeout(()=>c.abort(),8000);
    try {
      const r=await fetcher("/api/reauthorize/verify",{method:"POST",cache:"no-store",credentials:"omit",redirect:"error",signal:c.signal,
        headers:{"Accept":"application/json","Content-Type":"application/json"},body:"{}"});
      if(!r.ok||!(r.headers.get("content-type")||"").includes("application/json"))throw Error("VERIFY_UNAVAILABLE");
      const v=await r.json();
      if(!["CHECK_REQUESTED","BUSY","BACKOFF"].includes(v?.phase))throw Error("VERIFY_UNAVAILABLE");
      return v.phase;
    } finally {clearTimeout(timeout);}
  }
  function mount(work, snapshot = {}) {
    if (active) { active.stop(); active=null; }
    const box=work.querySelector("#wxLocalRecovery"); if(!box)return;
    const status=box.querySelector("#wxLocalState"), message=box.querySelector("#wxLocalMessage");
    const start=box.querySelector("#wxLocalStart"), check=box.querySelector("#wxLocalCheck");
    // Cloud presentation remains read-only. Snapshot alone never verifies a current web session.
    if (!local()) {
      status.textContent="云端不直接核验后台网页登录";
      message.textContent="登录状态仅以 Windows 本机真实浏览器探测为准。草稿接口与后台登录是不同状态。";
      return;
    }
    let disposed=false, busy=false, timer=null, until=0, attemptedAt=0, last=null, available=false, lastMessage="", lastProbe=probe(snapshot), verifiedAfter=0, verificationPending=false, autoVerifySent=false;
    const alive=()=>!disposed&&box.isConnected;
    const stop=()=>{disposed=true;clearTimeout(timer);};
    active={stop};
    function display(label, detail, kind="muted"){
      if(!alive())return;
      status.textContent=label;
      status.style.color=kind==="ok"?"var(--ok)":kind==="crit"?"var(--danger,var(--crit,#c13c48))":kind==="warn"?"var(--warn)":"var(--text-2)";
      message.textContent=detail;
      start.disabled=busy||!available||!!last?.running||!!(lastProbe.state==="LOGGED_IN"&&lastProbe.at>=Math.max(attemptedAt,verifiedAfter));
      check.disabled=busy;
    }
    function schedule(delay){clearTimeout(timer);if(alive()&&until>Date.now())timer=setTimeout(()=>refresh(),delay);}
    async function refresh(method="GET", manuallyVerify=false){
      if(!alive()||busy)return;
      busy=true;start.disabled=true;check.disabled=true;
      if(method==="POST"){attemptedAt=Date.now();autoVerifySent=false;verificationPending=false;verifiedAfter=0;until=attemptedAt+MAX_WAIT;display("正在打开扫码浏览器","请等待原有微信官方登录窗口打开。","warn");}
      try{
        last=await request(method);available=true;
        // Refresh only existing read-only dashboard data. Do not invoke a separate login or collect task.
        try{await Data.fresh(true);lastProbe=Data.source==="local"&&Data.upstreamOk?probe(Data.get("authSupervision")||{}):probe({});}catch{lastProbe=probe({});}
        if(!alive())return;
        // A new scan confirmation is not equivalent to a verified browser session.
        // Run the existing auth check once, after the login process has released the profile.
        const newScan=attemptedAt&&last.loginState==="LOGGED_IN"&&last.loginAt>=attemptedAt;
        const alreadyVerified=lastProbe.state==="LOGGED_IN"&&lastProbe.at>=attemptedAt;
        if(!last.running&&(manuallyVerify||(newScan&&!alreadyVerified&&!autoVerifySent))){
          if(newScan)autoVerifySent=true;
          verifiedAfter=Date.now();verificationPending=true;
          until=Math.max(until,Date.now()+5*60000);
          try{await verify();}
          catch{
            verificationPending=false;verifiedAfter=0;
            display("未能发起真实核验","本地服务尚未接入核验入口，或原有检测脚本不可用。请确认本机更新已安装。","warn");
            until=0;return;
          }
          if(!alive())return;
        }
        if(last.running){
          if(last.startedAt>0&&!attemptedAt)attemptedAt=last.startedAt;
          if(!until)until=Date.now()+MAX_WAIT;
          lastMessage="请在自动打开的原有采集浏览器中，用手机微信完成扫码。";
          display(last.phase==="WAITING_SCAN"?"等待扫码":"扫码浏览器已启动",lastMessage,"warn");
        } else if(lastProbe.state==="LOGGED_IN"&&lastProbe.at>=Math.max(attemptedAt,verifiedAfter)){
          until=0;verificationPending=false;
          display("浏览器登录已核验","原采集会话已通过近期真实探测。数据采集及云端同步由现有自动化继续执行。","ok");
        } else if(verificationPending&&until>Date.now()){
          display("正在等待真实登录核验","已请求原有浏览器检测；若扫码或采集进程尚未结束，将不并发启动。请稍候，或稍后手动核验。","warn");
        } else if(verificationPending){
          verificationPending=false;
          display("真实登录核验尚未完成","暂不能判定恢复成功。可再次点击核验登录状态。","warn");
        } else if(attemptedAt&&last.loginState==="LOGGED_IN"&&last.loginAt>=attemptedAt){
          display("扫码会话已更新，等待采集核验","正在等待原有登录检测记录更新，暂不判定为恢复成功。","warn");
        } else if(last.phase==="TIMED_OUT"||last.error){
          until=0;
          display("扫码未完成","原有扫码流程未成功结束；可再次点击重新扫码。","crit");
        } else if(method==="POST"){
          display("正在等待扫码进程","已提交启动请求，请留意本机浏览器窗口。","warn");
        } else if(attemptedAt&&until>Date.now()){
          display("等待扫码或重新核验","若原有浏览器窗口未出现，可再次点击重新扫码；不会自动反复启动。","warn");
        } else {
          display(lastProbe.label,lastProbe.state==="NEEDS_SCAN"?"点击「重新扫码登录」，在弹出的官方微信登录界面扫码。":"可先核验登录状态；网络异常和未核验不等于登录过期。",lastProbe.kind);
        }
      }catch{
        available=false;last=null;until=0;lastProbe=probe({});
        display("本地扫码接口未能核验","请确认当前为原有本地服务 localhost:3001，并点击核验重试。没有自动重试启动。","warn");
      }finally{
        busy=false;
        if(alive()){
          start.disabled=!available||!!last?.running||!!(lastProbe.state==="LOGGED_IN"&&lastProbe.at>=Math.max(attemptedAt,verifiedAfter));
          check.disabled=false;
          schedule(15000);
        }
      }
    }
    start.addEventListener("click",()=>{if(!busy&&available&&!last?.running)refresh("POST");});
    check.addEventListener("click",()=>refresh("GET",true));
    display("正在核验本地登录状态","正在读取原有扫码接口和真实登录探测记录。");
    refresh();
  }
  return {local,probe,token,panel,request,verify,mount};
})();

/* ============================================================
   模块 08 · 系统监控中心：Token/登录态/授权/采集/同步/异常/恢复
   复用原有本地扫码端点；云端保持只读。
   ============================================================ */
const ModuleMonitoring = {
  render(work){
    const sys=Data.get("systemStatus")||{}, as=Data.get("authSupervision")||{}, risks=Data.get("risks")||[], db=Data.get("overview")?.dataBrief||{};
    const items=[
      ["微信 API Token", V7LocalWechatRecovery.token(as), "info"],
      ["浏览器采集登录态", V7LocalWechatRecovery.local()?V7LocalWechatRecovery.probe(as).label:"云端未直接核验", "info"],
      ["授权有效性", as.lastAuthCheckAt?"已检查":"未检查", as.lastAuthCheckAt?"ok":"warn"],
      ["数据采集状态", sys.localService||"—", Data.sysUp()?"ok":"crit"],
      ["数据同步(本地/云)", db.cloudVersion?"有":"—", "info"],
      ["最近健康检查", sys.lastHealthyCheck||"—", "info"],
      ["最近快照", sys.lastSnapshot||"—", "info"],
      ["最近报告", sys.lastReport||"—", "info"],
    ];
    work.innerHTML=head("系统监控中心","授权 / 采集 / 同步 / 异常",
      `<button class="btn sm" id="monRefresh">⟳ 刷新</button>`);
    work.innerHTML+=V7LocalWechatRecovery.panel(V7LocalWechatRecovery.local());
    // 状态卡
    work.innerHTML+=`<div class="grid cols-4" style="margin-bottom:14px">
      ${items.slice(0,4).map(r=>V7.kpi({icon:"⬡",label:r[0],value:V7.esc(r[1]),deltaText:r[2],deltaText2:""})).join("")}
      ${items.slice(4,8).map(r=>V7.kpi({icon:"⏱",label:r[0],value:V7.esc(r[1]),deltaText:""})).join("")}
    </div>`;
    // 时间线（最近执行）
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>最近执行时间</h3></div>
      ${[["最近数据捕获",sys.lastDataCapture],["最近同步",sys.lastSync],["最近健康检查",sys.lastHealthyCheck],["最近授权检查",as.lastAuthCheckAt],["最近成功采集",as.lastSuccessCollectAt]]
        .map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span class="v">${r[1]?V7.timeAgo(r[1])+" · "+V7.esc(V7.fmtTime7(r[1])):"—"}</span></div>`).join('')}
      <div class="dr-row"><span class="k">最近快照</span><span class="v">${V7.esc(V7.miss(sys.lastSnapshot))}</span></div>
      <div class="dr-row"><span class="k">最近报告</span><span class="v">${V7.esc(V7.miss(sys.lastReport))}</span></div></div>`;
    // 异常 + 恢复
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${V7.card("最近错误 / 风险",risks.length+" 项",`<span class="badge ${risks.some(r=>r.level==='critical')?'crit':'ok'}">${risks.some(r=>r.level==='critical')?"有严重项":"无严重"}</span>`,
        risks.length?risks.slice(0,8).map(r=>`<div class="dr-row" style="gap:8px"><span>${V7.dot(r.level||'info')}</span><div style="flex:1"><b style="font-size:13px">${V7.esc(r.title||r.name||'')}</b><div class="muted" style="font-size:11px;margin-top:2px">${V7.esc(r.desc||'')}</div></div><span class="v muted" style="font-size:10px">${r.since?V7.esc(V7.fmtDate(r.since)):""}</span></div>`).join(''):"<div class='dr-row'><span>✅</span><span style='color:var(--ok)'>当前无风险</span></div>")}
      ${this.recoveryCard(as)}
    </div>`;
    // 数据同步状态
    work.innerHTML+=`<div class="card"><div class="ch"><h3>数据同步状态</h3></div>
      <div class="dr-row"><span class="k">本地版本</span><span class="v">${V7.esc(db.localVersion||"—")}</span></div>
      <div class="dr-row"><span class="k">云端版本</span><span class="v">${V7.esc(db.cloudVersion||"—")}</span></div>
      <div class="dr-row"><span class="k">说明</span><span class="v muted" style="font-size:11px;max-width:70%">${V7.esc(db.cloudVersionNote||"本地与云端版本一致性说明")}</span></div>
      <div class="dr-row"><span class="k">数据状态</span><span class="v">${V7.esc(db.overallStatus||"—")}</span></div></div>`;
    work.querySelector("#monRefresh").onclick=()=>Data.fresh(true).then(()=>this.render(document.getElementById("work"))).catch(()=>{});
    V7LocalWechatRecovery.mount(work,as);
  },
  _lv(v){ if(!v)return"muted"; const s=v.toUpperCase(); if(s.includes("LOGGED_IN")||s==="OK")return"ok"; if(s.includes("EXPIRED")||s.includes("FAIL"))return"crit"; return"warn"; },
  recoveryCard(as){
    const hist=(as.authHistory||[]).slice(-5);
    return V7.card("异常恢复记录","auth_history（只读）",`<span class="badge muted">不改机制</span>`,
      hist.length?hist.map(h=>`<div class="dr-row"><span class="k">${V7.esc(V7.fmtDate(h.at||h.time||''))}</span><span class="v">${V7.statusBadge(h.state?String(h.state).includes('LOGGED_IN')?'ok':'crit':(h.result?'info':'muted'))} ${V7.esc(h.state||h.result||'')}</span></div>`).join('')
      :`<div class="dr-row"><span class="k">登录过期提醒</span><span>${(as.wechatBackendAuth||'').includes('EXPIRED')||as.browserCollectState?.includes('EXPIRED')?V7.badge('crit','登录态已过期'):'<span class="muted">未过期</span>'}</span></div>
       <div class="muted" style="font-size:11px;margin-top:8px">本地使用本页顶部扫码入口。云端只展示历史记录，不触发登录或恢复。</div>`);
  },
};
