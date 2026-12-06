/* ============================================================
   模块 · 可视化模板设计中心（V7.0 核心）
   三栏：左=模板与参数 / 中=实时预览(桌面/平板/手机) / 右=组件与布局属性
   模板安全：未保存=临时预览；保存才落 localStorage；可恢复上次；默认可恢复；
             与业务数据隔离（不写 appdata.json，仅独立前端存储）；不引入付费/新云依赖
   ============================================================ */
const ModuleDesigner = {
  draft:null, savedTpl:null, previewMode:"desktop", modulePreview:"dashboard",
  render(work){
    // 进入时载入当前模板作为草稿
    if(!this.draft){ this.draft=JSON.parse(JSON.stringify(TemplateStore.get(TemplateStore.current()).vars||{})); this.savedTpl=TemplateStore.current(); }
    work.innerHTML=head("模板设计中心","实时视觉编辑 · 模板管理 · 安全预览（独立前端存储，隔离业务数据）",
      `<button class="btn sm" id="tdSave">💾 保存为模板</button><button class="btn sm primary" id="tdApply">✓ 应用</button>`);
    // 三栏
    work.innerHTML+=`<div class="td-layout">
      ${this.leftPanel()}
      ${this.centerPreview()}
      ${this.rightPanel()}
    </div>
    <div style="margin-top:14px" class="grid cols-2">
      ${this.templateMgmt()}
      ${this.safetyPanel()}
    </div>`;
    this.bind(work);
  },
  /* 左：模板与设计参数 */
  leftPanel(){
    const g=this._grouped();
    return `<div class="td-col td-left card" style="padding:0">
      <div class="td-col-h"><h3>模板与参数</h3><button class="btn sm ghost" id="tdReset">恢复默认</button></div>
      <div class="td-col-b" style="padding:12px">
        <div class="muted" style="font-size:11px;margin-bottom:8px">预设模板</div>
        <div class="chips" style="margin-bottom:14px">${Object.entries(TemplateStore.presets).map(([id,p])=>`<button class="chip" data-preset="${id}">${V7.esc(p.name)}</button>`).join('')}</div>
        ${Object.entries(g).map(([grp,items])=>`<div style="margin-bottom:12px"><div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">${grp}</div>
          ${items.map(it=>this.paramRow(it)).join('')}</div>`).join('')}
      </div></div>`;
  },
  _grouped(){
    const map={"颜色":[],"布局":[],"字体":[],"组件":[]};
    Object.entries(TemplateStore.editableVars).forEach(([label,varName])=>{
      const v=this.draft[varName]; const type=varName.startsWith("--fs")||varName==="--line-height"?"num":(label.includes("宽度")||label.includes("高度")||label.includes("间距")||label.includes("圆角")?"num":"color");
      let grp="组件";
      if(["页面背景","侧边栏背景","卡片背景","主强调色","辅助强调色","青色","正文颜色","次级文字","边框","成功","警告","错误","信息"].includes(label))grp="颜色";
      else if(["侧边栏宽度","顶部栏高度","内容最大宽度","页面间距","卡片间距","卡片圆角"].includes(label))grp="布局";
      else if(["中文字体","正文字号","标题字号","KPI字号","行高"].includes(label))grp="字体";
      map[grp].push({label,varName,type,value:v??this._def(varName)});
    });
    return map;
  },
  _def(varName){
    const defs={"--bg":"#0d1424","--panel":"#121c33","--card":"#141f38","--brand":"#4f8bff","--accent":"#7b6bff","--accent-2":"#22d3ee","--text":"#eaf1ff","--text-2":"#a9b8d6","--line":"rgba(120,145,195,.16)","--ok":"#34d399","--warn":"#fbbf24","--crit":"#f87171","--info":"#38bdf8","--nav-w":"232","--topbar-h":"56","--content-max":"1680","--gap":"16","--card-gap":"14","--radius":"14","--fs-base":"14","--fs-title":"19","--fs-kpi":"26","--line-height":"1.7"};
    return defs[varName];
  },
  paramRow(it){
    const cur=it.value;
    const isFont=it.label.includes("字号"), isLh=it.varName.includes("line-height"), isW=it.varName.includes("width")||it.varName.includes("max"), isGap=it.varName.includes("card-gap");
    const maxv=isFont?"40":(isLh?"26":(isW?"200":(isGap?"40":"100")));
    const input=it.type==="color"?`<input type="color" data-v="${it.varName}" value="${this._toHex(cur)}">`
      :`<input type="range" min="4" max="${maxv}" step="1" data-v="${it.varName}" value="${this._toNum(cur)}"><span class="td-num" data-num="${it.varName}">${this._toNum(cur)}</span>`;
    return `<div class="td-param"><label>${it.label}</label><div class="td-inp">${input}</div></div>`;
  },
  _toHex(v){ if(!v)return"#4f8bff"; if(v.startsWith("#")&&v.length>=4)return v.length===7?v:v; // rgba→简化
    const m=v.match(/rgba?\(([^)]+)\)/); if(m){const p=m[1].split(",").map(Number);return "#"+[0,1,2].map(i=>p[i].toString(16).padStart(2,"0")).join("")+"";} return "#4f8bff"; },
  _toNum(v){ const n=parseFloat(v); return isNaN(n)?14:n; },
  /* 中：实时预览 */
  centerPreview(){
    return `<div class="td-col td-center card" style="padding:0;display:flex;flex-direction:column">
      <div class="td-col-h"><h3>实时预览</h3>
        <div class="seg"><button data-pv="desktop" class="${this.previewMode==='desktop'?'on':''}">桌面</button><button data-pv="tablet" class="${this.previewMode==='tablet'?'on':''}">平板</button><button data-pv="phone" class="${this.previewMode==='phone'?'on':''}">手机</button></div>
        <div class="seg" style="margin-left:8px"><button data-mv="dashboard" class="${this.modulePreview==='dashboard'?'on':''}">驾驶舱</button><button data-mv="assets" class="${this.modulePreview==='assets'?'on':''}">资产</button><button data-mv="designer-demo" class="${this.modulePreview==='designer-demo'?'on':''}">组件</button></div>
      </div>
      <div class="td-viewport" id="tdViewport" data-mode="${this.previewMode}"></div>
      <div class="td-foot"><span class="badge ${this._dirty()?'warn':'ok'}" id="tdState">${this._dirty()?"未保存（临时预览）":"已保存"}</span>
        <span class="muted" style="font-size:11px">修改即时生效，无需重载</span>
        <div style="margin-left:auto;display:flex;gap:8px"><button class="btn sm ghost" id="tdCancel">取消</button><button class="btn sm primary" id="tdSave2">保存</button></div></div>
    </div>`;
  },
  /* 右：组件与布局属性 */
  rightPanel(){
    return `<div class="td-col td-right card" style="padding:0">
      <div class="td-col-h"><h3>组件与布局属性</h3></div>
      <div class="td-col-b" style="padding:12px">
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">模块显示与排序（按页）</div>
        <div class="td-modlist" id="tdModList"></div>
        <div class="muted" style="font-size:11px;font-weight:700;margin:12px 0 6px">栅格密度（卡片列数）</div>
        <div class="chips" id="tdGrid">${[1,2,3,4].map(c=>`<button class="chip ${this._grid===c?'on':''}" data-g="${c}">${c} 列</button>`).join('')}</div>
        <button class="btn sm ghost" id="tdModReset" style="margin-top:12px;width:100%">恢复页面默认布局</button>
        <div class="muted" style="font-size:11px;margin-top:12px">隐藏/排序只改界面表现，不删除业务数据或功能；模板配置与数据完全隔离。</div>
      </div></div>`;
  },
  /* 模板管理 */
  templateMgmt(){
    const customs=TemplateStore.listCustom();
    const cols=[{key:"id",label:"模板",render:c=>`<b>${V7.esc(c.name)}</b>`},
      {key:"id",label:"操作",render:c=>`<button class="btn sm" data-use="${c.id}">使用</button> <button class="btn sm" data-dup="${c.id}">复制</button> <button class="btn sm" data-ren="${c.id}">重命名</button> <button class="btn sm ghost" data-del="${c.id}">删除</button>`}];
    return V7.card("模板管理","创建 / 另存 / 复制 / 重命名 / 切换 / 恢复默认 / 导入导出",
      `<div style="display:flex;gap:6px"><button class="btn sm" id="tdExport">导出</button><label class="btn sm ghost" style="cursor:pointer">导入<input type="file" id="tdImport" accept="application/json" style="display:none"></label></div>`,
      `<div class="chips" style="margin-bottom:10px">${Object.entries(TemplateStore.presets).map(([id,p])=>`<button class="chip" data-preset="${id}">${V7.esc(p.name)}${id===TemplateStore.current()?' ✓':''}</button>`).join('')}</div>
       ${customs.length?V7.table(cols,customs):'<div class="muted" style="font-size:12px">暂无自定义模板。点「保存为模板」创建。</div>'}
       <button class="btn sm" id="tdNew" style="margin-top:10px">＋ 基于当前草稿另存为</button>`);
  },
  safetyPanel(){
    return V7.card("模板安全机制","未保存=临时 · 保存才正式 · 可恢复 · 默认可恢复 · 隔离业务数据","",
      `<div class="dr-row"><span class="k">临时预览</span><span>未点「保存」的修改仅在本次会话生效，刷新即还原，不写存储</span></div>
       <div class="dr-row"><span class="k">保存</span><span>点「保存」写入独立前端 localStorage（v7ops.templates），与 data/appdata.json 完全隔离</span></div>
       <div class="dr-row"><span class="k">恢复</span><span>「取消/恢复默认」回到上一份已保存模板或默认 dark-tech</span></div>
       <div class="dr-row"><span class="k">默认</span><span>默认模板 dark-tech 始终可恢复，不会被覆盖删除</span></div>
       <div class="dr-row"><span class="k">依赖</span><span>纯本地前端存储，不引入付费服务或新的云端依赖</span></div>`);
  },
  /* 事件绑定 */
  bind(work){
    // 参数输入 → 实时应用（临时预览，不写存储）
    work.querySelectorAll("[data-v]").forEach(inp=>{ inp.oninput=()=>{ const v=inp.dataset.v;
      const val=inp.type==="color"?inp.value:inp.value+(inp.closest(".td-inp")?.querySelector(".td-num")&&/width|height|gap|max|radius|fs|line-height/.test(v)?"px":"");
      this._applyVar(v, inp.type==="color"?inp.value:val);
      const num=inp.closest(".td-inp")?.querySelector(".td-num"); if(num)num.textContent=(inp.type!=="color")?inp.value:"";
      this._setDirty(true); this._paintPreview();
    };});
    // 预设：走 applyTheme（设 data-theme + 精确清除旧 inline + 同步 LASTKEY）
    work.querySelectorAll("[data-preset]").forEach(b=>b.onclick=()=>{ const id=b.dataset.preset; this.draft=JSON.parse(JSON.stringify(TemplateStore.get(id).vars||{})); this.savedTpl=id; TemplateStore.applyTheme(id); this._paintPreview(); this._setDirty(false); });
    // 视口
    work.querySelectorAll("[data-pv]").forEach(b=>b.onclick=()=>{this.previewMode=b.dataset.pv;work.querySelectorAll("[data-pv]").forEach(x=>x.classList.toggle("on",x===b));this._paintPreview();});
    // 模块预览
    work.querySelectorAll("[data-mv]").forEach(b=>b.onclick=()=>{this.modulePreview=b.dataset.mv;work.querySelectorAll("[data-mv]").forEach(x=>x.classList.toggle("on",x===b));this._paintPreview();});
    // 保存/取消/应用
    work.querySelector("#tdSave2").onclick=work.querySelector("#tdSave").onclick=()=>this._save();
    work.querySelector("#tdCancel").onclick=work.querySelector("#tdReset").onclick=()=>this._restore();
    work.querySelector("#tdApply").onclick=()=>{ this._save(true); };
    // 模板管理
    const mg=()=>work.querySelectorAll("[data-use]").forEach(b=>b.onclick=()=>{this._useCustom(b.dataset.use);});
    mg(); work.querySelectorAll("[data-dup]").forEach(b=>b.onclick=()=>{TemplateStore.duplicate(b.dataset.dup);V7.toast("已复制模板","ok");this.render(work);});
    work.querySelectorAll("[data-ren]").forEach(b=>b.onclick=()=>{const n=prompt("重命名模板：",TemplateStore.get(b.dataset.ren).name);if(n){TemplateStore.rename(b.dataset.ren,n);V7.toast("已重命名","ok");this.render(work);}});
    work.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{V7.confirm("删除模板","删除自定义模板？默认模板不可删。",()=>{TemplateStore.remove(b.dataset.del);V7.toast("已删除","ok");this.render(work);});});
    work.querySelector("#tdNew").onclick=()=>{const n=prompt("新模板名称：",TemplateStore.get(TemplateStore.current()).name+" 副本");if(n){const id="custom-"+Date.now();TemplateStore.saveCustom(id,n,this.draft);this.savedTpl=id;V7.toast("已另存模板「"+n+"」","ok");this.render(work);}};
    work.querySelector("#tdExport").onclick=()=>{TemplateStore.exportAll();V7.toast("已导出模板包 JSON","ok");};
    work.querySelector("#tdImport").onchange=e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{TemplateStore.importAll(rd.result);V7.toast("已导入模板","ok");this.draft=null;this.render(work);}catch(err){V7.toast("导入失败："+err.message,"crit");}};rd.readAsText(f);};
    // 模块显隐/排序
    this._paintModList(work);
    work.querySelectorAll("#tdGrid .chip").forEach(c=>c.onclick=()=>{this._grid=+c.dataset.g;work.querySelectorAll("#tdGrid .chip").forEach(x=>x.classList.toggle("on",x===c));this._applyVar("--card-gap", this._grid<=2?"18px":"10px");this._paintPreview();this._setDirty(true);});
    work.querySelector("#tdModReset").onclick=()=>{NavLayout.reset();this._paintModList(work);if(typeof renderNav==="function")renderNav();V7.toast("已恢复默认布局","ok");};
    this._paintPreview();
  },
  _applyVar(v,val){ TemplateStore.setInlineVar(v,val); this.draft[v]=val; },
  _applyAll(){ TemplateStore.applyInline(this.draft||{}); },
  _useCustom(id){ this.draft=JSON.parse(JSON.stringify(TemplateStore.get(id).vars||{})); this.savedTpl=id; TemplateStore.applyTheme(id); this._paintPreview(); this._setDirty(false); V7.toast("已切换模板","ok"); },
  _save(apply){
    // 保存当前草稿为新/自定义模板（若正在用预设则自动另存）
    const last=this.savedTpl; const isPreset=Object.keys(TemplateStore.presets).includes(last);
    const id=isPreset?("custom-"+Date.now()):last;
    const name=isPreset?(TemplateStore.presets[last].name+" 定制"):TemplateStore.get(last).name;
    TemplateStore.saveCustom(id,name,this.draft); this.savedTpl=id;
    if(apply){ TemplateStore.applyTheme("dark-tech"); TemplateStore.applyInline(this.draft); localStorage.setItem(TemplateStore.LASTKEY,id); }
    else { localStorage.setItem(TemplateStore.LASTKEY,id); }
    this._setDirty(false); V7.toast("模板已保存（独立前端存储，不影响业务数据）","ok");
  },
  _restore(){ const last=TemplateStore.current(); this.draft=JSON.parse(JSON.stringify(TemplateStore.get(last).vars||{})); this.savedTpl=last; TemplateStore.applyTheme(last); this._paintPreview(); this._setDirty(false); V7.toast("已恢复上次配置","ok"); },
  _dirty(){ return this._dirtyFlag; },
  _setDirty(b){ this._dirtyFlag=b; const s=document.getElementById("tdState"); if(s){s.className="badge "+(b?"warn":"ok");s.textContent=b?"未保存（临时预览）":"已保存";} },
  _paintModList(work){
    const el=work.querySelector("#tdModList"); if(!el)return;
    // 模块显隐/排序持久化到 NavLayout（独立 localStorage，隔离业务数据），并驱动左侧真实导航
    const order=NavLayout.order(), hid=NavLayout.hidden();
    const applyRealNav=()=>{ if(typeof renderNav==="function")renderNav(); };
    el.innerHTML=order.map(id=>{const m=MODULES.find(x=>x.id===id);const hidv=hid[id];
      return `<div class="td-modrow"><input type="checkbox" data-mh="${id}" ${hidv?'':'checked'}><span class="modname">${m.icon} ${m.name}</span><button class="td-up" data-up="${id}" title="上移">↑</button><button class="td-dn" data-dn="${id}" title="下移">↓</button></div>`;}).join('');
    el.querySelectorAll("[data-mh]").forEach(c=>c.onchange=()=>{const st=NavLayout.load();st.hidden=st.hidden||{};st.hidden[c.dataset.mh]=!c.checked;NavLayout.save(st);V7.toast(c.checked?"已显示":"已隐藏（仅界面表现，不删数据）");applyRealNav();});
    el.querySelectorAll("[data-up]").forEach(b=>b.onclick=()=>{const o=NavLayout.order();const i=o.indexOf(b.dataset.up);if(i>0){[o[i-1],o[i]]=[o[i],o[i-1]];const st=NavLayout.load();st.order=o;NavLayout.save(st);this._paintModList(work);this._setDirty(true);applyRealNav();}});
    el.querySelectorAll("[data-dn]").forEach(b=>b.onclick=()=>{const o=NavLayout.order();const i=o.indexOf(b.dataset.dn);if(i<o.length-1){[o[i+1],o[i]]=[o[i],o[i+1]];const st=NavLayout.load();st.order=o;NavLayout.save(st);this._paintModList(work);this._setDirty(true);applyRealNav();}});
  },
  _paintPreview(){
    const vp=document.getElementById("tdViewport"); if(!vp)return;
    const mode=this.previewMode; const w=mode==="phone"?375:(mode==="tablet"?768:100);
    vp.dataset.mode=mode; vp.innerHTML=this._previewContent();
    const frame=vp.querySelector(".td-frame"); if(frame) frame.style.width=(w===100?'100%':w+"px");
  },
  _previewContent(){
    const ov=Data.get("overview")||{};
    if(this.modulePreview==="assets"){
      const arts=(Data.get("articles")||[]).slice(0,3);
      return `<div class="td-frame" style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--bg)">
        <div style="padding:14px"><div class="page-head" style="margin-bottom:12px"><div class="ht"><h1 style="font-size:16px">内容资产库</h1></div></div>
        <div style="display:grid;gap:8px">${arts.map(a=>`<div style="display:flex;gap:10px;align-items:center;padding:10px;background:var(--card);border:1px solid var(--line);border-radius:10px"><div class="imgbox" style="width:52px;height:36px;flex:none">▦</div><div style="flex:1"><div style="font-weight:600;font-size:12.5px">${V7.esc((a.title||'').slice(0,20))}</div><div class="muted" style="font-size:10px">${a.date} · ${a.category||''}</div></div>${V7.statusBadge(a.webStatus==="PUBLISHED"?"PUBLISHED":"pending")}</div>`).join('')}</div></div></div>`;
    }
    if(this.modulePreview==="designer-demo"){
      return `<div class="td-frame" style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--bg);padding:14px">
        <div style="font-size:14px;font-weight:800;margin-bottom:12px">组件预览</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px">
          ${V7.kpi({icon:"👤",label:"KPI 示例",value:"1,248",deltaText:"▲ 12% 较上周"})}
          ${V7.kpi({icon:"👁",label:"指标卡",value:"3.2万",deltaText:"▼ 3%"})}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${V7.badge("ok","成功")}${V7.badge("warn","警告")}${V7.badge("crit","错误")}${V7.badge("info","信息")}${V7.badge("brand","品牌")}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn">次按钮</button><button class="btn primary">主按钮</button><button class="btn ghost">幽灵</button><button class="btn" disabled>禁用</button></div>
        <div class="tbl-wrap" style="max-height:120px"><table class="t"><thead><tr><th>列</th><th>值</th><th>状态</th></tr></thead><tbody>
          <tr><td>示例行一</td><td class="num">128</td>${V7.statusBadge("PUBLISHED")}</tr>
          <tr><td>示例行二</td><td class="num">64</td>${V7.statusBadge("draft_verified")}</tr></tbody></table></div>
        ${V7.lineChart([{label:"01",value:10},{label:"02",value:24},{label:"03",value:18},{label:"04",value:40},{label:"05",value:32}])}
      </div>`;
    }
    // dashboard 示例
    return `<div class="td-frame" style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--bg)">
      <div class="app" style="display:grid;grid-template-columns:60px 1fr;height:300px;background:var(--bg)">
        <div style="background:var(--panel);border-right:1px solid var(--line);padding:10px 6px;display:flex;flex-direction:column;gap:8px;align-items:center"><div class="mark" style="width:34px;height:34px">V7</div>${MODULES.slice(0,6).map(m=>`<div title="${m.name}" style="width:34px;height:34px;display:flex;align-items:center;justify-content:center;color:var(--text-2);font-size:15px">${m.icon}</div>`).join('')}</div>
        <div style="overflow:auto;padding:12px"><div style="display:grid;grid-template-columns:repeat(${this._grid||3},1fr);gap:8px;margin-bottom:10px">
          ${V7.kpi({icon:"👤",label:"粉丝",value:ov.followers??0})}${V7.kpi({icon:"👁",label:"30天阅读",value:V7.fmtN(ov.totalReaders30d)})}${V7.kpi({icon:"🌐",label:"已发布",value:Data.publishedArticles().length})}
          ${V7.kpi({icon:"▤",label:"内容总数",value:ov.totalArticles??0})}${V7.kpi({icon:"⏳",label:"待发布",value:ov.pendingDrafts??0})}${V7.kpi({icon:"✓",label:"通关率",value:(ov.passRate||0)+"%"})}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div style="background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px"><div class="muted" style="font-size:10px;margin-bottom:6px">粉丝趋势</div>${V7.spark((Data.get("trend")||[]).map(x=>x.total))}</div>
            <div style="background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px"><div class="muted" style="font-size:10px;margin-bottom:6px">未来选题</div>${Data.upcoming().slice(0,2).map(u=>`<div style="font-size:11px;font-weight:600;margin:2px 0">· ${V7.esc((u.title||'').slice(0,14))}…</div>`).join('')||'<span class="muted" style="font-size:11px">无</span>'}</div>
          </div>
        </div></div>
      </div></div>`;
  },
  _grid:3,
};
// 设计中心布局样式
document.addEventListener("DOMContentLoaded",()=>{
  const st=document.createElement("style");
  st.textContent=`
  .td-layout{display:grid;grid-template-columns:280px 1fr 280px;gap:14px;align-items:start}
  @media(max-width:1100px){.td-layout{grid-template-columns:1fr}.td-col{order:0}}
  .td-col-h{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line);flex-wrap:wrap}
  .td-col-h h3{font-size:13px;font-weight:700;margin-right:auto}
  .td-col-b{max-height:520px;overflow:auto}
  .td-param{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0}
  .td-param label{font-size:12px;color:var(--text-2)}
  .td-inp{display:flex;align-items:center;gap:6px}
  .td-inp input[type=color]{width:28px;height:28px;border:none;background:none;cursor:pointer;padding:0}
  .td-inp input[type=range]{width:96px;accent-color:var(--brand)}
  .td-num{font-size:11px;color:var(--text-3);min-width:26px;text-align:right}
  .td-viewport{padding:14px;min-height:340px;background:var(--panel-2);border-top:1px solid var(--line);border-radius:0 0 var(--radius) var(--radius)}
  .td-viewport[data-mode=phone] .td-frame{max-width:375px}
  .td-foot{display:flex;align-items:center;gap:10px;padding:12px 14px;border-top:1px solid var(--line)}
  .td-modrow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line);font-size:12px}
  .td-modrow .modname{flex:1}
  .td-modrow .td-up,.td-modrow .td-dn{width:24px;height:22px;border:1px solid var(--line);border-radius:6px;background:var(--card-2);color:var(--text-2);font-size:11px}
  .mark{border-radius:9px;background:var(--grad);display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--brand-ink);font-size:12px}`;
  document.head.appendChild(st);
});
