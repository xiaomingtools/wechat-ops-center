import fs from 'node:fs';
import path from 'node:path';

const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const str=v=>typeof v==='string'?v.slice(0,600):'';
const num=v=>v===null||v===undefined||v===''||typeof v==='boolean'?null:Number.isFinite(Number(String(v).replace(/,/g,'')))?Number(String(v).replace(/,/g,'')):null;
const inSet=(v,values)=>values.includes(v)?v:'UNKNOWN';
const norm=v=>str(v).normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase();
export const businessDay=(n=Date.now())=>new Date(n+7*3600000).toISOString().slice(0,10);
export function timestamp(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(v)||!/(Z|[+-]\d{2}:?\d{2})$/i.test(v))return null;const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toISOString():null;}
export const fresh=(v,n=Date.now(),mins=75)=>{const t=timestamp(v);return !!t&&Date.parse(t)<=n&&n-Date.parse(t)<=mins*60000;};
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:null;
export function authState(auth,session,now=Date.now()){
 const at=timestamp(auth?.checked_at), st=timestamp(session?.at);
 const a=String(auth?.state||'').toUpperCase(), s=String(session?.state||'').toUpperCase();
 const invalid=['LOGIN_EXPIRED','NEEDS_REFRESH','NEEDS_SCAN','NEEDS_RESCAN','LOGGED_OUT','NOT_LOGGED_IN','QR_REQUIRED','SESSION_EXPIRED','AUTH_LOST','EXPIRED'];
 if(s==='WAITING_SCAN'&&fresh(st,now)&&(!at||Date.parse(st)>Date.parse(at))) return {state:'WAITING_SCAN',checkedAt:st};
 if(!fresh(at,now)) return {state:'UNKNOWN',checkedAt:at,historical:a||null};
 if(s==='LOGGED_IN'&&fresh(st,now)&&Date.parse(st)>Date.parse(at)&&a!=='LOGGED_IN')return {state:'VERIFY_PENDING',checkedAt:at};
 return {state:invalid.includes(a)?'NEEDS_SCAN':inSet(a,['LOGGED_IN','WAITING_SCAN','NETWORK_ERROR','PLATFORM_LIMITED','BROWSER_ERROR']),checkedAt:at};
}
function reader(root){
 const checks=[];
 function json(relative,{optional=false,base=root}={}){
  try{const p=path.join(base,relative);const info=fs.statSync(p);if(!info.isFile()||info.size>20*1024*1024)throw Error('INVALID_FILE');
   const data=JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));if(data===null||typeof data!=='object')throw Error('INVALID_JSON');
   return data;
  }catch(e){if(!optional)checks.push({source:relative,status:e.code==='ENOENT'?'MISSING':'READ_ERROR'});return null;}
 }
 function files(relative,re){
  try{return fs.readdirSync(path.join(root,relative)).filter(x=>re.test(x)).sort();}
  catch(e){checks.push({source:relative,status:e.code==='ENOENT'?'MISSING':'READ_ERROR'});return null;}
 }
 function latest(relative,re){const names=files(relative,re);if(!names?.length)return {data:null,name:null};const name=names.at(-1);return {data:json(relative+'/'+name),name};}
 function dated(relative,re=/^\d{4}-\d{2}-\d{2}\.json$/){const names=files(relative,re);const records=new Map((names||[]).map(f=>[f.slice(0,10),json(relative+'/'+f)]));return {available:names!==null&&[...records.values()].every(Boolean),records};}
 return {json,files,latest,dated,checks};
}
function verifiedDraft(x){return x&&['UPLOADED_VERIFIED','DRAFT_VERIFIED'].includes(x.status)&& (x.checks?.all_pass===true||x.checks_all_pass===true);}
function matching(record, title, unique, identity){if(!record)return null;const id=record.topic_id||record.article_id;if(identity&&id)return identity===id?record:null;const rt=norm(record.title||record.draft_title||record.topic_title);return rt?rt===norm(title)?record:null:unique?record:null;}
function exactPub(records, day, title, unique){
 const byDay=arr(records).filter(x=>date(x.date||x.business_date)===day);
 const exact=byDay.filter(x=>norm(x.draft_title||x.title)&&norm(x.draft_title||x.title)===norm(title));
 return exact.length===1?exact[0]:unique&&byDay.length===1&&!norm(byDay[0].draft_title||byDay[0].title)?byDay[0]:null;
}
const pubLabel=(p,pubNow)=>p?.wx_state==='PUBLISHED'?'PUBLISHED':pubNow&&p?.wx_state==='NOT_FOUND'?'NOT_FOUND':'UNVERIFIED';
function stage(x,kind){if(!x)return 'UNKNOWN';if(kind==='web')return x.status==='PUBLISHED'&&timestamp(x.verified_at||x.checked_at)?'PUBLISHED':inSet(x.status,['FAILED','BLOCKED','PENDING','IN_PROGRESS']);
 if(verifiedDraft(x))return 'DRAFT_VERIFIED';return inSet(x.status,['FAILED','BLOCKED','PENDING','IN_PROGRESS']);}
function safeUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&['aitoolyan.com','www.aitoolyan.com','tool-archive.pages.dev'].includes(u.hostname)&&!u.username&&!u.password?u.origin+u.pathname:null;}catch{return null;}}
const metric=(value,source,at)=>({value:num(value),source,at:timestamp(at)||date(at)||null});
function channelMap(data){return Object.entries(obj(data)).map(([label,v])=>({label:str(label),value:num(typeof v==='string'?v.replace('%',''):v)})).filter(x=>x.label&&x.value!==null&&x.value>=0&&x.value<=100);}
export function buildState(root,project,{now=Date.now(),cloud=null,scan={},app=null}={}){
 // 云端模式：无本地 10_运营数据，用推送快照 appdata.json 同源映射出本地目录数据。
 if(app&&typeof app==='object'&&app.overview){
  const a=app;
  const pub={articles:(a.articles||[]).map(x=>({date:x.date,title:x.title,draft_title:x.title,wx_state:x.wxStatus||'UNVERIFIED',wx_published_at:x.wxPublishedAt})),lastVerifiedAt:a.wxSync?.lastVerifiedAt||null};
  const authRaw={state:(a.authSupervision?.wechatBackendAuth||'').toUpperCase()};
  const homeHome={};
  if(a.overview&&Number.isFinite(a.overview.yesterdayReads))homeHome['昨日阅读人数']=a.overview.yesterdayReads;
  const snap={home:homeHome,user_analysis_daily:a.userTrend,content_analysis_30d:{readers_total:a.overview?.totalReaders30d,channels:a.wrChannels}};
  const week={data:{reads:{this_week:a.overview?.wrThisWeek},generated_at:a.latestResolution?.generated_at},name:(a.latestDailyBrief?.date||'').slice(0,10)};
  const resolution={data:a.latestResolution};
  const contentPlan={data:a.latestContentPlan};
  const loop=a.productionLoop;
  const web={records:new Map((a.publishHistory||[]).filter(x=>x.outcome==='PUBLISHED').map(x=>[x.date,{title:x.title,outcome:'PUBLISHED',url:x.websiteUrl,checked_at:x.generated_at||x.date}])),available:(a.publishHistory||[]).length>0};
  const draft={records:new Map(),available:true};
  const pic={records:new Map(),available:true};
  const follower=null,sd=snap,snapDate=null;
  const uv=new Map(),calib=null,webLive404=new Set();
  const tasks=arr(loop?.today_tasks).map(t=>{
   const r=obj(t.receipt);
   return {productionDate:date(t.produce_date||loop.today),businessDate:date(r.business_date||t.business_date),title:str(r.title||t.topic_title),template:str(r.template?.template_id),web:stage(r.site,'web'),news:stage(r.wechat_news_draft,'draft'),pic:stage(r.wechat_newspic_draft,'draft'),url:null};
  }).filter(x=>x.title);
  const metrics={follower:{value:typeof a.overview?.followers==='number'?a.overview.followers:null,source:'appdata overview',at:timestamp(a.generated_at)},reader30:{value:typeof a.overview?.totalReaders30d==='number'?a.overview.totalReaders30d:null,source:'appdata overview',at:timestamp(a.generated_at)},yesterday:{value:typeof a.overview?.yesterdayReads==='number'?a.overview.yesterdayReads:null,source:'appdata overview',at:timestamp(a.generated_at)},weekly:{value:typeof a.overview?.wrThisWeek==='number'?a.overview.wrThisWeek:null,source:'appdata overview',at:timestamp(a.generated_at)},snapshotDate:null,trend:arr(a.userTrend).map(x=>({day:str(x.date),value:num(x.total)})).filter(x=>x.day&&x.value!==null).slice(-14),channels:channelMap(snap.content_analysis_30d?.channels||{})};
  const pubNow=fresh(pub?.lastVerifiedAt,now)&&authRaw.state==='LOGGED_IN';
  const browser={state:inSet(authRaw.state,['LOGGED_IN','WAITING_SCAN','NETWORK_ERROR','PLATFORM_LIMITED','BROWSER_ERROR']),checkedAt:timestamp(a.authSupervision?.lastAuthCheckAt)};
  // 云端内容台账：一天一期一行，三端（网站/长图文/贴图）与公众号发表各自一列，与本地口径一致
  const cloudArticles=arr(a.articles).filter(x=>date(x.date)&&norm(x.title)).map(x=>{
    const day=x.date;
    const webSt=x.webStatus==='PUBLISHED'?'PUBLISHED':(x.webStatus||'UNKNOWN').toUpperCase();
    const pubLabel=pubNow&&x.wxStatus==='PUBLISHED'?'PUBLISHED':(x.wxStatus==='PUBLISHED'?'PUBLISHED':(x.wxStatus||'UNKNOWN').toUpperCase());
    return {date:day,title:str(x.title),category:str(x.category),source:['appdata'],web:webSt,news:(x.draftStatus||'UNKNOWN').toUpperCase(),pic:(x.draftStatus||'UNKNOWN').toUpperCase(),published:pubLabel,webAt:timestamp(x.verifiedAt),newsAt:timestamp(x.verifiedAt),wxAt:timestamp(x.wxPublishedAt),url:safeUrl(x.websiteUrl),template:str(x.articleId||x.id)};
  }).sort((p,q)=>q.date.localeCompare(p.date)||p.title.localeCompare(q.title));
  const cloudPending=cloudArticles.filter(r=>r.news==='DRAFT_VERIFIED'&&r.published!=='PUBLISHED');
  return {schema:'wechat_ops_v8',server:'ONLINE',checkedAt:new Date(now).toISOString(),today:businessDay(now),auth:browser,scan:{phase:str(scan.phase)||'IDLE',running:!!scan.running},cloud:cloud&&fresh(cloud.checked_at,now,130)&&cloud.schema==='wechat_cloud_health_v1'?{state:inSet(cloud.gateway,['ONLINE','OFFLINE','RATE_LIMITED']),site:inSet(cloud.site,['READY','OFFLINE']),draft:inSet(cloud.draft,['VERIFIED','RATE_LIMITED','UNAUTHORIZED']),checkedAt:timestamp(cloud.checked_at)}:{state:'UNKNOWN',site:'UNKNOWN',draft:'UNKNOWN',checkedAt:null},metrics:metrics,articles:cloudArticles,pending:cloudPending,coverage:{manifest:false,web:web.available,draft:draft.available,pic:pic.available,publish:!!pub,publicationCheckedAt:timestamp(pub?.lastVerifiedAt),publicationFresh:pubNow},production:{date:date(loop?.today),generatedAt:timestamp(loop?.generated_at),tasks,schedules:arr(loop?.schedule_7d).map(q=>({date:date(q.date),title:str(q.title||q.topic_title),state:q.status==='approved'?'QUEUED':'UNKNOWN'})).filter(x=>x.date&&x.title),queueAvailable:!!a.topicPipeline,templateCount:null,taxonomyAvailable:false,errors:arr(loop?.exceptions).map(x=>({level:inSet(x.level,['crit','warn','info']),code:str(x.code)})),summary:{total:num(loop?.summary?.receipts_total),verified:num(loop?.summary?.receipts_verified)},lastSync:timestamp(loop?.sync?.finished_at)},review:{week:week.name,period:str(resolution.data?.period),nextPeriod:str(resolution.data?.next_period),generatedAt:timestamp(resolution.data?.generated_at),decisions:arr(resolution.data?.resolutions).map(x=>({name:str(x.name),action:str(x.action),acceptance:str(x.acceptanceMetric),priority:str(x.priority),status:str(x.status)})),plan:arr(contentPlan.data?.plan?.schedule).map(x=>({day:str(x.day),title:str(x.title||x.topic),metric:str(x.verifyMetric)}))},health:{sources:[{source:'appdata.json',status:'OK'}],latestUpdate:timestamp(a.generated_at),latestCollectResult:null,lastDataCapture:timestamp(a.authSupervision?.lastSuccessCollectAt)},revenue:{trafficMaster:'UNKNOWN',quarkPullNew:'UNKNOWN',income:null}};
 }
 const d=reader(root), base='10_运营数据/', today=businessDay(now);
 const man=d.json('00_总控/WEBSITE_TUTORIAL_MANIFEST.json'), web=d.dated(base+'web_tutorials'), draft=d.dated(base+'daily_drafts'), pic=d.dated(base+'daily_drafts',/^\d{4}-\d{2}-\d{2}_newspic\.json$/);
 const pub=d.json(base+'wx_publish_state.json'), auth=d.json(base+'wx_session/auth_status.json'), session=d.json(base+'wx_session/status.json');
 const browser=authState(auth,session,now), pubNow=fresh(pub?.lastVerifiedAt,now)&&browser.state==='LOGGED_IN';
 const follower=d.json(base+'follower_watch.json'), snap=d.latest(base+'wechat_backend',/^snapshot-\d{4}-\d{2}-\d{2}\.json$/), sd=snap.data||{}, snapDate=snap.name?.slice(9,19)||null;
 const home=obj(sd.home), analysis=obj(sd.content_analysis_30d), week=d.latest(base+'weekly_review',/^\d{4}-\d{2}-\d{2}\.json$/);
 const resolution=d.latest(base+'weekly_resolution',/^\d{4}-\d{2}-\d{2}\.json$/), contentPlan=d.latest(base+'content_plan',/^\d{4}-\d{2}-\d{2}\.json$/);
 const queue=d.json(base+'auto_schedule/production_queue.json'), loop=d.json(base+'_shared/production_loop.json');
 // 三端全核实测（ledger_recalibrate.py）：无网站回执但已 HTTP 404 实测的日期 = 未上线，不显示含糊的「未核验」
 const calib=d.json(base+'ledger_recalibration/report_'+today+'.json',{optional:true});
 const webLive404=new Set(arr(calib?.web_http_non_200).filter(x=>x.status===404).map(x=>x.date));
 // 上传完成即刻核定的留痕（upload_post_verify.py 在上传同一条指令内写入）：网站直接展示「已核定上传」
 const uvFiles=d.files(base+'upload_verify',/^ledger_\d{4}-\d{2}-\d{2}\.json$/);
 const uv=new Map((uvFiles||[]).map(f=>[f.slice(7,17),d.json(base+'upload_verify/'+f)]).filter(([,v])=>v));
 const taxonomy=d.json(base+'_shared/topic_taxonomy_v1.json',{optional:true}), templates=d.json(base+'_shared/visual_templates_30.json',{optional:true});
 const registry=Array.isArray(templates)?templates:arr(templates?.templates||templates?.items); const templateSet=new Set(registry.map(t=>str(t.template_id||t.id)).filter(x=>/^T(0[1-9]|[12][0-9]|30)$/.test(x)));
 const rows=new Map();
 function add(day,title,item={}){
  if(!date(day)||!norm(title))return;
  // 一天一期三端：同一天的网站/长图文/贴图/发表必须并到同一行，各自一列验收，
  // 不再按「日期+完整标题」拆成三行导致每行都有两列「未核验」（owner 2026-12-29 纠偏）。
  const identity=str(item.identity);
  let k=day;
  const existing=rows.get(k);
  if(existing&&identity&&existing.identity&&existing.identity!==identity)k=day+'#'+identity;
  if(!rows.has(k))rows.set(k,{date:day,title:str(title),category:'',source:[],identity:''});
  const row=rows.get(k);if(identity&&!row.identity)row.identity=identity;if(item.category)row.category=str(item.category);
  // 展示标题优先取网站台账的正式标题（首个加入来源即 man）
  if(item.source==='网站台账'&&row.source.length===0)row.title=str(title);
  if(item.source&&!row.source.includes(item.source))row.source.push(item.source);
  if(item.receipt)row.receipt=item.receipt;
  if(item.productionDate)row.productionDate=item.productionDate;
 }
 arr(man?.entries).forEach(e=>add(e.business_date,e.title,{category:e.category_code,source:'网站台账',identity:e.topic_id||e.article_id}));
 for(const [day,x] of web.records)if(norm(x?.title))add(day,x.title,{source:'网站回执',identity:x.topic_id||x.article_id});
 for(const [day,x] of draft.records)if(norm(x?.title))add(day,x.title,{source:'草稿回执',identity:x.topic_id||x.article_id});
 for(const [day,x] of pic.records)if(norm(x?.title))add(day,x.title,{source:'贴图回执',identity:x.topic_id||x.article_id});
 for(const x of arr(pub?.articles))if(norm(x.title||x.draft_title))add(x.date||x.business_date,x.title||x.draft_title,{source:'公众号发表采集'});
 // Production date and edition date are distinct; no binding if business date is absent.
 const tasks=arr(loop?.today_tasks).map(t=>{
  const r=obj(t.receipt), business=date(r.business_date||t.business_date||String(r.task_key||t.task_key||'').split('#')[0]), production=date(t.produce_date||loop.today);
  if(business)add(business,r.title||t.topic_title,{source:'三端回执',receipt:r,productionDate:production,identity:r.article_id});
  return {productionDate:production,businessDate:business,title:str(r.title||t.topic_title),updatedAt:timestamp(r.updated_at),template:str(r.template?.template_id),web:stage(r.site,'web'),news:stage(r.wechat_news_draft,'draft'),pic:stage(r.wechat_newspic_draft,'draft'),url:safeUrl(r.site?.url)};
 }).filter(x=>x.title);
 // Latest validated production receipts are the existing durable authority; the
 // aggregate may be one day behind. Do not read inbox, rejected files, or secrets.
 const receiptNames=d.files(base+'production_receipts/latest',/\.json$/);
 for(const name of receiptNames||[]){
  const raw=d.json(base+'production_receipts/latest/'+name);if(!raw)continue;
  const r=raw.receipt&&typeof raw.receipt==='object'?{...raw.receipt,revision:raw.revision??raw.receipt.revision}:raw;
  if(r.environment==='test'||!r.article_id||!r.title)continue;
  const identity=str(r.article_id);
  const matches=[...rows.values()].filter(x=>x.identity&&x.identity===identity);
  const business=date(r.business_date||String(r.task_key||raw.task_key||'').split('#')[0])||(matches.length===1?matches[0].date:null);
  if(business)add(business,r.title,{source:'三端最新回执',receipt:r,identity});
 }
 const counts=new Map();for(const x of rows.values())counts.set(x.date,(counts.get(x.date)||0)+1);
 const articles=[...rows.values()].map(x=>{
 // 同一天三端按日期归到一行：每列直接取该日对应来源回执，不按各端不同标题硬匹配
 const w=web.records.get(x.date)||null, dr=draft.records.get(x.date)||null, pr=pic.records.get(x.date)||null,
  p=exactPub(pub?.articles,x.date,x.title,true)||arr(pub?.articles).find(a=>a.date===x.date&&a.wx_state==='PUBLISHED')||null, r=x.receipt, u=uv.get(x.date)||null;
 const ws=u?.web?.ok?'PUBLISHED':w?.outcome==='PUBLISHED'?'PUBLISHED':(w||webLive404.has(x.date))?'PENDING':r?stage(r.site,'web'):'UNKNOWN';
  const ns=u?.news?.ok?'DRAFT_VERIFIED':r&&stage(r.wechat_news_draft,'draft')==='DRAFT_VERIFIED'?'DRAFT_VERIFIED':verifiedDraft(dr)?'DRAFT_VERIFIED':r?stage(r.wechat_news_draft,'draft'):'UNKNOWN';
  const ps=u?.newspic?.ok?'DRAFT_VERIFIED':r&&stage(r.wechat_newspic_draft,'draft')==='DRAFT_VERIFIED'?'DRAFT_VERIFIED':verifiedDraft(pr)?'DRAFT_VERIFIED':r?stage(r.wechat_newspic_draft,'draft'):'UNKNOWN';
  const wx=pubLabel(p,pubNow);
  return {date:x.date,title:x.title,category:x.category,source:x.source,web:ws,news:ns,pic:ps,published:wx,webAt:timestamp(w?.checked_at||r?.site?.verified_at),newsAt:timestamp(dr?.verified_at||r?.wechat_news_draft?.verified_at),wxAt:timestamp(p?.wx_published_at),uploadWebAt:timestamp(u?.web?.at),uploadNewsAt:timestamp(u?.news?.at),uploadPicAt:timestamp(u?.newspic?.at),uploadVerifiedAt:timestamp(u?.updated_at),url:safeUrl(w?.url||w?.website_url||r?.site?.url),template:str(r?.template?.template_id)};
 }).sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title));
 const pending=articles.filter(r=>r.news==='DRAFT_VERIFIED'&&r.published!=='PUBLISHED');
 const qrows=Array.isArray(queue)?queue:arr(queue?.rows||queue?.queue||queue?.items||queue?.tasks);
 const schedules=qrows.map(q=>({date:date(q.produce_date||q.date),title:str(q.topic_title||q.title),state:q.produced===true?'PRODUCED':q.status==='approved'&&q.produced===false?'QUEUED':str(q.status)||'UNKNOWN'})).filter(x=>x.date&&x.title).sort((a,b)=>a.date.localeCompare(b.date));
 const checks=d.checks;
 const readLog=d.latest(base+'data_update_log',/\d{4}-\d{2}-\d{2}.*\.json$/);
 const ops={follower:metric(follower?.total,'粉丝采集记录',follower?.checked_at),reader30:metric(analysis.readers_total??analysis.readers_total_estimate,'最近后台快照',snapDate),yesterday:metric(home['昨日阅读人数'],'最近后台快照',snapDate),weekly:metric(week.data?.reads?.this_week,'最近周报',week.data?.generated_at||week.name?.slice(0,10)),snapshotDate:snapDate,trend:arr(sd.user_analysis_daily).map(x=>({day:str(x.date),value:num(x.total)})).filter(x=>x.day&&x.value!==null).slice(-14),channels:channelMap(analysis.channels),target:num(follower?.threshold)};
 let cloudStatus={state:'UNKNOWN',site:'UNKNOWN',draft:'UNKNOWN',checkedAt:null};
 if(cloud?.schema==='wechat_cloud_health_v1'&&fresh(cloud.checked_at,now,130)){
  cloudStatus={state:inSet(cloud.gateway,['ONLINE','OFFLINE','RATE_LIMITED']),site:inSet(cloud.site,['READY','OFFLINE']),draft:inSet(cloud.draft,['VERIFIED','RATE_LIMITED','UNAUTHORIZED']),checkedAt:timestamp(cloud.checked_at)};
 }else if(cloud?.schema==='wechat_cloud_health_v1'){cloudStatus.checkedAt=timestamp(cloud.checked_at);}
 const decisions=arr(resolution.data?.resolutions).map(x=>({name:str(x.name),action:str(x.action),acceptance:str(x.acceptanceMetric),priority:str(x.priority),status:str(x.status)}));
 const plan=arr(contentPlan.data?.plan?.schedule).map(x=>({day:str(x.day),title:str(x.title||x.topic),metric:str(x.verifyMetric)}));
 const errors=arr(loop?.exceptions).map(x=>({level:inSet(x.level,['crit','warn','info']),code:str(x.code)}));
 return {schema:'wechat_ops_v8',server:'ONLINE',checkedAt:new Date(now).toISOString(),today,auth:browser,scan:{phase:str(scan.phase)||'IDLE',running:!!scan.running},cloud:cloudStatus,metrics:ops,articles,pending,coverage:{manifest:Array.isArray(man?.entries),web:web.available,draft:draft.available,pic:pic.available,publish:!!pub,publicationCheckedAt:timestamp(pub?.lastVerifiedAt),publicationFresh:pubNow},production:{date:date(loop?.today),generatedAt:timestamp(loop?.generated_at),tasks,schedules,queueAvailable:!!queue,templateCount:templates?templateSet.size:null,taxonomyAvailable:!!taxonomy,errors,summary:{total:num(loop?.summary?.receipts_total),verified:num(loop?.summary?.receipts_verified)},lastSync:timestamp(loop?.sync?.finished_at)},review:{week:week.name?.slice(0,10)||null,period:str(resolution.data?.period),nextPeriod:str(resolution.data?.next_period),generatedAt:timestamp(resolution.data?.generated_at),decisions,plan},health:{sources:checks,latestUpdate:timestamp(readLog.data?.executed_at),latestCollectResult:str(readLog.data?.collect_result),lastDataCapture:timestamp(follower?.checked_at)},revenue:{trafficMaster:'UNKNOWN',quarkPullNew:'UNKNOWN',income:null}};
}
