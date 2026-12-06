/* ============================================================
   模块 07 · 数据分析中心：趋势/排名/渠道/周度月度
   图表全部真实数据；无历史数据 → 明确"数据不足"，不伪造趋势
   ============================================================ */
const ModuleAnalytics = {
  range:"7",
  render(work){
    const t=Data.get("trend")||[], wr=Data.get("workLog")||[], al=Data.get("articleLifecycle")||[];
    work.innerHTML=head("数据分析中心","真实数据 · 无历史则标数据不足，不伪造曲线",
      `<div class="seg"><button data-r="7" class="${this.range==='7'?'on':''}">近7期</button><button data-r="14" class="${this.range==='14'?'on':''}">近14期</button><button data-r="30" class="${this.range==='30'?'on':''}">近30期</button></div>`);
    work.querySelector(".seg").querySelectorAll("button").forEach(b=>b.onclick=()=>{this.range=b.dataset.r;this.render(work);});
    const n=+this.range;
    // 粉丝趋势
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${V7.card("粉丝增长趋势","真实 trend 数据","", t.some(x=>V7.num(x.total)!=null)
        ? V7.lineChart(t.slice(0,n).reverse().map(x=>({label:x.date||"",value:x.total})))
        : V7.empty("数据不足","暂无粉丝历史序列，不伪造"))}
      ${V7.card("阅读量趋势","周度阅读（workLog）","", this._readsChart(wr,n))}
    </div>`;
    // 文章表现排名（P1-10：标签改用标题+数值，不再只有日期）
    const rank=al.filter(a=>V7.num(a.reads30d)!=null).sort((a,b)=>(b.reads30d||0)-(a.reads30d||0)).slice(0,10);
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>文章表现排名（Top ${Math.min(rank.length,10)} · 30天阅读）</h3><span class="sub">articleLifecycle 真实值 · 横条为标题，右侧标数值</span></div>
      ${rank.length?`<div style="display:flex;flex-direction:column;gap:7px">${rank.map(a=>`<div style="display:flex;align-items:center;gap:10px;font-size:12px">
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${V7.esc(a.title||'')}">${V7.esc((a.title||'缺失').slice(0,28))}</span>
        <span style="width:52px;text-align:right;font-weight:700;color:var(--brand);font-variant-numeric:tabular-nums">${a.reads30d}</span>
        <span style="width:70px;text-align:right;color:var(--text-3);font-size:10px">${V7.esc(V7.miss(a.publishDate))}</span></div>`).join('')}</div>`
        :V7.empty("数据不足","暂无带阅读数据的文章记录")}</div>`;
    // 发布趋势 + 渠道
    const ph=Data.get("publishHistory")||[];
    const pubByDate={}; ph.forEach(x=>{pubByDate[x.date]=(pubByDate[x.date]||0)+1;});
    const pubTrend=Object.entries(pubByDate).sort((a,b)=>a[0]<b[0]?1:-1).slice(0,n).reverse().map(([d,c])=>({label:d,value:c}));
    const ov=Data.get("overview")||{};
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${V7.card("内容发布趋势","按日统计真实回执","", pubTrend.length?V7.barChart(pubTrend):V7.empty("数据不足"))}
      ${V7.card("渠道表现","公众号 vs 网站（真实占比）","", this.channelCard(ov))}
    </div>`;
    // 周度/月度经营数据
    work.innerHTML+=`<div class="grid cols-2">${V7.card("周度经营","真实周数据","",this.weekCard())} ${V7.card("月度经营","真实月汇总（按 publishDate）","",this.monthCard())}</div>`;
  },
  _readsChart(wr,n){
    // 阅读历史真实来源是 dailyBriefs.overview.yesterdayReads；dailyBrief(date=D) 的值属于 D-1 天，横轴按数据所属日期标注
    const src=Data.get("dailyBriefs")||[];
    const d=src.filter(x=>V7.num(x.overview?.yesterdayReads)!=null).slice(0,n).reverse();
    if(!d.length)return V7.empty("数据不足","暂无阅读历史，不伪造趋势");
    return V7.lineChart(d.map(x=>{
      const dt=new Date((x.date||"")+"T00:00:00Z"); const prev=new Date(dt.getTime()-86400000);
      return {label:isNaN(dt.getTime())?"缺失":prev.toISOString().slice(0,10), value:x.overview.yesterdayReads};}));
  },
  channelCard(ov){
    // P1-10：只用真实非零占比画环图；无真实值不画环图、中心不显示"—"
    const search=V7.num(ov.searchPct), rec=V7.num(ov.recommendPct);
    const parts=[];
    if(search!=null&&search>0) parts.push({label:'搜索',value:search,color:'var(--brand)'});
    if(rec!=null&&rec>0) parts.push({label:'推荐',value:rec,color:'var(--accent)'});
    const rows=[["公众号·搜索占比",search!=null?search+"%":'待补采'],
      ["公众号·推荐占比",rec!=null?rec+"%":'待补采'],
      ["网站·已发布",Data.publishedArticles().length+" 篇"]];
    const chart=parts.length?V7.donut(parts,{center:parts.length+' 项真实占比',centerLabel:'已补采'}):'';
    return (chart||V7.empty("数据不足","渠道占比未补采，不伪造环图"))
      + `<div style="margin-top:10px">${rows.map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span class="v">${V7.esc(r[1])}</span></div>`).join('')}
      <div class="muted" style="font-size:10px;margin-top:6px">${V7.esc(ov.channelsNote||"渠道为近30天窗口真实数据；未补采显示待补采")}</div></div>`;
  },
  weekCard(){
    const ov=Data.get("overview")||{};
    return `<div class="dr-row"><span class="k">本周阅读</span><span class="v num">${V7.num(ov.wrThisWeek)!=null?ov.wrThisWeek:"—"}</span></div>
      <div class="dr-row"><span class="k">上周阅读</span><span class="v num">${V7.num(ov.wrPrevWeek)!=null?ov.wrPrevWeek:"—"}</span></div>
      <div class="dr-row"><span class="k">周环比</span><span class="v num">${ov.wrWoW!=null?((ov.wrWoW>0?"+":"")+ov.wrWoW+"%"):"—"}</span></div>
      ${V7.num(ov.wrThisWeek)==null&&V7.num(ov.wrPrevWeek)==null?V7.empty("数据不足","暂无周度真实阅读"):""}`;
  },
  monthCard(){
    const al=Data.get("articleLifecycle")||[]; const m={};
    al.forEach(a=>{ const mm=(a.publishDate||"").slice(0,7); if(!m[mm])m[mm]={n:0,reads:0}; m[mm].n++; m[mm].reads+=(V7.num(a.reads30d)||0); });
    const rows=Object.entries(m).sort((a,b)=>a[0]<b[0]?1:-1).slice(0,6);
    if(!rows.length)return V7.empty("数据不足","暂无月度真实汇总");
    const cols=[{key:"m",label:"月份"},{key:"n",label:"发布数"},{key:"reads",label:"累计阅读"}];
    return V7.table(cols, rows.map(([mm,o])=>({m:mm,n:o.n,reads:o.reads})));
  },
};
