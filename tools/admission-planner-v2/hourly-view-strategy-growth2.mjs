import {formatStamp,dayNumber,chartViewport,endpointApproximate} from './planner-growth5.mjs?v=14';
import {chartDays,dateShift,hourlyDay,applicationWindows,TIGHT_MINUTES} from './hourly-growth4.mjs?v=8';
import {strategyTitle,strategyDetails,strategyCostText,attachHourlyStrategies,attachDateStrategies} from './strategy-growth6.mjs?v=10';
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const add=(e,...children)=>{e.append(...children.filter(Boolean));return e};
const btn=(text,data)=>{const e=node('button','ns-btn ns-btn--line',text);e.type='button';for(const [k,v] of Object.entries(data))e.dataset[k]=v;return e};
const short=s=>s?Number(s.slice(5,7))+'/'+Number(s.slice(8,10)):'日付未確認';
const stamp=(s,approximate=false)=>s?formatStamp(s)+(approximate?' 頃・予定':''):'未確認';
const day=s=>s?.slice(0,10)??null;
const pretty=n=>n===0?'0分':(Math.floor(Math.abs(n)/60)?Math.floor(Math.abs(n)/60)+'時間':'')+(Math.abs(n)%60?Math.abs(n)%60+'分':'');
const typeNames={prepare:'準備',application:'出願',result:'発表',exam:'試験',payment:'納入',extension:'延納',document:'書類・来校'};
export const statusNames={entered:'出願済み（入力）','not-entered':'未出願（入力）',unknown:'出願状況 未確認'};
const colors={application:'application',result:'result',exam:'exam',payment:'payment',extension:'extension',document:'document'};
export function strategyAlert(g,{print=false,jump=false}={}){
 const box=node('aside','planner-strategy-alert');box.dataset.strategyRound=g.toId;box.dataset.strategyKind=g.kind;box.dataset.applicationStatus=g.status;box.setAttribute('aria-label',g.toSchool+' '+g.toRound+' の併願出願判断');
 const title=node('strong','planner-strategy-title',strategyTitle(g));const lines=strategyDetails(g);
 box.append(title,node('p','planner-strategy-target',lines[0]));
 const list=node('ul','planner-strategy-details');for(const text of lines.slice(1))list.append(node('li','',text));box.append(list,node('p','planner-strategy-fee',strategyCostText(g)));
 if(jump&&!print){const dates=[...new Set([day(g.deadline),...g.upper.flatMap(d=>[day(d.result),...d.deadlines.map(w=>day(w.end))])].filter(Boolean))];const nav=node('div','planner-strategy-actions');for(const d of dates)nav.append(btn(short(d)+'を見る',{hourJump:d}));if(dates.length)box.append(nav);}
 return box;
}
function plotMarker(pos,kind,label,top,shape=''){
 const x=node('span','hour-point '+shape);x.style.left=pos/14.4+'%';x.dataset.kind=kind;x.style.setProperty('--marker-top',top+'%');x.setAttribute('title',label);x.setAttribute('aria-label',label);return x;
}
function spanBar(plot,s,e,kind,classes=''){
 const x=node('span','hour-bar '+classes);x.dataset.kind=kind;x.style.left=s/14.4+'%';x.style.width=Math.max(0,e-s)/14.4+'%';plot.append(x);return x;
}
function rowLabel(row,title,detail,sourceRefs){const e=node('div','hour-rail');add(e,node('strong','',title),node('span','',detail),sourceRefs?.length?node('span','hour-ref',sourceRefs.map(n=>'['+n+']').join(' ')):null);row.append(e);return e}
function hourPlot(row){const e=node('div','hour-plot');row.append(e);return e}
function eventTime(e){const a=e.sourceStart,b=e.sourceEnd;
 if(e.kind==='result'){const original={...e,start:a,end:b};return formatStamp(a,endpointApproximate(original,'start'))+(b?'／閲覧終了 '+formatStamp(b,endpointApproximate(original,'end')):'');}if(e.kind==='application'||e.kind==='exam'||e.appointment)return a&&b?stamp(a,e.approximate)+'〜'+stamp(b,e.approximate):stamp(a??b,e.approximate)+(e.kind==='exam'&&!b?'（終了時刻未確認）':'');return stamp(b??a,e.approximate);}
function eventRow(e,refs,{print=false}={}){const row=node('div','hour-row hour-event-row');row.dataset.kind=e.kind;row.dataset.precision=e.precision;row.dataset.roundId=e.roundId??'';const title=(e.rank?e.rank+'位 ':'')+(e.school??'')+' '+(e.round??'')+' ｜ '+(typeNames[e.kind]??e.kind)+' '+(e.label??'');const detail=eventTime(e)+(e.windowNote?' ｜ '+e.windowNote:'')+(e.condition?' ｜ 条件：'+e.condition:'')+(e.optional?' ｜ 任意':'')+(e.status==='user-entered'?' ｜ 手入力':'');rowLabel(row,title,detail,refs);const plot=hourPlot(row);
 if(e.precision!=='exact'){plot.append(node('span','hour-undated',e.precision==='approximate'?'予定・時刻未確定（軸に固定しない）':'日付のみ・時刻未確認（軸に固定しない）'));if(e.strategy)row.append(strategyAlert(e.strategy,{print,jump:!print}));return row}
 if(e.point){plot.append(plotMarker(e.start,colors[e.kind],title+' '+detail,50,e.kind==='result'?'circle':e.kind==='application'?'diamond':'square'));}
 else{const bar=spanBar(plot,e.start,e.end,colors[e.kind],e.condition||e.optional?'conditional':'');if(e.continuesBefore)bar.append(node('span','hour-cont-left','←'));if(e.continuesAfter)bar.append(node('span','hour-cont-right','→'));if(!e.continuesBefore)plot.append(plotMarker(e.start,colors[e.kind],'開始 '+detail,50));if(!e.continuesAfter)plot.append(plotMarker(e.end,colors[e.kind],'終了 '+detail,50,e.kind==='application'?'diamond':''));}
 if(e.strategy)row.append(strategyAlert(e.strategy,{print,jump:!print}));return row;
}
function axis(labels,step=1){const head=node('div','hour-row hour-heading');rowLabel(head,'学校・予定','時刻は日本時間 JST');const plot=hourPlot(head);for(let i=0;i<labels.length;i+=step){const tick=node('span','hour-tick',labels[i]);tick.style.left=i/(labels.length-1)*100+'%';if(i===0)tick.classList.add('first');if(i===labels.length-1)tick.classList.add('last');plot.append(tick)}return head}
const hrs=Array.from({length:25},(_,i)=>String(i).padStart(2,'0')+':00');
const columns=v=>({events:v.events,decisions:v.decisions});
export function hourChart(view,{print=false,sourceIndex=()=>[],rows=null}={}){
 const section=node('section','hour-day-section');section.dataset.hourDay=view.day;const date=node('h4','hour-day-title',short(view.day)+'（'+'日月火水木金土'[new Date(view.day+'T00:00:00Z').getUTCDay()]+'）');section.append(date);
 if(!print){const nav=add(node('nav','hour-clock-nav'),node('span','','時刻へ：'),...([0,6,12,18].map(h=>btn(h+'時',{hourScroll:String(h),hourDay:view.day}))));nav.setAttribute('aria-label',short(view.day)+' 時刻位置へスクロール');section.append(nav)}
 const area=node('div','hour-scroll');area.tabIndex=0;area.setAttribute('role','region');area.setAttribute('aria-label',short(view.day)+' 時間別チャート（横スクロール）');const chart=node('div','hour-chart');chart.append(axis(hrs,print?2:1));
 const combined=rows??view.events.map(x=>({event:x}));for(const x of combined){chart.append(eventRow(x.event,sourceIndex([x.event.source,...(x.event.strategy?.sources??[])]),{print}))}
 if(!combined.length)chart.append(add(node('p','hour-empty'),'この日に表示する予定はありません。'));
 area.append(chart);section.append(area);return section;
}
export function scrollToHour(section,h){const region=section?.querySelector('.hour-scroll'),plot=section?.querySelector('.hour-plot');if(region&&plot)region.scrollLeft=Math.max(0,plot.clientWidth*h/24-6)}
export const hourLegend='● 発表／◆ 出願締切／■ 試験・納入・延納等／横棒＝受付・試験の期間／併願判断は対象校の予定行に1件ずつ表示／予定・日付のみは軸の点に置かない。僅差の目安は'+TIGHT_MINUTES+'分以内、出願完了・実際の移動可否を保証しません。';
function sourceBook(items){const map=new Map(),all=[];const index=(sources=[])=>[...new Set((sources??[]).filter(Boolean).map(s=>{const k=(s.url??'')+'|'+(s.title??'')+'|'+(s.section??'');if(!map.has(k)){map.set(k,all.length+1);all.push({...s,n:all.length+1})}return map.get(k)}))];for(const x of items)index([x.event?.source,...(x.event?.strategy?.sources??[])]);return {index,all}}
function sourceFoot(book){const f=node('div','hour-print-sources');for(const s of book.all){const p=node('p','',`[${s.n}] ${s.title??'出典'} ${s.section??''} ${s.checked?'確認 '+s.checked:''} `);if(s.url){const a=node('a','',s.url);a.href=s.url;p.append(a)}else p.append('出典未入力／手入力');f.append(p);for(const a of s.additional??[]){const x=node('p','','追加資料：'+(a.section??'')+' '+a.url);f.append(x)}}return f}
function printShell(title,sub,caption){const page=node('section','hour-print-page');add(page,add(node('header','hour-print-header'),node('h2','',title),node('p','',sub),node('p','',caption)));return page}
function chunks(rows,n=6){if(!rows.length)return [[]];const a=[];for(let i=0;i<rows.length;i+=n)a.push(rows.slice(i,i+n));return a}
// Conservative typesetting budget for A4 landscape with 205pt text rail.
// Long Japanese names can make a single row several lines high. Account for
// them and the actual source footnotes rather than blindly fixing rows/page.
const units=t=>[...String(t??'')].reduce((n,c)=>n+(/^[\x00-\x7f]$/.test(c)?.58:1),0);
const lines=(t,cap)=>Math.max(1,Math.ceil(units(t)/cap));
function printRowHeight(x){
 const e=x.event,title=(e.rank??'')+' '+(e.school??'')+' '+(e.round??'')+' '+(typeNames[e.kind]??e.kind)+' '+(e.label??'');const detail=eventTime(e)+' '+(e.windowNote??'')+' '+(e.condition??'')+(e.optional?' 任意':'')+(e.status==='user-entered'?' 手入力':'');
 return Math.max(35,lines(title,20)*12+lines(detail,23)*11+12)+(e.strategy?[strategyTitle(e.strategy),...strategyDetails(e.strategy),strategyCostText(e.strategy)].reduce((n,t)=>n+lines(t,90)*11+3,12):0);
}
function pageBudget(rows){const book=sourceBook(rows);const foot=book.all.reduce((n,s)=>n+12*lines((s.title??'')+' '+(s.section??'')+' '+(s.checked??'')+' '+(s.url??''),84)+(s.additional??[]).reduce((m,a)=>m+12*lines((a.section??'')+' '+(a.url??''),84),0),0);return rows.reduce((n,x)=>n+printRowHeight(x),0)+foot}
function printParts(rows){if(!rows.length)return [[]];const parts=[];let part=[];for(const r of rows){const next=[...part,r];if(part.length&&(next.length>6||pageBudget(next)>340)){parts.push(part);part=[r]}else part=next}if(part.length)parts.push(part);return parts}
// Hour print pages use one 24-hour axis each. Rows are chunked deliberately so
// a long school name is never squeezed to fit the whole schedule on one page.
export function buildHourPrint(root,events,groups,from,count,caption){
 root.replaceChildren();const dates=chartDays(from,count),attached=attachHourlyStrategies(dates.map(d=>hourlyDay(events,[],d)),groups);
 for(const view of attached.views){const d=view.day,rows=view.events.map(event=>({event})),parts=printParts(rows);for(let i=0;i<parts.length;i++){const part=parts[i],book=sourceBook(part),page=printShell('時間別チャート',short(d)+'　'+(i+1)+' / '+parts.length+'　表示範囲 '+short(from)+'〜'+short(dates.at(-1)),caption);page.append(hourChart(view,{print:true,rows:part,sourceIndex:book.index}),node('p','hour-print-legend',hourLegend),sourceFoot(book));root.append(page)}}
 if(attached.unplaced.length)root.lastElementChild?.append(node('p','hour-print-legend','表示外の試験の併願判断 '+attached.unplaced.length+'件は画面の日付移動で確認してください。'));
}
// Chart-only print for the existing week/day modes. Periods are date bins,
// not precise midnight times; preserve start/end labels and use separate pages.
export function buildDatePrint(root,events,scale,caption,year,startDate,groups=[]){
 root.replaceChildren();const bounds=chartViewport(events,year,startDate);
 const sourceEvents=events.flatMap(applicationWindows).filter(e=>e.start||e.end),block=scale==='day'?7:28,blocks=[],raw=[];
 for(let offset=0;offset<bounds.days;offset+=block){const length=Math.min(block,bounds.days-offset),start=dateShift(bounds.start,offset),last=dateShift(start,length-1),from=dayNumber(start),to=from+length,bi=blocks.length;blocks.push({length,start,last,offset});
  for(const e of sourceEvents){const isRange=['application','exam'].includes(e.kind)||e.appointment;const a=isRange?(e.start??e.end):(e.kind==='result'?(e.start??e.end):(e.end??e.start)),b=isRange?(e.end??a):a;if(!a||!b)continue;const x=dayNumber(a),y=dayNumber(b);if(y<from||x>=to)continue;const targetDay=y>=from&&y<to?day(b):x>=from?day(a):start;raw.push({bi,day:targetDay,event:{...e,sourceStart:e.start,sourceEnd:e.end,precision:'exact',start:(Math.max(x,from)-from+.5)/length*1440,end:(Math.min(y,to-1)-from+.5)/length*1440,continuesBefore:x<from,continuesAfter:y>=to,point:x===y}})}
 }
 const attached=attachDateStrategies(raw,groups);for(const [bi,{length,start,last,offset}] of blocks.entries()){const rows=attached.rows.filter(r=>r.bi===bi).map(({event})=>({event}));if(!rows.length&&offset>0)continue;const parts=printParts(rows);for(let i=0;i<parts.length;i++){const part=parts[i],book=sourceBook(part),page=printShell((scale==='day'?'日別':'週間')+'チャート',short(start)+'〜'+short(last)+'　'+(i+1)+' / '+parts.length+'　表示範囲 '+short(bounds.start)+'〜'+short(bounds.end),caption);const chart=node('div','hour-chart date-print-chart');chart.style.setProperty('--hour-grid',100/length+'%');const labels=Array.from({length:length+1},(_,j)=>j===length?'':short(dateShift(start,j)));chart.append(axis(labels,scale==='day'?1:7));for(const x of part)chart.append(eventRow(x.event,book.index([x.event.source,...(x.event.strategy?.sources??[])]),{print:true}));if(!part.length)chart.append(node('p','hour-empty','この期間に予定はありません。'));page.append(chart,node('p','hour-print-legend','横軸は日付単位（時刻ではない）。●発表／◆締切／■試験・納入、横棒＝期間。時刻は左欄。予定・条件・任意は左欄参照。'),sourceFoot(book));root.append(page)}}
 if(attached.unplaced.length)root.lastElementChild?.append(node('p','hour-print-legend','表示外の試験の併願判断 '+attached.unplaced.length+'件は画面の日付移動で確認してください。'));
}
