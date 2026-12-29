import {formatStamp,dayNumber,chartViewport} from './planner-ampm.mjs?v=3';
import {chartDays,dateShift,hourlyDay,applicationWindows,TIGHT_MINUTES} from './hourly.mjs?v=2';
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
export function judgmentText(d){
 const relation=d.relation;
 if(relation==='unknown')return '時刻・日付・予定が未確定。順序と余裕は断定できません。';
 if(relation==='late')return '締切は発表の '+pretty(d.gap)+' 前。結果待ちでは間に合わない';
 if(relation==='same')return '同時刻。余裕0分、結果を待たず準備・出願を検討';
 const available=d.usable!=null&&d.usable<d.gap?'（受付可能時間の計 '+pretty(d.usable)+'。受付条件あり）':'';
 return '発表から締切まで '+pretty(d.gap)+(relation==='tight'?'・僅差、準備不足に注意':'')+available;
}
function suggestion(d){
 if(d.status==='entered')return '出願済みの入力があります。結果待ちのためにこの出願をやり直す必要はありません。受験票・書類と出願完了を確認。';
 if(d.relation==='unknown')return '公式時刻と出願状況を確認。必要なら結果を待たず、事前の書類・支払い準備や出願を検討。';
 if(['same','late','tight'].includes(d.relation))return '結果を待たず、書類・費用・受験票を整え、前倒しの出願を検討。';
 return (d.startsLater?'発表後も受付開始・再開まで待つ必要があります。':'')+'入力・検定料支払い・必要書類・受付完了まで含めた余裕は保証しません。'+(d.openingUnknown?' 受付開始時刻を確認。':'');
}
function labelDecision(d){return (d.sameSchool?'同校・別回｜':'')+d.fromRank+'位 '+d.fromSchool+' '+d.fromRound+' → '+d.toRank+'位 '+d.toSchool+' '+d.toRound}
export function decisionCard(d,{print=false}={}){
 const card=node('article','hour-decision-card');card.dataset.relation=d.relation;card.dataset.applicationStatus=d.status;
 const title=node('h4','',labelDecision(d));const times=add(node('div','hour-decision-times'),add(node('p'),node('span','','● 発表'),node('strong','',stamp(d.result,d.resultApproximate))),node('span','hour-between','→'),add(node('p'),node('span','','◆ 出願締切'),node('strong','',stamp(d.deadline,d.deadlineApproximate))));
 add(card,add(node('div','hour-card-title'),title,node('span','hour-status',statusNames[d.status]??statusNames.unknown)),times,node('p','hour-verdict',judgmentText(d)),node('p','hour-advice',suggestion(d)));
 if(d.windows.length>1){card.append(node('p','hour-advice','受付期間は別窓口：'+d.windows.map(w=>stamp(w.start)+'〜'+stamp(w.end)+' '+(w.windowNote??w.label)).join(' ／ ')+'。間の空白は受付不可。'));}
 if(d.sameSchool)card.append(node('p','hour-advice','同じ学校の別回。前回の不合格を仮定した比較です。後の受験が可能か、複数回出願の条件を学校要項で確認。'));
 if(d.manual)card.append(node('p','hour-advice','手入力の日時を使用。学校の公式確認ではありません。'));
 const unresolved=d.otherHigher.filter(x=>x.relation!=='window');if(unresolved.length){card.append(node('p','hour-advice','ほかの上位結果も要確認：'+unresolved.map(x=>x.school+' '+x.round+' '+stamp(x.start,x.approximate)).join(' ／ ')+'。すべての上位校を待てるとは限りません。'))}else if(d.otherHigher.length){card.append(node('p','hour-advice','ほかの上位校・別回の結果もあります。すべての必要な合否を確認して判断してください。'))}
 if(!print){const controls=node('div','hour-card-actions');if(d.result)controls.append(btn('発表日を見る',{hourJump:day(d.result)}));if(d.deadline)controls.append(btn('締切日を見る',{hourJump:day(d.deadline)}));card.append(controls)}
 return card;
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
 if(e.kind==='result')return stamp(a,e.approximate);if(e.kind==='application'||e.kind==='exam'||e.appointment)return a&&b?stamp(a,e.approximate)+'〜'+stamp(b,e.approximate):stamp(a??b,e.approximate)+(e.kind==='exam'&&!b?'（終了時刻未確認）':'');return stamp(b??a,e.approximate);}
function eventRow(e,refs){const row=node('div','hour-row hour-event-row');row.dataset.kind=e.kind;row.dataset.precision=e.precision;const title=(e.rank?e.rank+'位 ':'')+(e.school??'')+' '+(e.round??'')+' ｜ '+(typeNames[e.kind]??e.kind)+' '+(e.label??'');const detail=eventTime(e)+(e.windowNote?' ｜ '+e.windowNote:'')+(e.condition?' ｜ 条件：'+e.condition:'')+(e.optional?' ｜ 任意':'')+(e.status==='user-entered'?' ｜ 手入力':'');rowLabel(row,title,detail,refs);const plot=hourPlot(row);
 if(e.precision!=='exact'){plot.append(node('span','hour-undated',e.precision==='approximate'?'予定・時刻未確定（軸に固定しない）':'日付のみ・時刻未確認（軸に固定しない）'));return row}
 if(e.point){plot.append(plotMarker(e.start,colors[e.kind],title+' '+detail,50,e.kind==='result'?'circle':e.kind==='application'?'diamond':'square'));}
 else{const bar=spanBar(plot,e.start,e.end,colors[e.kind],e.condition||e.optional?'conditional':'');if(e.continuesBefore)bar.append(node('span','hour-cont-left','←'));if(e.continuesAfter)bar.append(node('span','hour-cont-right','→'));if(!e.continuesBefore)plot.append(plotMarker(e.start,colors[e.kind],'開始 '+detail,50));if(!e.continuesAfter)plot.append(plotMarker(e.end,colors[e.kind],'終了 '+detail,50,e.kind==='application'?'diamond':''));}
 return row;
}
function judgmentRow(d,refs){const row=node('div','hour-row hour-judgment-row');row.dataset.relation=d.relation;row.dataset.applicationStatus=d.status;rowLabel(row,labelDecision(d),`● ${stamp(d.result,d.resultApproximate)}　→　◆ ${stamp(d.deadline,d.deadlineApproximate)}｜${judgmentText(d)}｜${statusNames[d.status]}`,refs);const plot=hourPlot(row);
 if(d.precision==='unknown'){plot.append(node('span','hour-undated','発表・締切の順序未確定'));return row}
 const x=spanBar(plot,d.segmentStart,d.segmentEnd,'decision',d.relation==='late'?'reverse':d.relation==='same'?'same':'forward');x.append(node('span',d.relation==='late'?'hour-arrow-left':'hour-arrow-right',d.relation==='late'?'←':d.relation==='same'?'0':'→'));
 if(d.continuesBefore)x.append(node('span','hour-cont-left','…'));if(d.continuesAfter)x.append(node('span','hour-cont-right','…'));
 if(d.resultMinute!=null)plot.append(plotMarker(d.resultMinute,'result','発表 '+stamp(d.result),35,'circle'));
 if(d.deadlineMinute!=null)plot.append(plotMarker(d.deadlineMinute,'application','締切 '+stamp(d.deadline),66,'diamond'));
 return row;
}
function axis(labels,step=1){const head=node('div','hour-row hour-heading');rowLabel(head,'学校・予定','時刻は日本時間 JST');const plot=hourPlot(head);for(let i=0;i<labels.length;i+=step){const tick=node('span','hour-tick',labels[i]);tick.style.left=i/(labels.length-1)*100+'%';if(i===0)tick.classList.add('first');if(i===labels.length-1)tick.classList.add('last');plot.append(tick)}return head}
const hrs=Array.from({length:25},(_,i)=>String(i).padStart(2,'0')+':00');
const columns=v=>({events:v.events,decisions:v.decisions});
export function hourChart(view,{print=false,sourceIndex=()=>[],rows=null}={}){
 const section=node('section','hour-day-section');section.dataset.hourDay=view.day;const date=node('h4','hour-day-title',short(view.day)+'（'+'日月火水木金土'[new Date(view.day+'T00:00:00Z').getUTCDay()]+'）');section.append(date);
 if(!print){const nav=add(node('nav','hour-clock-nav'),node('span','','時刻へ：'),...([0,6,12,18].map(h=>btn(h+'時',{hourScroll:String(h),hourDay:view.day}))));nav.setAttribute('aria-label',short(view.day)+' 時刻位置へスクロール');section.append(nav)}
 const area=node('div','hour-scroll');area.tabIndex=0;area.setAttribute('role','region');area.setAttribute('aria-label',short(view.day)+' 時間別チャート（横スクロール）');const chart=node('div','hour-chart');chart.append(axis(hrs,print?2:1));
 const combined=rows??[...view.decisions.map(x=>({decision:x})),...view.events.map(x=>({event:x}))];for(const x of combined){chart.append(x.decision?judgmentRow(x.decision,sourceIndex(x.decision.sources)):eventRow(x.event,sourceIndex([x.event.source])))}
 if(!combined.length)chart.append(add(node('p','hour-empty'),'この日に表示する予定はありません。'));
 area.append(chart);section.append(area);return section;
}
export function scrollToHour(section,h){const region=section?.querySelector('.hour-scroll'),plot=section?.querySelector('.hour-plot');if(region&&plot)region.scrollLeft=Math.max(0,plot.clientWidth*h/24-6)}
export const hourLegend='● 発表／◆ 出願締切／■ 試験・納入・延納等／横棒＝受付・試験の期間／矢印＝発表から締切への時系列（←は締切先行）／予定・日付のみは軸の点に置かない。僅差の目安は'+TIGHT_MINUTES+'分以内、出願完了・実際の移動可否を保証しません。';
function sourceBook(items){const map=new Map(),all=[];const index=(sources=[])=>[...new Set((sources??[]).filter(Boolean).map(s=>{const k=(s.url??'')+'|'+(s.title??'')+'|'+(s.section??'');if(!map.has(k)){map.set(k,all.length+1);all.push({...s,n:all.length+1})}return map.get(k)}))];for(const x of items)index(x.decision?x.decision.sources:[x.event?.source]);return {index,all}}
function sourceFoot(book){const f=node('div','hour-print-sources');for(const s of book.all){const p=node('p','',`[${s.n}] ${s.title??'出典'} ${s.section??''} ${s.checked?'確認 '+s.checked:''} `);if(s.url){const a=node('a','',s.url);a.href=s.url;p.append(a)}else p.append('出典未入力／手入力');f.append(p);for(const a of s.additional??[]){const x=node('p','','追加資料：'+(a.section??'')+' '+a.url);f.append(x)}}return f}
function printShell(title,sub,caption){const page=node('section','hour-print-page');add(page,add(node('header','hour-print-header'),node('h2','',title),node('p','',sub),node('p','',caption)));return page}
function chunks(rows,n=6){if(!rows.length)return [[]];const a=[];for(let i=0;i<rows.length;i+=n)a.push(rows.slice(i,i+n));return a}
// Conservative typesetting budget for A4 landscape with 205pt text rail.
// Long Japanese names can make a single row several lines high. Account for
// them and the actual source footnotes rather than blindly fixing rows/page.
const units=t=>[...String(t??'')].reduce((n,c)=>n+(/^[\x00-\x7f]$/.test(c)?.58:1),0);
const lines=(t,cap)=>Math.max(1,Math.ceil(units(t)/cap));
function printRowHeight(x){
 if(x.decision){const d=x.decision;return Math.max(35,lines(labelDecision(d),20)*12+lines(stamp(d.result,d.resultApproximate)+' '+stamp(d.deadline,d.deadlineApproximate)+' '+judgmentText(d)+' '+statusNames[d.status],23)*11+12)}
 const e=x.event,title=(e.rank??'')+' '+(e.school??'')+' '+(e.round??'')+' '+(typeNames[e.kind]??e.kind)+' '+(e.label??'');const detail=eventTime(e)+' '+(e.windowNote??'')+' '+(e.condition??'')+(e.optional?' 任意':'')+(e.status==='user-entered'?' 手入力':'');
 return Math.max(35,lines(title,20)*12+lines(detail,23)*11+12);
}
function pageBudget(rows){const book=sourceBook(rows);const foot=book.all.reduce((n,s)=>n+12*lines((s.title??'')+' '+(s.section??'')+' '+(s.checked??'')+' '+(s.url??''),84)+(s.additional??[]).reduce((m,a)=>m+12*lines((a.section??'')+' '+(a.url??''),84),0),0);return rows.reduce((n,x)=>n+printRowHeight(x),0)+foot}
function printParts(rows){if(!rows.length)return [[]];const parts=[];let part=[];for(const r of rows){const next=[...part,r];if(part.length&&(next.length>6||pageBudget(next)>340)){parts.push(part);part=[r]}else part=next}if(part.length)parts.push(part);return parts}
// Hour print pages use one 24-hour axis each. Rows are chunked deliberately so
// a long school name is never squeezed to fit the whole schedule on one page.
export function buildHourPrint(root,events,decisions,from,count,caption){
 root.replaceChildren();for(const d of chartDays(from,count)){const view=hourlyDay(events,decisions,d);const rows=[...view.decisions.map(x=>({decision:x})),...view.events.map(x=>({event:x}))],parts=printParts(rows);for(let i=0;i<parts.length;i++){const part=parts[i],book=sourceBook(part),page=printShell('時間別チャート',short(d)+'　'+(i+1)+' / '+parts.length+'　表示範囲 '+short(from)+'〜'+short(chartDays(from,count).at(-1)),caption);page.append(hourChart(view,{print:true,rows:part,sourceIndex:book.index}),node('p','hour-print-legend',hourLegend),sourceFoot(book));root.append(page)}}
 const missing=decisions.filter(d=>!d.result&&!d.deadline);if(missing.length){for(const part of chunks(missing,1)){const book=sourceBook(part.map(decision=>({decision}))),page=printShell('時間別チャート：日時未確認', '発表・締切の日付が両方未確認のため軸外',caption);for(const d of part)page.append(decisionCard(d,{print:true}));page.append(sourceFoot(book));root.append(page)}}
}
// Chart-only print for the existing week/day modes. Periods are date bins,
// not precise midnight times; preserve start/end labels and use separate pages.
export function buildDatePrint(root,events,scale,caption,year,startDate){
 root.replaceChildren();const bounds=chartViewport(events,year,startDate);
 const sourceEvents=events.flatMap(applicationWindows).filter(e=>e.start||e.end);const block=scale==='day'?7:28;
 for(let offset=0;offset<bounds.days;offset+=block){const length=Math.min(block,bounds.days-offset),start=dateShift(bounds.start,offset),last=dateShift(start,length-1),from=dayNumber(start),to=from+length;
  const rows=[];for(const e of sourceEvents){const isRange=['application','exam'].includes(e.kind)||e.appointment;const a=isRange?(e.start??e.end):(e.kind==='result'?(e.start??e.end):(e.end??e.start)),b=isRange?(e.end??a):a;if(!a||!b)continue;const x=dayNumber(a),y=dayNumber(b);if(y<from||x>=to)continue;rows.push({event:{...e,sourceStart:e.start,sourceEnd:e.end,precision:'exact',start:(Math.max(x,from)-from+.5)/length*1440,end:(Math.min(y,to-1)-from+.5)/length*1440,continuesBefore:x<from,continuesAfter:y>=to,point:x===y}})}
  if(!rows.length&&offset>0)continue;const parts=printParts(rows);for(let i=0;i<parts.length;i++){const part=parts[i],book=sourceBook(part),page=printShell((scale==='day'?'日別':'週間')+'チャート',short(start)+'〜'+short(last)+'　'+(i+1)+' / '+parts.length+'　表示範囲 '+short(bounds.start)+'〜'+short(bounds.end),caption);const chart=node('div','hour-chart date-print-chart');chart.style.setProperty('--hour-grid',100/length+'%');const labels=Array.from({length:length+1},(_,j)=>j===length?'':short(dateShift(start,j)));chart.append(axis(labels,scale==='day'?1:7));for(const x of part)chart.append(eventRow(x.event,book.index([x.event.source])));if(!part.length)chart.append(node('p','hour-empty','この表示範囲に予定はありません。'));page.append(chart,node('p','hour-print-legend','横軸は日付単位（時刻ではない）。●発表／◆締切／■試験・納入、横棒＝期間。時刻は左欄。予定・条件・任意は左欄参照。'),sourceFoot(book));root.append(page)}
 }
}
