/* ============================================================
   模块 04 · 内容资产库：文章档案 / 素材图片 / 封面 / 搜索筛选 / 详情
   图片预览保持比例不变形；关联公众号&网站状态；只读
   ============================================================ */
const ModuleAssets = {
  q:"", cat:"all", from:"", to:"", page:1, pageSize:12,
  cats(){ const s=new Set(); (Data.get("articles")||[]).forEach(a=>a.category&&s.add(a.category)); return [...s]; },
  render(work){
    work.innerHTML=head("内容资产库","文章档案 · 图片素材 · 封面管理 · 版本记录",
      `<button class="btn sm" onclick="ModuleAssets.reset();ModuleAssets.render(document.getElementById('work'))">重置筛选</button>`);
    // 口径说明（评审 Q3）：资产库 draftStatus=UPLOADED_VERIFIED 是历史上传核验记录（38篇），
    // 与「公众号运营」7篇待发表草稿是两个不同列表：多数已上传核验文章已在网站发布，不在待发表队列。
    work.innerHTML+=`<div class="datastale" style="margin-bottom:12px">口径：本库「公众号 UPLOADED_VERIFIED」表示文章档案里留有历史上传核验记录。「公众号运营」页的 ${(Data.get("drafts")||[]).length} 篇为后端草稿队列，经后台只读核对（2026-12-05）其公众号均<strong>已发表</strong>，显示为「状态待同步」（后端发表状态未回写，回写方案待确认），非当前待办。两列表来源不同，数量不一致不代表数据矛盾。</div>`;
    const cats=this.cats();
    work.innerHTML+=`<div class="toolbar">
      <div class="fld" style="min-width:240px"><span>🔍</span><input id="asQ" placeholder="搜索标题 / 关键词…" value="${V7.esc(this.q)}"></div>
      <div class="fld"><select id="asCat">${['<option value="all">全部分类</option>'].concat(cats.map(c=>`<option value="${V7.esc(c)}" ${this.cat===c?'selected':''}>${V7.esc(c)}</option>`)).join('')}</select></div>
      <div class="fld"><span style="font-size:11px">从</span><input type="date" id="asFrom" value="${this.from}"></div>
      <div class="fld"><span style="font-size:11px">到</span><input type="date" id="asTo" value="${this.to}"></div>
      <span class="muted" style="font-size:12px;margin-left:auto" id="asCount"></span></div>`;
    work.innerHTML+=`<div id="asBody"></div><div class="pager" id="asPager" style="justify-content:space-between"></div>`;
    const bind=()=>{ const q=document.getElementById("asQ").value.trim();
      this.q=q; this.cat=document.getElementById("asCat").value; this.from=document.getElementById("asFrom").value; this.to=document.getElementById("asTo").value; this._apply(); };
    document.getElementById("asQ").oninput=bind; document.getElementById("asCat").onchange=bind;
    document.getElementById("asFrom").onchange=bind; document.getElementById("asTo").onchange=bind;
    this._apply();
  },
  _apply(){
    this.page=1; const list=this._filtered();
    document.getElementById("asCount").textContent=`共 ${list.length} 篇`;
    this._paint(list);
  },
  _paint(list){
    document.getElementById("asBody").innerHTML=this._table(list);
    document.getElementById("asPager").innerHTML=V7.pager(list.length,this.pageSize,this.page);
    document.getElementById("asPager").querySelectorAll("button[data-p]").forEach(b=>b.onclick=()=>{this.page=+b.dataset.p;const l=this._filtered();this._paint(l);});
    document.getElementById("asBody").querySelectorAll("[data-asset]").forEach(el=>el.onclick=()=>this.open(el.dataset.asset));
    document.getElementById("asBody").querySelectorAll("[data-preview]").forEach(el=>el.onclick=()=>this.preview(el.dataset.preview));
  },
  reset(){this.q="";this.cat="all";this.from="";this.to="";this.page=1;},
  _filtered(){
    let rows=(Data.get("articles")||[]).slice();
    if(this.q){const s=this.q.toLowerCase();rows=rows.filter(a=>(a.title+"").toLowerCase().includes(s)||(a.category+"").toLowerCase().includes(s));}
    if(this.cat!=="all")rows=rows.filter(a=>a.category===this.cat);
    if(this.from)rows=rows.filter(a=>a.date>=this.from);
    if(this.to)rows=rows.filter(a=>a.date<=this.to);
    rows.sort((a,b)=>a.date<b.date?1:-1); return rows;
  },
  _table(rows){
    const page=this.page; const slice=(page-1)*this.pageSize;
    const cols=[
      {key:"thumb",label:"",render:a=>a.images?`<div class="imgbox" style="width:56px;height:40px" data-preview="${V7.esc(a.websiteUrl||'')}">▦</div>`:'',align:"left"},
      {key:"title",label:"标题",render:a=>`<div style="font-weight:600;max-width:280px;cursor:pointer" data-asset="${V7.esc(a.id||a.date)}">${V7.esc(a.title)}</div><div class="muted" style="font-size:11px;margin-top:2px">${V7.esc(a.category||'—')}</div>`},
      {key:"date",label:"日期"},
      {key:"webStatus",label:"网站",render:a=>V7.statusBadge(a.webStatus==="PUBLISHED"?"PUBLISHED":(a.webStatus||'缺失'))},
      {key:"draftStatus",label:"公众号(历史核验)",render:a=>V7.statusBadge(a.draftStatus||'缺失')},
      {key:"images",label:"图",render:a=>V7.num(a.images)!=null?a.images:'缺失'},
      {key:"reads",label:"30d阅读",render:a=>{const lc=Data.get("articleLifecycle")?.find(x=>x.publishDate===a.date);return lc&&V7.num(lc.reads30d)!=null?V7.num(lc.reads30d):'缺失';}}
    ];
    return V7.table(cols, rows.slice(slice, slice+this.pageSize), {pageSize:this.pageSize, page:this.page});
  },
  open(id){
    const a=Data.get("articles")?.find(x=>(x.id||x.date)===id); if(!a)return;
    const lc=Data.get("articleLifecycle")?.find(x=>x.publishDate===a.date);
    const dr=Data.get("drafts")?.find(d=>d.date===a.date);
    const rows=[["日期",a.date],["分类",a.category||"—"],["网站状态",V7.statusBadge(a.webStatus==="PUBLISHED"?"PUBLISHED":"pending")],
      ["公众号状态",V7.statusBadge(a.draftStatus||"pending")],["图片数",dr?`${dr.actualImages}/${dr.expectedImages}`:(V7.num(a.images)!=null?a.images:"—")],
      ["30天阅读",lc&&V7.num(lc.reads30d)!=null?lc.reads30d:"—"],["分享",lc&&V7.num(lc.shares)!=null?lc.shares:"—"]];
    const body=`${rows.map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span class="v">${r[1]}</span></div>`).join('')}
      ${lc?`<div style="margin-top:12px"><b style="font-size:13px">生命周期阶段</b>${(lc.stages||[]).map(s=>`<div class="dr-row"><span class="k">${V7.esc(s.label)}</span><span class="v ${s.value==='待观察'?'muted':''}" style="font-size:12px">${V7.esc(s.value)}${s.note?` <span class="muted" style="font-size:10px">(${V7.esc(s.note.slice(0,20))})</span>`:''}</span></div>`).join('')}</div>`:''}`;
    V7.drawer("资产详情 · "+a.date, body);
  },
  preview(url){
    V7.modal("素材预览（保持原始比例）",
      `<div class="imgbox" style="max-height:60vh"><img src="${V7.esc(url)}" alt="preview" onerror="this.parentNode.innerHTML='<div class=empty><div class=em-t>素材无法加载</div></div>'" style="max-height:60vh"></div>
       <div class="muted" style="font-size:11px;margin-top:8px">${V7.esc(url)}</div>`,
      `<button class="btn" onclick="document.getElementById('modalMask').classList.remove('on')">关闭</button>`);
    document.getElementById("modalMask").classList.add("on");
  },
};
