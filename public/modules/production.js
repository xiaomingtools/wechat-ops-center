/* ============================================================
   模块 02 · 内容生产中心：策划→制作→审核→已交付 四阶段工作流
   看板视图 + 列表视图 + 详情抽屉；只读（来源/素材/公众号&网站状态）
   草稿验证通过 ≠ 已发表（严格区分）
   ============================================================ */
const ModuleProduction = {
  view:"board",
  render(work){
    this.view=this.view||"board";
    const kb=Data.get("kanban")||{};
    const stages=[["planning","策划"],["writing","制作"],["review","审核"],["published","已交付"]];
    // 构建统一任务（用 kanban 四态 + 关联 drafts/topics/articles）
    work.innerHTML=head("内容生产中心","策划 → 制作 → 审核 → 已交付 · 四阶段工作流（只读）",
      `<div class="seg"><button data-v="board" class="${this.view==='board'?'on':''}">看板</button><button data-v="list" class="${this.view==='list'?'on':''}">列表</button></div>`);
    work.querySelector(".seg").querySelectorAll("button").forEach(b=>b.onclick=()=>{this.view=b.dataset.v;this.render(work);});
    if(this.view==="board") work.innerHTML+=this.board(stages,kb);
    else work.innerHTML+=this.list();
    // 交互绑定：看板卡片 → 详情抽屉
    work.querySelectorAll("[data-d]").forEach(el=>el.onclick=()=>this.detail(el.dataset.d));
  },
  board(stages,kb){
    const all=[]; stages.forEach(([k])=>(kb[k]||[]).forEach(e=>all.push({...e,_stage:k})));
    return `<div class="grid cols-4" style="align-items:start">
      ${stages.map(([k,label])=>{ const items=(kb[k]||[]);
        return `<div class="card" style="min-height:120px">
          <div class="ch"><h3>${label}</h3><span class="badge ${k==='published'?'ok':'muted'}">${items.length}</span></div>
          ${items.length?items.map(e=>this.cardItem(e,k)).join(''):V7.empty("暂无","")}</div>`;}).join('')}</div>
      <div style="margin-top:14px" class="muted" style="font-size:12px">⚠「已交付」仅含真实网站 PUBLISHED 回执；草稿核验通过显示在「策划」，不冒充已发表。点击卡片查看详情。</div>`;
  },
  cardItem(e,stage){
    const wr=Data.get("articles")?.find(a=>a.date===e.business_date);
    const st=stage==="published"?"已上线":(e.topic_id?"进行中":"待启动");
    return `<div class="card" style="padding:12px;cursor:pointer" data-d="${V7.esc(e.business_date)}">
      <div style="font-size:12.5px;font-weight:600;line-height:1.4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${V7.esc(e.title)}</div>
      <div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap">
        <span class="tag">${V7.esc((e.business_date||'').slice(5))}</span>
        ${wr&&wr.webStatus==="PUBLISHED"?V7.badge("ok","网站已上线"):V7.badge("warn","待部署")}
      </div></div>`;
  },
  list(){
    const kb=Data.get("kanban")||{}; const stages=["planning","writing","review","published"];
    const rows=[];
    stages.forEach(k=>(kb[k]||[]).forEach(e=>rows.push({
      date:e.business_date, title:e.title, cat:e.category_code||"—", stage:k,
      wechat: Data.get("drafts")?.find(d=>d.date===e.business_date)?"草稿已验证":"—",
      website: Data.publishedArticles().some(a=>a.date===e.business_date)?"已上线":"待部署",
      img: Data.get("drafts")?.find(d=>d.date===e.business_date)?.actualImages || 0
    })));
    rows.sort((a,b)=>a.date<b.date?1:-1);
    const cols=[{key:"date",label:"日期"},{key:"title",label:"选题"},{key:"cat",label:"分类"},
      {key:"stage",label:"阶段",render:r=>V7.statusBadge({planning:"进行中",writing:"进行中",review:"进行中",published:"PUBLISHED"}[r.stage])},
      {key:"wechat",label:"公众号",render:r=>V7.statusBadge(r.wechat==="草稿已验证"?"draft_verified":"pending")},
      {key:"website",label:"网站",render:r=>V7.statusBadge(r.website==="已上线"?"PUBLISHED":"待部署")},
      {key:"img",label:"图"}];
    workList=this;
    return `<div class="card">${V7.table(cols,rows,{})}
      <div class="muted" style="font-size:12px;margin-top:8px">点击行查看生产记录与素材关联。</div></div>`;
  },
  // 详情抽屉
  detail(date){
    const e=(Data.get("kanban")||{}).planning?.find(x=>x.business_date===date)||(Data.get("kanban")||{}).published?.find(x=>x.business_date===date);
    const wr=Data.get("articles")?.find(a=>a.date===date);
    const dr=Data.get("drafts")?.find(d=>d.date===date);
    const lc=Data.get("articleLifecycle")?.find(a=>a.publishDate===date);
    const rows=[];
    rows.push(["文章ID", `<code style="font-size:11px">${V7.esc(wr?.articleId||"—")}</code>`]);
    rows.push(["选题",V7.esc(e?.title||"—")]);
    rows.push(["分类",e?.category_code||"—"]);
    rows.push(["网站状态", wr&&wr.webStatus==="PUBLISHED"?V7.badge("ok","已上线"):V7.badge("warn","待授权部署")]);
    // 阶段1：公众号状态改真实采集口径（旧硬编码"草稿已验证，等待 OWNER 发表"会把已发表文章标错）
    rows.push(["公众号状态", V7.statusBadge(wr?.wxStatus||'UNVERIFIED')]);
    rows.push(["素材图片", dr?`${dr.actualImages}/${dr.expectedImages}`:"—"]);
    if(lc){ rows.push(["30天阅读", V7.num(lc.reads30d)!=null?V7.num(lc.reads30d):"—"]); rows.push(["生命周期标签",(lc.tags||[]).join("、")||"—"]); }
    const body=`${rows.map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span class="v">${r[1]}</span></div>`).join('')}
      <div class="dr-row" style="border:none;margin-top:10px"><span class="k">生产记录</span><span class="v muted" style="font-size:11px;max-width:80%">${V7.esc(e?.summary||"无摘要")}</span></div>`;
    V7.drawer("内容详情 · "+date, body);
  },
};
