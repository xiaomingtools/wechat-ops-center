/* ============================================================
   模块 08 · 系统监控中心：Token/登录态/授权/采集/同步/异常/恢复
   全部来自现有接口，只读；不改变现有授权与恢复机制（扫码在 V6 触发）
   ============================================================ */
const ModuleMonitoring = {
  render(work){
    const sys=Data.get("systemStatus")||{}, as=Data.get("authSupervision")||{}, risks=Data.get("risks")||[], db=Data.get("overview")?.dataBrief||{};
    const items=[
      ["微信 API Token", V7.cnState(as.wechatBackendAuth), this._lv(as.wechatBackendAuth)],
      ["浏览器采集登录态", V7.cnState(as.browserCollectState), this._lv(as.browserCollectState)],
      ["授权有效性", as.lastAuthCheckAt?"已检查":"未检查", as.lastAuthCheckAt?"ok":"warn"],
      ["数据采集状态", sys.localService||"—", Data.sysUp()?"ok":"crit"],
      ["数据同步(本地/云)", db.cloudVersion?"有":"—", "info"],
      ["最近健康检查", sys.lastHealthyCheck||"—", "info"],
      ["最近快照", sys.lastSnapshot||"—", "info"],
      ["最近报告", sys.lastReport||"—", "info"],
    ];
    work.innerHTML=head("系统监控中心","授权 / 采集 / 同步 / 异常（只读，扫码恢复在 V6 触发）",
      `<button class="btn sm" id="monRefresh">⟳ 刷新</button>`);
    work.querySelector("#monRefresh").onclick=()=>Data.fresh(true).then(()=>this.render(document.getElementById("work")));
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
  },
  _lv(v){ if(!v)return"muted"; const s=v.toUpperCase(); if(s.includes("LOGGED_IN")||s==="OK")return"ok"; if(s.includes("EXPIRED")||s.includes("FAIL"))return"crit"; return"warn"; },
  recoveryCard(as){
    const hist=(as.authHistory||[]).slice(-5);
    return V7.card("异常恢复记录","auth_history（只读）",`<span class="badge muted">不改机制</span>`,
      hist.length?hist.map(h=>`<div class="dr-row"><span class="k">${V7.esc(V7.fmtDate(h.at||h.time||''))}</span><span class="v">${V7.statusBadge(h.state?String(h.state).includes('LOGGED_IN')?'ok':'crit':(h.result?'info':'muted'))} ${V7.esc(h.state||h.result||'')}</span></div>`).join('')
      :`<div class="dr-row"><span class="k">登录过期提醒</span><span>${(as.wechatBackendAuth||'').includes('EXPIRED')||as.browserCollectState?.includes('EXPIRED')?V7.badge('crit','登录态已过期'):'<span class="muted">未过期</span>'}</span></div>
       <div class="muted" style="font-size:11px;margin-top:8px">恢复扫码需在 V6 本地 :3001「系统监控」触发（本模块只读，不发起扫码、不改授权机制）。</div>`);
  },
};
