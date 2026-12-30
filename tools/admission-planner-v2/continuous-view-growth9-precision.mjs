import {dateShift} from './hourly-growth4.mjs?v=8';
import {continuousLegend,continuousPrintDays,markerLabels,examTimeLabel} from './continuous-hourly-growth9-precision.mjs?v=14';
import {dayNumber} from './planner-growth4.mjs?v=8';
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x};
const short=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10));
const symbols={application:'◆',exam:'━',result:'●',payment:'■',extension:'◇'};
const subs={application:'出願',exam:'試験',result:'発表',payment:'入金',extension:'延納'};
const serious=m=>['advance','advance-payment','advance-extension'].includes(m.risk);
const hourPx=40;
const riskText=m=>m.risk==='advance'?'先に併願出願が必要':m.risk==='advance-payment'?'先行入金':m.risk==='advance-extension'?'先行延納手続':m.risk==='check'?'要確認':'';
const markerText=m=>m.kind==='exam'?(m.clipped?'← ':'')+'━ 試験 '+examTimeLabel(m):(serious(m)?'! ':m.risk==='check'?'? ':'')+(m.clipped?'← ':'')+(symbols[m.kind]??'・')+' '+subs[m.kind]+(m.precision==='day'&&!m.clipped?' 日付':m.precision==='approximate'&&!m.clipped?' 予定':!m.clipped&&m.at?.includes('T')?' '+m.at.slice(11):'');
function heading(model,{print=false,date=null}={}){
 const h=el('div','ct-row ct-header'),rail=el('div','ct-rail','学校・試験'),plot=el('div','ct-axis');h.append(rail,plot);
 const n=print?1:model.days;
 for(let i=0;i<n;i++){
  const d=print?date:dateShift(model.start,i),box=el('div','ct-day'),label=el('strong','ct-date',short(d)+'（'+'日月火水木金土'[new Date(d+'T00:00:00Z').getUTCDay()]+'）'),hours=el('div','ct-hours');box.append(label,hours);
  for(let hour=0;hour<24;hour+=(print?3:1))hours.append(el('span','',String(hour).padStart(2,'0')));
  plot.append(box);
 }
 return h;
}
function rail(row){const box=el('div','ct-rail');box.append(el('span','ct-rank',row.rank===1?'本命':row.rank+'位'),el('strong','',row.school),el('span','ct-round',row.round+' ｜ '+short(row.examDate)));return box;}
function partition(items,unitPx,limit){
 const trackEnds=[],out=[];
 const ranges=items.map(m=>{const labelWidth=(m.kind==='exam'?178:142)/unitPx;const right=m.x>limit-labelWidth&&m.x>0,begin=right?Math.max(0,m.x-labelWidth):m.x,end=Math.max(m.to+8/unitPx,right?m.x:m.x+labelWidth);return{...m,right,begin,occupiedEnd:end}});
 for(const m of ranges.sort((a,b)=>a.begin-b.begin||a.x-b.x)){
  // Entire visible label and exact range occupy the track. At right edge the
  // label is leftward from the real point so it cannot clip or hide a prior mark.
  let idx=trackEnds.findIndex(end=>end<=m.begin);if(idx<0){idx=trackEnds.length;trackEnds.push(m.occupiedEnd)}else trackEnds[idx]=m.occupiedEnd;
  out.push({...m,track:idx});
 }
 return {items:out,height:Math.max(1,trackEnds.length)};
}
function visibleMark(m,model,date=null){
 if(m.offset==null)return null;
 if(!date)return{...m,x:m.offset/60,to:m.endOffset/60};
 const a=(dayNumber(date)-dayNumber(model.start))*1440,b=a+1440;
 if(m.clipped&&!(m.precision==='interval'&&m.endOffset>0))return date===model.start?{...m,x:0,to:0}:null;
 if(m.offset>=b||m.endOffset<a||m.endOffset===a&&m.offset<a)return null;
 return{...m,x:(Math.max(a,m.offset)-a)/60,to:(Math.min(b,m.endOffset)-a)/60};
}
function tooltip(chart){
 const panel=el('aside','ct-tip');panel.id='continuous-event-tip';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','予定の詳細');
 const close=el('button','ct-tip-close','閉じる');close.type='button';const body=el('div','ct-tip-body');panel.append(close,body);chart.append(panel);
 let current=null,pinned=false,restore=null,delay=null,pointerAnchor=null;
 const cancelDelay=()=>{if(delay!==null){clearTimeout(delay);delay=null}};
 const hide=()=>{cancelDelay();if(current){current.setAttribute('aria-expanded','false');current.removeAttribute('aria-describedby');}current=null;pinned=false;pointerAnchor=null;panel.hidden=true;};
 const position=()=>{if(!current||panel.hidden)return;const r=pointerAnchor??current.getBoundingClientRect(),w=panel.offsetWidth,h=panel.offsetHeight;panel.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+Math.min(40,r.width/2)))+'px';const below=r.bottom+6;panel.style.top=Math.max(8,Math.min(innerHeight-h-8,below+h<=innerHeight-8?below:r.top-h-6))+'px';};
 const show=(b,m,hold=false,anchor=null)=>{cancelDelay();if(current&&current!==b){current.setAttribute('aria-expanded','false');current.removeAttribute('aria-describedby');}current=b;pinned=hold;pointerAnchor=anchor;body.replaceChildren(el('strong','ct-tip-title',riskText(m)||markerLabels[m.kind]));for(const t of m.details)body.append(el('p','',t));panel.hidden=false;b.setAttribute('aria-expanded','true');b.setAttribute('aria-describedby',panel.id);position();};
 const closeAndRestore=()=>{const old=current;hide();if(old&&document.activeElement!==old){restore=old;old.focus({preventScroll:true});restore=null}};close.onclick=closeAndRestore;
 const deferHide=()=>{cancelDelay();delay=setTimeout(()=>{if(!pinned&&document.activeElement!==current&&!panel.contains(document.activeElement))hide()},240)};
 panel.addEventListener('pointerenter',cancelDelay);panel.addEventListener('pointerleave',deferHide);
 chart.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){closeAndRestore();e.stopPropagation();}});
 chart.addEventListener('focusout',e=>{if(!pinned&&current===e.target&&!panel.contains(e.relatedTarget))hide()});
 const scroller=chart.querySelector('.ct-scroll');scroller.addEventListener('scroll',()=>{if(!current)return;if(document.activeElement===current||pinned){requestAnimationFrame(()=>{if(!current)return;const r=current.getBoundingClientRect(),s=scroller.getBoundingClientRect();if(r.right<s.left||r.left>s.right||r.bottom<s.top||r.top>s.bottom)hide();else position()})}else hide()},{passive:true});
 return{bind(b,m){b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',panel.id);b.setAttribute('aria-label',markerText(m)+'。'+(riskText(m)?riskText(m)+'。':'')+m.details.join('。'));b.addEventListener('pointerenter',e=>{cancelDelay();if(e.pointerType==='mouse'&&!pinned)show(b,m)});b.addEventListener('pointerleave',()=>{if(!pinned&&document.activeElement!==b)deferHide()});b.addEventListener('focus',()=>{if(restore!==b&&(current!==b||!pinned))show(b,m)});b.addEventListener('click',()=>{if(current===b&&pinned)hide();else show(b,m,true)})},bindBand(band,b,m){
  const anchor=e=>({left:e.clientX,top:e.clientY,bottom:e.clientY,width:0});
  band.addEventListener('pointerenter',e=>{cancelDelay();if(e.pointerType==='mouse'&&!pinned)show(b,m,false,anchor(e))});
  band.addEventListener('pointerleave',()=>{if(!pinned&&document.activeElement!==b)deferHide()});
  band.addEventListener('click',e=>{if(current===b&&pinned)hide();else show(b,m,true,anchor(e))});
 },hide};
}
function marksRow(row,model,{print=false,date=null,tip=null}={}){
 const r=el('div','ct-row ct-exam-row');r.dataset.timelineRound=row.id;r.append(rail(row));
 const plot=el('div','ct-plot'),unknown=row.marks.filter(m=>m.offset==null);
 r.append(plot);
 const scale=print?24:model.days*24;
 const applicable=row.marks.map(m=>visibleMark(m,model,date)).filter(Boolean);
 if(applicable.length){
  const {items,height}=partition(applicable,print?19:hourPx,scale);
  const lane=el('div','ct-lane');lane.style.setProperty('--tracks',String(height));lane.dataset.lane='exam-round';
  for(const m of items){
   const marker=el(print?'span':'button','ct-marker',markerText(m));marker.dataset.markerKind=m.kind;marker.dataset.risk=m.risk??'';marker.dataset.precision=m.precision;marker.dataset.clipped=String(m.clipped);marker.dataset.at=m.at??'';marker.dataset.end=m.kind==='exam'?(m.end??''):'';marker.setAttribute('data-event-id',m.id);marker.style.left=m.x/scale*100+'%';marker.style.setProperty('--track',String(m.track));
   if(m.x===0)marker.classList.add('ct-left');if(m.right)marker.classList.add('ct-right');
   if(m.to>m.x){const band=el('span','ct-band');band.dataset.precision=m.precision;band.dataset.kind=m.kind;band.dataset.eventId=m.id;band.setAttribute('aria-hidden','true');band.style.left=m.x/scale*100+'%';band.style.width=(m.to-m.x)/scale*100+'%';band.style.setProperty('--track',String(m.track));if(!print&&m.kind==='exam'&&m.precision==='interval')tip.bindBand(band,marker,m);lane.append(band);}
   if(!print){marker.type='button';tip.bind(marker,m);}lane.append(marker);
  }plot.append(lane);
 }
 if(!applicable.length)plot.append(el('p','ct-noevent',print?'この日の軸上の予定なし':'この試験の日時が未確認です。'));
 if(!print&&unknown.length){const x=el('button','ct-unknown','時刻・日付未確認 '+unknown.length+'件');x.type='button';x.dataset.unknownRound=row.id;tip.bind(x,{kind:'exam',details:unknown.flatMap(m=>m.details),risk:'check'});r.querySelector('.ct-rail').append(x);}
 return r;
}
export function continuousChart(model){
 const shell=el('div','ct-shell'),scroll=el('div','ct-scroll'),grid=el('div','ct-grid');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','2月1日からの時間別チャート・横スクロール');scroll.append(grid);shell.append(scroll);
 grid.style.setProperty('--days',model.days);grid.style.setProperty('--day-width',24*hourPx+'px');grid.append(heading(model));const tip=tooltip(shell);
 for(const row of model.rows)grid.append(marksRow(row,model,{tip}));
 scroll.addEventListener('keydown',e=>{if(e.target!==scroll)return;const dir=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(dir){scroll.scrollBy({left:dir*hourPx*3});e.preventDefault()}else if(e.key==='Home'||e.key==='End'){scroll.scrollLeft=e.key==='Home'?0:scroll.scrollWidth;e.preventDefault()}});
 return shell;
}
function sources(rows){const result=el('div','ct-print-sources');for(const r of rows){const s=r.source;if(!s)continue;result.append(el('p','',r.school+' '+r.round+' 出典：'+(s.title??'')+' '+(s.section??'')+' '+(s.url??'手入力・未確認')));for(const a of s.additional??[])result.append(el('p','','追加資料：'+(a.section??'')+' '+a.url));}return result;}
function detailBlock(mark){const x=el('li','ct-print-event');x.dataset.risk=mark.risk??'';x.append(el('strong','',markerText(mark)+' '+(riskText(mark)||'')+' '+mark.school+' '+mark.label));for(const line of mark.details.slice(1))x.append(el('p','',line));return x;}
export function buildContinuousPrint(root,model,caption){
 root.replaceChildren();
 for(const date of continuousPrintDays(model)){
  const included=model.rows.filter(r=>r.marks.some(m=>visibleMark(m,model,date)||date===model.start&&m.offset==null));
  const page=el('section','hour-print-page ct-print-page');
  const h=el('header','hour-print-header');h.append(el('h2','','時間別チャート '+short(date)),el('p','',short(model.start)+'〜'+short(model.end)+' の連続時間軸（日ごとに分割・2/6以降の予定がない日は省略）'),el('p','',caption));page.append(h);
  const grid=el('div','ct-grid ct-print-grid');grid.append(heading(model,{print:true,date}));for(const r of included)grid.append(marksRow(r,model,{print:true,date}));if(!included.length)grid.append(el('p','ct-noevent','この日に表示する予定はありません。'));page.append(grid,el('p','hour-print-legend',continuousLegend+' 印の詳しい内容を以下に、出典は最後に記載します。'));
  for(const r of included){const block=el('section','ct-print-details');block.append(el('h3','',r.school+' '+r.round));const list=el('ul','');for(const m of r.marks.filter(m=>visibleMark(m,model,date)||date===model.start&&m.offset==null))list.append(detailBlock(m));block.append(list);page.append(block);}
  root.append(page);
 }
 if(root.lastElementChild){const book=el('section','ct-print-sourcebook');book.append(el('h3','','学校公式要項・出典'),sources(model.rows));root.lastElementChild.append(book);}
}
