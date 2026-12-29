import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {buildState,authState,timestamp} from './model.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const exec=promisify(execFile);
const cloudURL='https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/wechat-auth-live/data/cloud_gateway_health.json';
let cloud=null, cloudAttempt=0, cloudBusy=null;
async function updateCloud(){
 if(cloudBusy)return cloudBusy;
 if(Date.now()-cloudAttempt<600000)return;
 cloudAttempt=Date.now();
 cloudBusy=(async()=>{try{
  const r=await fetch(cloudURL,{signal:AbortSignal.timeout(4000),redirect:'error'});
  if(!r.ok){cloud=null;return;}
  const t=await r.text();if(t.length>8192){cloud=null;return;}
  const x=JSON.parse(t);if(x.schema==='wechat_cloud_health_v1')cloud=x;else cloud=null;
 }catch{cloud=null;}finally{cloudBusy=null;}})();
 return cloudBusy;
}
const state={phase:'IDLE',running:false};
let lastAction=0;
function local(req){return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&req.headers.host==='localhost:3001';}
function actionAllowed(req){return local(req)&&req.method==='POST'&&req.headers.origin==='http://localhost:3001'&&String(req.headers['content-type']||'').startsWith('application/json')&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin');}
function json(res,status,data){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'});res.end(JSON.stringify(data));}
function read(p){try{return JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));}catch{return null;}}
function python(){return [process.env.WX_PYTHON,'C:/Users/Administrator/.workbuddy/binaries/python/envs/default/Scripts/python.exe','C:/Users/Administrator/.workbuddy/binaries/python/envs/default/Scripts/pythonw.exe'].find(p=>p&&fs.existsSync(p));}
async function busy(){
 // Only inspect whether existing collectors are active; never expose command lines.
 try{const r=await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; $p=Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^python(w)?(\\.exe)?$' -and $_.CommandLine -match 'wx_(auth_check|login_session_v2|observation_check|[^ ]*collect[^ ]*|[^ ]*snapshot[^ ]*)\\.py' }; if($p){'BUSY'}else{'IDLE'}"],{windowsHide:true,timeout:8000,maxBuffer:1024});return r.stdout.trim()!=='IDLE';}catch{return true;}
}
function authFiles(root){const p=path.join(root,'10_运营数据','wx_session');return {auth:read(path.join(p,'auth_status.json')),session:read(path.join(p,'status.json'))};}
async function launch(root,type,{automatic=false}={}){
 if(state.running)return 'BUSY';
 const py=python(), script=path.join(root,'automation',type==='scan'?'wx_login_session_v2.py':'wx_auth_check.py');
 if(process.platform!=='win32'||!py||!fs.existsSync(script))return 'UNAVAILABLE';
 if(!automatic&&Date.now()-lastAction<60000)return 'BACKOFF';
 state.running=true;state.phase='CHECKING_SLOT';
 if(await busy()){state.running=false;state.phase='BUSY';return 'BUSY';}
 lastAction=Date.now();const started=lastAction;
 try{
  const child=spawn(py,[script],{cwd:root,windowsHide:type!=='scan',stdio:'ignore',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
  state.phase=type==='scan'?'SCAN_RUNNING':'VERIFY_RUNNING';
  let ended=false;
  const finish=(code)=>{if(ended)return;ended=true;state.running=false;
   const f=authFiles(root), a=authState(f.auth,f.session);
   if(type==='scan'&&code===0&&f.session?.state==='LOGGED_IN'&&Date.parse(timestamp(f.session.at)||'')>=started-5000&&a.state!=='LOGGED_IN'){
    state.phase='VERIFY_PENDING';
    // Exactly one post-scan real probe. No automatic retry if a collector is busy.
    setTimeout(()=>launch(root,'verify',{automatic:true}).catch(()=>{state.phase='UNAVAILABLE';state.running=false;}),3000).unref();
   }else state.phase=code===0?'FINISHED':'FAILED';
  };
  child.once('error',()=>finish(-1));child.once('exit',finish);child.unref();
  return 'STARTED';
 }catch{state.running=false;state.phase='UNAVAILABLE';return 'UNAVAILABLE';}
}
const assets={'/v8/':'index.html','/v8/index.html':'index.html','/v8/app.js':'app.js','/v8/style.css':'style.css'};
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
export function serveV8(req,res,{root,project}){
 const u=new URL(req.url,'http://localhost:3001'), p=u.pathname;
 const defaultPage=(p==='/'||p==='/index.html')&&local(req);
 if(!defaultPage&&!p.startsWith('/v8/')&&!p.startsWith('/api/v8/'))return false;
 if(!local(req)){json(res,403,{error:'LOCAL_ONLY'});return true;}
 if(req.headers['sec-fetch-site']==='cross-site'&&p.startsWith('/api/')){json(res,403,{error:'LOCAL_ONLY'});return true;}
 if(p==='/api/v8/state'&&req.method==='GET'){
  // Endpoint is always live locally, even when cloud status cannot be fetched.
  void updateCloud();try{json(res,200,buildState(root,project,{cloud,scan:state}));}catch{json(res,500,{error:'DATA_READ_FAILED'});}return true;
 }
 if(p==='/api/v8/auth/scan'||p==='/api/v8/auth/verify'){
  if(!actionAllowed(req)){json(res,403,{error:'LOCAL_ONLY'});return true;}
  req.resume();
  launch(root,p.endsWith('/scan')?'scan':'verify').then(phase=>json(res,phase==='UNAVAILABLE'?503:202,{phase})).catch(()=>json(res,503,{phase:'UNAVAILABLE'}));
  return true;
 }
 const file=defaultPage?'index.html':assets[p];
 if(file&&(req.method==='GET'||req.method==='HEAD')){
  try{const body=fs.readFileSync(path.join(here,file));res.writeHead(200,{'content-type':mime[path.extname(file)],'cache-control':'no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','x-frame-options':'DENY','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"});res.end(req.method==='HEAD'?undefined:body);}
  catch{json(res,500,{error:'ASSET_MISSING'});}return true;
 }
 json(res,404,{error:'NOT_FOUND'});return true;
}
