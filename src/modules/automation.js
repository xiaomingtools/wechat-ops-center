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
    // P1-6：任务分类改按真实字段 collect_result（采集结果）归类，不再全落"其他"
    const byCat={};
    dul.forEach(x=>{ const c=x.collect_result||'缺失'; (byCat[c]=byCat[c]||[]).push(x); });
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>数据采集与同步任务</h3><span class="sub">dataUpdateLog 真实台账（${dul.length} 条）</span></div>
      <div class="chips" style="margin-bottom:10px">${Object.keys(byCat).map(c=>`<button class="chip ${this._cat===c?'on':''}" data-c="${V7.esc(c)}">${V7.esc(c)}（${byCat[c].length}）</button>`).join('')||'<span class="muted">无台账记录</span>'}</div>
      ${this.dulTable(this._cat?(byCat[this._cat]||[]):dul)}</div>`;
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
  // P1-6：dataUpdateLog 真实字段 = date/planned/executed_at/collect_result/validate_result/
  //   cloud_sync/cloud_verify/duration_ms/error_reason；原代码读 type/source/at/lastRunAt 全错→显示"—"
  dulTable(rows){
    const cols=[{key:"date",label:"日期",render:x=>V7.esc(V7.miss(x.date))},
      {key:"planned",label:"计划时刻",render:x=>V7.esc(V7.miss(x.planned))},
      {key:"collect_result",label:"采集结果",render:x=>x.collect_result?V7.badge(x.collect_result.includes("成功")?"ok":"warn",V7.esc(x.collect_result)):V7.badge('缺失')},
      {key:"cloud_sync",label:"云端同步",render:x=>x.cloud_sync?V7.esc(x.cloud_sync):'缺失'},
      {key:"executed_at",label:"实际执行",render:x=>x.executed_at?V7.timeAgo(x.executed_at)+" · "+V7.esc(V7.fmtTime7(x.executed_at)):'缺失'},
      {key:"error_reason",label:"失败原因",render:x=>x.error_reason&&x.error_reason!=='—'?V7.esc(x.error_reason):'—'}];
    return rows.length?V7.table(cols,rows.slice(0,30)):'<div class="empty"><div class="em-t">无记录</div></div>';
  },
  // P1-6：workLog 真实字段 = taskNo/title/category/planDate/startAt/completeAt/status/progress/resultEntry/anomaly
  wlCols(){ return [{key:"taskNo",label:"任务号",render:x=>V7.esc(V7.miss(x.taskNo))},
    {key:"title",label:"选题",render:x=>`<div style="max-width:220px;font-weight:600">${V7.esc(V7.miss(x.title))}</div>`},
    {key:"category",label:"分类",render:x=>V7.esc(V7.miss(x.category))},
    {key:"status",label:"状态",render:x=>V7.statusBadge(x.status||"缺失")},
    {key:"progress",label:"进度",render:x=>V7.num(x.progress)!=null?x.progress+"%":'缺失'},
    {key:"startAt",label:"开始",render:x=>x.startAt?V7.timeAgo(x.startAt):'缺失'},
    {key:"completeAt",label:"完成",render:x=>x.completeAt?V7.timeAgo(x.completeAt):'缺失'},
    {key:"anomaly",label:"异常",render:x=>x.anomaly&&x.anomaly!=='—'?V7.esc(x.anomaly):'—'}]; },
  recent(dul){
    const r=(dul[0]); if(!r)return V7.empty("暂无","数据更新台账为空");
    return `<div class="dr-row"><span class="k">最新</span><span class="v">${V7.esc(V7.miss(r.collect_result)+" · "+V7.miss(r.date)+" "+V7.miss(r.planned))}</span></div>
      <div class="dr-row"><span class="k">条目总数</span><span class="v num">${dul.length}</span></div>
      <div class="dr-row"><span class="k">最近执行</span><span class="v">${r.executed_at?V7.timeAgo(r.executed_at):'缺失'}</span></div>
      <div class="dr-row"><span class="k">说明</span><span class="v muted" style="font-size:11px;max-width:70%">来自 dataUpdateLog 真实台账（date/planned/collect_result/executed_at）；无数据则不显示，不伪造任务</span></div>`;
  },
};
