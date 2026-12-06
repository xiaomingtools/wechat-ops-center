/* ============================================================
   模块 05 · 公众号运营中心（独立工作台）
   严格区分：草稿已创建/已上传/回读通过/待OWNER发表/已正式发表
   所有发表行为由 OWNER 人工决定（只读，无自动发表入口）
   ============================================================ */
const ModuleWechat = {
  render(work){
    const ov=Data.get("overview")||{}, as=Data.get("authSupervision")||{}, wxSync=Data.get("wxSync")||{};
    const news=Data.get("drafts")||[], ph=Data.get("publishHistory")||[], arts=Data.get("articles")||[];
    work.innerHTML=head("公众号运营中心","公众号状态与网站状态分开判定 · 草稿队列 · 发表记录 · 授权状态",
      `<span class="badge ${Data.source==='local'?'ok':'info'}" style="margin-right:8px">${Data.source==='local'?'实时读取':'快照 '+V7.fmtTime7(Data.lastFetch)}</span><button class="btn sm" id="wxRefresh">⟳ 刷新数据</button>`);
    work.querySelector("#wxRefresh").onclick=()=>Data.fresh(true).then(()=>{this.render(document.getElementById("work"));V7.toast("数据已刷新","ok");});
    // 1 概况（方案A：公众号状态以 wx_publish_state 只读采集为准；采集失效显示未核验+上次核验时间）
    const verified=news.filter(d=>this._hasReadback(d)).length;
    const wxPubWebPending=arts.filter(a=>a.wxStatus==="PUBLISHED"&&a.webStatus!=="PUBLISHED");
    const lastV=wxSync.lastVerifiedAt?V7.fmtTime7(wxSync.lastVerifiedAt):null;
    work.innerHTML+=`<div class="grid cols-4" style="margin-bottom:14px">
      ${V7.kpi({icon:"👤",label:"粉丝",value:V7.miss(ov.followers),sub:ov.followerTarget!=null?`目标 ${ov.followerTarget}（${ov.followerPct??'缺失'}%）`:'目标缺失'})}
      ${V7.kpi({icon:"👁",label:"近30天阅读",value:V7.fmtN(ov.totalReaders30d),sub:"滑动窗口"})}
      ${V7.kpi({icon:"📥",label:"公众号草稿队列",value:news.length,sub:news.length?`${verified} 篇有回读图`:"队列空 · 以只读采集为准"})}
      ${V7.kpi({icon:"⏱",label:"登录态",value:V7.cnState(wxSync.loginState||as.wechatBackendAuth||ov.wxLoginState),deltaText:as.lastAuthCheckAt?V7.timeAgo(as.lastAuthCheckAt):"","deltaText2":""})}
    </div>`;
    // 采集同步状态条（方案A：登录失效/采集失败 → 未核验 + 上次核验时间，不沿用旧状态）
    work.innerHTML+=`<div class="datastale" style="margin-bottom:14px">发表状态同步（只读采集）：登录态 ${V7.esc(V7.cnState(wxSync.loginState))} · 采集记录 ${V7.miss(wxSync.collectedCount)} 条 · 核对文章 ${V7.miss(wxSync.checkedArticles)} 篇${lastV?` · 上次核验 ${V7.esc(lastV)}`:" · 尚未成功核验"}${wxSync.stopped?` · ⚠ ${V7.esc(wxSync.stopped)}（需 OWNER 扫码后重新采集）`:""}。公众号已发表 ≠ 网站已发布，两路独立判定。</div>`;
    // 2 公众号已发表 · 网站待部署（仍是待办，不能因公众号已发移出）
    const dpc = wxPubWebPending.length ? V7.table(
      [{key:"articleId",label:"文章ID"},{key:"date",label:"日期"},{key:"title",label:"标题",render:a=>`<div style="max-width:240px;font-weight:600">${V7.esc(a.title||'缺失')}</div>`},
       {key:"wxStatus",label:"公众号状态",render:a=>V7.badge("ok","已发表"+(a.wxPublishedAt?` ${V7.esc((a.wxPublishedAt.datetime||"").replace(/^\d{1,2}月\d{1,2}日/,""))}`:""))},
       {key:"webStatus",label:"网站状态",render:a=>V7.statusBadge("待部署")}],
      wxPubWebPending) : V7.empty("无","当前无『公众号已发表、网站待部署』的文章");
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>公众号已发表 · 网站待部署</h3><span class="sub">${wxPubWebPending.length} 篇 · 仍是待办：等 OWNER 授权部署（本工具不自动部署）</span></div>${dpc}</div>`;
    // 2b 公众号未发表（网站已发布）——OWNER 决定 2026-12-06：不进待同步，独立展示待定补发/专享
    const wxNotPub=arts.filter(a=>a.wxStatus==="NOT_FOUND");
    const npc = wxNotPub.length ? V7.table(
      [{key:"articleId",label:"文章ID"},{key:"date",label:"日期"},{key:"title",label:"标题",render:a=>`<div style="max-width:240px;font-weight:600">${V7.esc(a.title||'缺失')}</div>`},
       {key:"wxStatus",label:"公众号状态",render:a=>V7.statusBadge("NOT_FOUND")},
       {key:"webStatus",label:"网站状态",render:a=>V7.statusBadge("PUBLISHED")}],
      wxNotPub) : V7.empty("无","当前无『网站已发布、公众号未发表』的文章");
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>公众号未发表（网站已发布）</h3><span class="sub">${wxNotPub.length} 篇 · 不进待同步 · 待 OWNER 定：补发公众号 / 标记网站专享 / 其他</span></div>${npc}</div>`;
    // 3 草稿队列（当前真实待发表，通常应为空）
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${this.draftCard("公众号草稿队列", news)}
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
      ${[["公众号后台授权",V7.cnState(as.wechatBackendAuth)],["浏览器采集状态",V7.cnState(as.browserCollectState)],["最近授权检查",as.lastAuthCheckAt?V7.fmtTime7(as.lastAuthCheckAt):"—"],["最近成功采集",as.lastSuccessCollectAt?V7.fmtTime7(as.lastSuccessCollectAt):"—"]]
        .map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span>${V7.statusBadge(this._authLevel(r[1]))} ${V7.esc(r[1])}</span></div>`).join('')}
      ${(as.browserCollectReason)?`<div class="datastale">${V7.esc(as.browserCollectReason)}（如需恢复登录，由 OWNER 在「系统监控」触发扫码，本模块只读）</div>`:''}
    </div>`;
  },
  _authLevel(v){ if(!v)return"muted"; const s=v.toUpperCase(); if(s.includes("LOGGED_IN")||s==="OK")return"ok"; if(s.includes("EXPIRED")||s.includes("FAIL")||s.includes("BLOCK"))return"crit"; if(s.includes("WAIT")||s.includes("SCAN"))return"warn"; return"info"; },
  // P0-1：以回读图证据判定——actualImages>0 才算"草稿已验证"，0 图标"未核验"
  _hasReadback(d){ return V7.num(d?.actualImages)!=null && Number(d.actualImages)>0; },
  _draftState(d){ return this._hasReadback(d)?"draft_verified":"未核验"; },
  draftCard(title,rows){
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:d=>`<div style="max-width:200px;font-weight:600">${V7.esc(d.title||'缺失')}</div>`},
      {key:"actualImages",label:"回读图",render:d=>`${V7.miss(d.actualImages)}/${V7.miss(d.expectedImages)}`},
      {key:"status",label:"状态",render:d=>V7.statusBadge(this._draftState(d))}];
    return V7.card(title,rows.length+" 篇（以回读图证据判定）","", V7.table(cols, rows));
  },
  mediaCard(){
    const ds=Data.get("drafts")||[];
    const withImg=ds.filter(d=>this._hasReadback(d));
    const counts=[...new Set(withImg.map(d=>Number(d.actualImages)))].sort((a,b)=>a-b);
    const imgDesc=counts.length?counts.join('、')+' 张（按回读图实际数，各篇不一）':'缺失';
    const zero=ds.filter(d=>V7.num(d.actualImages)===0).length;
    return V7.card("媒体素材","草稿 media_id 已入库（只读）",`<span class="badge muted">只读</span>`,
      `<div class="dr-row"><span class="k">已上传草稿</span><span class="v">${ds.length} 篇</span></div>
       <div class="dr-row"><span class="k">回读图实际数</span><span class="v">${imgDesc}</span></div>
       <div class="dr-row"><span class="k">0 图草稿</span><span class="v ${zero?'':''}">${zero} 篇${zero?'（标未核验，需 OWNER 在后台核对）':''}</span></div>
       <div class="dr-row"><span class="k">说明</span><span class="v muted" style="font-size:11px">素材经官方 API 上传，media_id 记录于 daily_drafts；图片数以回读证据为准，不再假定固定 4 张</span></div>`);
  },
  readback(){
    const d=Data.get("drafts")||[];
    if(!d.length)return V7.empty("暂无草稿");
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:x=>V7.esc(V7.miss(x.title))},
      {key:"sha256",label:"指纹",render:x=>`<code style="font-size:10px">${V7.esc(V7.miss(x.sha256))}</code>`},
      {key:"actualImages",label:"回读图",render:x=>V7.num(x.actualImages)!=null?(x.actualImages+"张"):'缺失'},
      {key:"verify",label:"回读证据",render:x=>V7.statusBadge(this._draftState(x))},
      {key:"verifiedAt",label:"回读时间",render:x=>x.verifiedAt?V7.timeAgo(x.verifiedAt):'缺失'}];
    return V7.table(cols,d);
  },
  publishTable(){
    const ph=Data.get("publishHistory")||[];
    const arts=Data.get("articles")||[];
    const wxByDate={}; arts.forEach(a=>{ if(!wxByDate[a.date]) wxByDate[a.date]=a.wxStatus; });
    const rows=ph.map(x=>({...x, pub:x.outcome==="PUBLISHED"&&x.guideId!=="-" }));
    // 公众号状态以只读采集为准：NOT_FOUND 显示"公众号未发表"，不沿用网站回执误导
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:x=>`<span style="cursor:pointer;text-decoration:underline dotted" onclick="V7.articleDetail('${V7.esc(x.articleId||x.date)}')">${V7.esc(x.title)}</span>`},
      {key:"outcome",label:"网站回执",render:x=>V7.statusBadge(x.outcome==="PUBLISHED"?"PUBLISHED":x.outcome)},
      {key:"wechatPub",label:"公众号发表",render:x=>wxByDate[x.date]==="NOT_FOUND"?V7.statusBadge("NOT_FOUND"):(x.pub?V7.badge("ok","已上线(网站)"):`<span class="muted">由 OWNER 人工发表</span>`)},
      {key:"detail",label:"核对",render:x=>`<button class="btn sm ghost" onclick="V7.articleDetail('${V7.esc(x.articleId||x.date)}')">详情</button>`}];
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
