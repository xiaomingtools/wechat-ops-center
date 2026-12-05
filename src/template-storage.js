/* ============================================================
   V7.0 模板设计中心 · 配置存储（独立前端 localStorage，与业务数据完全隔离）
   不写 data/appdata.json；模板切换只改变面，不改数据
   预设：dark-tech(默认) / dark-simple / dark-hc / light
   支持：创建/另存/复制/重命名/切换/保存/恢复默认/导入导出(JSON)
   未保存=临时预览；保存才落 localStorage；失败可恢复上次；默认可恢复
   ============================================================ */
const TemplateStore = {
  KEY: "v7ops.templates", LASTKEY: "v7ops.lastTemplate",
  DEFAULT_NAME: "深色科技",
  presets: {
    "dark-tech":  { name:"深色科技（默认）", vars:{} },
    "dark-simple":{ name:"深色简约", vars:{} },
    "dark-hc":    { name:"深色高对比", vars:{} },
    "light":      { name:"高级浅色", vars:{} },
  },
  // 默认可覆盖的 CSS 变量集合（模板编辑器可实时调整这些）
  editableVars: {
    "页面背景":"--bg","侧边栏背景":"--panel","卡片背景":"--card",
    "主强调色":"--brand","辅助强调色":"--accent","青色":"--accent-2",
    "正文颜色":"--text","次级文字":"--text-2","边框":"--line",
    "成功":"--ok","警告":"--warn","错误":"--crit","信息":"--info",
    "侧边栏宽度":"--nav-w","顶部栏高度":"--topbar-h","内容最大宽度":"--content-max",
    "页面间距":"--gap","卡片间距":"--card-gap","卡片圆角":"--radius",
    "正文字号":"--fs-base","标题字号":"--fs-title","KPI字号":"--fs-kpi","行高":"--line-height",
  },
  load(){ try{ return JSON.parse(localStorage.getItem(this.KEY)) || {}; }catch{ return {}; } },
  saveAll(list){ localStorage.setItem(this.KEY, JSON.stringify(list)); },
  current(){ return localStorage.getItem(this.LASTKEY) || "dark-tech"; },
  // 取某模板：预设 or 自定义
  get(id){ const custom=this.load()[id]; if(custom) return custom; return this.presets[id] || { name:id, vars:{} }; },
  applyTheme(id){
    const t=this.get(id); document.body.dataset.theme = (["dark-tech","dark-simple","dark-hc","light"].includes(id)? id : "dark-tech");
    // 自定义变量覆盖（预设的 vars 为空，自定义可带 vars）。
    // 用 applyInline 精确清除上一次的 inline 覆盖再重设，避免切换/恢复默认时残留旧色。
    this.applyInline(t.vars||{});
    localStorage.setItem(this.LASTKEY, id);
    return t;
  },
  // 精确的 inline 变量追踪与清除：先移除上一批 _appliedVars，再套新一批并记录。
  applyInline(vars){
    Object.keys(this._appliedVars||{}).forEach(k=>{ document.body.style.removeProperty(k); });
    Object.entries(vars||{}).forEach(([k,v])=>{ document.body.style.setProperty(k,v); });
    this._appliedVars = vars||{};
  },
  resetInlineVars(){ this.applyInline({}); },
  // 增量设置单个 inline 变量并纳入追踪（供编辑器实时编辑调用），保证切预设时能被 applyInline 清除。
  setInlineVar(k,v){ this._appliedVars=this._appliedVars||{}; document.body.style.setProperty(k,v); this._appliedVars[k]=v; },
  // 保存新/更新自定义模板
  saveCustom(id,name,vars){ const all=this.load(); all[id]={name,vars:vars||{},custom:true}; this.saveAll(all); return all; },
  listCustom(){ return Object.entries(this.load()).map(([id,t])=>({id,name:t.name,vars:t.vars||{}})); },
  rename(id,name){ const all=this.load(); if(all[id]){all[id].name=name; this.saveAll(all);} },
  duplicate(id,newName){ const t=this.get(id); this.saveCustom(id+"-copy-"+Date.now(), newName||t.name+"（副本）", t.vars); },
  remove(id){ const all=this.load(); delete all[id]; this.saveAll(all); },
  // 导出/导入（安全 JSON，仅模板配置，不含业务数据）
  exportAll(){ const out={ _v7:"template-bundle", presets:this.presets, custom:this.load(), last:this.current() };
    const blob=new Blob([JSON.stringify(out,null,2)],{type:"application/json"}); const a=document.createElement("a");
    a.href=URL.createObjectURL(blob); a.download="v7-templates.json"; a.click(); URL.revokeObjectURL(a.href); },
  importAll(jsonText){ try{ const j=JSON.parse(jsonText); if(j._v7!=="template-bundle") throw new Error("非 V7 模板包");
      const all=this.load(); Object.entries(j.custom||{}).forEach(([id,t])=>all[id]=t); this.saveAll(all);
      if(j.last&&this.get(j.last)) this.applyTheme(j.last); return true; }catch(e){ throw e; } },
};
/* ============================================================
   左侧导航模块布局（显示/隐藏/排序）——独立 localStorage，隔离业务数据。
   与模板/业务数据完全分离；默认按 MODULES 原顺序、全部显示。
   MODULES 在 shell.js（后加载）定义，故此处惰性读取。
   ============================================================ */
const NavLayout = {
  KEY: "v7ops.navLayout",
  _modIds(){ return (typeof MODULES !== "undefined" && Array.isArray(MODULES)) ? MODULES.map(m=>m.id) : []; },
  load(){ try{ return JSON.parse(localStorage.getItem(this.KEY)) || {}; }catch{ return {}; } },
  save(o){ localStorage.setItem(this.KEY, JSON.stringify(o)); },
  order(){ const o=this.load().order; if(Array.isArray(o)&&o.length){ // 过滤掉不存在的模块，补回新增模块
      const known=this._modIds(); const out=o.filter(id=>known.includes(id)); known.forEach(id=>{ if(!out.includes(id)) out.push(id); }); return out; }
    return this._modIds(); },
  hidden(){ return this.load().hidden || {}; },
  // 可见且按自定义排序后的模块 id 列表
  visibleOrderedIds(){ const hid=this.hidden(); return this.order().filter(id=>!hid[id]); },
  reset(){ localStorage.removeItem(this.KEY); },
};
