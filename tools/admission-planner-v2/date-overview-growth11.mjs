// Week/day overview: one school-round per uninterrupted row. All dates remain civil-day bins.
import {dayNumber,formatStamp,endpointApproximate} from './planner-growth5.mjs?v=14';
import {applicationWindows} from './hourly-growth4.mjs?v=8';
import {strategyTitle} from './strategy-growth6.mjs?v=10';
const labels={prepare:'準備',application:'出願',exam:'試験',result:'発表',payment:'入金',extension:'延納',document:'書類'};
const shortKinds={prepare:'準',application:'出',exam:'試',result:'発',payment:'納',extension:'延',document:'書'};
const date=s=>typeof s==='string'?s.slice(0,10):null,short=s=>s?Number(s.slice(5,7))+'/'+Number(s.slice(8,10)):'日付未確認';
const stepDate=(s,n)=>new Date((dayNumber(s)+n)*86400000).toISOString().slice(0,10);
const lane=e=>['prepare','application'].includes(e.kind)?0:['exam','result'].includes(e.kind)?1:2;
const eventTitle=e=>e.school+' '+e.round+' ｜ '+e.label;
const action=e=>['result','exam','prepare'].includes(e.kind)||e.appointment?e.start??e.end:e.end??e.start;
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el};
const dateButton=(cls,text)=>{const b=node('button',cls,text);b.type='button';return b};
const urgent=m=>['advance','advance-payment','advance-extension'].includes(m?.risk);
const rangeIntersects=(e,c)=>{const a=date(e.start??e.end),b=date(e.end??e.start);return a&&b&&a<=c.end&&b>=c.start};
const shortStamp=(e,k)=>formatStamp(e[k],endpointApproximate(e,k));
export function buildDateOverview(events,timeline,bounds,scale){
 const stride=scale==='week'?7:1,cols=[];
 for(let i=0;i<bounds.days;i+=stride)cols.push({start:stepDate(bounds.start,i),end:stepDate(bounds.start,Math.min(bounds.days-1,i+stride-1))});
 const expanded=events.flatMap(applicationWindows),rows=timeline.rows.map(r=>{
  const marks=new Map(r.marks.map(m=>[m.id,m])),all=expanded.filter(e=>e.roundId===r.id).map(e=>({...e,mark:marks.get(e.id)}));
  const annotations=r.marks.filter(m=>m.risk||m.strategy),warnings=r.marks.filter(m=>m.risk),before=warnings.some(m=>m.risk==='advance'),payment=warnings.some(m=>m.risk==='advance-payment'),extension=warnings.some(m=>m.risk==='advance-extension'),check=warnings.some(m=>m.risk==='check');
  const riskText=[before?'先出願':null,payment?'先入金':null,extension?'先延納':null,check?'要確認':null].filter(Boolean).join('・');
  const cells=cols.map(c=>[0,1,2].map(k=>all.filter(e=>lane(e)===k&&rangeIntersects(e,c))));
  return {...r,all,warnings,annotations,riskText,urgent:before||payment||extension,cells};
 }).sort((a,b)=>a.rank-b.rank||a.examDate.localeCompare(b.examDate));
 return {bounds,scale,cols,rows};
}
function markLines(mark){const lines=mark.details.map(x=>x.startsWith('2/1より前の予定です。軸の左端')?'2/1より前の予定です。「最初の予定」から該当日を表示できます。':x);return mark.strategy?[strategyTitle(mark.strategy),...lines]:lines;}
function eventLines(e,detail){return e.mark?markLines(e.mark):[eventTitle(e),detail(e)];}
function warningLines(row){return [...new Set(row.annotations.flatMap(markLines))];}
function shortCell(items,col,scale){
 const kinds=[...new Set(items.map(e=>e.kind))],lead=items.some(e=>urgent(e.mark))?'! ':items.some(e=>e.mark?.risk==='check')?'? ':'';
 const single=items.length===1?items[0]:null,when=single&&date(action(single));
 if(single){const inCol=when&&col.start<=when&&when<=col.end;if(single.kind==='result'&&!inCol&&single.start&&single.end){const end=date(single.end);return lead+(col.start<=end&&end<=col.end?'閲覧終了'+(scale==='week'?' '+short(end):''):'閲覧中');}return lead+labels[single.kind]+(inCol&&scale==='week'?' '+short(when):!inCol&&single.start&&single.end?'中':'');}
 return lead+kinds.map(k=>shortKinds[k]).join('・')+' '+items.length+'件';
}
// One reusable white popover; pointer hover, keyboard focus, click/touch pin,
// close/outside/Escape. Never leave event handlers alive after rerender.
function createPopover(container){
 const ctl=new AbortController(),signal=ctl.signal;
 const panel=node('aside','ct-tip date-event-tip'),close=dateButton('ct-tip-close','閉じる'),body=node('div','ct-tip-body');panel.id='date-event-tip';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','予定の詳細');panel.append(close,body);container.append(panel);
 let current=null,pinned=false,timer=null,suppress=false;
 const cancel=()=>{if(timer!==null){clearTimeout(timer);timer=null}};
 function hide({restore=false}={}){cancel();const last=current;if(last){last.setAttribute('aria-expanded','false');last.removeAttribute('aria-describedby')}current=null;pinned=false;panel.hidden=true;if(restore&&last?.isConnected){suppress=true;last.focus({preventScroll:true});suppress=false}}
 function position(){if(!current||panel.hidden)return;const r=current.getBoundingClientRect(),w=panel.offsetWidth,h=panel.offsetHeight;panel.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+Math.min(r.width/2,40)))+'px';const below=r.bottom+6;panel.style.top=Math.max(8,Math.min(innerHeight-h-8,below+h<=innerHeight-8?below:r.top-h-6))+'px';}
 function show(b,title,lines,hold=false){cancel();if(current&&current!==b){current.setAttribute('aria-expanded','false');current.removeAttribute('aria-describedby')}current=b;pinned=hold;body.replaceChildren(node('strong','ct-tip-title',title),...lines.map(x=>node('p','',x)));panel.hidden=false;b.setAttribute('aria-expanded','true');b.setAttribute('aria-describedby',panel.id);position()}
 function delayed(){cancel();if(!pinned)timer=setTimeout(()=>{if(!panel.matches(':hover')&&!current?.matches(':hover')&&document.activeElement!==current&&!panel.contains(document.activeElement))hide()},120)}
 function wire(b,title,lines){b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',panel.id);b.setAttribute('aria-label',title+'。'+lines.join('。'));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!pinned)show(b,title,lines)},{signal});b.addEventListener('pointerleave',delayed,{signal});b.addEventListener('focus',()=>{if(!suppress)show(b,title,lines)},{signal});b.addEventListener('blur',delayed,{signal});b.addEventListener('click',()=>{if(current===b&&pinned){hide();return}show(b,title,lines,true)},{signal});}
 close.addEventListener('click',()=>hide({restore:true}),{signal});panel.addEventListener('pointerenter',cancel,{signal});panel.addEventListener('pointerleave',delayed,{signal});
 document.addEventListener('pointerdown',e=>{if(current&&!panel.contains(e.target)&&!current.contains(e.target))hide()},{signal});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&current){e.preventDefault();hide({restore:panel.contains(document.activeElement)})}},{signal});
 document.addEventListener('scroll',position,{capture:true,passive:true,signal});window.addEventListener('resize',position,{signal});
 return {wire,dispose:()=>{hide();ctl.abort();panel.remove()}};
}
export function renderDateOverview(container,model,detail){
 container.replaceChildren();const chart=node('div','planner-chart date-compact-chart');chart.style.setProperty('--date-cols',String(model.cols.length));chart.dataset.scale=model.scale;
 const header=node('div','planner-chart-row date-compact-head'),rail=node('div','planner-chart-label date-rail-head','学校・試験'),axis=node('div','date-axis');header.append(rail,axis);
 for(const c of model.cols){const h=node('div','date-axis-bin');h.append(node('span','planner-tick',short(c.start)));if(c.end!==c.start)h.append(node('small','','〜'+short(c.end)));axis.append(h)}chart.append(header);
 const pop=createPopover(container);
 for(const row of model.rows){
  const line=node('div','planner-chart-row planner-chart-group date-compact-row');line.dataset.roundId=row.id;const label=node('div','planner-chart-label date-school');label.append(node('small','date-rank',row.rank===1?'本命':row.rank+'位'),node('strong','',row.school),node('span','date-round',row.round+' ｜ '+short(row.examDate)));
  if(row.annotations.length){const hasRisk=row.warnings.length>0;const b=dateButton('date-warning '+(row.urgent?'date-urgent':hasRisk?'date-check':''),hasRisk?(row.urgent?'! ':'? ')+row.riskText:row.annotations.some(m=>m.strategy?.status==='entered')?'出願済み':'出願詳細');b.dataset.dateWarning=hasRisk?'true':'false';b.dataset.dateAnnotation='true';pop.wire(b,row.school+' '+row.round+' の手続き確認',warningLines(row));label.append(b)}
  const plot=node('div','date-plot');let any=false;
  for(let band=0;band<3;band++){const laneRow=node('div','date-lane');for(const [i,col] of model.cols.entries()){
   const cell=node('div','date-cell'),items=row.cells[i][band];if(items.length){any=true;const b=dateButton('date-marker '+(items.some(e=>urgent(e.mark))?'date-urgent':items.some(e=>e.mark?.risk==='check')?'date-check':''),shortCell(items,col,model.scale));b.dataset.dateMarker='true';b.dataset.kinds=[...new Set(items.map(e=>e.kind))].join(' ');b.dataset.kind=items.length===1?items[0].kind:'mixed';pop.wire(b,row.school+' '+row.round+' ｜ '+short(col.start)+(col.end!==col.start?'〜'+short(col.end):''),items.flatMap(e=>eventLines(e,detail)));cell.append(b)}laneRow.append(cell)}plot.append(laneRow)}
  if(!any)plot.append(node('span','date-noevent','この範囲に予定はありません。'));
  line.append(label,plot);chart.append(line);
 }
 container.insertBefore(chart,container.firstChild);container.insertBefore(node('p','date-chart-legend','上から出願｜試験・発表｜納入・書類。 ! 先行　? 要確認。印から詳細。'),panelOf(container));
 return pop.dispose;
}
function panelOf(container){return container.querySelector('#date-event-tip')}
function printEvent(e){
 if(e.kind==='result')return '発表 '+shortStamp(e,'start')+(e.end?'／閲覧終了 '+shortStamp(e,'end'):'');
 const period=e.start&&e.end&&e.start!==e.end?shortStamp(e,'start')+'〜'+shortStamp(e,'end'):shortStamp(e,e.end?'end':'start');
 return labels[e.kind]+'：'+e.label+' '+period+(Number.isFinite(e.amount)?' '+e.amount.toLocaleString('ja-JP')+'円':'')+(e.condition?'（条件あり・注記）':'')+(e.optional?'（任意）':'');
}
export function buildDateOverviewPrint(root,model,caption,detail){
 root.replaceChildren();const colLimit=model.scale==='week'?4:7;
 for(let offset=0;offset<model.cols.length;offset+=colLimit){const cols=model.cols.slice(offset,offset+colLimit);for(let ri=0;ri<Math.max(1,model.rows.length);ri+=4){const page=node('section','hour-print-page date-compact-print'),head=node('header','hour-print-header');head.append(node('h2','',model.scale==='week'?'週間チャート':'日別チャート'),node('p','','表示範囲 '+short(model.bounds.start)+'〜'+short(model.bounds.end)+' ｜ '+short(cols[0].start)+'〜'+short(cols.at(-1).end)),node('p','',caption));page.append(head);
 const table=node('table','date-print-table'),thead=node('thead'),tr=node('tr');tr.append(node('th','','学校・試験'));for(const c of cols)tr.append(node('th','',short(c.start)+(c.end!==c.start?'〜'+short(c.end):'')));thead.append(tr);table.append(thead);const tbody=node('tbody');
 for(const row of model.rows.slice(ri,ri+4)){const r=node('tr','date-print-row');r.dataset.roundId=row.id;const th=node('th','',''+(row.rank===1?'本命':row.rank+'位')+' '+row.school+' '+row.round);if(row.riskText)th.append(node('p',row.urgent?'date-print-risk':'', (row.urgent?'! ':'? ')+row.riskText));r.append(th);
  for(const c of cols){const cell=node('td');for(const e of row.all.filter(e=>rangeIntersects(e,c))){const when=date(action(e));if(when&&c.start<=when&&when<=c.end){const d=node('p','date-print-event',printEvent(e));d.dataset.kind=e.kind;d.dataset.roundId=row.id;cell.append(d)}else if(e.start&&e.end&&date(e.start)>=c.start&&date(e.start)<=c.end){const d=node('p','date-print-event',printEvent(e));d.dataset.kind=e.kind;d.dataset.roundId=row.id;cell.append(d)}else if(e.kind==='result'&&e.end&&date(e.end)>=c.start&&date(e.end)<=c.end){const d=node('p','date-print-event','発表（閲覧終了） '+shortStamp(e,'end'));d.dataset.kind=e.kind;d.dataset.roundId=row.id;cell.append(d)}else if(e.start&&e.end)cell.append(node('p','date-print-period',e.kind==='result'?'閲覧期間中':labels[e.kind]+'期間中'))}r.append(cell)}tbody.append(r)}table.append(tbody);page.append(table,node('p','hour-print-legend','日付単位の一覧。! は先行手続、? は要確認。詳しい警告・出典は後ろの注記へ。時刻や条件は公式要項を確認してください。'));root.append(page)}}
 appendDatePrintNotes(root,model,detail);
}
// One shared appendix for both chart-only and full-plan printing.
export function appendDatePrintNotes(root,model,detail){
 const notes=node('section','hour-print-page date-print-appendix');notes.append(node('h2','','警告・出典（チャート注記）'));
 for(const row of model.rows.filter(r=>r.annotations.length)){const b=node('section','date-print-warning-note');b.dataset.roundId=row.id;b.append(node('h3','',row.school+' '+row.round+' ｜ '+(row.riskText.replace('先出願','先行出願')||'出願状況')),...warningLines(row).map(x=>node('p','',x)));notes.append(b)}
 for(const row of model.rows){const annotated=new Set(row.annotations.map(m=>m.id)),items=row.all.filter(e=>!annotated.has(e.id)&&model.cols.some(c=>rangeIntersects(e,c))&&(e.condition||e.optional||e.note||e.windowNote||e.appointment));if(!items.length)continue;const b=node('section','date-print-event-notes');b.append(node('h3','',row.school+' '+row.round+' ｜ 条件・注記'));for(const e of items)b.append(node('p','',eventLines(e,detail).join(' ｜ ')));notes.append(b);}
 const seen=new Set();for(const r of model.rows){for(const ref of [r.source,...(r.source?.additional??[])].filter(Boolean)){if(!ref.url||seen.has(ref.url))continue;seen.add(ref.url);const p=node('p','hour-print-sources',r.school+' ｜ '+(ref.title??'公式要項')+' '+(ref.section??'')+' '),a=node('a','',ref.url);a.href=ref.url;p.append(a);notes.append(p)}}root.append(notes);
}
