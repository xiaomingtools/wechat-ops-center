/* ============================================================
   V7.0 数据加载器：只读拉取真实 appdata 载荷，缓存 + 过期判定
   - 本地 3001：同源 /api/app（真实后端实时 collect）
   - 线上 Vercel：/api/app 不存在时回退公开仓库 raw appdata.json
     （与 V6 线上 /api/data 同口径，数据来自已提交的业务快照，不编造）
   所有模块数据必须来自这里，不得编造；缺失/过期如实标注
   ============================================================ */
const Data = {
  cache: {}, lastFetch: 0, upstreamOk: true, source: "local",
  RAW_DATA: "https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json",
  async api(path){
    const r = await fetch("/api/" + path, { cache: "no-store" });
    if (r.ok) {
      const ct = r.headers.get("content-type") || "";
      if (ct.includes("json")) { this.source = "local"; return r.json(); }
    }
    // 线上 /api/app 404 或未部署：① 优先读部署内同源 /data/appdata.json（数据随部署打包，步骤2）
    if (path === "app") {
      try {
        const rs = await fetch("/data/appdata.json", { cache: "no-store" });
        if (rs.ok) { this.source = "packed"; return await rs.json(); }
      } catch (e) { /* 落下方 raw 兜底 */ }
      // ② raw 兜底（旧部署无打包数据时兼容）
      try {
        const rr = await fetch(this.RAW_DATA, { cache: "no-store" });
        if (rr.ok) { this.source = "cloud"; return await rr.json(); }
      } catch (e) { /* 落下方 UPSTREAM 报错 */ }
    }
    if (r.status === 503) { this.upstreamOk = false; throw new Error("UPSTREAM_503"); }
    this.upstreamOk = false; throw new Error("API_" + path + "_" + r.status);
  },
  async loadApp(){
    const d = await this.api("app");
    this.lastFetch = Date.now(); this.upstreamOk = true;
    this.cache = d; return d;
  },
  async fresh(force){
    if (force || !this.lastFetch || (Date.now()-this.lastFetch > 5*60*1000)) await this.loadApp();
    return this.cache;
  },
  // 数据新鲜度（>48h=过期，如实提示）
  dataStale(){
    const d = this.cache; if(!d) return {stale:true, reason:"尚未加载数据"};
    const h = d.overview?.dataAgeHours; if(h==null) return {stale:false};
    return { stale: h>48, hours:h, latest: d.overview?.latestCheck, label: d.overview?.dataBrief?.latestDataDate };
  },
  get(k){ return this.cache?.[k]; },
  // V6.2 派生：今日应发题。与 auto_schedule_materialize.py 取题规则一致（approved && !produced 最早一条）
  nextTask(){ return ((this.get("topicPipeline")||{}).queue||{}).next || null; },
  // 派生：已上线文章（仅真实 PUBLISHED 回执，FIX-01 口径）
  publishedArticles(){ const a=this.get("articles")||[]; return a.filter(x=>x.webStatus==="PUBLISHED"); },
  // 派生：未来选题（P1-7 修复：按标题去重 + 已上线不再列为"未来"）
  // 口径：只展示尚未上线（status 不含"已上线/PUBLISHED/已发布"）的排期；同一标题只保留一条。
  upcoming(){
    const tw=this.get("thisWeekPlan")||{}; const out=[]; const seen=new Set();
    const isDone=s=>/已上线|PUBLISHED|已发布/i.test(s||"");
    const add=(date,title,status,extra)=>{
      const key=(title||"").trim();
      if(!key || seen.has(key) || isDone(status)) return;  // 去重 + 排除已上线
      seen.add(key); out.push({date:date||"缺失", title:title, status:status||"缺失", ...(extra||{})});
    };
    (tw.upcoming||[]).forEach(u=>add(u.date,u.title,u.status));
    if(tw.today && tw.today.title) add(tw.today.date||"今日",tw.today.title,tw.today.status,{isToday:true});
    if(tw.tomorrow && tw.tomorrow.title) add(tw.tomorrow.date||"明日",tw.tomorrow.title,tw.tomorrow.status,{isTomorrow:true});
    return out;
  },
  // 派生：本地服务是否在运行（兼容历史值 "ok" 与当前值 "RUNNING"）
  sysUp(){ const v=(this.get("systemStatus")||{}).localService||""; return /ok|running|online/i.test(v); },
};
