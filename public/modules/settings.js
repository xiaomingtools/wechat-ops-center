/* ============================================================
   模块 10 · 系统设置中心：整理真实存在的设置入口（只读）
   系统信息 / 页面偏好 / 主题模板 / 显示配置 / 连接状态 / 版本
   不展示虚假的权限管理或写配置能力；模板编辑在「模板设计中心」
   ============================================================ */
const ModuleSettings = {
  render(work){
    const sys=Data.get("systemStatus")||{}, ov=Data.get("overview")||{}, meta=Data.get("meta")||{};
    const lastTpl=TemplateStore.current();
    work.innerHTML=head("系统设置中心","真实存在的能力入口（只读）· 不虚构权限/配置",
      `<button class="btn sm primary" onclick="location.hash='#designer'">✦ 打开模板设计中心</button>`);
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${V7.card("系统信息","版本与运行","",
        `<div class="dr-row"><span class="k">产品</span><span class="v">AI 内容运营中心 V7.0</span></div>
         <div class="dr-row"><span class="k">数据版本</span><span class="v">${V7.esc(sys.dataVersion||meta.dataVersion||"—")}</span></div>
         <div class="dr-row"><span class="k">本地服务</span><span>${Data.sysUp()?V7.badge("ok","运行中"):V7.badge("crit","异常")}</span></div>
         <div class="dr-row"><span class="k">账号</span><span class="v">${V7.esc(ov.account||meta.account||"AI工具研究所")}</span></div>`) }
      ${V7.card("页面偏好 / 显示配置","当前生效模板与布局","",
        `<div class="dr-row"><span class="k">当前模板</span><span class="v">${V7.esc((TemplateStore.get(lastTpl)||{name:lastTpl||'深色科技（默认）'}).name)}</span></div>
         <div class="dr-row"><span class="k">存储方式</span><span class="v muted" style="font-size:11px">独立前端 localStorage（与业务数据隔离，不写 appdata.json）</span></div>
         <div class="dr-row"><span class="k">可编辑</span><span class="v"><button class="btn sm" onclick="location.hash='#designer'">在模板中心调整</button></span></div>`)}
    </div>`;
    work.innerHTML+=`<div class="grid cols-2" style="margin-bottom:14px">
      ${V7.card("主题模板（预设）","","",
        Object.entries(TemplateStore.presets).map(([id,p])=>`<div class="dr-row"><span class="k">${V7.esc(p.name)}</span><span><button class="btn sm ${lastTpl===id?'primary':''}" onclick="TemplateStore.applyTheme('${id}');ModuleSettings.render(document.getElementById('work'))">${lastTpl===id?'✓ 使用中':'使用'}</button></span></div>`).join(''))}
      ${V7.card("现有连接状态","真实接口连通性","",
        `<div class="dr-row"><span class="k">数据服务</span><span>${Data.upstreamOk?V7.badge("ok",Data.source==="cloud"?"云端快照已连接":"本地已连接"):V7.badge("crit","离线")}</span></div>
         <div class="dr-row"><span class="k">公众号后台</span><span>${(ov.wxLoginState||'').includes("LOGGED_IN")?V7.badge("ok","登录正常"):V7.badge("warn",ov.wxLoginLabel||"待核实")}</span></div>
         <div class="dr-row"><span class="k">网站</span><span class="v muted" style="font-size:11px">aitoolyan.com（只读检查在「网站运营」）</span></div>
         <div class="dr-row"><span class="k">最近检查</span><span class="v">${sys.lastHealthyCheck?V7.timeAgo(sys.lastHealthyCheck):"—"}</span></div>`)}
    </div>`;
    // 操作记录（真实：workLog 最近执行 + dataUpdateLog）
    const wl=Data.get("workLog")||[], dul=Data.get("dataUpdateLog")||[];
    work.innerHTML+=`<div class="card"><div class="ch"><h3>操作记录</h3><span class="sub">真实执行台账（只读）</span></div>
      <div class="dr-row"><span class="k">生产执行记录</span><span class="v num">${wl.length} 条</span></div>
      <div class="dr-row"><span class="k">数据更新台账</span><span class="v num">${dul.length} 条</span></div>
      <div class="muted" style="font-size:11px;margin-top:8px">本模块不展示虚假的权限管理或系统配置写入口；所有可调项（模板/主题/布局）在「模板设计中心」以只读预览+本地保存实现。</div></div>`;
  },
};
