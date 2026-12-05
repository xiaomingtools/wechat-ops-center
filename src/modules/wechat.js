/* ============================================================
   模块 05 · 公众号运营中心（独立工作台）
   严格区分：草稿已创建/已上传/回读通过/待OWNER发表/已正式发表
   所有发表行为由 OWNER 人工决定（只读，无自动发表入口）
   ============================================================ */
const ModuleWechat = {
  render(work){
    const ov=Data.get("overview")||{}, as=Data.get("authSupervision")||{};
    const news=Data.get("drafts")||[], ph=Data.get("publishHistory")||[];
    work.innerHTML=head("公众号运营中心","草稿 · 回读验证 · 发表记录 · 粉丝阅读 · 授权状态",
      `<button class="btn sm" id="wxRefresh">⟳ 刷新数据</button>`);
    work.querySelector("#wxRefresh").onclick=()=>Data.fresh(true).then(()=>{this.render(document.getElementById("work"));V7.toast("数据已刷新","ok");});
    // 1 概况
    work.innerHTML+=`<div class="grid cols-4" style="margin-bottom:14px">
      ${V7.kpi({icon:"👤",label:"粉丝",value:ov.followers,sub:`目标 ${ov.followerTarget}（${ov.followerPct}%）`})}
      ${V7.kpi({icon:"👁",label:"近30天阅读",value:V7.fmtN(ov.totalReaders30d),sub:"滑动窗口"})}
      ${V7.kpi({icon:"✓",label:"草稿已验证",value:news.length,sub:"等待 OWNER 发表"})}
      ${V7.kpi({icon:"⏱",label:"登录态",value:(as.wechatBackendAuth||ov.wxLoginState||"—"),deltaText:as.lastAuthCheckAt?V7.timeAgo(as.lastAuthCheckAt):"","deltaText2":""})}
    </div>`;
    // 2/3 news + newspic 草稿
    const newsDrafts=news.filter(d=>!d.title||d.title), allD=news;
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${this.draftCard("news 草稿（图文）", news.filter(d=>true), "article_type")}
      ${this.mediaCard()}
    </div>`;
    // 4 回读验证
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>草稿回读验证</h3><span class="sub">media_id + 图片 + 标题一致性</span></div>
      ${this.readback()}</div>`;
    // 5/6 发表记录 + 粉丝阅读
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${V7.card("发表记录","仅真实公众号发表由 OWNER 记录",`<span class="badge info">只读</span>`, this.publishTable())}
      ${this.fanReadCard(ov)}
    </div>`;
    // 8 授权状态
    work.innerHTML+=`<div class="card"><div class="ch"><h3>授权与采集状态</h3><span class="sub">微信 API / 浏览器采集（只读，不改机制）</span></div>
      ${[["公众号后台授权",as.wechatBackendAuth||"—"],["浏览器采集状态",as.browserCollectState||"—"],["最近授权检查",as.lastAuthCheckAt||"—"],["最近成功采集",as.lastSuccessCollectAt||"—"]]
        .map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span>${V7.statusBadge(this._authLevel(r[1]))} ${V7.esc(r[1])}</span></div>`).join('')}
      ${(as.browserCollectReason)?`<div class="datastale">${V7.esc(as.browserCollectReason)}（如需恢复登录，由 OWNER 在「系统监控」触发扫码，本模块只读）</div>`:''}
    </div>`;
  },
  _authLevel(v){ if(!v)return"muted"; const s=v.toUpperCase(); if(s.includes("LOGGED_IN")||s==="OK")return"ok"; if(s.includes("EXPIRED")||s.includes("FAIL")||s.includes("BLOCK"))return"crit"; if(s.includes("WAIT")||s.includes("SCAN"))return"warn"; return"info"; },
  draftCard(title,rows){
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:d=>`<div style="max-width:200px;font-weight:600">${V7.esc(d.title||'—')}</div>`},
      {key:"actualImages",label:"图",render:d=>`${d.actualImages}/${d.expectedImages}`},{key:"status",label:"状态",render:d=>V7.statusBadge(d.status==="UPLOADED_VERIFIED"?"draft_verified":"pending")}];
    return V7.card(title,rows.length+" 篇","", V7.table(cols, rows));
  },
  mediaCard(){
    const ph=Data.get("publishHistory")||[], mids=ph.filter(x=>x.outcome==="PUBLISHED").length;
    return V7.card("媒体素材","草稿 media_id 已入库（只读）",`<span class="badge muted">只读</span>`,
      `<div class="dr-row"><span class="k">已上传草稿</span><span class="v">${(Data.get("drafts")||[]).length} 篇</span></div>
       <div class="dr-row"><span class="k">每篇图片</span><span class="v">4 张（封面+正文+工具）</span></div>
       <div class="dr-row"><span class="k">说明</span><span class="v muted" style="font-size:11px">素材经官方 API 上传，media_id 记录于 daily_drafts；本模块不直接展示图床，避免伪造</span></div>`);
  },
  readback(){
    const d=Data.get("drafts")||[];
    if(!d.length)return V7.empty("暂无草稿");
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:x=>V7.esc(x.title)},
      {key:"sha256",label:"指纹",render:x=>`<code style="font-size:10px">${V7.esc(x.sha256)}</code>`},
      {key:"actualImages",label:"回读图",render:x=>x.actualImages+"张"},
      {key:"verifiedAt",label:"回读时间",render:x=>x.verifiedAt?V7.timeAgo(x.verifiedAt):"—"}];
    return V7.table(cols,d);
  },
  publishTable(){
    const ph=Data.get("publishHistory")||[];
    const rows=ph.map(x=>({...x, pub:x.outcome==="PUBLISHED"&&x.guideId!=="-" }));
    // 公众号"已正式发表"目前无独立回执，网站 PUBLISHED 仅作网站侧
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:x=>V7.esc(x.title)},
      {key:"outcome",label:"网站回执",render:x=>V7.statusBadge(x.outcome==="PUBLISHED"?"PUBLISHED":x.outcome)},
      {key:"wechatPub",label:"公众号发表",render:x=>x.pub?V7.badge("ok","已上线(网站)"):`<span class="muted">由 OWNER 人工发表</span>`}];
    return V7.table(cols, rows);
  },
  fanReadCard(ov){
    const wr=ov.wrThisWeek||0, pv=ov.wrPrevWeek||0;
    return V7.card("粉丝与阅读数据","周度真实值",`<button class="btn sm ghost" onclick="location.hash='#analytics'">趋势 →</button>`,
      `<div class="dr-row"><span class="k">本周阅读</span><span class="v num">${V7.num(wr)!=null?wr:"—"}</span></div>
       <div class="dr-row"><span class="k">上周阅读</span><span class="v num">${V7.num(pv)!=null?pv:"—"}</span></div>
       <div class="dr-row"><span class="k">周环比</span><span class="v num ${ov.wrWoW>0?'':''}">${ov.wrWoW!=null?((ov.wrWoW>0?"+":"")+ov.wrWoW+"%"):"—"}</span></div>
       <div class="dr-row"><span class="k">搜索占比</span><span class="v">${ov.searchPct!=null?ov.searchPct+"%":"待补采"}</span></div>`);
  },
};
