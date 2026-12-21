/* ============================================================
   模块 01 · 经营驾驶舱（系统首页）
   全部数据来自现有真实接口，不编造；缺失显示"—"
   顶部：今日日期/数据更新时间/系统状态/异常入口
   第一行经营指标 · 第二行趋势 · 第三行待办/进度/状态 · 第四行未来选题/最近发布/异常/同步
   ============================================================ */
const ModuleDashboard = {
  // 阶段3.1 首页重构，固定顺序（10 秒识别：数据是否最新 / 有无故障 / 要做什么）：
  // ① 数据截止&运行状态条 → ② 待我处理（标题+等待天数+跳转） → ③ WorkBuddy今日工作统计
  // → ④ 4项核心指标带环比 → ⑤ 趋势&排名
  render(work){
    const ov=Data.get("overview")||{}, db=ov.dataBrief||{}, sys=Data.get("systemStatus")||{};
    const stale=Data.dataStale();
    work.innerHTML =
      head("经营驾驶舱", `数据截至 ${V7.miss(stale.label||db.latestDataDate)} · 数据状态 ${db.overallStatus||'—'}`, "")
      // ── ① 数据截止 & 运行状态条 ──
      + this.statusStrip(ov, db, sys, stale)
      // ── ② 待我处理 ──
      + this.actionCard()
      // ── ②b 智能运营联动（真实执行记录驱动；无记录显示暂无）──
      + (typeof ModuleLinkage!=="undefined" ? `<div style="margin-bottom:14px">${ModuleLinkage.block()}</div>` : "")
      // ── ③ WorkBuddy 今日工作统计 ──
      + this.workStatsCard()
      // ── ④ 4项核心指标带环比 ──
      + `<div class="grid cols-4" style="margin-bottom:14px">${this.coreKpis(ov)}</div>`
      // ── ⑤ 趋势 & 排名 ──
      + `<div class="grid cols-3" style="margin-bottom:14px">
          ${this.trendCard("粉丝增长趋势", (Data.get("trend")||[]).slice().reverse(), "total")}
          ${this.trendCard("阅读趋势（本周）", (Data.get("dailyBriefs")||[]).filter(x=>V7.num(x.overview?.yesterdayReads)!=null).slice(0,7).reverse().map(x=>{
            const d=new Date((x.date||"")+"T00:00:00Z"); const prev=new Date(d.getTime()-86400000);
            return {label:isNaN(d.getTime())?"缺失":prev.toISOString().slice(0,10), value:x.overview.yesterdayReads};}), "value")}
          ${this.trendCard("内容发布趋势", (Data.get("publishHistory")||[]).slice(0,8).reverse().map(x=>({label:x.date, value:x.outcome==="PUBLISHED"?1:0})), "value", true)}
        </div>`
      + this.rankRow()
      // ── 附：渠道 / 进度 / 选题 / 同步（次屏）──
      + `<div class="grid cols-3" style="margin-bottom:14px">
          ${this.todoCard()}
          ${this.progressCard()}
          ${this.channelCard(ov)}
        </div>`
      + `<div class="grid cols-4">
          ${this.upcomingCard()}
          ${this.recentPublishCard()}
          ${this.recentAnomalyCard()}
          ${this.syncCard(db,sys)}
        </div>`;
  },

  // ① 数据截止 & WorkBuddy 运行状态条（一条横条，10秒内判定数据是否最新、有无故障）
  statusStrip(ov, db, sys, stale){
    const ok=Data.sysUp();
    const staleBad=stale.stale;
    const bg=(!ok||staleBad)?'var(--crit)':'var(--ok)';
    const dot=(c)=>`<span class="dot ${c}"></span>`;
    return `<div class="card" style="margin-bottom:14px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;padding:12px 16px;border-left:3px solid ${bg}">
      <div style="font-size:13px">${dot(ok?'ok':'crit')} <b>WorkBuddy ${ok?'运行中':'异常'}</b></div>
      <div style="font-size:13px">${dot(staleBad?'warn':'ok')} 数据截至 <b>${V7.miss(stale.label||db.latestDataDate)}</b>${staleBad?`（已 ${Math.round(stale.hours||0)}h 未更新）`:''} · 来源 <b>${Data.source==='local'?'实时读取（本地后端）':(Data.source==='packed'?'部署内快照':'快照缓存（raw）')}</b></div>
      <div style="font-size:13px">${dot(ov.wxLoginState==="LOGGED_IN"?'ok':'crit')} 公众号登录态 <b>${V7.esc(ov.wxLoginLabel||'未知')}</b></div>
      <div style="font-size:13px">${dot((Data.get('risks')||[]).length?((Data.get('risks')||[]).some(r=>r.level==='critical')?'crit':'warn'):'ok')} 经营风险 ${((Data.get('risks')||[]).length)} 项 · 系统告警 ${V7.miss(ov.alertCount)} 项</div>
      <div style="margin-left:auto"><button class="btn sm ghost" onclick="location.hash='#monitoring'">系统状态 →</button></div>
    </div>`;
  },

  // ② 待我处理：OWNER 必须人工执行的事项（标题+等待天数+跳转链接）
  actionCard(){
    const arts=Data.get("articles")||[];
    const today=new Date().toISOString().slice(0,10);
    const days=d=>Math.max(0, Math.round((new Date(today)-new Date(d))/86400000));
    const items=[];
    // a. 公众号已发表、网站待部署
    (arts.filter(a=>a.wxStatus==="PUBLISHED"&&a.webStatus!=="PUBLISHED")).forEach(a=>
      items.push({t:a.title, tag:"公众号已发表 · 网站待部署", lv:"warn", d:days(a.date), go:"#website", id:a.articleId}));
    // b. 网站已发布、公众号未发表（12-04 U盘：待 OWNER 定补发/专享）
    (arts.filter(a=>a.wxStatus==="NOT_FOUND")).forEach(a=>
      items.push({t:a.title, tag:"网站已发布 · 公众号未发表（待定补发/专享）", lv:"crit", d:days(a.date), go:"#wechat", id:a.articleId}));
    // c. 公众号草稿队列（待 OWNER 发表）
    (Data.get("drafts")||[]).forEach(d0=>
      items.push({t:d0.title, tag:"草稿队列 · 待 OWNER 发表", lv:"warn", d:days(d0.date), go:"#wechat", id:d0.articleId}));
    // d. 今日计划选题（若今天有）
    const tw=Data.get("thisWeekPlan")||{};
    if(tw.today) items.push({t:tw.today.title, tag:"今日计划 · "+(tw.today.status||""), lv:"info", d:0, go:"#production", id:null});
    items.sort((a,b)=>b.d-a.d);
    // 分区：<=7 天=当前待办；>7 天=历史积压（不占今日待办，避免旧任务长期霸屏）
    const fresh=items.filter(i=>i.d<=7), backlog=items.filter(i=>i.d>7);
    const rowOf=i=>`<div class="dr-row" style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;cursor:pointer" onclick="location.hash='${i.go}'">
        <div style="flex:1"><div style="font-weight:600;font-size:13px">${V7.esc(i.t)}</div>
        <div class="muted" style="font-size:11px;margin-top:2px">${V7.esc(i.tag)}${i.id?` · <span style="font-family:monospace">${V7.esc(i.id)}</span>`:''}</div></div>
        <div style="text-align:right"><div style="font-weight:800;font-size:16px;color:${i.lv==='crit'?'var(--crit)':(i.lv==='warn'?'var(--warn)':'var(--text-2)')}">${i.d===0?'今天':'等 '+i.d+' 天'}</div></div>
      </div>`;
    const body=(fresh.length?`<div style="display:flex;flex-direction:column;gap:8px">${fresh.slice(0,8).map(rowOf).join('')}</div>`
        : `<div class="empty" style="padding:16px"><div class="em-ic">✅</div><div class="em-t">今日无待 OWNER 处理事项</div><div class="muted" style="font-size:11px">草稿队列空 · 无待部署 · 无公众号未发表</div></div>`)
      + (backlog.length?`<details style="margin-top:12px"><summary style="cursor:pointer;font-size:12px;color:var(--warn)">历史积压 ${backlog.length} 项（超过 7 天，不计入今日待办，点击展开）</summary>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;opacity:.85">${backlog.slice(0,10).map(rowOf).join('')}</div></details>`:"");
    return V7.card("待我处理", fresh.length?`今日 ${fresh.length} 项 · 另有积压 ${backlog.length} 项`:"今日无待办"+(backlog.length?` · 积压 ${backlog.length} 项`:""), `<button class="btn sm ghost" onclick="location.hash='#wechat'">公众号 →</button>`, body);
  },

  // ③ WorkBuddy 今日工作统计
  workStatsCard(){
    const dul=Data.get("dataUpdateLog")||[];
    const today=new Date().toISOString().slice(0,10);
    const tLogs=dul.filter(x=>x.date===today);
    const okN=tLogs.filter(x=>(x.collect_result||"").includes("成功")).length;
    const failN=tLogs.length-okN;
    const wl=(Data.get("workLog")||[]).filter(x=>(x.completeAt||"").slice(0,10)===today || (x.startAt||"").slice(0,10)===today);
    const last=tLogs[tLogs.length-1]||null;
    return V7.card("WorkBuddy 今日工作","采集与任务执行（真实记录）", `<button class="btn sm ghost" onclick="location.hash='#automation'">任务记录 →</button>`,
      `<div style="display:flex;gap:8px;margin-bottom:10px">
        <div style="flex:1;text-align:center;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 4px"><div style="font-size:20px;font-weight:800">${tLogs.length||'0'}</div><div style="font-size:11px;color:var(--text-3)">今日采集批次</div></div>
        <div style="flex:1;text-align:center;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 4px"><div style="font-size:20px;font-weight:800;color:var(--ok)">${okN}</div><div style="font-size:11px;color:var(--text-3)">成功</div></div>
        <div style="flex:1;text-align:center;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 4px"><div style="font-size:20px;font-weight:800;color:${failN?'var(--crit)':'var(--text-2)'}">${failN||'0'}</div><div style="font-size:11px;color:var(--text-3)">失败</div></div>
        <div style="flex:1;text-align:center;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 4px"><div style="font-size:20px;font-weight:800">${wl.length||'0'}</div><div style="font-size:11px;color:var(--text-3)">今日任务</div></div>
      </div>
      <div class="dr-row"><span class="k">最近一次执行</span><span class="v">${last&&last.executed_at?V7.timeAgo(last.executed_at)+" · "+V7.fmtTime7(last.executed_at):'今日无记录'}</span></div>
      <div class="dr-row"><span class="k">最近结果</span><span class="v">${V7.esc(last?V7.miss(last.collect_result):'—')}</span></div>
      ${tLogs.length?'':'<div class="muted" style="font-size:11px;margin-top:6px">今日（UTC+7）无采集批次，数据为最近一次采集结果</div>'}`);
  },

  // ④ 4项核心指标带环比（环比数据真实可得才显示，缺失不伪造）
  coreKpis(ov){
    const ut=(Data.get("userTrend")||[]).filter(x=>V7.num(x.total)!=null);
    let fanWoW=null;
    if(ut.length>=2){ const a=ut[ut.length-1].total, b=ut[ut.length-2].total; fanWoW=a-b; }
    const wrWoW=ov.wrWoW;
    const wow=(v,unit)=>v==null||v==="N/A"?'<span class="muted" style="font-size:11px">环比缺失</span>':`<span style="font-size:11px;color:${v>0?'var(--ok)':(v<0?'var(--crit)':'var(--text-3)')}">环比 ${v>0?'+':''}${v}${unit||''}</span>`;
    return [
      this.kpi("👤","公众号粉丝", V7.miss(ov.followers), `周读者环比：${wow(wrWoW==null?null:wrWoW)}`),
      this.kpi("👁","近30天阅读", V7.fmtN(ov.totalReaders30d), `本周阅读 ${V7.miss(ov.wrThisWeek)} vs 上周 ${V7.miss(ov.wrPrevWeek)}`),
      this.kpi("🌐","网站已发布", Data.publishedArticles().length, ov.passRate!=null?`网站发布率 ${ov.passRate}%（环比待累积）`:'发布率缺失'),
      this.kpi("▤","内容总数", V7.miss(ov.totalArticles), `粉丝变化：${fanWoW==null?'<span class="muted" style="font-size:11px">环比缺失</span>':`<span style="font-size:11px;color:${fanWoW>0?'var(--ok)':(fanWoW<0?'var(--crit)':'var(--text-3)')}">较上期 ${fanWoW>0?'+':''}${fanWoW}</span>`}`),
    ].join("");
  },

  // ⑤ 趋势&排名行（趋势三图在 render 主序列，此处为阅读排名）
  rankRow(){
    const top=(Data.get("topArticles")||[]).slice(0,8);
    const body=top.length?top.map((t,i)=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:8px 0">
      <span style="width:26px;font-weight:800;color:${i<3?'var(--brand)':'var(--text-3)'}">${i+1}</span>
      <div style="flex:1;font-size:12.5px;font-weight:600">${V7.esc(t.title)}</div>
      <span class="muted" style="font-size:11px">${V7.esc(t.published||'')}</span>
      <span style="font-weight:700;margin-left:10px">${V7.num(t.reads)!=null?t.reads+' 阅读':'—'}</span></div>`).join('')
      : V7.empty("暂无排名","后台 top_articles 快照缺失");
    return V7.card("阅读排名","后台近30天 top 文章（真实快照）", `<button class="btn sm ghost" onclick="location.hash='#analytics'">分析 →</button>`, body);
  },

  kpi(icon,label,val,sub){ return V7.kpi({icon,label,value:val==null?"缺失":val, sub:sub||""}); },
  // 本期新增 = 本周（周一至今天）真实新增内容篇数，基于 articles.date，统计周期写在副标题。
  // 数据缺失（无 articles）返回"缺失"，不伪造 0。
  _newThisWeek(){
    const arts=Data.get("articles")||[];
    if(!arts.length) return '缺失';
    const now=new Date();
    const dow=(now.getUTCDay()+6)%7; // 周一=0（以 UTC 日期对齐数据日期）
    const monday=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-dow));
    const ms=monday.toISOString().slice(0,10);
    const today=now.toISOString().slice(0,10);
    const n=arts.filter(a=>{const d=(a.date||'').slice(0,10); return d>=ms && d<=today;}).length;
    return n>0?n:'缺失';
  },
  // 采集次数：单独口径，dataUpdateLog 今日执行条数；缺失返回"缺失"。
  _todayCollects(){
    const dul=Data.get("dataUpdateLog")||[];
    if(!dul.length) return '缺失';
    const today=new Date().toISOString().slice(0,10);
    const n=dul.filter(x=>x.date===today).length;
    return n>0?n:'缺失';
  },
  trendCard(title,data,key,isBar){
    // 统一把任意字段(key)映射为图表组件认识的 {label,value}，避免有数据却画不出（曾致粉丝趋势误显示数据不足）
    const rows=(data||[]).map(d=>({label:d.label??d.date??"", value:d[key]??d.value}));
    const vals=rows.map(d=>V7.num(d.value));
    const has=vals.some(v=>v!=null);
    const body=has ? (isBar?V7.barChart(rows):V7.lineChart(rows)) : V7.empty("数据不足","暂无历史趋势，不伪造曲线");
    return V7.card(title, (data&&data.length)?("近"+data.length+"期"):"无数据", "", body);
  },
  todoCard(){
    const tw=Data.get("thisWeekPlan")||{}; const items=[];
    if(tw.today) items.push({t:tw.today.title, s:tw.today.status, pre:"今日"});
    if(tw.tomorrow) items.push({t:tw.tomorrow.title, s:tw.tomorrow.status, pre:"明日"});
    (tw.upcoming||[]).slice(0,3).forEach(u=>items.push({t:u.title,s:u.status,pre:"未来 "+u.date.slice(5)}));
    const body=items.length?items.map(i=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:8px 0">
      <div style="font-size:12.5px"><b>${i.pre}</b> <span class="muted" style="font-size:11px">${V7.esc(i.s||'')}</span></div>
      <div style="font-weight:600;font-size:13px;margin:3px 0">${V7.esc(i.t)}</div></div>`).join("")
      : V7.empty("暂无待办","今天没有计划选题，不强制每日发布");
    return V7.card("今日待办","按周计划与有效选题","",body);
  },
  progressCard(){
    const kb=Data.get("kanban")||{}; const n={p:kb.planning?.length||0,w:kb.writing?.length||0,r:kb.review?.length||0,d:kb.published?.length||0};
    const total=n.p+n.w+n.r+n.d||1;
    return V7.card("内容生产进度","四阶段工作流",
      `<button class="btn sm ghost" onclick="location.hash='#production'">查看 →</button>`,
      `<div style="display:flex;gap:8px;margin-bottom:12px">${[['p','策划'],['w','制作'],['r','审核'],['d','已交付']].map(([k,l])=>`<div style="flex:1;text-align:center;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 4px"><div style="font-size:22px;font-weight:800;color:${k==='d'?'var(--brand)':'var(--text-2)'}">${n[k]}</div><div style="font-size:11px;color:var(--text-3)">${l}</div></div>`).join('')}</div>
      ${V7.donut([{label:'策划',value:n.p,color:'var(--brand)'},{label:'制作',value:n.w,color:'var(--accent)'},{label:'审核',value:n.r,color:'var(--accent-2)'},{label:'已交付',value:n.d,color:'var(--ok)'}],{center:n.d,centerLabel:'已交付'})}
      <div style="font-size:12px;color:var(--text-3);margin-top:8px">共 ${total} 项在管；已交付 ${n.d}（${Math.round(n.d/total*100)}%）</div>
      <div class="muted" style="font-size:11px;margin-top:6px">口径：仅近期生产批次（kanban，11-29 起 ${n.d} 条），非全量已发布（全量 ${V7.miss(Data.get("overview")?.publishedCount)} 篇）</div>`);
  },
  channelCard(ov){
    const rows=[["公众号登录态", ov.wxLoginLabel||"—", ov.wxLoginState==="LOGGED_IN"?"ok":"crit"],
      ["搜索流量占比", ov.searchPct!=null?ov.searchPct+"%":"待补采", ov.searchPct!=null?"info":"warn"],
      ["推荐流量占比", ov.recommendPct!=null?ov.recommendPct+"%":"待补采", ov.recommendPct!=null?"info":"warn"],
      ["网站状态", "aitoolyan.com","info"]];
    return V7.card("渠道运营状态","公众号 / 网站 / 流量", `<button class="btn sm ghost" onclick="location.hash='#wechat'">公众号 →</button>`,
      rows.map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span>${V7.statusBadge(r[2]==='crit'?'crit':(r[2]==='warn'?'warn':(r[1]==='待补采'?'muted':'ok')))} ${V7.esc(r[1])}</span></div>`).join('')
      + `<div class="muted" style="font-size:11px;margin-top:8px">${V7.esc(ov.channelsNote||'渠道占比来自后台近30天流量来源，未补采则标"待补采"')}</div>`);
  },
  upcomingCard(){
    const up=Data.upcoming();
    const body=up.length?up.map(u=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:9px 0"><span style="font-weight:700;color:var(--brand)">${V7.esc(u.date)}</span><div style="flex:1;font-weight:600;font-size:13px;margin:0 10px">${V7.esc(u.title)}</div>${V7.statusBadge(u.status)}</div>`).join('')
      : V7.empty("暂无未来选题","thisWeekPlan.upcoming 为空");
    return V7.card("未来选题","真实读取 thisWeekPlan.upcoming","",body);
  },
  recentPublishCard(){
    const ph=(Data.get("publishHistory")||[]).slice(0,5);
    const body=ph.length?ph.map(x=>`<div class="dr-row"><div style="flex:1;font-weight:500;font-size:12.5px">${V7.esc(x.title)}</div>${V7.statusBadge(x.outcome==="PUBLISHED"?"PUBLISHED":x.outcome)}</div>`).join('')
      : V7.empty("暂无发布记录");
    return V7.card("最近发布","真实回执为准","",body);
  },
  recentAnomalyCard(){
    const risks=(Data.get("risks")||[]).slice(0,5);
    const body=risks.length?risks.map(r=>`<div class="dr-row"><span>${V7.dot(r.level||'info')}${V7.esc(r.title||r.name||'缺失')}</span><span class="muted" style="font-size:11px">${V7.esc(r.desc||'')}</span></div>`).join('')
      : `<div class="dr-row"><span>✅</span><span style="color:var(--ok);font-size:13px">当前无经营风险</span></div>`;
    // P0-4：明确这是"经营风险"，与顶部"系统告警"分开，不再让 0 vs 2 看起来矛盾
    return V7.card("经营风险","风险诊断 top5（与系统告警分开统计）","",body);
  },
  syncCard(db,sys){
    return V7.card("数据同步状态","本地 / 云端 / 采集",
      `<span class="badge ${Data.sysUp()?'ok':'crit'}">本地 ${sys.localService||'—'}</span>`,
      `<div class="dr-row"><span class="k">数据版本</span><span class="v">${V7.esc(db.localVersion||"—")}</span></div>
       <div class="dr-row"><span class="k">云端版本</span><span class="v">${V7.esc(db.cloudVersion||db.cloudVersionNote||"—")}</span></div>
       <div class="dr-row"><span class="k">最近采集</span><span class="v">${V7.esc(V7.fmtTime7(sys.lastDataCapture))}</span></div>
       <div class="dr-row"><span class="k">今日采集次数</span><span class="v">${this._todayCollects()} 次（dataUpdateLog 今日）</span></div>
       <div class="dr-row"><span class="k">下次计划</span><span class="v">${V7.esc(db.nextPlannedUpdate||"—")}</span></div>
       <div class="dr-row"><span class="k">数据状态</span><span class="v">${V7.esc(db.overallStatus||sys.dataFreshness||"—")}</span></div>`);
  },
};
// cols 工具
document.addEventListener("DOMContentLoaded",()=>{
  const st=document.createElement("style");
  st.textContent=`.grid.cols-4{grid-template-columns:repeat(4,1fr)}.grid.cols-3{grid-template-columns:repeat(3,1fr)}.grid.cols-2{grid-template-columns:repeat(2,1fr)}`;
  document.head.appendChild(st);
});
