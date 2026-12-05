/* ============================================================
   模块 01 · 经营驾驶舱（系统首页）
   全部数据来自现有真实接口，不编造；缺失显示"—"
   顶部：今日日期/数据更新时间/系统状态/异常入口
   第一行经营指标 · 第二行趋势 · 第三行待办/进度/状态 · 第四行未来选题/最近发布/异常/同步
   ============================================================ */
const ModuleDashboard = {
  render(work){
    const ov=Data.get("overview")||{}, db=ov.dataBrief||{}, sys=Data.get("systemStatus")||{};
    const stale=Data.dataStale();
    work.innerHTML =
      head("经营驾驶舱", `真实数据 · 数据状态 ${db.overallStatus||'—'}`,
        `<button class="btn sm" onclick="location.hash='#designer'">🎨 模板</button>`)
      // ── 顶部状态条 ──
      + `<div class="grid cols-4" style="margin-bottom:14px">
          ${this.kpi("📅",`今日 ${new Date().toISOString().slice(0,10)}`,"数据截至 "+(stale.label||db.latestDataDate||"—"),"","")}
          ${this.kpi("⏱","数据更新", V7.timeAgo(ov.latestCheck), (ov.dataFreshness||"") ,"")}
          ${this.kpi("⬡","系统状态", Data.sysUp()?"运行中":"异常", "AI 内容运营中心 V7.0 · 数据后端 "+(sys.version||"—"),"")}
          ${this.kpi("🔔","异常通知", ov.alertCount??0, ov.alertCount?"需处理":"无异常","")}
        </div>`
      + (stale.stale ? V7.stale(`数据已 ${Math.round(stale.hours||0)} 小时未更新（>48h 视为过期），建议触发采集`) : "")
      // ── 第一行经营指标 ──
      + `<div class="grid cols-4" style="margin-bottom:14px">
          ${this.kpi("👤","公众号粉丝", V7.num(ov.followers)!=null?ov.followers:"—", `目标 ${ov.followerTarget||'—'}（${ov.followerPct||0}%`,"")}
          ${this.kpi("👁","近30天阅读", V7.num(ov.totalReaders30d)!=null?V7.fmtN(ov.totalReaders30d):"—","读者（滑动窗口）","")}
          ${this.kpi("🌐","网站已发布", Data.publishedArticles().length, "篇（真实回执）","")}
          ${this.kpi("▤","内容总数", ov.totalArticles??0, "全部选题","")}
          ${this.kpi("✎","本期新增", (Data.get("dataUpdateLog")||[]).filter(x=>x.type==="new").length, "篇","")}
          ${this.kpi("✓","内容交付", ov.publishedCount??0, `通关率 ${ov.passRate||0}%`,"")}
          ${this.kpi("⏳","待发布草稿", ov.pendingDrafts??0, "已上传核验","")}
          ${this.kpi("📈","昨日阅读", ov.yesterdayReads??0, (ov.yesterdayChange&&ov.yesterdayChange!=="N/A")?("环比 "+ov.yesterdayChange):"—","")}
        </div>`
      // ── 第二行趋势 ──
      + `<div class="grid cols-3" style="margin-bottom:14px">
          ${this.trendCard("粉丝增长趋势", Data.get("trend")||[], "total")}
          ${this.trendCard("阅读趋势（本周）", (Data.get("workLog")||[]).filter(x=>x.reads!=null).slice(0,7).map((x,i)=>({label:x.date||("W"+i), value:x.reads})), "value")}
          ${this.trendCard("内容发布趋势", (Data.get("publishHistory")||[]).slice(0,8).map(x=>({label:x.date, value:x.outcome==="PUBLISHED"?1:0})), "value", true)}
        </div>`
      // ── 第三行：今日待办 / 生产进度 / 渠道状态 ──
      + `<div class="grid cols-3" style="margin-bottom:14px">
          ${this.todoCard()}
          ${this.progressCard()}
          ${this.channelCard(ov)}
        </div>`
      // ── 第四行：未来选题 / 最近发布 / 最近异常 / 数据同步 ──
      + `<div class="grid cols-4">
          ${this.upcomingCard()}
          ${this.recentPublishCard()}
          ${this.recentAnomalyCard()}
          ${this.syncCard(db,sys)}
        </div>`;
  },

  kpi(icon,label,val,sub){ return V7.kpi({icon,label,value:val==null?"—":val, sub:sub||""}); },
  trendCard(title,data,key,isBar){
    const vals=(data||[]).map(d=>V7.num(d[key]??d.value));
    const has=vals.some(v=>v!=null);
    const body=has ? (isBar?V7.barChart(data):V7.lineChart(data)) : V7.empty("数据不足","暂无历史趋势，不伪造曲线");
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
      <div style="font-size:12px;color:var(--text-3);margin-top:8px">共 ${total} 项在管；已交付 ${n.d}（${Math.round(n.d/total*100)}%）</div>`);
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
    const body=risks.length?risks.map(r=>`<div class="dr-row"><span>${V7.dot(r.level||'info')}${V7.esc(r.title||r.name||'')}</span><span class="muted" style="font-size:11px">${V7.esc(r.desc||'')}</span></div>`).join('')
      : `<div class="dr-row"><span>✅</span><span style="color:var(--ok);font-size:13px">当前无异常</span></div>`;
    return V7.card("最近异常","风险诊断 top5","",body);
  },
  syncCard(db,sys){
    return V7.card("数据同步状态","本地 / 云端 / 采集",
      `<span class="badge ${Data.sysUp()?'ok':'crit'}">本地 ${sys.localService||'—'}</span>`,
      `<div class="dr-row"><span class="k">数据版本</span><span class="v">${V7.esc(db.localVersion||"—")}</span></div>
       <div class="dr-row"><span class="k">云端版本</span><span class="v">${V7.esc(db.cloudVersion||db.cloudVersionNote||"—")}</span></div>
       <div class="dr-row"><span class="k">最近采集</span><span class="v">${V7.esc(sys.lastDataCapture||"—")}</span></div>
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
