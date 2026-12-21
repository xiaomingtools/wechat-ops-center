/* Read the existing shared snapshot; never call WeChat or change credentials. */
(function(root){
  'use strict';
  const MAX_AGE=2*60*60*1000, POLL=5*60*1000, COOLDOWN=4*60*60*1000;
  const SOURCES=['/data/appdata.json','https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json'];
  const t=v=>{const x=Date.parse(v||'');return Number.isFinite(x)?x:0};
  function classify(s,now=Date.now(),failed=false){
    const a=s?.authSupervision||{}, state=String(a.wechatBackendAuth||'').toUpperCase(), checked=t(a.lastAuthCheckAt);
    const fresh=checked>0&&now>=checked-5*60000&&now-checked<=MAX_AGE;
    const stamp=checked?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(checked):'无记录';
    const expired=a.needsRescan===true||/^(AUTH_LOST|EXPIRED|WAITING_SCAN|NEED_SCAN|NEEDS_RESCAN|NOT_LOGGED_IN|LOGIN_EXPIRED|QR_REQUIRED|SESSION_EXPIRED|LOGGED_OUT)$/.test(state);
    const common={checked,stamp,stat:/48001|未授权/.test(String(a.officialApiAccess?.datacubeApi||''))?'统计接口未授权（48001）':'统计权限以已有记录为准'};
    if(expired)return {...common,kind:'lost',title:'微信登录：需要授权',detail:fresh?'已检测到登录失效，请在原采集浏览器中重新扫码。':'最近记录提示需要扫码；当前状态还需重新核实。'};
    if(fresh&&!failed&&state==='LOGGED_IN')return {...common,kind:'ok',title:'微信登录：正常',detail:'最近检查确认已登录，无需重复扫码。'};
    if(!checked||failed)return {...common,kind:'unknown',title:'微信登录：无法检查',detail:'未获取有效检查记录，不能判断掉线；请重新读取或确认采集程序状态。'};
    if(!fresh)return {...common,kind:'stale',title:'微信登录：检查超时',detail:'超过两小时没有新检查记录。尚未确认掉线，不必立即扫码。'};
    return {...common,kind:'unknown',title:'微信登录：待确认',detail:'最近检查未能确认登录状态，不把接口限流或统计权限不足误判为掉线。'};
  }
  function best(list){return list.filter(x=>x?.authSupervision&&t(x.authSupervision.lastAuthCheckAt)>0).sort((a,b)=>t(b.authSupervision.lastAuthCheckAt)-t(a.authSupervision.lastAuthCheckAt)||t(b.generated_at)-t(a.generated_at))[0]||null}
  if(typeof module!=='undefined'&&module.exports){module.exports={classify,best};return}
  const doc=root.document, host=doc.getElementById('wx-auth-home');if(!host)return;
  const style=doc.createElement('style');style.textContent=`
  .wx-auth-home{margin:12px 0 18px;border:1px solid #d4dde2;border-left:4px solid #64748b;border-radius:13px;background:#fff;color:#142b36;padding:14px 16px;display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;font:inherit;line-height:1.5;min-width:0}
  .wx-auth-home[data-kind=ok]{border-left-color:#16846c}.wx-auth-home[data-kind=lost]{border-left-color:#d44343}.wx-auth-home[data-kind=stale],.wx-auth-home[data-kind=unknown]{border-left-color:#ce8b15}
  .wx-auth-main{min-width:0;flex:1 1 290px}.wx-auth-title{display:flex;align-items:center;gap:9px;font-weight:750;font-size:15px;color:#142b36}.wx-auth-dot{width:10px;height:10px;border-radius:50%;background:#64748b;flex:none}.wx-auth-home[data-kind=ok] .wx-auth-dot{background:#16846c}.wx-auth-home[data-kind=lost] .wx-auth-dot{background:#d44343}.wx-auth-home[data-kind=stale] .wx-auth-dot,.wx-auth-home[data-kind=unknown] .wx-auth-dot{background:#ce8b15}.wx-auth-meta{font-size:12px;color:#526772;margin-top:4px;overflow-wrap:anywhere}.wx-auth-desc{font-size:13px;color:#364e5a;margin-top:4px}.wx-auth-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.wx-auth-btn{appearance:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;border:1px solid #cbd5db;background:#fff;color:#284a55;border-radius:8px;padding:9px 12px;font:inherit;font-size:13px;text-decoration:none;white-space:normal}.wx-auth-btn.primary{border-color:#137a69;background:#137a69;color:#fff}.wx-auth-btn:hover{filter:brightness(.93)}.wx-auth-btn[hidden]{display:none!important}.wx-auth-btn:disabled{opacity:.6;cursor:wait}.wx-auth-btn:focus-visible{outline:3px solid #23a891;outline-offset:2px}.wx-auth-dialog{box-sizing:border-box;width:min(440px,calc(100vw - 32px));padding:24px;border:1px solid #d4dde2;border-radius:18px;background:#fff;color:#142b36;box-shadow:0 24px 80px #0005;font:inherit;line-height:1.6;z-index:99999}.wx-auth-dialog::backdrop{background:rgba(13,25,34,.58)}.wx-auth-dialog h2{font-size:20px;margin:0 0 10px;color:#142b36}.wx-auth-dialog p{margin:8px 0;color:#405965;font-size:14px}.wx-auth-dialog .wx-auth-actions{margin-top:20px;justify-content:flex-end}.wx-auth-dialog .wx-auth-meta{color:#526772}.wx-auth-home[hidden]{display:none!important}body[data-theme] .wx-auth-home{background:var(--panel,#182738);border-color:var(--border,#354354);color:var(--text,#e1e9f0);border-left-color:#64748b}body[data-theme] .wx-auth-home[data-kind=ok]{border-left-color:#30c39b}body[data-theme] .wx-auth-home[data-kind=lost]{border-left-color:#f36c6c}body[data-theme] .wx-auth-home[data-kind=stale],body[data-theme] .wx-auth-home[data-kind=unknown]{border-left-color:#edb149}body[data-theme] .wx-auth-home .wx-auth-title{color:var(--text,#e1e9f0)}body[data-theme] .wx-auth-home .wx-auth-meta,body[data-theme] .wx-auth-home .wx-auth-desc{color:var(--muted,#a9bdc9)}@media(max-width:640px){.wx-auth-home{margin:8px 0 12px;padding:11px 12px;gap:10px}.wx-auth-main{flex-basis:100%}.wx-auth-actions{width:100%}.wx-auth-actions .wx-auth-btn{flex:1}.wx-auth-dialog .wx-auth-actions{justify-content:stretch}}
  `;doc.head.appendChild(style);
  host.className='wx-auth-home';host.setAttribute('aria-label','微信登录实时检查记录');host.dataset.kind='unknown';
  host.innerHTML='<div class="wx-auth-main" aria-live="polite"><div class="wx-auth-title"><span class="wx-auth-dot" aria-hidden="true"></span><span id="wx-auth-title">微信登录：正在读取</span></div><div class="wx-auth-meta" id="wx-auth-meta">等待读取授权检查记录</div><div class="wx-auth-desc" id="wx-auth-desc"></div></div><div class="wx-auth-actions"><button type="button" class="wx-auth-btn" id="wx-auth-refresh">重新检查</button><button type="button" class="wx-auth-btn primary" id="wx-auth-action" hidden>处理授权</button></div>';
  const dialog=doc.createElement('dialog');dialog.className='wx-auth-dialog';dialog.setAttribute('aria-labelledby','wx-auth-dialog-title');dialog.innerHTML='<h2 id="wx-auth-dialog-title">微信登录提醒</h2><p id="wx-auth-dialog-desc"></p><p class="wx-auth-meta" id="wx-auth-dialog-meta"></p><p id="wx-auth-dialog-hint">历史数据仍可正常读取。请勿把统计 API 未授权或 429 限流误当作掉线。</p><div class="wx-auth-actions"><button type="button" class="wx-auth-btn" id="wx-auth-dismiss">稍后处理</button><button type="button" class="wx-auth-btn" id="wx-auth-dialog-refresh">重新检查</button><a class="wx-auth-btn primary" id="wx-auth-login" href="https://mp.weixin.qq.com/" target="_blank" rel="noopener noreferrer">打开微信后台</a></div>';doc.body.appendChild(dialog);
  const $=id=>doc.getElementById(id);let current=null, running=false, remembered=null;
  // Legacy dashboard badges refer to saved snapshots. Make the distinction visible;
  // use the shared authorization classification in the old header as well.
  function syncLegacy(){
    const pill=$('sysPill');
    if(pill&&current&&!pill.textContent.includes('数据服务离线')){
      const label=current.title+'（检查记录）', desired=current.kind==='ok'?'ok':current.kind==='lost'?'crit':'warn';
      if(pill.textContent.trim()!==label){const dot=doc.createElement('span');dot.className='dot '+desired;pill.replaceChildren(dot,doc.createTextNode(' '+label));}
      pill.title='最后检查：'+current.stamp+'（越南时间）';
    }
    const work=$('work');if(work){const nodes=doc.createTreeWalker(work,NodeFilter.SHOW_TEXT);let n;while((n=nodes.nextNode()))if(n.nodeValue.includes('公众号登录态')&&!n.nodeValue.includes('历史快照'))n.nodeValue=n.nodeValue.replace('公众号登录态','公众号登录态（历史快照）');}
  }
  const legacyPill=$('sysPill'),legacyWork=$('work');
  if(legacyPill||legacyWork){const observer=new MutationObserver(syncLegacy);if(legacyPill)observer.observe(legacyPill,{childList:true,subtree:true,characterData:true});if(legacyWork)observer.observe(legacyWork,{childList:true,subtree:true,characterData:true});}
  const key='wx-auth-reminder-v1';
  function getReminder(){try{return JSON.parse(root.localStorage.getItem(key)||'null')}catch{return remembered}}
  function saveReminder(v){remembered=v;try{root.localStorage.setItem(key,JSON.stringify(v))}catch{}}
  function openReminder(){if(!current||current.kind==='ok')return;const c=current;$('wx-auth-dialog-title').textContent=c.kind==='lost'?'微信登录失效，需要授权':'微信登录检查提醒';$('wx-auth-dialog-desc').textContent=c.detail;$('wx-auth-dialog-meta').textContent='最后检查：'+c.stamp+'（越南时间）';$('wx-auth-login').textContent=c.kind==='lost'?'打开微信后台扫码':'打开微信后台核实';if(!dialog.open&&typeof dialog.showModal==='function')dialog.showModal();else if(!dialog.open)dialog.setAttribute('open','');const fingerprint=c.kind+':'+c.checked;saveReminder({fingerprint,at:Date.now()})}
  function render(c){current=c;syncLegacy();host.dataset.kind=c.kind;$('wx-auth-title').textContent=c.title;$('wx-auth-meta').textContent='最后检查：'+c.stamp+'（越南时间） · '+c.stat;$('wx-auth-desc').textContent=c.detail;$('wx-auth-action').hidden=c.kind==='ok';$('wx-auth-action').textContent=c.kind==='lost'?'立即授权':'查看提醒';if(c.kind==='ok'){if(dialog.open)dialog.close();saveReminder(null);return}const r=getReminder(),fingerprint=c.kind+':'+c.checked;if(!r||r.fingerprint!==fingerprint||Date.now()-r.at>=COOLDOWN)openReminder();else if(dialog.open){$('wx-auth-dialog-desc').textContent=c.detail;$('wx-auth-dialog-meta').textContent='最后检查：'+c.stamp+'（越南时间）'}}
  async function load(url){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);try{const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:ctrl.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(timer)}}
  async function refresh(){if(running)return;running=true;$('wx-auth-refresh').disabled=$('wx-auth-dialog-refresh').disabled=true;try{const results=await Promise.allSettled(SOURCES.map(load));const x=best(results.filter(r=>r.status==='fulfilled').map(r=>r.value));render(classify(x,Date.now(),!x||root.navigator.onLine===false))}catch{render(classify(null,Date.now(),true))}finally{running=false;$('wx-auth-refresh').disabled=$('wx-auth-dialog-refresh').disabled=false}}
  $('wx-auth-refresh').addEventListener('click',refresh);$('wx-auth-dialog-refresh').addEventListener('click',refresh);$('wx-auth-action').addEventListener('click',openReminder);$('wx-auth-dismiss').addEventListener('click',()=>dialog.close());
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)refresh()});root.addEventListener('focus',refresh);setInterval(()=>{if(!doc.hidden)refresh()},POLL);refresh();
})(typeof window!=='undefined'?window:globalThis);
