/* ============================================================
   模块 03 · 选题策划中心：月历 / 周历 / 列表 / 未来选题
   未来选题真实读取 thisWeekPlan.upcoming；日历按 business_date 落格
   不编造，无该日选题则格子留空
   ============================================================ */
const ModulePlanning = {
  view:"list", cursor:new Date(),
  render(work){
    work.innerHTML=head("选题策划中心","月历 / 周历 / 列表 · 未来选题真实读取",
      `<div class="seg"><button data-v="month" class="${this.view==='month'?'on':''}">月历</button><button data-v="week" class="${this.view==='week'?'on':''}">周历</button><button data-v="list" class="${this.view==='list'?'on':''}">列表</button></div>`);
    work.querySelector(".seg").querySelectorAll("button").forEach(b=>b.onclick=()=>{this.view=b.dataset.v;this.render(work);});
    work.innerHTML+=this.pipelinePanel();
    work.innerHTML+=this.weeklyTopicsPanel();
    if(this.view==="month") work.innerHTML+=this.month();
    else if(this.view==="week") work.innerHTML+=this.week();
    else work.innerHTML+=this.list();
  },
  // V6.2 选题流水线面板：只读展示门禁 / 排产队列 / 复盘权重，不提供任何审批或改队列入口
  pipelinePanel(){
    const p=Data.get("topicPipeline");
    if(!p) return `<div class="card" style="margin-bottom:14px"><div class="ch"><h3>选题流水线</h3><span class="sub">数据未接入</span></div>${V7.empty("未接入选题门禁数据","请确认数据服务已加载 topicPipeline 字段")}</div>`;
    const g=p.gate||{}, q=p.queue||{}, r=p.review||{};
    const n=v=>(v===null||v===undefined||v==="")?"—":String(v);
    const strip=s=>s?s.replace("T"," ").slice(0,16):"—";
    const next=Data.nextTask()||q.next;
    const rows=(q.rows||[]).filter(x=>x.status==="approved"&&!x.produced);
    const box=(label,big,sub)=>`<div style="border:1px solid var(--line);border-radius:9px;padding:12px;background:var(--card-2)"><div class="muted" style="font-size:11px">${label}</div><div style="font-weight:500;font-size:19px;margin-top:6px">${big}</div><div style="font-size:11px;margin-top:6px;color:var(--muted-foreground)">${sub}</div></div>`;
    return `<div class="card" style="margin-bottom:14px"><div class="ch"><h3>选题流水线</h3><span class="sub">门禁 · 排产队列 · 复盘权重（只读）</span></div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px">
        ${box("今日应发",next?`<span style="font-size:13px">${V7.esc(n(next.produce_date))} · ${V7.esc(n(next.weekday))}</span>`:"—",next?V7.esc(n(next.topic_title)):"队列无待产题")}
        ${box("队列剩余",n(q.remaining)+`<span style="font-size:12px;color:var(--muted-foreground)"> / ${n(q.total)}</span>`,`更新 ${strip(q.updated_at)}`)}
        ${box("门禁 PASS / 待实证",n(g.passed_count)+`<span style="font-size:12px;color:var(--muted-foreground)"> / ${n(g.pending_prove_count)}</span>`,`生成 ${strip(g.generated_at)}`)}
        ${box("复盘真实样本",n(r.real_sample_count),(r.real_sample_count||0)===0?"弱信号 · UNKNOWN 不参与":`截至 ${V7.esc(n(r.as_of))}`)}
      </div>
      <div style="font-size:12px;line-height:1.6;color:var(--muted-foreground);border-top:1px solid var(--line);padding-top:10px">
        <div><span style="color:var(--foreground)">门禁推荐：</span>${g.recommended?V7.esc(g.recommended):"—"}</div>
        ${(g.top10_signals||[]).length?`<div style="margin-top:6px">Top5 信号：${g.top10_signals.map(s=>`${V7.esc(n(s.title))}（${n(s.reads)} 读 / ${V7.esc(n(s.pct))}）`).join(" · ")}</div>`:""}
        ${g.caveat?`<div style="margin-top:6px">${V7.esc(g.caveat)}</div>`:""}
        <div style="margin-top:8px">${V7.esc(p.boundary||"")}</div>
      </div>
      ${rows.length?`<details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:var(--muted-foreground)">展开剩余队列 ${rows.length} 篇</summary><div style="margin-top:8px">${rows.map(x=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:7px 0"><span style="font-weight:500;color:var(--brand);min-width:82px">${V7.esc(n(x.produce_date))}</span><div style="flex:1;font-size:12.5px">${V7.esc(n(x.topic_title))}</div>${V7.badge("info","待产")}</div>`).join("")}</div></details>`:""}
    </div>`;
  },
  // V7 每周动态选题：周排期 + 周候选池（只读，来自 10_运营数据/weekly_topics/latest.json）
  weeklyTopicsPanel(){
    const w=Data.get("weeklyTopics");
    if(!w||!w.week) return `<div class="card" style="margin-bottom:14px"><div class="ch"><h3>每周动态选题</h3><span class="sub">数据未接入</span></div>${V7.empty("未接入每周选题快照","请运行 automation/weekly_topics_snapshot.py 生成 latest.json")}</div>`;
    const nk=v=>(v===null||v===undefined||v==="")?"—":String(v);
    const wk=w.week||{}, pl=w.pool||{};
    const items=wk.items||[], poolItems=pl.items||[], rounds=pl.rounds||[];
    const box=(label,big,sub)=>`<div style="border:1px solid var(--line);border-radius:9px;padding:12px;background:var(--card-2)"><div class="muted" style="font-size:11px">${label}</div><div style="font-weight:500;font-size:19px;margin-top:6px">${big}</div><div style="font-size:11px;margin-top:6px;color:var(--muted-foreground)">${sub}</div></div>`;
    const byRank=pl.by_rank||{};
    const newItems=poolItems.filter(x=>x.is_new);
    return `<div class="card" style="margin-bottom:14px"><div class="ch"><h3>每周动态选题</h3><span class="sub">周排期 ${nk(wk.start)} ~ ${nk(wk.end)} · 候选池 ${nk(pl.latest_round)}（${nk(pl.latest_round_date)}）</span></div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px">
        ${box("本周排期",nk(items.length)+`<span style="font-size:12px;color:var(--muted-foreground)"> 条</span>`,wk.is_current?`当周生效 · 第 ${nk(wk.days_since_start)} 天`:"历史周排期归档")}
        ${box("候选池总量",nk(pl.total)+`<span style="font-size:12px;color:var(--muted-foreground)"> 条</span>`,`A ${nk(byRank.A)} / B ${nk(byRank.B)} / C ${nk(byRank.C)}`)}
        ${box("最新轮次",nk(pl.latest_round),`共 ${nk(rounds.length)} 轮收集 · ${nk(pl.mtime).slice(0,10)}`)}
        ${box("本轮新增",nk(newItems.length)+`<span style="font-size:12px;color:var(--muted-foreground)"> 条</span>`,newItems.length?newItems.map(x=>x.id).join(" · "):"本轮无新增")}
      </div>
      <div style="font-size:12px;color:var(--muted-foreground);border-top:1px solid var(--line);padding-top:10px;margin-bottom:8px">周排期明细（${nk(wk.file)}）</div>
      ${items.length?items.map(it=>`<div style="border-bottom:1px solid var(--line);padding:8px 0">
        <div class="dr-row" style="gap:8px;align-items:center"><span style="font-weight:700;color:var(--brand);min-width:92px;font-size:12px">${V7.esc(nk(it.date))} ${V7.esc(nk(it.weekday))}</span>${it.column?V7.badge("ok",V7.esc(it.column)):""}${V7.badge(it.priority==="P0"?"warn":"info",V7.esc(nk(it.priority)))}<div style="flex:1;font-weight:600;font-size:12.5px">${V7.esc(nk(it.news))}</div>${it.in_progress?V7.badge("ok","已排产"):""}</div>
        <div style="font-size:11.5px;color:var(--muted-foreground);margin-top:4px;line-height:1.55">痛点：${V7.esc(nk(it.pain))}</div>
        <div style="font-size:11.5px;color:var(--muted-foreground);margin-top:2px">贴图：${V7.esc(nk(it.newspic))} ｜ SEO：${V7.esc(nk(it.seo))}</div>
      </div>`).join(""):V7.empty("本周排期为空")}
      ${rounds.length?`<details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:var(--muted-foreground)">候选池轮次记录 ${rounds.length} 轮</summary><div style="margin-top:8px">${rounds.map(r=>`<div style="border-bottom:1px solid var(--line);padding:7px 0;font-size:12px"><b style="color:var(--brand)">${V7.esc(nk(r.round))}</b> <span class="muted">${V7.esc(nk(r.date))}</span><div style="margin-top:3px;color:var(--muted-foreground);line-height:1.55">${V7.esc(nk(r.action))}</div></div>`).join("")}</div></details>`:""}
      ${poolItems.length?`<details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:var(--muted-foreground)">展开候选池全部 ${poolItems.length} 条</summary><div style="margin-top:8px">${poolItems.map(x=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:7px 0;align-items:center"><span style="font-weight:600;color:var(--brand);min-width:64px;font-size:12px">${V7.esc(nk(x.id))}</span>${V7.badge(x.rank==="A"?"ok":(x.rank==="B"?"info":"warn"),V7.esc(nk(x.rank)))}<div style="flex:1;font-size:12.5px">${V7.esc(nk(x.title))}</div>${x.is_new?V7.badge("ok","新"):""}<span class="muted" style="font-size:11px;min-width:20px;text-align:right">${V7.esc(nk(x.score))}</span></div>`).join("")}</div></details>`:""}
      <div style="margin-top:10px;font-size:11.5px;color:var(--muted-foreground);border-top:1px solid var(--line);padding-top:8px">快照生成 ${V7.esc(nk(w.generated_at).replace("T"," ").slice(0,16))} · 只读留档，作为后续选题复盘依据</div>
    </div>`;
  },
  // 汇总所有选题（manifest 日期 + upcoming + publishHistory）
  _allTopics(){
    const map={};
    (Data.get("publishHistory")||[]).forEach(x=>{ if(!map[x.date])map[x.date]={date:x.date,titles:[],statuses:[]}; map[x.date].titles.push(x.title); map[x.date].statuses.push(x.outcome==="PUBLISHED"?"已上线":"待部署"); });
    const up=Data.upcoming().map(u=>u);
    up.forEach(u=>{ if(!map[u.date])map[u.date]={date:u.date,titles:[],statuses:[]}; map[u.date].titles.push(u.title); map[u.date].statuses.push("未来·"+u.status); });
    return map;
  },
  month(){
    const c=this.cursor, y=c.getFullYear(), m=c.getMonth();
    const first=new Date(y,m,1), start=first.getDay(); const dim=new Date(y,m+1,0).getDate();
    const data=this._allTopics();
    const today=new Date().toISOString().slice(0,10);
    const cells=[];
    for(let i=0;i<start;i++)cells.push('<div></div>');
    for(let d=1;d<=dim;d++){ const ds=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const dd=data[ds]; const isToday=ds===today;
      cells.push(`<div class="cal-cell ${isToday?'today':''}" data-d="${ds}"><div class="cal-num ${isToday?'on':''}">${d}</div>
        ${dd?`<div class="cal-ev">${dd.titles.length}条</div>`:''}</div>`);
    }
    const monthName=(y)+"年"+(m+1)+"月";
    return `<div class="card" style="margin-bottom:14px;display:flex;align-items:center;gap:12px">
      <button class="btn sm" onclick="ModulePlanning.cursor=new Date(${y},${m-1},1);ModulePlanning.render(document.getElementById('work'))">←</button>
      <b style="font-size:15px;min-width:120px;text-align:center">${monthName}</b>
      <button class="btn sm" onclick="ModulePlanning.cursor=new Date(${y},${m+1},1);ModulePlanning.render(document.getElementById('work'))">→</button>
      <span class="muted" style="font-size:12px;margin-left:auto">今日 ${today}</span></div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">
        ${['日','一','二','三','四','五','六'].map(d=>`<div style="text-align:center;font-size:11px;color:var(--text-3);padding:4px">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
      <style>.cal-cell{min-height:66px;border:1px solid var(--line);border-radius:9px;padding:6px;font-size:12px;background:var(--card-2);cursor:pointer;transition:all .15s}.cal-cell.today{border-color:var(--brand);background:var(--grad-soft)}.cal-cell:hover{border-color:var(--line-strong)}.cal-num{font-weight:700;font-size:13px}.cal-num.on{color:var(--brand)}.cal-ev{font-size:10.5px;color:var(--accent-2);margin-top:4px;font-weight:600}</style>
      ${this.upcomingPanel()}`;
  },
  week(){
    const c=this.cursor; const start=new Date(c); start.setDate(c.getDate()-c.getDay());
    const data=this._allTopics(); const days=[];
    for(let i=0;i<7;i++){ const ds=new Date(start); ds.setDate(start.getDate()+i); const dsI=ds.toISOString().slice(0,10); const dd=data[dsI];
      days.push(`<div style="grid-column:auto"><div class="card" style="margin:0;min-height:150px"><div class="ch"><h3>${["周日","周一","周二","周三","周四","周五","周六"][i]}</h3><span class="muted" style="font-size:12px">${dsI.slice(5)}</span></div>
        ${dd?dd.titles.map((t,i2)=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:7px 0"><div style="flex:1;font-size:12.5px;font-weight:600">${V7.esc(t)}</div>${V7.badge(i2===0&&dd.statuses[0].includes("上线")?"ok":"warn",dd.statuses[i2]||dd.statuses[0]||"")}</div>`).join(''):`<div class="empty" style="padding:20px"><div class="em-t" style="font-size:13px">无选题</div></div>`}</div></div>`);
    }
    return `<div class="card" style="margin-bottom:14px;display:flex;align-items:center;gap:12px">
      <button class="btn sm" onclick="ModulePlanning.cursor=new Date(ModulePlanning.cursor.getTime()-7*864e5);ModulePlanning.render(document.getElementById('work'))">← 上周</button><b style="font-size:14px">本周</b>
      <button class="btn sm" onclick="ModulePlanning.cursor=new Date(ModulePlanning.cursor.getTime()+7*864e5);ModulePlanning.render(document.getElementById('work'))">下周 →</button></div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px">${days.join('')}</div>
      ${this.upcomingPanel()}`;
  },
  list(){
    const data=this._allTopics();
    const rows=Object.values(data).sort((a,b)=>a.date<b.date?1:-1);
    const cols=[{key:"date",label:"计划日期"},{key:"titles",label:"选题",render:r=>`<div style="max-width:360px">${r.titles.map(t=>`<div style="font-weight:600;font-size:12.5px;margin:2px 0">${V7.esc(t)}</div>`).join('')}</div>`},
      {key:"statuses",label:"状态",render:r=>r.statuses.map(s=>V7.badge(s.includes("上线")?"ok":"warn",V7.esc(s))).join(' ')},{key:"date",label:"",render:r=>``}];
    return this.upcomingPanel()+`<div class="card">${V7.table(cols.slice(0,3),rows,{})}</div>`;
  },
  upcomingPanel(){
    const up=Data.upcoming();
    return `<div class="card" style="margin-top:14px"><div class="ch"><h3>未来选题</h3><span class="sub">真实读取 thisWeekPlan.upcoming</span></div>
      ${up.length?up.map(u=>`<div class="dr-row" style="border-bottom:1px solid var(--line);padding:9px 0"><span style="font-weight:700;color:var(--brand);min-width:70px">${V7.esc(u.date)}</span><div style="flex:1;font-weight:600;font-size:13px">${V7.esc(u.title)}</div>${V7.statusBadge(u.status)}</div>`).join(''):V7.empty("暂无未来选题")}</div>`;
  },
};
