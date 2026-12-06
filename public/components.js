/* ============================================================
   V7.0 统一组件库（纯 vanilla JS，无外部依赖）
   KPI卡/徽标/标签/状态点/抽屉/弹窗/确认/Toast/图表(SVG)/表格/分页/空态/骨架/数据过期提示
   所有组件复用 tokens.css 变量，随模板切换实时更新
   ============================================================ */
const V7 = {
  el(html){ const t=document.createElement('template'); t.innerHTML=html.trim(); return t.content.firstElementChild; },
  esc(s){ return (s==null?'':String(s)).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  num(v){ if(v==null||v===''||isNaN(v)) return null; return Number(v); },
  // 缺失值统一显示"缺失"（评审要求：空值一律显示"缺失"，不显示 0）
  miss(v){ return (v==null||v===''||(typeof v==='number'&&isNaN(v)))?'缺失':v; },
  fmtN(v){ const n=V7.num(v); if(n==null) return '缺失'; return n>=10000?(n/10000).toFixed(1).replace(/\.0$/,'')+'万':n.toLocaleString(); },
  // 统一按 UTC+7 显示：支持 "2026-12-05T18:38:02+0700" 与 "...Z" 两种原始格式
  fmtDate(s){ if(!s) return '缺失'; const d=new Date(s); if(isNaN(d.getTime())) return '缺失';
    const t=new Date(d.getTime()+7*3600*1000); return t.toISOString().slice(0,10); },
  // UTC+7 完整时间：YYYY-MM-DD HH:MM
  fmtTime7(s){ if(!s) return '缺失'; const d=new Date(s); if(isNaN(d.getTime())) return '缺失';
    const t=new Date(d.getTime()+7*3600*1000); return t.toISOString().slice(0,16).replace('T',' ')+' (+07)'; },
  // P0-5：非法/空日期不再产生 NaN，统一"缺失"
  timeAgo(s){ if(!s) return '缺失'; const t=new Date(s).getTime(); if(!isFinite(t)) return '缺失';
    const m=Math.round((Date.now()-t)/60000); if(!isFinite(m)) return '缺失';
    if(m<1)return'刚刚';if(m<60)return m+'分钟前';const h=Math.round(m/60);if(h<24)return h+'小时前';return Math.round(h/24)+'天前'; },
  dot(level){ return `<span class="dot ${level}"></span>`; },

  // KPI 卡
  kpi(o){ const d=o.delta; const dc=d==null?'flat':(d>0?'up':(d<0?'down':'flat'));
    const arrow=d>0?'▲':(d<0?'▼':'—');
    return `<div class="kpi"><div class="ic">${o.icon||''}</div>
      <div class="lab">${V7.esc(o.label)}</div>
      <div class="val">${o.value==null?'—':o.value}</div>
      <div class="delta ${dc}">${o.deltaText!=null?o.deltaText:(dc==='flat'?(o.sub||''):arrow+' '+(o.deltaText??''))}</div></div>`; },

  // 卡片容器
  card(title,sub,right,body,cls){ return `<div class="card ${cls||''}">
      <div class="ch"><div><h3>${V7.esc(title)}</h3>${sub?`<div class="sub">${V7.esc(sub)}</div>`:''}</div>
      ${right?`<div class="right">${right}</div>`:''}</div>${body}</div>`; },

  // 状态徽标
  badge(level,text){ return `<span class="badge ${level||'muted'}">${text}</span>`; },
  // 状态→级别映射（业务：草稿已验证/待发表/已上线等）
  statusBadge(s){ const m={'已上线':['ok','已上线'],'PUBLISHED':['ok','已发布'],'已发布':['ok','已发布'],
    'draft_verified':['warn','状态待同步'],'DRAFT_VERIFIED':['warn','状态待同步'],
    '状态待同步':['warn','状态待同步'],'已验证待发表':['warn','状态待同步'],'UPLOADED_VERIFIED':['warn','已上传核验'],
    'IN_DRAFTBOX':['info','在草稿箱'],'UNVERIFIED':['muted','未核验'],
    'NOT_FOUND':['crit','公众号未发表'],
    'PENDING':['muted','待处理'],'VERIFIED':['info','已核验'],'LOGGED_IN':['ok','已登录'],'EXPIRED':['crit','已失效'],
    '未核验':['crit','未核验（缺回读证据）'],'缺失':['muted','缺失'],
    '待部署':['warn','待授权部署'],'待授权部署':['warn','待授权部署'],'pending':['muted','待处理'],'进行中':['info','进行中'],
    '待发布':['info','待发布'],'writing':['info','制作中'],'done':['ok','已交付'],'blocked':['crit','被拦截']};
    const t=m[s]||['muted',s||'缺失']; return V7.badge(t[0],t[1]); },

  // 阶段3.3：技术登录态编码 → 中文（原始编码保留在详情/记录中）
  cnState(v){
    const s=String(v||'').toUpperCase();
    if(s.includes('LOGGED_IN')) return '已登录';
    if(s.includes('EXPIRED')) return '已失效';
    if(s==='OK') return '正常';
    return v||'—';
  },

  // 统一文章详情（阶段1：唯一数据源逐条核对入口，5个页面共用同一渲染口径）
  // 数据只来自 /api/app 的 articles（articleId/webStatus/wxStatus/wxPublishedAt）与 wxSync.lastVerifiedAt
  articleDetail(idOrDate){
    const arts=Data.get("articles")||[];
    const a=arts.find(x=>x.articleId===idOrDate)||arts.find(x=>(x.id||x.date)===idOrDate)||arts.find(x=>x.date===idOrDate);
    if(!a){ V7.toast("未找到文章档案","warn"); return; }
    const wxSync=Data.get("wxSync")||{};
    const pub=a.wxPublishedAt||{};
    const rows=[
      ["文章ID", `<code style="font-size:11px">${V7.esc(a.articleId||'缺失')}</code>`],
      ["日期", a.date||"—"],
      ["标题", V7.esc(a.title||'缺失')],
      ["分类", V7.esc(a.category||'—')],
      ["网站状态", V7.statusBadge(a.webStatus==="PUBLISHED"?"PUBLISHED":"pending")+` <span class="muted" style="font-size:11px">回执ID ${V7.esc(a.guideId&&a.guideId!=='-'?String(a.guideId):'未核验（无回执记录）')}</span>`],
      ["公众号状态", V7.statusBadge(a.wxStatus||'UNVERIFIED')+
        (a.wxStatus==="PUBLISHED"&&pub.datetime?` <span class="muted" style="font-size:11px">发表：${V7.esc(pub.datetime)}${pub.weak?'（弱匹配，建议人工确认）':''} · 后台原文「${V7.esc((pub.backend_title||'').slice(0,24))}」`:'')+
        (a.wxStatus==="NOT_FOUND"?` <span class="muted" style="font-size:11px">全量发表记录中无此标题</span>`:'')],
      ["采集核验", wxSync.lastVerifiedAt?V7.fmtTime7(wxSync.lastVerifiedAt):'未核验（从未成功采集）'],
      ["草稿状态", V7.statusBadge(a.draftStatus||'pending')+` <span class="muted" style="font-size:11px">图 ${V7.num(a.images)!=null?a.images:'—'}</span>`],
      ["阅读/分享", `${V7.num(a.wechatReads)!=null?a.wechatReads:'—'} / ${V7.num(a.shares)!=null?a.shares:'—'}（缺失不补 0）`],
      ["网站链接", a.webStatus==="PUBLISHED"?`<a href="${V7.esc(a.websiteUrl||'')}" target="_blank" style="color:var(--accent-2);font-size:11px">${V7.esc(a.websiteUrl||'')} ↗</a>`:'<span class="muted">未上线</span>'],
    ];
    V7.drawer("文章核对 · "+(a.articleId||a.date), rows.map(r=>`<div class="dr-row"><span class="k">${r[0]}</span><span class="v">${r[1]}</span></div>`).join('')+
      `<div class="muted" style="font-size:11px;margin-top:10px">口径：网站状态=网站回执记录；公众号状态=只读采集（与网站独立判定）；两者不一致属待同步，不互相推断。</div>`);
  },

  // 表格（含列定义 + 数据 + 可选分页/排序）
  table(cols,rows,opt){ opt=opt||{}; const start=(opt.page||1); const per=opt.pageSize||rows.length;
    const slice=opt.pageSize?rows.slice((start-1)*per,start*per):rows;
    const h=cols.map(c=>`<th style="text-align:${c.align||'left'}">${c.sort?`<span class="th-s" data-k="${c.key}" style="cursor:pointer">${V7.esc(c.label)}${opt.sortKey===c.key?(opt.sortDir==='asc'?' ▲':' ▼'):' ↕'}</span>`:V7.esc(c.label)}</th>`).join('');
    const bd=slice.map((r,i)=>`<tr data-i="${(opt.page||1-1)*per+i}">${cols.map(c=>{
      const v=c.render?c.render(r):r[c.key]; return `<td style="text-align:${c.align||'left'}">${v}</td>`;}).join('')}</tr>`).join('');
    const pager=opt.pageSize?`<div class="pager">${V7.pager(rows.length,opt.pageSize,start)}</div>`:'';
    return `<div class="tbl-wrap"><table class="t"><thead><tr>${h}</tr></thead><tbody>${bd||'<tr><td colspan="'+cols.length+'"><div class="empty"><div class="em-ic">∅</div><div class="em-t">暂无数据</div></div></td></tr>'}</tbody></table></div>${pager}`; },
  pager(total,pageSize,page){ const pages=Math.max(1,Math.ceil(total/pageSize)); let s=`<button ${page<=1?'disabled':''} data-p="${page-1}">‹</button>`;
    for(let i=1;i<=pages;i++){ if(pages>7&&Math.abs(i-page)>2&&i!==1&&i!==pages){ if(i===2||i===pages-1)s+=`<span class="muted">…</span>`; continue;} s+=`<button class="${i===page?'on':''}" data-p="${i}">${i}</button>`; }
    s+=`<button ${page>=pages?'disabled':''} data-p="${page+1}">›</button><span class="muted" style="margin-left:8px;font-size:12px">共${total}条</span>`;
    return s; },

  // 空态
  empty(title,sub){ return `<div class="empty"><div class="em-ic">${'◷'}</div><div class="em-t">${V7.esc(title)}</div>${sub?`<div class="em-s">${V7.esc(sub)}</div>`:''}</div>`; },
  // 数据过期提示
  stale(msg){ return `<div class="datastale">⚠ ${V7.esc(msg)}</div>`; },
  // 骨架
  skeleton(n){ let s=''; for(let i=0;i<(n||3);i++)s+=`<div class="skel" style="margin-bottom:10px"></div>`; return s; },

  // 抽屉
  drawer(title,body,onClose){ const mk=document.querySelector('.drawer-mask'); const dr=document.querySelector('.drawer');
    dr.innerHTML=`<div class="dh"><h3>${title}</h3><button class="icon-btn" id="dwX" style="width:30px;height:30px">✕</button></div><div class="db">${body}</div>`;
    mk.classList.add('on'); dr.classList.add('on');
    const close=()=>{mk.classList.remove('on');dr.classList.remove('on');onClose&&onClose();};
    dr.querySelector('#dwX').onclick=close; mk.onclick=(e)=>{if(e.target===mk)close();}; document.body._dwClose=close;
    return close; },
  closeDrawer(){ document.body._dwClose&&document.body._dwClose(); },

  // 弹窗
  modal(title,body,actions){ const m=document.querySelector('.modal-mask'); m.innerHTML=`<div class="modal"><div class="mh"><h3>${title}</h3></div><div class="mb">${body}</div><div class="mf">${actions}</div></div>`; m.classList.add('on'); },
  confirm(title,msg,onOk,label){ V7.modal(title,`<p style="font-size:13px;color:var(--text-2)">${msg}</p>`,
    `<button class="btn ghost" id="cfN">取消</button><button class="btn primary" id="cfY">${label||'确认'}</button>`);
    document.querySelector('.modal-mask').classList.add('on');
    document.querySelector('#cfN').onclick=()=>document.querySelector('.modal-mask').classList.remove('on');
    document.querySelector('#cfY').onclick=()=>{document.querySelector('.modal-mask').classList.remove('on');onOk&&onOk();}; },

  // Toast
  toast(msg,level){ let w=document.querySelector('.toast-wrap'); if(!w){w=V7.el(`<div class="toast-wrap"></div>`);document.body.appendChild(w);}
    const t=V7.el(`<div class="toast ${level||'info'}">${level==='ok'?'✓':(level==='crit'?'✕':(level==='warn'?'⚠':'ℹ'))} ${V7.esc(msg)}</div>`);
    w.appendChild(t); setTimeout(()=>{t.style.opacity='0';t.style.transition='opacity .3s';setTimeout(()=>t.remove(),300);},3000); },

  // ── 纯 SVG 图表（真实数据，无伪造）──
  lineChart(data,opt){ opt=opt||{}; const W=opt.width||560,H=opt.height||180,P=28;
    const vals=data.map(d=>V7.num(d.value)); const has=vals.some(v=>v!=null);
    if(!has) return `<div class="chart">${V7.empty('数据不足','暂无历史数据，无法绘制趋势')}</div>`;
    const max=Math.max(...vals.filter(v=>v!=null),1),min=0;
    const n=data.length,step=n>1?(W-P*2)/(n-1):(W-P*2);
    const x=i=>P+i*step, y=v=>H-P-((V7.num(v)??0)-min)/(max-min||1)*(H-P*2);
    const pts=data.map((d,i)=>`${x(i)},${y(d.value)}`).join(' ');
    const area=`${P},${H-P} ${pts} ${P+(n-1)*step},${H-P}`;
    const grid=[0,.25,.5,.75,1].map(f=>`<line class="grid" x1="${P}" y1="${P+f*(H-P*2)}" x2="${W-P}" y2="${P+f*(H-P*2)}"/>`).join('');
    const shortLabel=s=>{ s=String(s||''); return s.length>5?s.slice(5):s; };
    const labels=data.map((d,i)=>`<text x="${x(i)}" y="${H-8}" text-anchor="${i===0?'start':(i===n-1?'end':'middle')}">${V7.esc(shortLabel(d.label))}</text>`).join('');
    const dots=data.map((d,i)=>V7.num(d.value)!=null?`<circle cx="${x(i)}" cy="${y(d.value)}" r="3" fill="var(--brand)"><title>${d.label}: ${d.value}</title></circle>`:'').join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:${H}px">${grid}
      <polygon class="area" points="${area}" fill="var(--brand)"/><polyline points="${pts}" fill="none" stroke="var(--brand)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}
      <line class="axis" x1="${P}" y1="${H-P}" x2="${W-P}" y2="${H-P}"/>${labels}</svg>`; },
  barChart(data,opt){ opt=opt||{}; const W=opt.width||560,H=opt.height||180,P=28;
    const vals=data.map(d=>V7.num(d.value)); if(!vals.some(v=>v!=null)) return `<div class="chart">${V7.empty('数据不足')}</div>`;
    const max=Math.max(...vals.filter(v=>v!=null),1),n=data.length,bw=(W-P*2)/n*.6,gap=(W-P*2)/n;
    const bars=data.map((d,i)=>{const v=V7.num(d.value)??0;const bh=v/max*(H-P*2);const bx=P+i*gap+ (gap-bw)/2;return `<rect x="${bx}" y="${H-P-bh}" width="${bw}" height="${bh}" rx="4" fill="var(--brand)" opacity="${i===n-1?1:.7}"><title>${d.label}: ${v}</title></rect>`;}).join('');
    const labels=data.map((d,i)=>`<text x="${P+i*gap+gap/2}" y="${H-8}" text-anchor="middle">${V7.esc((d.label||'').slice(5))}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px"><line class="axis" x1="${P}" y1="${H-P}" x2="${W-P}" y2="${H-P}"/>${bars}${labels}</svg>`; },
  spark(data,color){ const W=120,H=34; const vals=data.map(d=>V7.num(d.value)); if(!vals.length||vals.every(v=>v==null))return'<span class="muted">—</span>';
    const max=Math.max(...vals,1),min=Math.min(...vals,0),n=vals.length,step=n>1?W/(n-1):W;
    const pts=vals.map((v,i)=>`${i*step},${H-(( (V7.num(v)??0)-min)/(max-min||1)*(H-4))-2}`).join(' ');
    return `<svg width="${W}" height="${H}"><polyline points="${pts}" fill="none" stroke="${color||'var(--brand)'}" stroke-width="2"/></svg>`; },
  donut(segments,opt){ opt=opt||{}; const size=opt.size||120,r=size/2-8,cx=size/2,cy=size/2;
    const total=segments.reduce((s,x)=>s+(V7.num(x.value)||0),0)||1; let a=0;
    const ring=segments.map(s=>{const v=V7.num(s.value)||0;const frac=v/total;const end=a+frac*Math.PI*2;
      const large=frac>.5?1:0;const x1=cx+r*Math.sin(a),y1=cy-r*Math.cos(a);const x2=cx+r*Math.sin(end),y2=cy-r*Math.cos(end);
      const p=`M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;a=end;
      return `<path d="${p}" fill="none" stroke="${s.color||'var(--brand)'}" stroke-width="14" opacity=".92"><title>${s.label}: ${v}</title></path>`;}).join('');
    return `<svg width="${size}" height="${size}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="14"/>${ring}<text x="${cx}" y="${cy-2}" text-anchor="middle" fill="var(--text)" font-size="16" font-weight="800">${opt.center!=null?opt.center:''}</text><text x="${cx}" y="${cy+14}" text-anchor="middle" fill="var(--text-3)" font-size="10">${opt.centerLabel||''}</text></svg>`; },
};
