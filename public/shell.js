/* ============================================================
   V7.0 Shell：模块注册 + 路由 + 导航 + 顶栏 + 数据加载 + 全局搜索
   ============================================================ */
const MODULES = [
  // 阶段3.2：导航 11→5（总览/内容/渠道/数据/系统）；路由 id 保持不变，外链兼容
  { id:"dashboard",  name:"经营驾驶舱", group:"总览", icon:"◈", badge:()=>Data.get("overview")?.alertCount||0, render:()=>ModuleDashboard.render(document.getElementById("work")) },
  { id:"production", name:"内容生产中心", group:"内容", icon:"⚙", render:()=>ModuleProduction.render(document.getElementById("work")) },
  { id:"planning",   name:"选题策划中心", group:"内容", icon:"▦", render:()=>ModulePlanning.render(document.getElementById("work")) },
  { id:"loop",       name:"生产闭环",     group:"内容", icon:"⟲", render:()=>ModuleLoop.render(document.getElementById("work")) },
  { id:"assets",     name:"内容资产库",   group:"内容", icon:"▤", badge:()=>(Data.get("articles")||[]).length, render:()=>ModuleAssets.render(document.getElementById("work")) },
  { id:"wechat",     name:"公众号运营",   group:"渠道", icon:"◉", render:()=>ModuleWechat.render(document.getElementById("work")) },
  { id:"website",    name:"网站运营",     group:"渠道", icon:"◍", render:()=>ModuleWebsite.render(document.getElementById("work")) },
  { id:"analytics",  name:"数据分析",     group:"数据", icon:"▁", render:()=>ModuleAnalytics.render(document.getElementById("work")) },
  { id:"monitoring", name:"系统监控",     group:"系统", icon:"⬡", badge:()=>(Data.get("risks")||[]).filter(r=>r.level==="critical").length||0, render:()=>ModuleMonitoring.render(document.getElementById("work")) },
  { id:"automation", name:"自动化任务",   group:"系统", icon:"⟳", render:()=>ModuleAutomation.render(document.getElementById("work")) },
  { id:"settings",   name:"系统设置",     group:"系统", icon:"⚒", render:()=>ModuleSettings.render(document.getElementById("work")) },
  // 模板设计中心不再单独占导航（阶段3.2：移入设置页入口），路由保留兼容旧链接
  { id:"designer",   name:"模板设计中心", group:"系统", icon:"✦", nav:false, render:()=>ModuleDesigner.render(document.getElementById("work")) },
];
const GROUP_ORDER = ["总览","内容","渠道","数据","系统"];

function currentModule(){ return MODULES.find(m=>m.id===location.hash.replace("#","")) || MODULES[0]; }

async function renderNav(){
  const sc=document.getElementById("navScroll");
  const hid=NavLayout.hidden(); const order=NavLayout.order();
  const groups=GROUP_ORDER.filter(g=>MODULES.some(m=>m.group===g && !hid[m.id]));
  // 移动端（≤600px）只显示前 5 个 Tab，其余收进"更多"抽屉（由 CSS 控制显示，JS 全部渲染）
  const mobilePrimary = 5;
  let allItems = [];
  groups.forEach(g=>{
    MODULES.filter(m=>m.group===g && !hid[m.id] && m.nav!==false)
      .sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))
      .forEach(m=>allItems.push({group:g, m}));
  });
  const primary = allItems.slice(0, mobilePrimary);
  const extra   = allItems.slice(mobilePrimary);
  const renderTab = ({m}) => `<div class="nav-item" data-m="${m.id}">
      <span class="ic">${m.icon}</span><span class="lbl">${m.name}</span>
      ${m.badge?`<span class="badge" data-badge="${m.id}">${m.badge()}</span>`:''}</div>`;
  const moreBtn = extra.length ? `<div class="nav-item nav-more" id="navMoreBtn"><span class="ic">⋯</span><span class="lbl">更多</span></div>` : "";
  // 主 Tab 行：一个外层 grid，6 格（5 主 Tab + 1 更多）
  sc.innerHTML =
    `<div class="nav-row" id="navRow">` + primary.map(renderTab).join("") + moreBtn + `</div>` +
    `<div class="nav-more-list" id="navMoreList" hidden>${extra.map(renderTab).join("")}</div>`;
  sc.querySelectorAll(".nav-item").forEach(el=>{
    el.onclick=()=>{
      if(el.classList.contains("nav-more")){ toggleMore(); return; }
      location.hash="#"+el.dataset.m;
    };
  });
  function toggleMore(){
    const list=document.getElementById("navMoreList");
    const btn=document.getElementById("navMoreBtn");
    const show=list.hidden;
    list.hidden=!show; btn.classList.toggle("on",show);
    if(show){ list.querySelectorAll(".nav-item").forEach(el=>{
      el.onclick=()=>{ location.hash="#"+el.dataset.m; list.hidden=true; btn.classList.remove("on"); };
    }); }
  }
}
function syncNav(){ const cur=currentModule().id;
  document.querySelectorAll(".nav-item").forEach(el=>el.classList.toggle("active",el.dataset.m===cur));
  const crumb=document.getElementById("crumb");
  crumb.innerHTML=`<span class="muted">运营中心</span> › <b>${currentModule().name}</b>`;
}
function updateBadges(){ document.querySelectorAll("[data-badge]").forEach(el=>{
  const m=MODULES.find(x=>x.id===el.dataset.badge); if(!m||!m.badge)return; const v=m.badge();
  el.textContent=v; el.style.display=v?"":"none"; }); }
function syncAlertBdg(){ const a=Data.get("overview")?.alertCount||0; const b=document.getElementById("alertBdg");
  b.textContent=a; b.style.display=a?"":"none"; }
function syncSysPill(){ const ov=Data.get("overview")||{}; const p=document.getElementById("sysPill");
  const st=ov.wxLoginState==="LOGGED_IN"?"ok":"crit"; const fresh=Data.dataStale();
  const label=ov.wxLoginLabel||"登录未知";
  p.innerHTML=`<span class="dot ${st}"></span> ${V7.esc(label)}${fresh.stale?` · <span style="color:var(--warn)">数据${fresh.hours?Math.round(fresh.hours)+'h':''}</span>`:""}`; }

// 异常与通知下拉（真实 risks，缺失则无）
function toggleAlertDd(){
  const dd=document.getElementById("alertDd");
  const body=document.getElementById("ddBody");
  const risks=Data.get("risks")||[];
  if(!dd.classList.contains("on") && !body.dataset.built){
    body.innerHTML = risks.length
      ? risks.slice(0,10).map(r=>`<div class="dr-row"><span>${V7.dot(r.level||"info")}${V7.esc(r.title||r.name||"风险")}</span><span class="muted" style="font-size:11px">${V7.esc(r.desc||"")}</span></div>`).join("")
      : `<div class="empty" style="padding:18px"><div class="em-ic">✅</div><div class="em-t">当前无异常</div></div>`;
    body.dataset.built="1";
  }
  dd.classList.toggle("on");
  document.addEventListener("click",function oc(e){ if(!dd.contains(e.target) && e.target.id!=="alertBtn"){ dd.classList.remove("on"); document.removeEventListener("click",oc); } }, {once:true});
}

// 全局搜索（跨文章/选题/草稿真实检索）
function doGlobalSearch(q){
  if(!q){ if(location.hash!=="#dashboard")location.hash="#dashboard"; return; }
  const art=Data.get("articles")||[], top=Data.get("topics")||[], dr=Data.get("drafts")||[];
  const s=q.toLowerCase();
  const hits=[...art.filter(a=>(a.title+"").toLowerCase().includes(s)).map(a=>({t:a.title,d:a.date,tag:a.webStatus==="PUBLISHED"?"已上线":"",extra:a.category})),
              ...top.filter(a=>(a.title+"").toLowerCase().includes(s)).map(a=>({t:a.title,d:a.date,tag:"选题"}))].slice(0,12);
  ModuleSearch.render(hits);
}
const ModuleSearch = {
  render(hits){ const work=document.getElementById("work");
    work.innerHTML=`${head("搜索结果",`匹配「${escV(hits)}」共 ${hits.length} 条`,`<button class="btn sm" onclick="location.hash='#dashboard';render()">← 返回驾驶舱</button>`)}
      <div class="card"><div class="tbl-wrap"><table class="t"><thead><tr><th>标题</th><th>日期</th><th>标记</th></tr></thead>
      <tbody>${hits.map(h=>`<tr style="cursor:pointer" onclick="location.hash='#planning'"><td><b>${V7.esc(h.t)}</b></td><td class="muted">${V7.esc(h.d||'—')}</td><td>${h.tag?V7.badge('info',V7.esc(h.tag)):V7.badge('muted','—')}</td></tr>`).join('')||`<tr><td colspan="3"><div class="empty"><div class="em-ic">∅</div><div class="em-t">无匹配结果</div></div></td></tr>`}
      </tbody></table></div></div>`;
    function escV(x){return (hits[0]?.t||'').slice(0,4);} }
};
// 通用页头
function head(title,sub,right){ return `<div class="page-head"><div class="ht"><h1>${V7.esc(title)}</h1><p>${sub||''}</p></div>${right?`<div class="meta">${right}</div>`:''}</div>`; }

async function boot(){
  renderNav(); syncNav();
  document.getElementById("navCollapse").onclick=()=>document.getElementById("app").classList.toggle("nav-collapsed");
  document.getElementById("themeBtn").onclick=()=>location.hash="#designer";
  document.getElementById("alertBtn").onclick=()=>toggleAlertDd();
  document.getElementById("ddClose").onclick=()=>document.getElementById("alertDd").classList.remove("on");
  document.getElementById("globalSearch").addEventListener("keydown",e=>{ if(e.key==="Enter"){ const q=e.target.value.trim(); if(q)ModuleQuickSearch.open(q); else location.hash="#dashboard"; } });
  window.addEventListener("hashchange",()=>{ syncNav(); const m=currentModule(); try{m.render();}catch(err){console.error(err);} });
  // 载入模板主题
  TemplateStore.applyTheme(TemplateStore.current());
  // 拉数据
  try{ await Data.fresh(true); }catch(e){ if(e.message==="UPSTREAM_503"){ renderUpstreamDown(); return; } }
  syncNav(); updateBadges(); syncAlertBdg(); syncSysPill();
  currentModule().render();
  // 每 60s 轻量刷新
  setInterval(()=>{ Data.fresh().then(()=>{ updateBadges(); syncAlertBdg(); syncSysPill(); const cur=currentModule(); if(["dashboard"].includes(cur.id))cur.render(); }).catch(()=>{}); },60000);
}
function renderUpstreamDown(){
  const work=document.getElementById("work");
  work.innerHTML=head("经营驾驶舱","数据服务状态");
  work.innerHTML+=`<div class="card" style="border-color:color-mix(in srgb,var(--crit) 40%,transparent)">
    <div class="ch"><h3 style="color:var(--crit)">数据服务未连接</h3></div>
    <p style="font-size:13px;color:var(--text-2)">本地数据服务与云端业务快照均不可用，当前无法加载真实经营数据。页面不会以虚构或过时数据填充。</p>
    <p style="font-size:12px;color:var(--text-3);margin-top:8px">本地启动方法（在 wechat-ops-center 目录）：<code>node src/server.mjs</code>，然后刷新本页面。<span class="tag">不改变任何数据</span></p>
  </div>`;
  document.getElementById("sysPill").innerHTML=`<span class="dot crit"></span> 数据服务离线`;
}
// 快速搜索抽屉（回车后弹）
const ModuleQuickSearch = {
  open(q){ const art=Data.get("articles")||[], top=Data.get("topics")||[], s=q.toLowerCase();
    const hits=[...art.filter(a=>(a.title+"").toLowerCase().includes(s)).slice(0,8).map(a=>({label:a.title,sub:`${a.date} · ${a.category||''}`,go:()=>location.hash="#assets"})),
                ...top.filter(a=>(a.title+"").toLowerCase().includes(s)).slice(0,8).map(a=>({label:a.title,sub:`${a.date} · 选题`,go:()=>location.hash="#planning"}))];
    const body=`<div style="display:flex;flex-direction:column;gap:6px">${hits.map((h,i)=>`<div class="dr-row" style="cursor:pointer;border:1px solid var(--line);border-radius:8px;padding:10px 12px" data-i="${i}"><div><div style="font-weight:600">${V7.esc(h.label)}</div><div class="muted" style="font-size:11px">${V7.esc(h.sub)}</div></div></div>`).join('')||V7.empty('无匹配','换个关键词试试')}</div>`;
    const close=V7.drawer("搜索结果 · "+q, body);
    document.querySelectorAll("#drawer [data-i]").forEach(el=>el.onclick=()=>{ const h=hits[+el.dataset.i]; close(); h.go(); });
  }
};

document.addEventListener("DOMContentLoaded", boot);
