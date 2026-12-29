'use strict';
const $=id=>document.getElementById(id);
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const a=v=>Array.isArray(v)?v:[];
const value=v=>v===null||v===undefined?'—':typeof v==='number'?v.toLocaleString('zh-CN'):h(v);
const time=v=>{const t=Date.parse(v||'');return Number.isFinite(t)?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t):'未记录';};
const timestampOrDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v:time(v);
const states={ONLINE:['在线','ok'],READY:['部署正常','ok'],OFFLINE:['故障','bad'],RATE_LIMITED:['HTTP 限流','warn'],VERIFIED:['草稿接口可用','ok'],UNAUTHORIZED:['API 未授权','bad'],LOGGED_IN:['登录已核验','ok'],NEEDS_SCAN:['需要扫码','bad'],WAITING_SCAN:['等待扫码','warn'],VERIFY_PENDING:['等待真实核验','warn'],NETWORK_ERROR:['网络检测异常','warn'],PLATFORM_LIMITED:['平台访问受限','warn'],BROWSER_ERROR:['浏览器检测异常','warn'],UNKNOWN:['未核验',''],UNVERIFIED:['未核验',''],PUBLISHED:['已上线','ok'],DRAFT_VERIFIED:['草稿已核验','ok'],NOT_FOUND:['未找到发表记录','warn'],QUEUED:['待生产','info'],PRODUCED:['队列已标记生产','info'],FAILED:['失败','bad'],BLOCKED:['被阻断','bad'],PENDING:['待处理','warn'],IN_PROGRESS:['进行中','info'],MISSING:['文件缺失','warn'],READ_ERROR:['读取异常','bad']};
const pill=(s,override)=>{const [t,c]=states[s]||['未核验',''];return '<span class="pill '+c+'">'+h(override||t)+'</span>';};
const wxPub=r=>r.published==='PUBLISHED'?pill('PUBLISHED','已发表'):pill(r.published);
const empty=(text)=>'<div class="empty">'+h(text)+'</div>';
const card=(title,body,link='',sub='')=>'<section class="card"><div class="cardhead"><div><h2>'+h(title)+'</h2>'+(sub?'<p class="sub">'+h(sub)+'</p>':'')+'</div>'+link+'</div>'+body+'</section>';
const jump=(route,label)=>'<a href="#'+route+'">'+h(label)+' →</a>';
const page=(title,sub)=>'<section class="pagetitle"><div><h1>'+h(title)+'</h1><p class="sub">'+h(sub)+'</p></div><div class="datechip">'+h(data?.today||'未同步')+' · 越南</div></section>';
const metric=(name,m)=>'<div class="metric"><div class="name">'+h(name)+'</div><strong>'+value(m?.value)+'</strong><small>'+h(m?.source||'未取得数据')+' · '+h(m?.at?timestampOrDate(m.at):'日期未知')+'</small></div>';
const stamps=(r)=>'<div class="stages">'+[['网站正文',r.web],['长图文草稿',r.news],['贴图草稿',r.pic]].map(([n,s])=>'<div class="stage"><small>'+n+'</small>'+pill(s)+'</div>').join('')+'</div>';
const task=r=>'<article class="task"><h3>'+h(r.title)+'</h3><p class="sub">'+h(r.productionDate?'生产日 '+r.productionDate+(r.businessDate?' · 内容日 '+r.businessDate:' · 内容日未登记'):'内容日 '+r.date)+(r.template?' · 模板 '+h(r.template):'')+'</p>'+stamps(r)+(r.published?'<p class="sub">公众号发表 '+(r.published==='PUBLISHED'?'已发表':'独立核验：'+(states[r.published]?.[0]||'未知'))+'</p>':'')+'</article>';
const row=(title,detail,badge='')=>'<div class="lineitem"><div><h3>'+h(title)+'</h3><p>'+h(detail)+'</p></div>'+badge+'</div>';
const navs=[['dashboard','总览','⌂'],['production','生产','◫'],['assets','内容','▤'],['analytics','数据','▥'],['review','复盘','↻'],['monitoring','系统','⚙']];
const aliases={planning:'production',loop:'production',wechat:'assets',website:'assets',automation:'monitoring',settings:'monitoring',profile:'analytics'};
let data=null, loading=false, disconnected=false, actionBusy=false, actionMessage='', filter='all', search='';
const route=()=>{let k=location.hash.slice(1).split('?')[0]||'dashboard';return aliases[k]|| (navs.some(x=>x[0]===k)?k:'dashboard');};
function statusCards(){
 const d=data;return '<div class="statusgrid">'+[
 ['本地经营中心',disconnected?'UNKNOWN':d.server,disconnected?'连接断开，之前的数据仅为历史':'实时读取本地后台 · '+time(d.checkedAt)],
 ['云端 API 网关',d.cloud.state,'正式站 '+(states[d.cloud.site]?.[0]||'未知')+' · 草稿接口 '+(states[d.cloud.draft]?.[0]||'未知')+' · '+time(d.cloud.checkedAt)],
 ['微信后台会话',d.auth.state,'浏览器探测 '+time(d.auth.checkedAt)+'，与草稿 API 独立']
 ].map(([n,s,t])=>'<div class="statuscard"><div class="label">'+n+pill(s)+'</div><div class="desc">'+h(t)+'</div></div>').join('')+'</div>';
}
function graph(trend){
 if(!trend?.length)return empty('暂无真实逐日粉丝记录');
 const max=Math.max(1,...trend.map(x=>x.value));
 return '<div class="bargraph" aria-label="粉丝逐日总量">'+trend.map(x=>'<div class="barcol"><strong>'+value(x.value)+'</strong><i style="height:'+Math.max(0,Math.min(78,x.value/max*78))+'%"></i><small>'+h(x.day.slice(-5))+'</small></div>').join('')+'</div>';
}
function channels(rows){return rows?.length?rows.map(x=>'<div class="hbar"><span>'+h(x.label)+'</span><div class="track"><div class="fill" style="width:'+Math.max(0,Math.min(100,x.value))+'%"></div></div><b>'+value(x.value)+'%</b></div>').join(''):empty('最近快照没有渠道占比数据');}
function priority(){
 const d=data;
 if(disconnected)return ['本地后台连接异常','旧数据不能作为当前状态，刷新后重新核验。','monitoring','查看系统'];
 if(d.auth.state==='NEEDS_SCAN'||d.auth.state==='WAITING_SCAN')return ['微信公众号需要恢复登录','在此 Windows 电脑使用原有扫码流程，登录成功后由浏览器探测确认。','monitoring','恢复登录'];
 if(['NETWORK_ERROR','PLATFORM_LIMITED','BROWSER_ERROR'].includes(d.auth.state)||d.auth.state==='VERIFY_PENDING'||d.auth.state==='UNKNOWN')return ['先核验公众号后台会话','当前不能确认登录，网络异常或旧记录不代表账号过期。','monitoring','核验登录'];
 if(d.pending.length)return ['有 '+d.pending.length+' 项草稿需要人工确认','网站上线不代表公众号已发表。已发表的历史记录不会列入待确认清单。','assets','查看草稿'];
 return ['检查今日三端交付','按真实生产回执确认进度，缺失记录不视为已完成。','production','查看生产'];
}
function summary(){
 const d=data, m=d.metrics, todayTasks=d.production.tasks.filter(x=>x.productionDate===d.today), todays=d.articles.filter(x=>x.date===d.today), p=priority();
 return page('经营总览','今日待办、三端交付、经营数据，一处判断。')+statusCards()+'<section class="hero"><div><h2>'+h(p[0])+'</h2><p>'+h(p[1])+'</p></div><a class="btn" href="#'+p[2]+'">'+p[3]+' →</a></section>'+
 '<div class="metrics">'+metric('公众号粉丝',m.follower)+metric('近30天读者',m.reader30)+metric('昨日阅读',m.yesterday)+metric('待确认发表', {value:d.coverage.draft?d.pending.length:null,source:'已核验草稿回执；非实时草稿箱',at:d.coverage.publicationCheckedAt})+'</div>'+
 '<div class="grid2">'+card('今日三端交付',todayTasks.length?todayTasks.map(task).join(''):todays.length?todays.map(task).join(''):empty('今日尚无可核验生产记录。历史记录不计入今日。'),jump('production','查看生产'),d.production.generatedAt?'聚合时间 '+time(d.production.generatedAt):'生产聚合未取得')+
 card('需要处理',d.pending.length?d.pending.slice(0,4).map(r=>row(r.title,'内容日 '+r.date+' · 草稿已核验，发表状态待确认',pill('UNVERIFIED','待确认'))).join(''):empty(d.coverage.draft?'未发现已核验且待确认的草稿回执；不代表实时草稿箱为空。':'草稿回执目录未取得。'),jump('assets','全部内容'))+'</div>'+
 '<div class="grid2 equal">'+card('粉丝趋势',graph(m.trend),jump('analytics','经营数据'),'最近实际采集日 '+(m.snapshotDate||'未知'))+card('近30天流量来源',channels(m.channels),'','以后台快照为准')+'</div>';
}
function production(){
 const d=data,p=d.production;
 return page('内容生产','队列计划、三端回执和模板登记分开呈现。')+'<div class="metrics">'+metric('回执总数',{value:p.summary.total,source:'生产聚合',at:p.generatedAt})+metric('三端核验通过',{value:p.summary.verified,source:'生产聚合',at:p.generatedAt})+metric('模板已登记',{value:p.templateCount,source:'本机登记库 · 目标 30 套'})+metric('待产队列',{value:p.queueAvailable?p.schedules.filter(x=>x.state==='QUEUED').length:null,source:'现有排班记录'})+'</div>'+
 (p.date&&p.date!==d.today?'<div class="notice">最新生产聚合业务日为 '+h(p.date)+'，不是今天。以下为历史记录，不能当作今日交付。</div>':'')+
 card('最近生产回执',p.tasks.length?p.tasks.map(task).join(''):empty('未发现生产回执聚合。不会用旧进度条冒充已完成。'),'','生产日与内容日分别展示')+
 card('排班队列',p.schedules.length?p.schedules.map(x=>row(x.title,'计划生产日 '+x.date,pill(x.state))).join(''):empty(p.queueAvailable?'队列中没有可识别的排班条目。':'排班文件未取得。'),'','只读现有队列')+
 card('生产异常',p.errors.length?p.errors.map(x=>row(x.code||'异常记录','来源：生产聚合',pill(x.level==='crit'?'FAILED':'UNKNOWN'))).join(''):empty('未发现可展示的异常记录，不代表所有环节已验收。'));
}
function content(){
 const d=data;
 const all=d.articles.filter(r=>!search||r.title.includes(search)||r.date.includes(search)).filter(r=>filter==='all'||(filter==='pending'&&r.news==='DRAFT_VERIFIED'&&r.published!=='PUBLISHED')||(filter==='web'&&r.web==='PUBLISHED')||(filter==='wx'&&r.published==='PUBLISHED'));
 const cell=(s,label,at)=>pill(s,label)+(at?'<br><span class="source">核定 '+time(at)+'</span>':'');
 const body=all.length?'<div class="tablewrap"><table><thead><tr><th>内容日</th><th>文章</th><th>网站</th><th>长图文</th><th>贴图</th><th>公众号发表</th></tr></thead><tbody>'+all.map(r=>'<tr><td>'+h(r.date)+'</td><td class="title">'+h(r.title)+(r.url?'<br><a class="source" href="'+h(r.url)+'" target="_blank" rel="noopener noreferrer">查看网站原文</a>':'')+'</td><td>'+cell(r.web,r.uploadWebAt?'上线已核定':null,r.uploadWebAt)+'</td><td>'+cell(r.news,r.uploadNewsAt?'上传已核定':null,r.uploadNewsAt)+'</td><td>'+cell(r.pic,r.uploadPicAt?'上传已核定':null,r.uploadPicAt)+'</td><td>'+wxPub(r)+'</td></tr>').join('')+'</tbody></table></div>':empty('没有匹配的已读取记录。');
 return page('内容台账','上传完成即刻核定并留痕（显示核定时间）；公众号发表由 23:00 独立检测。')+
 (d.coverage.publicationFresh?'':'<div class="notice">公众号发表状态近期未核验。历史已发表记录仍保留，其他记录不能推断为已发表或未发表。最近核验：'+h(time(d.coverage.publicationCheckedAt))+'</div>')+
 card('内容记录 · '+all.length+' 项','<div class="toolbar"><input id="search" type="search" placeholder="搜索标题或日期" value="'+h(search)+'"><select id="filter" aria-label="筛选内容">'+[['all','全部内容'],['pending','待确认发表'],['web','网站已上线'],['wx','公众号已发表']].map(([x,t])=>'<option value="'+x+'" '+(x===filter?'selected':'')+'>'+t+'</option>').join('')+'</select></div>'+body);
}
function analytics(){
 const m=data.metrics;
 return page('经营数据','每个指标保留实际采集日期；没有数据不填零。')+'<div class="metrics">'+metric('公众号粉丝',m.follower)+metric('近30天读者',m.reader30)+metric('昨日阅读',m.yesterday)+metric('本周阅读',m.weekly)+'</div>'+
 '<div class="grid2 equal">'+card('粉丝变化',graph(m.trend),'','后台逐日粉丝记录')+card('流量来源',channels(m.channels),'','最近后台快照 '+(m.snapshotDate||'未取得'))+'</div>'+
 card('盈利经营','<div class="grid2 equal"><div class="task"><h3>流量主</h3>'+pill('UNKNOWN')+'<p class="sub">实际开通资格、收入待官方后台确认。</p></div><div class="task"><h3>夸克网盘拉新</h3>'+pill('UNKNOWN')+'<p class="sub">实际拉新、佣金及结算待真实记录。</p></div></div><p class="source">未读取到可核验收入数据，不将未接入记为 0 元或宣称具备开通资格。</p>');
}
function review(){
 const r=data.review;return page('经营复盘','用已有周报、决议和内容计划，不自动生成虚假经营结论。')+
 card('最新周度调整决议',r.decisions.length?r.decisions.map(x=>'<div class="task"><h3>'+h(x.name)+'</h3><p class="sub">'+h(x.action||'未填写动作')+'</p><p class="sub">验收指标：'+h(x.acceptance||'未登记')+' · '+h(x.priority||'')+' '+h(x.status||'')+'</p></div>').join(''):empty('未读取到周度决议。'),'','周期 '+(r.period||'未知')+' · '+time(r.generatedAt))+
 card('下周内容计划',r.plan.length?r.plan.map(x=>row(x.title,x.day+' · 验收：'+(x.metric||'未登记'))).join(''):empty('未读取到内容排班计划。'),'','下一周期 '+(r.nextPeriod||'未登记'));
}
function monitoring(){
 const d=data, scan=d.scan, auth=d.auth;
 const text=scan.running?(scan.phase==='SCAN_RUNNING'?'原有扫码浏览器正在运行，请用手机微信完成确认。':'真实登录检查正在运行，请等待。'):scan.phase==='VERIFY_PENDING'?'扫码流程已结束，正在等待真实核验。':scan.phase==='FAILED'?'上一次扫码或核验进程未成功结束，请按需重新操作。':scan.phase==='BUSY'?'检测到已有采集/扫码进程；未重复启动。':'仅使用原有浏览器配置与检测脚本，手机确认后须以真实采集探测为准。';
 const canScan=!disconnected&&!actionBusy&&!scan.running&&auth.state!=='LOGGED_IN';
 const buttons='<div class="actions"><button class="btn" id="scan" '+(!canScan?'disabled':'')+'>重新扫码登录</button><button class="btn secondary" id="verify" '+(disconnected||actionBusy||scan.running?'disabled':'')+'>核验登录状态</button><a class="btn secondary" href="https://mp.weixin.qq.com/" target="_blank" rel="noopener noreferrer">打开微信官方后台</a></div>';
 return page('系统与授权','本地服务、云端网关和真实网页登录分别核验。')+statusCards()+
 card('微信公众号登录',pill(auth.state)+'<p class="sub">实际探测 '+h(time(auth.checkedAt))+' · '+h(text)+'</p>'+(actionMessage?'<div class="notice info">'+h(actionMessage)+'</div>':'')+buttons,'','本机专用；不会上传或展示二维码、Cookie 或凭据')+
 card('数据源完整性',d.health.sources.length?d.health.sources.map(x=>row(x.source,'只读检查',pill(x.status))).join(''):empty('本轮已核查的核心文件没有读取错误。未检出的业务字段仍为未知。'),'','最近数据更新记录 '+time(d.health.latestUpdate))+
 card('同步与回传',row('最近粉丝采集',time(d.health.lastDataCapture))+row('最近生产聚合同步',time(d.production.lastSync))+row('最近公众号发表核验',time(d.coverage.publicationCheckedAt))+row('云端后台直接核验','未核验；云端巡检不接触本地浏览器会话'))+
 card('历史版本与操作边界','<p class="sub">现有自动生产、守护、采集、发表安全边界未改变。V8 只接管经营界面及只读聚合，旧版完整保留。</p><p><a href="/index-v7.html">打开原有后台备用入口</a></p>');
}
function render(){
 const r=route(), label=navs.find(x=>x[0]===r)?.[1]||'总览';$('crumb').textContent=label;
 $('menu').innerHTML=navs.map(([x,y,i])=>'<a class="navitem '+(r===x?'active':'')+'" href="#'+x+'" '+(r===x?'aria-current="page"':'')+'><span class="ic" aria-hidden="true">'+i+'</span>'+y+'</a>').join('');
 $('loadstatus').textContent=disconnected?'未连接本地后台':data?'数据读取 '+time(data.checkedAt).split(' ').at(-1):'读取本地数据…';
 if(!data){$('app').innerHTML=page('经营中心','正在连接本地真实数据源')+empty(disconnected?'本地后台未能连接，点击刷新重试。':'正在读取…');return;}
 $('app').innerHTML=(disconnected?'<div class="notice bad">后台请求失败，下列内容为上次读取的历史快照，不能作为当前状态。</div>':'')+({dashboard:summary,production,assets:content,analytics,review,monitoring}[r])();
 if(r==='assets'){ $('filter')?.addEventListener('change',e=>{filter=e.target.value;render()});$('search')?.addEventListener('change',e=>{search=e.target.value.trim();render()});}
 if(r==='monitoring'){ $('scan')?.addEventListener('click',()=>authAction('scan'));$('verify')?.addEventListener('click',()=>authAction('verify')); }
}
async function api(path,opts={}){
 const c=new AbortController(), timeout=setTimeout(()=>c.abort(),10000);
 try{const r=await fetch(path,{...opts,cache:'no-store',redirect:'error',signal:c.signal});if(!r.headers.get('content-type')?.includes('application/json'))throw Error('BAD_RESPONSE');return {ok:r.ok,json:await r.json()};}finally{clearTimeout(timeout);}
}
async function load(){
 if(loading)return;loading=true;$('refresh').disabled=true;
 try{const r=await api('/api/v8/state?read='+Date.now());if(!r.ok||r.json.schema!=='wechat_ops_v8')throw Error('BAD_STATE');data=r.json;disconnected=false;}
 catch{disconnected=true;}
 finally{loading=false;$('refresh').disabled=false;render();}
}
async function authAction(kind){
 if(actionBusy||disconnected||location.origin!=='http://localhost:3001'||window.top!==window.self)return;
 actionBusy=true;actionMessage='已请求本机原有流程，正在等待回应。';render();
 try{const r=await api('/api/v8/auth/'+kind,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});const status=r.json.phase;actionMessage=({STARTED:'本机流程已开始，请等待真实探测结果。',BUSY:'已有采集、扫码或检测进程，未重复启动。',BACKOFF:'请等待60秒后再尝试。',UNAVAILABLE:'原有 Python、脚本或接口不可用，请检查本机安装。'})[status]||'请求未获确认，不视为登录成功。';}
 catch{actionMessage='本地授权接口不可达，没有确认任何登录结果。';}
 finally{actionBusy=false;await load();}
}
$('refresh').addEventListener('click',load);window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});render();load();setInterval(()=>{if(!document.hidden&&!actionBusy&&!(route()==='assets'&&document.activeElement===$('search')))load()},20000);

// Local V7 service worker cached generic API responses; V8 must never present cached state.
if(location.origin==='http://localhost:3001'&&'serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.filter(r=>r.scope===location.origin+'/'&&[r.active,r.waiting,r.installing].filter(Boolean).some(w=>new URL(w.scriptURL).pathname==='/sw.js')).map(r=>r.unregister()))).catch(()=>{});}
