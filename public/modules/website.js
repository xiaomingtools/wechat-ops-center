/* ============================================================
   模块 06 · 网站运营中心：教程内容 / 待部署 / 已发布 / 真实回执 / 线上检查
   仅 outcome=PUBLISHED（真实 web_tutorials 回执）才能显示已发布
   12-05 等无回执选题 → 待授权部署（不标已发布）
   ============================================================ */
const ModuleWebsite = {
  render(work){
    const arts=Data.get("articles")||[], ph=Data.get("publishHistory")||[], kb=Data.get("kanban")||{};
    const published=arts.filter(a=>a.webStatus==="PUBLISHED");
    const pending=arts.filter(a=>a.webStatus!=="PUBLISHED");
    work.innerHTML=head("网站运营中心","aitoolyan.com 教程 · 真实回执判定（只读，不自动部署）",
      `<button class="btn sm" id="wsCheck">◍ 线上页面检查</button>`);
    // 概况
    work.innerHTML+=`<div class="grid cols-4" style="margin-bottom:14px">
      ${V7.kpi({icon:"🌐",label:"网站已发布",value:published.length,sub:"真实 PUBLISHED 回执"})}
      ${V7.kpi({icon:"⏳",label:"待部署",value:pending.length,sub:"内容已准备，待 OWNER 授权"})}
      ${V7.kpi({icon:"▤",label:"内容总数",value:arts.length,sub:"manifest 登记"})}
      ${V7.kpi({icon:"✓",label:"通关率",value:(Data.get("overview")?.passRate||0)+"%",sub:"已发布/总数"})}
    </div>`;
    // 待部署
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>待部署内容</h3><span class="sub">内容已准备，未部署（无 PUBLISHED 回执）</span><span class="badge warn">待 OWNER 授权</span></div>
      ${pending.length?this.rows(pending):V7.empty("无待部署内容")}</div>`;
    // 已发布
    work.innerHTML+=`<div class="card" style="margin-bottom:14px"><div class="ch"><h3>已发布内容</h3><span class="sub">仅真实回执 outcome=PUBLISHED</span></div>
      ${published.length?this.rows(published):V7.empty("暂无已发布")}</div>`;
    // 线上检查
    work.innerHTML+=`<div class="card"><div class="ch"><h3>线上页面检查</h3><span class="sub">只读：核对回执 URL 是否 200</span></div>
      <div id="wsProbe"></div>
      <button class="btn sm" id="wsProbeBtn" style="margin-top:10px">执行只读探测（最近 5 条已发布）</button>
      <div class="muted" style="font-size:11px;margin-top:8px">探测仅发起 HTTP GET 请求核对状态码，不部署、不改 manifest、不影响线上。</div></div>`;
    document.getElementById("wsCheck").onclick=()=>location.hash="#monitoring";
    document.getElementById("wsProbeBtn").onclick=()=>this.probe();
  },
  rows(list){
    const cols=[{key:"date",label:"日期"},{key:"title",label:"标题",render:a=>`<div style="max-width:300px;font-weight:600">${V7.esc(a.title)}</div>`},
      {key:"webStatus",label:"状态",render:a=>a.webStatus==="PUBLISHED"?V7.badge("ok","已上线"):V7.badge("warn","待授权部署")},
      {key:"guideId",label:"回执ID",render:a=>a.guideId&&a.guideId!=="-"?V7.esc(a.guideId):"无"},
      {key:"websiteUrl",label:"链接",render:a=>`<a href="${V7.esc(a.websiteUrl)}" target="_blank" style="color:var(--accent-2);font-size:11px;text-decoration:none">打开 ↗</a>`}];
    return V7.table(cols, list);
  },
  async probe(){
    const published=Data.get("articles").filter(a=>a.webStatus==="PUBLISHED").slice(0,5);
    const box=document.getElementById("wsProbe"); if(!box)return;
    box.innerHTML=`<div class="muted" style="font-size:12px">正在只读探测 ${published.length} 个页面…</div>`;
    const results=await Promise.all(published.map(async a=>{
      let status="ERR", note="";
      try{ const r=await fetch(a.websiteUrl,{method:"GET",redirect:"follow"}); status=r.status;
        note=r.status===200?"已上线":(r.status===401||r.status===403?"需授权(CORS/鉴权),以回执为准":("HTTP "+r.status)); }
      catch(e){ status="FAIL"; note="跨域/网络受限，以真实回执为准"; }
      return {...a, status, note};
    }));
    box.innerHTML=results.map(a=>`<div class="dr-row"><span style="font-size:12px">${V7.esc(a.date)} · <b>${V7.esc((a.title||'').slice(0,18))}…</b></span>
      <span>${a.status===200?V7.badge("ok","200 已上线"):V7.badge(a.status==="FAIL"?"muted":"warn",a.note)} <span class="muted" style="font-size:10px">${V7.esc(a.websiteUrl)}</span></span></div>`).join('');
    V7.toast("线上检查完成（只读，跨域受限时以真实回执为准）","ok");
  },
};
