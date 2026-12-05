/* ============================================================
   模块 09 · 自动化任务中心：只展示实际存在的任务与运行记录
   数据源：dataUpdateLog（数据更新台账）/ workLog（生产执行记录）/ systemStatus
   不创建新任务、不改计划、无真实记录不伪装"已接入"
   ============================================================ */
const ModuleAutomation = {
  render(work){
    const dul=Data.get("dataUpdateLog")||[], wl=Data.get("workLog")||[], sys=Data.get("systemStatus")||{};
    work.innerHTML=head("自动化任务中心","实际存在的任务与运行记录（只读审计）",
      `<button class="btn sm" id="auRefresh">⟳ 刷新</button>`);
    work.querySelector("#auRefresh").onclick=()=>Data.fresh(true).then(()=>this.render(document.getElementById("work")));
    // 任务分类（按 dataUpdateLog.type / source 归类）
    const byCat={};
    dul.forEach(x=>{ const c=x.type||x.source||"其他"; (byCat[c]=byCat[c]||[]).push(x); });
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>数据采集与同步任务</h3><span class="sub">dataUpdateLog 真实台账（${dul.length} 条）</span></div>
      <div class="chips" style="margin-bottom:10px">${Object.keys(byCat).map(c=>`<button class="chip ${this._cat===c?'on':''}" data-c="${V7.esc(c)}">${V7.esc(c)}（${byCat[c].length}）</button>`).join('')||'<span class="muted">无台账记录</span>'}</div>
      ${this.dulTable(this._cat?(byCat[this._cat]||[]):dul)}</div>`;
    work.querySelector(".chips .chip").onclick=null;
    work.querySelectorAll(".chips .chip").forEach(c=>c.onclick=()=>{this._cat=c.dataset.c;this.render(document.getElementById("work"));});
    // 生产执行记录
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>生产执行记录（workLog）</h3><span class="sub">选题生产任务实际结果</span></div>
      ${wl.length?V7.table(this.wlCols(), wl.slice(0,20)):'<div class="empty"><div class="em-t">暂无生产执行记录</div></div>'}</div>`;
    // 最近执行 + 系统
    work.innerHTML+=`<div class="grid cols-2">${V7.card("最近执行","数据更新台账最新","", this.recent(dul))}
      ${V7.card("任务健康","systemStatus","",`<div class="dr-row"><span class="k">本地服务</span><span>${Data.sysUp()?V7.badge("ok","运行中"):V7.badge("crit","异常")}</span></div>
      <div class="dr-row"><span class="k">最近健康检查</span><span class="v">${sys.lastHealthyCheck?V7.timeAgo(sys.lastHealthyCheck):"—"}</span></div>
      <div class="dr-row"><span class="k">最近数据捕获</span><span class="v">${sys.lastDataCapture?V7.timeAgo(sys.lastDataCapture):"—"}</span></div>
      <div class="muted" style="font-size:11px;margin-top:8px">本中心只读展示实际任务，不创建/不修改定时任务计划。</div>`)}</div>`;
  },
  _cat:"",
  dulTable(rows){
    const cols=[{key:"date",label:"日期",render:x=>V7.esc(V7.fmtDate(x.at||x.date||''))},
      {key:"type",label:"任务/类型",render:x=>V7.esc(x.type||x.source||"—")},
      {key:"result",label:"结果",render:x=>V7.badge((x.status||x.result||"").includes("ok")||(x.status==="SUCCESS")?"ok":((x.status||"").includes("FAIL")?"crit":"info"),V7.esc(x.status||x.result||"已执行"))},
      {key:"at",label:"执行时间",render:x=>x.at||x.lastRunAt?V7.timeAgo(x.at||x.lastRunAt):"—"}];
    return rows.length?V7.table(cols,rows.slice(0,30)):'<div class="empty"><div class="em-t">无记录</div></div>';
  },
  wlCols(){ return [{key:"taskNo",label:"任务"},{key:"title",label:"选题",render:x=>`<div style="max-width:220px;font-weight:600">${V7.esc(x.title||'')}</div>`},
    {key:"status",label:"状态",render:x=>V7.statusBadge(x.status||"")},{key:"progress",label:"进度",render:x=>V7.num(x.progress)!=null?x.progress+"%":"—"},
    {key:"completeAt",label:"完成",render:x=>x.completeAt?V7.timeAgo(x.completeAt):"—"}]; },
  recent(dul){
    const r=(dul[0]); if(!r)return V7.empty("暂无","数据更新台账为空");
    return `<div class="dr-row"><span class="k">最新</span><span class="v">${V7.esc((r.type||r.source||'')+" · "+V7.fmtDate(r.at||r.date||''))}</span></div>
      <div class="dr-row"><span class="k">条目总数</span><span class="v num">${dul.length}</span></div>
      <div class="dr-row"><span class="k">说明</span><span class="v muted" style="font-size:11px;max-width:70%">来自 dataUpdateLog 真实台账；无数据则不显示，不伪造任务</span></div>`;
  },
};
