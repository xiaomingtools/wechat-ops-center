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
    if(this.view==="month") work.innerHTML+=this.month();
    else if(this.view==="week") work.innerHTML+=this.week();
    else work.innerHTML+=this.list();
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
