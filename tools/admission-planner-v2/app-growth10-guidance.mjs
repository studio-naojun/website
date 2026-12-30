import {scopeKey,validateGroup,validateIndex,orderedVisible,CATALOG_SHA,PROVIDER_INFO} from './slot-reference-growth7.mjs?v=11';
import {slotSequence,nextSlot,makeShare,decodeShare,materializeShare,parseReferenceInput,restoreReference,referenceFor,rankCandidates} from './flow-growth5.mjs?v=9';
import {readings} from './readings-growth5.mjs?v=9';
import {validateCatalog,createPlan,addRound,removeRound,moveRank,selectedRounds,buildSchedule,advise,alternatives,parseSaved,makeManual,eligible,timelineBounds,dayNumber,endpointApproximate,clockLabel,formatStamp,examSlot,occupiesSlot,mandatoryExamDates,occupiesSlotOn,candidateIssue,selectionConflicts,confirmPriorStage,chartViewport} from './planner-growth5.mjs?v=14';
import {hourlyDay,chartDays,dateShift,setApplicationStatus} from './hourly-growth4.mjs?v=8';
import {applicationStrategies,attachHourlyStrategies} from './strategy-growth6.mjs?v=10';
import {strategyAlert,statusNames,buildDatePrint} from './hourly-view-strategy-growth2.mjs?v=14';
import {buildContinuousTimeline,continuousLegend} from './continuous-hourly-growth9-precision.mjs?v=14';
import {continuousChart,buildContinuousPrint} from './continuous-view-growth9-precision.mjs?v=14';
const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x};
const append=(el,...kids)=>{el.append(...kids.filter(Boolean));return el};
const button=(label,attrs={},cls='ns-btn ns-btn--line')=>{const b=node('button',cls,label);b.type='button';for(const [k,v] of Object.entries(attrs))b.setAttribute(k,v);return b};
const link=(url,label)=>{if(!url)return node('span','',label);const a=node('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.append(node('span','ns-sr','（新しいタブ）'));return a};
const LEGACY_KEY='naojun-admission-planner-v2:1',EXPANDED_KEY='naojun-admission-planner-v2:expanded:1',PREVIOUS_KEY='naojun-admission-planner-v2:growth:1',PREVIOUS2_KEY='naojun-admission-planner-v2:growth:2',PREVIOUS3_KEY='naojun-admission-planner-v2:growth:3',PREVIOUS4_KEY='naojun-admission-planner-v2:growth:4',KEY='naojun-admission-planner-v2:growth:5',REF_KEY='naojun-admission-planner-v2:reference:1';
const slotName={AM:'午前',PM:'午後',unknown:'時間帯未確認'};
const genderName={girls:'女子',boys:'男子',coed:'共学'};
const providerName={yotsuya:'四谷大塚',nichinoken:'日能研',sapix:'SAPIX'};
const kinds={prepare:'準備',application:'出願',exam:'試験',result:'発表',payment:'納入',extension:'延納',document:'書類・手続'};
const dateLabel=s=>s?Number(s.slice(5,7))+'/'+Number(s.slice(8,10)):'未確認';
const weekdayLabel=s=>dateLabel(s)+'（'+'日月火水木金土'[new Date(s+'T00:00:00Z').getUTCDay()]+'）';
const yen=n=>n==null?'金額未確認':n.toLocaleString('ja-JP')+'円';
const actionDate=e=>e.kind==='result'||e.kind==='exam'||e.kind==='prepare'||e.appointment?(e.start??e.end):(e.end??e.start);
let catalog,p,reference=null,pendingImport=null,activeDay='jan',activeSlot='AM',pendingYear,pendingGender,altCandidate=null,scale='week',hourDate=null,hourCount=1,printState=null;
const base=new URL('./',import.meta.url);
const orderGroups=new Map(),orderPending=new Set();let orderIndexPromise=null,orderCatalogMatched=false;
const publicReferenceContext=()=>p.year===2027&&Object.hasOwn(PROVIDER_INFO,p.provider)&&['girls','boys'].includes(p.gender);
const ownReferenceContext=()=>reference&&p.year===reference.year&&p.provider===reference.provider&&p.gender===reference.gender;
function currentOrderScopes(){
 if(!publicReferenceContext()||ownReferenceContext())return [];
 const jan=activeDay==='jan',date=jan?$('jan-date').value:activeDay;
 return date?(jan?['AM','PM','unknown']:[activeSlot,'unknown']).map(slot=>({year:p.year,provider:p.provider,gender:p.gender,date,slot})):[];
}
function orderIndex(){
 if(!orderCatalogMatched)return Promise.reject(Error('catalog digest mismatch'));
 if(!orderIndexPromise)orderIndexPromise=fetch(new URL('slot-reference-index-growth7.json',base),{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.ok?r.json():null).then(x=>{const keys=validateIndex(x);if(!keys)throw Error('invalid order index');return keys});
 return orderIndexPromise;
}
function requestOrderGroup(scope){
 const key=scopeKey(scope);
 if(!key||orderGroups.has(key)||orderPending.has(key))return;
 orderPending.add(key);
 orderIndex().then(async keys=>{
  if(!keys.has(key))return {group:null,failed:false};
  const r=await fetch(new URL('slot-reference-growth7/'+key+'.json',base),{credentials:'omit',referrerPolicy:'no-referrer'});
  const group=r.ok?validateGroup(await r.json(),catalog,scope):null;
  return {group,failed:!group};
 }).catch(()=>({group:null,failed:true})).then(result=>{
  orderPending.delete(key);orderGroups.set(key,result);
  // Render only when every current scope settled, no stale cohort/slot repaint.
  const current=currentOrderScopes().map(scopeKey);
  if(p.step===1&&current.includes(key)&&current.every(k=>orderGroups.has(k))){
   const active=document.activeElement,focused=active?.closest('#candidate-list article');
   const id=focused?.querySelector('[data-round]')?.dataset.round;
   const wasRound=active?.dataset.round===id,wasLink=focused&&active?.matches('a');
   renderPicker();
   if(id){const row=[...$('candidate-list').querySelectorAll('[data-round]')].find(b=>b.dataset.round===id);
    if(wasRound&&!row?.disabled)row?.focus({preventScroll:true});else if(wasLink)row?.closest('article')?.querySelector('a')?.focus({preventScroll:true});else $('candidate-list').focus({preventScroll:true});
   }
  }
 });
}

const school=r=>r.status==='user-entered'?{name:r.schoolName,gender:'coed',area:'手入力'}:catalog.schools.find(s=>s.id===r.schoolId);
const institutionName=r=>r.status==='user-entered'?'手入力':r.institution==='public'?'公立':r.institution==='national'?'国立':'私立';
const isPref=r=>r.source?.level==='prefecture';
const evidenceLabel=r=>r.status==='user-entered'?'手入力・公式未確認':isPref(r)?'自治体公表・学校詳細未照合':'学校別一次資料';
const sourceLabel=r=>r.status==='user-entered'?'入力した出典':isPref(r)?'自治体公式募集一覧':'学校公式要項';
const schoolById=id=>catalog.schools.find(s=>s.id===id)?.name??p.manual.find(r=>r.schoolId===id)?.schoolName??'未確認';
function save(){try{localStorage.setItem(KEY,JSON.stringify(p));$('save-status').textContent='この端末に保存済み。外部送信なし。'}catch{$('save-status').textContent='端末保存は利用できません。この画面内で作成できます。'}}
function notice(s){$('planner-alert').hidden=!s;$('planner-alert').textContent=s||''}
function changeStep(n){
 if(n>1&&selectionConflicts(p,catalog).length){p.step=1;render();$('selection-conflicts').scrollIntoView({block:'center'});return}
 if(n>1&&!p.selected.length){notice('試験を1回以上選んでください。');return}
 p.step=n;altCandidate=null;save();render();const h=$('panel-'+n).querySelector('h2');h.focus({preventScroll:true});h.scrollIntoView({block:'start',behavior:'instant'});
}
function syncSettings(){
 $('year').value=String(p.year);$('gender').value=p.gender;$('provider').value=p.provider;$('band').value=p.band;
 const rs=catalog.rounds.filter(r=>r.year===p.year);
 const sc=new Set(rs.map(r=>r.schoolId)).size,privateCount=new Set(rs.filter(r=>!['public','national'].includes(r.institution)).map(r=>r.schoolId)).size;
 const publicCount=new Set(rs.filter(r=>r.institution==='public').map(r=>r.schoolId)).size,nationalCount=new Set(rs.filter(r=>r.institution==='national').map(r=>r.schoolId)).size;
 const directSchools=new Set(rs.filter(r=>!isPref(r)).map(r=>r.schoolId)).size,slots=rs.filter(r=>r.slot!=='unknown').length,exact=rs.filter(r=>r.events.some(e=>e.kind==='application'&&e.end?.includes('T'))&&r.events.some(e=>e.kind==='result'&&e.start?.includes('T'))&&r.events.some(e=>e.kind==='payment'&&e.end?.includes('T'))).length;
 const total=catalog.coverage?.regions?.reduce((n,x)=>n+x.denominator,0)??0;
 const outOfWindow=catalog.coverage?.outsideWindow??[];
 const stats=catalog.coverage?.regions?.map(x=>`${x.area}${x.schools}/${x.denominator}校`).join('、')??'';
 updateReferenceStatus();
 const cov=$('coverage');cov.replaceChildren();
 if(!rs.length){cov.textContent=`${p.year}年度：公式日程は未公表・未収録です。前年の日付は使用せず、手元の要項から入力できます。`;return}
 cov.append(node('strong','',`${p.year}年度：${sc}校・${rs.length}選択肢（方式別含む）`),node('span','',' ｜ 学校別一次資料 '+directSchools+'校・自治体公表 '+(sc-directSchools)+'校（学校詳細未照合）'));
 const details=node('details','planner-note');append(details,node('summary','',`私立 ${privateCount}/${total}校（期間対象 ${privateCount}/${total-outOfWindow.length}校）・公立 ${publicCount}/23校・国立 ${nationalCount}/12校・詳細を見る`),node('p','',`${stats}。自治体公表時点の私立外部募集校が分母。国公立はこの私立の分母とは別です。公立・国立は外部募集を確認した学校のみ。一次通過済みの方だけが選べる1月二次選考を4校含みます。母集団のうち期間外 ${outOfWindow.length}校。未確認・未収録校の参考残 ${Math.max(0,total-privateCount-outOfWindow.length)}校。午前・午後確認 ${slots}/${rs.length}選択肢、時間帯未確認 ${rs.length-slots}選択肢。出願締切・発表・納入の3時刻収録（予定含む） ${exact}/${rs.length}選択肢。3項目の収録は全手続き確認ではありません。確認日 ${catalog.checked}。`));for(const e of outOfWindow)details.append(append(node('p','planner-note'),node('strong','',e.name+'（期間外） '),node('span','',e.reason+' '),link(e.source.url,'学校公式要項 ↗')));cov.append(details,node('p','planner-note','各校の最新要項を優先してください。全校・全方式の網羅ではありません。未収録校は手入力できます。'+(p.provider&&p.band?' 参考順は受験結果や個人の合格可能性を示しません。':'')));

}
const shareNotes=new Map();
function updateSharing(rows){
 const available=rows.some(r=>r.status==='official');
 for(const [b,note] of shareNotes){
  b.disabled=!available;
  note.hidden=available||!rows.length;
  if(note.hidden)b.removeAttribute('aria-describedby');
  else b.setAttribute('aria-describedby',note.id);
 }
}
function render(){
 const conflicts=selectionConflicts(p,catalog);if(conflicts.length&&p.step!==1)p.step=1;
 syncSettings();
 if(p.step!==1)updateSharing(selectedRounds(p,catalog));
 for(let i=1;i<=3;i++){
  $('panel-'+i).hidden=i!==p.step;
  const b=document.querySelector('.planner-step[data-step="'+i+'"]');b.disabled=i!==1&&(!p.selected.length||conflicts.length>0);
  if(i===p.step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
 }
 notice('');
 if(p.step===1){renderPicker();renderSelected()}
 if(p.step===2)renderRanks();
 if(p.step===3)renderResults();
}
function selectedOn(day){return selectedRounds(p,catalog).filter(r=>day==='jan'?r.examDate.slice(5,7)==='01':mandatoryExamDates(r).includes(day))}
function renderDays(){
 const slots=slotSequence(p.year),el=$('day-strip'),editor=$('picker-panel');
 if(el.children.length!==slots.length||el.dataset.year!==String(p.year)){
  editor.remove();el.replaceChildren();el.dataset.year=String(p.year);
  for(const x of slots){const card=node('section','planner-flow-slot');card.dataset.flowSlot=x.key;card.setAttribute('aria-label',x.day==='jan'?'1月前受け':dateLabel(x.day)+' '+slotName[x.slot]);const b=button('',{'data-day':x.day,'data-slot':x.slot,'aria-expanded':'false','aria-controls':'picker-panel'},'planner-flow-heading');card.append(b);el.append(card)}
 }
 const all=[...catalog.rounds.filter(r=>r.year===p.year),...p.manual];
 for(const [i,x] of slots.entries()){
  const card=el.children[i],b=card.firstElementChild,selected=selectedOn(x.day),active=x.day===activeDay&&(x.day==='jan'||x.slot===activeSlot);
  const rows=x.day==='jan'?selected:selected.filter(r=>occupiesSlotOn(r,x.day,x.slot));
  const count=all.filter(r=>eligible(r,p,catalog)&&(x.day==='jan'?r.examDate.slice(5,7)==='01':r.examDate===x.day&&r.slot===x.slot)).length;
  const unknown=x.day==='jan'?0:all.filter(r=>eligible(r,p,catalog)&&r.examDate===x.day&&r.slot==='unknown').length;
  const state=x.day==='jan'?(rows.length?rows.length+'回選択':count+'回の候補'):rows.length>1?'要修正・'+rows.length+'件':rows.length?rows[0].examDate!==x.day||rows[0].slot!==x.slot?'確保中：'+school(rows[0]).name:school(rows[0]).name:count||unknown?count+'件の候補'+(unknown?'＋枠未確認'+unknown+'件':''):'公式候補なし・手入力可';
  const title=x.day==='jan'?'1月前受け':dateLabel(x.day)+' '+slotName[x.slot];
  b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-expanded',String(active));if(active)b.setAttribute('aria-controls','picker-panel');else b.removeAttribute('aria-controls');b.setAttribute('aria-label',title+' '+state);b.dataset.slotState=rows.length>1?'conflict':rows.length?'filled':'empty';
  b.replaceChildren(node('span','planner-flow-number',String(i+1).padStart(2,'0')),node('strong','',title),node('small','',state),node('span','planner-flow-state',active?'選択中':rows.length?'変更':'開く'));card.dataset.active=String(active);
  if(active&&editor.parentElement!==card)card.append(editor);
 }
 const next=nextSlot(p.year,activeDay,activeSlot);$('next-slot').textContent=next?((next.day==='jan'?'1月':dateLabel(next.day)+' '+slotName[next.slot])+'へ進む'):'選択した試験を確認';
}
function activateSlot(day,slot,{scroll=false}={}){
 activeDay=day;activeSlot=slot??'AM';$('school-search').value='';$('candidate-list').scrollTop=0;renderPicker();
 if(scroll){const h=$('picker-title');h.setAttribute('tabindex','-1');h.focus({preventScroll:true});h.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
}
function advanceSlot(){const next=nextSlot(p.year,activeDay,activeSlot);if(next)activateSlot(next.day,next.slot,{scroll:true});else{$('selection-title').setAttribute('tabindex','-1');$('selection-title').focus({preventScroll:true});$('selection-title').scrollIntoView({block:'start'})}}
function slotLabel(r){const slot=examSlot(r);return slot==='both'?(r.id==='futaba-1'?'午前＋午後面接（両枠確保）':'終日（両枠確保）'):slot==='unknown'?'時間帯未確認（単独保留）':slotName[slot]}
function renderSelectionConflicts(){
 const issues=selectionConflicts(p,catalog),box=$('selection-conflicts');box.hidden=!issues.length;box.replaceChildren();if(!issues.length)return;
 const title=node('h3','','以前の選択を修正してください');const ul=node('ul');
 append(box,title,node('p','','保存されていた学校・志望順・出願状況は削除していません。同じ日・枠の矛盾や併願不可・一次通過条件を解消するまで予定表と印刷には進めません。下の選択した試験で条件を確認し、不要な回だけ外してください。'));
 for(const issue of issues){const names=issue.ids.map(id=>selectedRounds(p,catalog).find(r=>r.id===id)).filter(Boolean).map(r=>school(r).name+' '+r.name).join(' ／ ');ul.append(node('li','',dateLabel(issue.date)+'：'+names+'。'+issue.message))}box.append(ul);
}
function openManual(prefill=false){
 $('manual-form').reset();$('manual-error').hidden=true;$('manual-date').min=p.year+'-01-01';$('manual-date').max=p.year+'-02-05';
 if(activeDay!=='jan'){$('manual-date').value=activeDay;$('manual-slot').value=activeSlot}else if($('jan-date').value){$('manual-date').value=$('jan-date').value}
 if(prefill)$('manual-name').value=$('school-search').value.trim().slice(0,80);
 $('manual-dialog').showModal();$('manual-name').focus();
}
function renderPicker(){
 renderDays();
 const official=catalog.rounds.filter(r=>r.year===p.year);const all=[...official,...p.manual];const query=$('school-search').value.trim().normalize('NFKC').toLowerCase();
 const selectedDay=activeDay==='jan';$('jan-date-row').hidden=!selectedDay;$('picker-title').textContent=selectedDay?'1月の前受け候補':dateLabel(activeDay)+' '+slotName[activeSlot]+' の試験候補';
 const prev=$('jan-date').value;let dates=[...new Set(all.filter(r=>eligible(r,p,catalog)&&r.examDate.slice(5,7)==='01').map(r=>r.examDate))].sort();
 $('jan-date').replaceChildren(new Option('すべての1月日程',''),...dates.map(d=>new Option(dateLabel(d),d)));if(dates.includes(prev))$('jan-date').value=prev;
 const target=$('jan-date').value;
 const queryMatches=r=>{const s=school(r);return !query||[s.name,...(s.aliases??[]),s.area,institutionName(r),genderName[r.gender??s.gender],r.name].join(' ').normalize('NFKC').toLowerCase().includes(query)};
 const eligibleMatches=all.filter(r=>eligible(r,p,catalog)&&queryMatches(r));
 const filtered=eligibleMatches.filter(r=>selectedDay?(r.examDate.slice(5,7)==='01'&&(!target||target===r.examDate)):r.examDate===activeDay&&(r.slot===activeSlot||r.slot==='unknown'));
 let rows=rankCandidates(filtered,p,catalog,reference,readings);
 const scopes=currentOrderScopes();for(const scope of scopes)requestOrderGroup(scope);
 const keys=scopes.map(scopeKey),loading=keys.some(k=>orderPending.has(k)),failed=keys.some(k=>orderGroups.get(k)?.failed);
 const groups=loading?[]:keys.map(k=>orderGroups.get(k)?.group).filter(Boolean);
 if(groups.length)rows=orderedVisible(rows,groups);
 const rankedIds=new Set(groups.flatMap(g=>g.ids)),schoolIds=new Set(groups.flatMap(g=>g.schoolReferenceIds)),rankedCount=rows.filter(r=>rankedIds.has(r.id)).length,schoolCount=rows.filter(r=>schoolIds.has(r.id)).length;
 const ranked=rows.filter(r=>referenceFor(r,p,reference)!==null).length;
 const readingIds=[...new Set(rows.map(r=>r.schoolId))],knownReadings=readingIds.filter(id=>readings[id]).length,primaryReadings=readingIds.filter(id=>readings[id]?.kind?.startsWith('primary')).length;
 const readingInfo='校名読み '+knownReadings+'校（学校・協会等 '+primaryReadings+'、公開二次資料 '+(knownReadings-primaryReadings)+'）。'+(knownReadings<readingIds.length?'読み未確認 '+(readingIds.length-knownReadings)+'校は同じ条件の末尾に名称順。':'');
 let orderNote;
 if(ownReferenceContext())orderNote=ranked?'端末の参考値登録 '+ranked+'件を高い順。公開参考順とは混ぜません。同値は校名読み、参考値なしは後ろ。':'端末の登録資料にこの枠の参考値がありません。校名読み順（公開参考順と混ぜません）。';
 else if(publicReferenceContext()&&selectedDay&&!target)orderNote='1月の日付を指定すると、その日程の参考順で選べます。現在は日程順・校名読み順。';
 else if(loading)orderNote='参考順を読み込み中。暫定の校名読み順でも選べます。';
 else if(groups.length)orderNote=PROVIDER_INFO[p.provider].name+' '+(p.gender==='girls'?'女子':'男子')+'・'+PROVIDER_INFO[p.provider].edition+'。回別参考 '+(rankedCount-schoolCount)+'件／学校別参考 '+schoolCount+'件を参考値の高い順。同値は校名読み（五十音順）、未照合 '+(rows.length-rankedCount)+'件は同じ枠の後ろ。時間帯未確認は別枠。学校別参考は同校の通常回中央値（1件なら単独）で、当該回の偏差値ではありません。学校別数値は配信・表示しません。'+(failed?' 一部の参考順が取得できず該当枠は校名読み順です。':'');
 else if(failed)orderNote='参考順を取得できませんでした。校名読みの五十音順で表示します。再読込で確認できます。';
 else if(publicReferenceContext())orderNote='この日程・枠に照合済みの参考順がありません。偏差値順ではありません。校名読みの五十音順。';
 else orderNote=(p.year!==2027?'この年度の参考順は未収録です。':p.provider==='sapix'?'SAPIXの標準参考順は未配備です。':'四谷大塚または日能研と募集対象（女子・共学／男子・共学）を指定すると、照合済みの参考順を使えます。')+' 偏差値順ではありません。校名読みの五十音順。';
 $('rank-order-note').textContent=orderNote+' '+readingInfo;
 const unknownCount=rows.filter(r=>r.slot==='unknown').length;
 $('picker-subtitle').textContent=(rows.length-unknownCount)+'件の確認済み枠'+(unknownCount?'＋時間帯未確認 '+unknownCount+'件（単独保留）':'')+'｜収録済みの候補（開催の全件数ではありません）'+(rows.length>4?'・一覧を上下スクロール':'');
 const list=$('candidate-list');const scroll=list.scrollTop;list.replaceChildren();
 for(const r of rows){
  const s=school(r),picked=p.selected.includes(r.id);
  const b=button(picked?'選択済み':'選ぶ',{'data-round':r.id,'aria-pressed':String(picked),'aria-label':(picked?'外す：':'選ぶ：')+s.name+' '+r.name});
  const issue=!picked?candidateIssue(p,r,catalog):null;b.disabled=!!issue;
  const details=node('div');
  append(details,node('h4','',s.name),node('p','',r.name+' ｜ '+dateLabel(r.examDate)+' '+slotLabel(r)+' ｜ '+s.area+'・'+institutionName(r)+'・'+genderName[r.gender??s.gender]),
   node('p','',r.arrival?('集合/開始 '+r.arrival+(r.finish?'〜'+r.finish+'（予定終了・退出時刻ではない）':'（終了未確認）')):'集合・終了時刻は要確認'),r.requirements?node('p','',r.requirements):null,node('p','planner-note',evidenceLabel(r)+(groups.length?' ｜ 参考資料：'+(schoolIds.has(r.id)?'学校別参考（回別の値ではない）':rankedIds.has(r.id)?'回別参考':'未照合'):'')+' ｜ 校名読み：'+(readings[r.schoolId]?.kind?.startsWith('primary')?'学校・協会等':readings[r.schoolId]?'公開二次資料':'未確認')),r.slot==='unknown'?node('p','planner-note','学校要項で時間帯を確認後「この日・枠の学校を手入力」で実際の枠を指定できます。仮選択は単独保留です。'):null,
   r.source.url?link(r.source.url,sourceLabel(r)+' ↗'):node('p','','手入力・公式未確認'));
  if(reference&&p.provider===reference.provider&&p.gender===reference.gender&&p.year===reference.year&&r.status==='official')details.append(button('参考値を登録・編集',{'data-reference-round':r.id},'planner-reference-link'));
  if(r.prerequisite&&!p.priorStages?.includes(r.id))details.append(button('一次通過済みと確認する',{'data-prior-stage':r.id},'ns-btn ns-btn--line'));
  if(issue){const reason=node('p','planner-block-reason','追加できません：'+issue.message);reason.id='slot-reason-'+list.children.length;b.setAttribute('aria-describedby',reason.id);details.append(reason)}
  const row=node('article','planner-item');append(row,details,b);list.append(row)
 }
 if(!rows.length){
  const box=node('div','planner-empty');
  append(box,node('h4','','この日・枠に収録済みの候補がありません'),node('p','',p.year===2028?'2028年度の確認済み日程は未収録です。前年の日付は引き継ぎません。':'未収録・別日・別時間帯・募集対象の絞り込みなどが考えられます。学校が入試を実施しないという意味ではありません。'));
  const alternatives=query?eligibleMatches.slice(0,14):[];
  if(alternatives.length){append(box,node('p','planner-note','別の日・枠に収録されています。学校・方式・日付を確認して移動できます。'));for(const r of alternatives){
   const key=r.examDate.slice(5,7)==='01'?'jan':r.examDate;
   const b=button(school(r).name+' '+dateLabel(r.examDate)+' '+slotLabel(r)+' '+r.name,{'data-related-day':key,'data-related-date':r.examDate,'data-related-slot':r.slot==='PM'?'PM':'AM'},'ns-btn ns-btn--line');box.append(b)
  }if(eligibleMatches.length>alternatives.length)box.append(node('p','planner-note','ほかの収録候補は学校名を絞って検索してください。'))}
  const context=selectedDay?(target?dateLabel(target)+' の前受け':'1月前受け'):dateLabel(activeDay)+' '+slotName[activeSlot];
  append(box,node('p','','学校の最新要項で確認し、未収録の試験を追加できます。時刻・締切・出典URLは不明なら空欄で構いません。金額は未確認として表示します。'),button(context+' に学校を手入力する',{'data-manual-missing':'true'},'ns-btn'));
  list.append(box);
 }
 list.scrollTop=rows.length?scroll:0;
}
function renderSelected(){
 const rows=selectedRounds(p,catalog),list=$('selected-list');list.replaceChildren();
 updateSharing(rows);
 $('selection-count').textContent=new Set(rows.map(x=>x.schoolId)).size+'校・'+rows.length+'回';
 for(const r of rows){const li=node('li'),d=node('div');append(d,node('h4','',school(r).name),node('p','',r.name+' ｜ '+slotLabel(r)+' ｜ '+institutionName(r)+' ｜ '+evidenceLabel(r)+(mandatoryExamDates(r).length>1?' ｜ 必須選考 '+mandatoryExamDates(r).map(dateLabel).join('・'):'')));if(r.prerequisite&&!p.priorStages?.includes(r.id))d.append(button('一次通過済みと確認する',{'data-prior-stage':r.id}));append(li,node('span','planner-date-tag',dateLabel(r.examDate)),d,button('外す',{'data-remove':r.id,'aria-label':'外す：'+school(r).name+' '+r.name}));list.append(li)}
 if(!rows.length)list.append(node('li','planner-empty','まだ選ばれていません。前受けや本命・併願の試験を追加します。'));
 renderSelectionConflicts();const travel=$('selection-travel');const checks=advise(p,catalog).filter(x=>x.code==='travel'||x.code==='travel-unknown'||x.code==='conditional-exam'||x.code==='conditional-choice'||x.code==='later-round-after-pass');travel.hidden=!checks.length;travel.replaceChildren();if(checks.length){travel.append(node('h4','','同日併願・二次選考は要確認'));for(const a of checks)travel.append(node('p','',a.detail))}const conflict=selectionConflicts(p,catalog).length>0;$('choose-next').disabled=!rows.length||conflict;document.querySelectorAll('.planner-step[data-step=\"2\"],.planner-step[data-step=\"3\"]').forEach(b=>b.disabled=!rows.length||conflict);$('mobile-selection').hidden=!rows.length;$('selection-jump').textContent='選択した試験（'+rows.length+'回）を見る ↓';
}
function renderRanks(){
 const list=$('rank-list');list.replaceChildren();
 for(const [index,id] of p.ranks.entries()){
  const li=node('li');const body=node('div');append(body,node('strong','',schoolById(id)),node('p','',selectedRounds(p,catalog).filter(r=>r.schoolId===id).map(r=>dateLabel(r.examDate)+' '+r.name).join(' ／ ')));
  const up=button('上へ',{'data-rank-up':id,'aria-label':schoolById(id)+' の志望順位を上へ'}),down=button('下へ',{'data-rank-down':id,'aria-label':schoolById(id)+' の志望順位を下へ'});up.disabled=index===0;down.disabled=index===p.ranks.length-1;
  append(li,node('span','planner-position',index===0?'本命':index+1+'位'),body,append(node('div','planner-rank-controls'),up,down));list.append(li)
 }
}
function eventTitle(e){return e.school+' '+e.round+' ｜ '+e.label}
function eventDetail(e){
 const pieces=[];
 if(e.kind==='payment')pieces.push(yen(e.amount));else if(e.kind==='application')pieces.push(e.amount==null?'検定料未確認':yen(e.amount)+'（単回・複数回条件は原典）');
 const startApprox=endpointApproximate(e,'start'),endApprox=endpointApproximate(e,'end');
 if(e.start&&e.end)pieces.push(formatStamp(e.start,startApprox)+' 〜 '+formatStamp(e.end,endApprox));
 else if(e.start||e.end)pieces.push(formatStamp(e.start??e.end,e.start?startApprox:endApprox));
 else pieces.push('日付未確認');
 if(e.approximate)pieces.push(e.kind==='result'&&e.start&&e.end&&startApprox&&!endApprox?'発表開始は予定・閲覧終了は公式要項の時刻':'予定・前後の可能性');
 if(e.optional)pieces.push('任意');if(e.appointment)pieces.push('開始時刻までに集合');
 if(e.condition)pieces.push('条件：'+e.condition);
 if(e.status==='user-entered')pieces.push('手入力・公式未確認');else if(isPref(e))pieces.push('自治体公表・学校詳細未照合');
 if(e.suggested)pieces.push('準備の目安');
 if(e.note)pieces.push(e.note);
 return pieces.join(' ｜ ');
}
function renderResults(){
 const {events,unknowns,rounds}=buildSchedule(p,catalog);
 const advice=advise(p,catalog),priority=advice.filter(x=>x.severity==='alert').length;
 $('plan-caption').textContent=`${p.year}年度 ｜ ${providerName[p.provider]??'模試未指定'} ${p.band?p.band+'（入力値）':''} ｜ 公式要項確認日 ${catalog.checked}${rounds.some(isPref)?' ｜ 自治体公表・学校詳細未照合を含む':''}`;
 const met=$('overview');met.replaceChildren();
 for(const [n,l] of [[rounds.length,'選択した試験'],[priority,'優先確認'],[unknowns.length,'主要未確認']])met.append(append(node('p','planner-metric'),node('strong','',n+'件'),node('span','',l)));
 const extraDays=rounds.reduce((n,r)=>n+mandatoryExamDates(r).length-1,0);if(extraDays)met.append(node('p','planner-metric-note','必須の追加選考日：'+extraDays+'日。条件付き二次選考は別途予定・警告で確認。'));
 met.append(node('p','planner-metric-note','主要未確認：期限日・検定料や入学金・集合／試験／発表などの必要時刻・会場。日付まで確認した一般の期限は別表示。0件でも全項目確定を意味しません。'));
 const action=$('action-list');action.replaceChildren();
 const due=e=>e.appointment?(e.start??e.end):(e.end??e.start);const relevant=events.filter(e=>due(e)&&['payment','extension','application','document'].includes(e.kind)&&!e.optional);
 // Take upcoming by current JST date; preserve all historical dates in schedule list.
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const upcoming=relevant.filter(e=>due(e).slice(0,10)>=now).sort((a,b)=>due(a).localeCompare(due(b)));
 const first=(upcoming.length?upcoming:relevant).slice(0,5);
 if(!first.length)action.append(node('p','planner-note','確認済みの締切がありません。公式要項を確認してください。'));
 if(!upcoming.length&&relevant.length)action.append(node('p','planner-note','掲載の締切は過去日付です。日付は下の全予定で確認できます。'));
 for(const e of first){const approx=endpointApproximate(e,e.appointment&&e.start||!e.end?'start':'end');const time=node('time','',[dateLabel(due(e)),clockLabel(due(e),approx)].filter(Boolean).join(' '));time.dateTime=approx?due(e).slice(0,10):due(e);append(action,append(node('div','planner-action-item'),time,append(node('div'),node('strong','',eventTitle(e)),node('p','',eventDetail(e)))))}
 const ad=$('advice');ad.replaceChildren();if(!advice.length)ad.append(node('p','planner-note','確認済みの範囲で大きな日程衝突は見つかりませんでした。必ず各校の要項を確認してください。'));
 for(const a of advice){const box=node('div','planner-advice-item');box.dataset.severity=a.severity;append(box,node('span','planner-risk-tag',a.severity==='alert'?'優先確認':'要確認'),append(node('div'),node('strong','',a.title),node('p','',a.detail)));ad.append(box)}
 renderChart(events);
 const days=$('schedule-list');days.replaceChildren();const groups=new Map();
 // Put deadline and opening/result in distinct dated rows. Never assign an artificial date to unknowns.
 for(const e of events){
  const targets=[];
  if(e.start&&e.end&&e.start.slice(0,10)!==e.end.slice(0,10)&&['application','document'].includes(e.kind))targets.push([e.start,'開始','start']);
  if(e.start&&e.end&&e.kind==='result'&&e.start.slice(0,10)!==e.end.slice(0,10))targets.push([e.end,'閲覧終了','end']);
  const useStart=(['result','exam','prepare'].includes(e.kind)||e.appointment)&&e.start||!e.end;
  targets.push([actionDate(e),e.kind==='application'?'締切':'',useStart?'start':'end']);
  for(const [when,tag,endpoint] of targets){if(!when)continue;const key=when.slice(0,10);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({e,when,tag,endpoint})}
 }
 for(const [day,items] of [...groups.entries()].sort(([a],[b])=>a.localeCompare(b))){
  const group=node('div','planner-day-group'),ul=node('ul','planner-day-events');append(group,node('h4','',weekdayLabel(day)),ul);
  for(const {e,when,tag,endpoint} of items.sort((a,b)=>a.when.localeCompare(b.when)||a.e.rank-b.e.rank)){
   const li=node('li');append(li,node('strong','',(clockLabel(when,endpointApproximate(e,endpoint))||'日付のみ')+'　'),node('strong','',kinds[e.kind]+' '+eventTitle(e)+(tag?'（'+tag+'）':'')),node('p','',eventDetail(e)));ul.append(li)
  }days.append(group)
 }
 if(!groups.size)days.append(node('p','planner-note','日付が未確認のため、日別予定を表示できません。'));
 const un=$('unknowns');un.replaceChildren(node('p','planner-note','主要未確認 '+unknowns.length+'項目。日付だけ確認した一般の期限は日別表に表示し、この件数に含めません。集合・来校、試験、発表の必要時刻が未確認の場合は含みます。空欄は期限なしを意味せず、0件も全項目確定の保証ではありません。'));
 const ul=node('ul','planner-unknown-list');for(const x of unknowns)ul.append(node('li','',x.school+' '+x.round+' ｜ '+x.label+(x.status==='user-entered'?'（手入力）':'')));if(unknowns.length)un.append(ul);
 const src=$('source-list');src.replaceChildren();
 for(const r of rounds){const li=node('li'),s=school(r);append(li,node('strong','',s.name+' '+r.name),link(r.source.url,r.source.url?sourceLabel(r)+' ↗':'手入力・出典未設定'),node('span','',[evidenceLabel(r),r.source.section,r.source.checked?'確認 '+r.source.checked:'公式未確認'].filter(Boolean).join(' ｜ ')));if(r.source.url)li.append(node('span','planner-print-only',r.source.url));for(const a of r.source.additional??[]){append(li,link(a.url,'追加公式資料 ↗'),node('span','',a.section),node('span','planner-print-only',a.url))}src.append(li)}
 const sel=$('alternate-round');const prev=sel.value;sel.replaceChildren(new Option('試験を選択してください',''),...rounds.map(r=>new Option(school(r).name+' '+r.name+' '+dateLabel(r.examDate),r.id)));if(rounds.some(r=>r.id===prev))sel.value=prev;renderAlternatives();
}
function saveView({explicit=false}={}){p.chartView={scale,date:explicit?hourDate:(p.chartView?.date??null),count:hourCount};save()}
function navigationBounds(events=buildSchedule(p,catalog).events){return chartViewport(events,p.year,hourDate)}
function jumpChart(date){hourDate=date;saveView({explicit:true});renderChart()}
function shiftChart(days){const v=navigationBounds();jumpChart([v.min,dateShift(v.start,days),v.max].sort()[1])}
function renderChart(events=buildSchedule(p,catalog).events){
 const hourly=scale==='hour',v=navigationBounds(events);hourDate=v.start;$('gantt').hidden=hourly;$('hourly-panel').hidden=!hourly;$('chart-date-controls').hidden=hourly;
 const input=$('chart-date');input.min=v.min;input.max=v.max;input.value=v.start;$('chart-prev').disabled=v.start<=v.min;$('chart-next').disabled=v.start>=v.max;
 $('chart-range').textContent='表示範囲 '+dateLabel(v.start)+'〜'+dateLabel(v.end)+'（日本時間）';
 if(hourly)renderHourly(events);else renderGantt(events,v);
}
function renderHourly(events=buildSchedule(p,catalog).events,{preserveStatus=false}={}){
 const model=buildContinuousTimeline(p,catalog);
 $('hour-range').textContent=weekdayLabel(model.start)+' 00:00 〜 '+weekdayLabel(model.end)+'　JST・1時間目盛（分単位）';
 $('hour-legend').textContent=continuousLegend;
 if(!preserveStatus){const statuses=$('hour-status-list');statuses.replaceChildren();for(const r of selectedRounds(p,catalog)){
 const label=node('label','hour-status-row');label.append(node('span','',school(r).name+' '+r.name));const select=node('select','ns-input');select.dataset.hourApplication=r.id;select.setAttribute('aria-label',school(r).name+' '+r.name+' の出願状況');for(const status of ['unknown','not-entered','entered'])select.append(new Option(statusNames[status],status));select.value=p.applications?.[r.id]??'unknown';label.append(select);statuses.append(label);
 }}
 const container=$('hour-charts'),previous=container.querySelector('.ct-scroll');const pos=preserveStatus?previous?.scrollLeft??0:0,top=preserveStatus?previous?.scrollTop??0:0;
 container.replaceChildren(continuousChart(model));const scroll=container.querySelector('.ct-scroll');scroll.scrollLeft=pos;scroll.scrollTop=top;
 const missing=model.rows.reduce((n,r)=>n+r.marks.filter(m=>m.offset==null).length,0);
 $('hour-unknown').textContent=missing?'日時未確認で軸に表示できない項目 '+missing+'件。各試験の左欄と日別表・学校公式要項で確認してください。':'日付のみ、予定時刻、条件付きの期限は、学校公式要項で確認してください。';
}
function endPrint(){if(!printState)return;document.body.classList.remove('hour-chart-print');$('planner-chart-print-sheet').replaceChildren();const prior=printState;printState=null;if(prior.mode==='full'){scale=prior.scale;hourDate=prior.date;$('gantt-scale').value=scale;renderChart();if(prior.scroll&&scale==='hour'){const sc=$('hour-charts').querySelector('.ct-scroll');sc.scrollLeft=prior.scroll.left;sc.scrollTop=prior.scroll.top}}}
function beginPrint(mode){
 if(printState)endPrint();const sc=$('hour-charts').querySelector('.ct-scroll');printState={mode,scale,date:hourDate,scroll:scale==='hour'&&sc?{left:sc.scrollLeft,top:sc.scrollTop}:null};const events=buildSchedule(p,catalog).events;
 if(mode==='chart'){
  const sheet=$('planner-chart-print-sheet'),caption=`${p.year}年度 ｜ 日本時間（JST） ｜ 公式要項確認日 ${catalog.checked} ｜ 時刻・条件は学校の公式要項で最終確認${selectedRounds(p,catalog).some(isPref)?' ｜ 自治体公表・学校詳細未照合を含む（最新要項を確認）':''}`;
  if(scale==='hour'){
   buildContinuousPrint(sheet,buildContinuousTimeline(p,catalog),caption);
  }else buildDatePrint(sheet,events,scale,caption,p.year,navigationBounds(events).start,applicationStrategies(p,catalog));
  document.body.classList.add('hour-chart-print');
 }else{scale='week';hourDate=timelineBounds(events)?.start??p.year+'-02-01';$('gantt-scale').value='week';renderChart(events);}
 try{window.print()}catch{endPrint()}
}
function renderGantt(events,bounds=navigationBounds(events)){
 const el=$('gantt');el.replaceChildren();const days=bounds.days,start=dayNumber(bounds.start),last=dayNumber(bounds.end),step=scale==='day'?1:Math.max(7,Math.ceil(days/18));
 const rows=events.filter(e=>(e.start||e.end)&&dayNumber(e.end??e.start)>=start&&dayNumber(e.start??e.end)<=last);
 const chart=node('div','planner-chart');chart.style.setProperty('--chart-width',Math.max(700,days*(scale==='day'?40:13)+180)+'px');chart.style.setProperty('--tick-width',100*step/days+'%');
 const header=node('div','planner-chart-row'),headLabel=node('div','planner-chart-label planner-chart-head','学校／項目'),rail=node('div','planner-chart-rail planner-chart-head'),headerPlot=node('div','planner-plot');rail.append(headerPlot);
 for(let i=0;i<days;i+=step){const d=new Date((start+i)*86400000).toISOString().slice(0,10);const tick=node('span','planner-tick',dateLabel(d));tick.style.left=Math.min(97,i/days*100)+'%';headerPlot.append(tick)}
 append(header,headLabel,rail);chart.append(header);
 const strategies=new Map(applicationStrategies(p,catalog).map(g=>[g.toId,g]));
 const groups=new Map();for(const e of rows){if(!groups.has(e.roundId))groups.set(e.roundId,[]);groups.get(e.roundId).push(e)}
 const lane=e=>e.kind==='prepare'||e.kind==='application'?0:e.kind==='exam'||e.kind==='result'?1:e.kind==='payment'||e.kind==='extension'?2:3;
 for(const [,group] of [...groups].sort(([,a],[,b])=>a[0].rank-b[0].rank||a.find(e=>e.kind==='exam')?.start?.localeCompare(b.find(e=>e.kind==='exam')?.start??''))){
  const first=group[0];const row=node('div','planner-chart-row planner-chart-group');row.dataset.roundId=first.roundId;
  const label=node('div','planner-chart-label planner-chart-group-label');append(label,node('strong','',first.rank+'位 '+first.school),node('span','',first.round),node('span','planner-chart-date',dateLabel(events.find(e=>e.roundId===first.roundId&&e.kind==='exam')?.start??first.start??first.end)));
  const track=node('div','planner-chart-rail planner-chart-lanes'),plot=node('div','planner-plot');track.append(plot);
  for(const [i,name] of ['準備・出願','試験・発表','納入・延納','書類・手続'].entries()){const band=node('div','planner-chart-lane');band.style.top=i*25+'%';band.append(node('span','planner-chart-lane-title',name));plot.append(band)}
  for(const e of group){
   const originalA=dayNumber(e.start??e.end),originalB=dayNumber(e.end??e.start),a=Math.max(start,originalA),b=Math.min(last,originalB),rowIndex=lane(e),isRange=!!(e.start&&e.end&&a!==b);
   const mark=node('span','planner-bar'+(isRange?'':' planner-milestone'));mark.dataset.kind=e.kind;mark.dataset.conditional=e.condition||e.optional?'yes':'no';
   // Offset within the relevant lane so different event kinds are distinct when dates overlap.
   const stagger=e.kind==='result'||e.kind==='extension'||e.kind==='prepare'?5:0;
   mark.style.left=(a-start+.5)/days*100+'%';mark.style.top='calc('+(rowIndex*25+12.5)+'% - '+(isRange?5:8)+'px + '+stagger+'px)';
   if(isRange)mark.style.width=(b-a)/days*100+'%';
   mark.title=eventTitle(e)+'｜'+eventDetail(e);mark.setAttribute('aria-hidden','true');plot.append(mark)
  }
  append(row,label,track);const strategy=strategies.get(first.roundId);if(strategy)row.append(strategyAlert(strategy));chart.append(row)
 }
 const legend=node('p','planner-note planner-chart-legend','凡例：緑の横棒＝出願期間、黒の印＝試験、緑の枠印＝結果・納入、破線＝条件・任意。併願の判断は対象校の行に表示。');
 el.append(chart);if(!rows.length)el.append(node('p','planner-note','この表示範囲に予定はありません。「最初の予定」を押すと1月以前の準備・前受けを確認できます。'));el.append(legend)
}
function renderAlternatives(){
 const list=$('alternate-list'),preview=$('alternate-preview');list.replaceChildren();preview.replaceChildren();altCandidate=null;const id=$('alternate-round').value;
 if(!id)return;
 const a=alternatives(p,catalog,id);
 if(!a.length){list.append(node('p','planner-note','同じ学校で変更できる確認済み別回がありません。学校選択から他校の候補を探せます。'));return}
 for(const item of a){
  const r=item.round;const detail=append(node('div'),node('h4','',school(r).name+' '+r.name),node('p','',dateLabel(r.examDate)+' '+slotName[r.slot]+' ｜ 変更後の優先確認 '+item.risk+'件 ｜ '+evidenceLabel(r)));
  list.append(append(node('div','planner-item'),detail,button('比較',{'data-preview-alt':r.id})))
 }
}
function previewAlt(id){
 const from=$('alternate-round').value,item=alternatives(p,catalog,from).find(a=>a.round.id===id);if(!item)return;
 altCandidate=item;const r=item.round;
 const old=p.selected.map(x=>[...catalog.rounds,...p.manual].find(r=>r.id===x)).find(r=>r?.id===from);
 const newRisk=advise(item.plan,catalog).filter(x=>x.ids.includes(r.id));
 const card=node('div','planner-alt-preview');
 append(card,node('h4','',old.name+' '+dateLabel(old.examDate)+' → '+r.name+' '+dateLabel(r.examDate)),node('p','','この比較では現在の選択は変わりません。変更後も、試験日・出願・発表・手続期限を確認してください。'));
 const e=r.events.filter(x=>['application','result','payment','extension'].includes(x.kind));for(const x of e)card.append(node('p','',x.label+'：'+eventDetail({...x,roundId:r.id,schoolId:r.schoolId,status:r.status,source:r.source})));
 for(const x of newRisk)card.append(node('p','',x.title+'：'+x.detail));
 append(card,button('この日程に変更する',{'id':'apply-alt'},'ns-btn'),button('比較を閉じる',{'id':'close-alt'}));$('alternate-preview').replaceChildren(card);
}
function restoreFocus(selector){const target=document.querySelector(selector);if(target&&!target.disabled)target.focus({preventScroll:true})}
function manualStamp(field){const day=$('manual-'+field).value,time=$('manual-'+field+'-time').value;if(time&&!day)throw Error('時刻を入力した項目は日付も指定してください。');return day+(day&&time?'T'+time:'')}
function updateReferenceStatus(){
 const match=reference&&p.year===reference.year&&p.provider===reference.provider&&p.gender===reference.gender;
 $('reference-clear-inline').hidden=!reference;
 $('reference-status').textContent=match?('登録済み '+Object.keys(reference.scores).length+'試験 ｜ '+providerName[reference.provider]+'・'+reference.edition+'。端末の登録資料を優先し、標準参考順と混在しません。学校別の数値は表示しません。'):publicReferenceContext()?'一般利用者向け2027年度の候補表示順（'+PROVIDER_INFO[p.provider].name+'）。登録不要。回別の照合済み値と同校通常回の学校別参考を使い、資料未照合は後ろに表示します。':(reference?'既存の端末登録資料は現在の条件では使用しません。 ':'')+'四谷大塚・日能研の2027年度・男女区分を指定すると、標準参考順が使えます。該当しない条件は校名読み順。';
}
function openReference(id=null){
 if(!p.provider||p.gender==='all'){notice('参考値を登録するには、先に受けた模試と募集対象（女子・共学／男子・共学）を指定してください。');$(p.provider?'gender':'provider').focus();return}
 const match=reference&&p.year===reference.year&&p.provider===reference.provider&&p.gender===reference.gender;
 $('reference-context').textContent=p.year+'年度 ｜ '+providerName[p.provider]+' ｜ '+(p.gender==='girls'?'女子':'男子');
 $('reference-edition').value=match?reference.edition:'';$('reference-value').value='';$('reference-csv').value='';$('reference-rights').checked=false;$('reference-error').hidden=true;$('reference-clear').disabled=!reference;
 const official=catalog.rounds.filter(r=>r.year===p.year&&eligible(r,p,catalog)&&r.status==='official');
 const rounds=rankCandidates(official,p,catalog,reference,readings);
 $('reference-round').replaceChildren(new Option('試験を選択してください',''),...rounds.map(r=>new Option(dateLabel(r.examDate)+' '+slotLabel(r)+' ｜ '+school(r).name+' '+r.name+' ['+r.id+']',r.id)));
 if(id&&rounds.some(r=>r.id===id))$('reference-round').value=id;
 $('reference-dialog').showModal();$('reference-edition').focus();
}
function submitReference(e){
 e.preventDefault();try{
 const edition=$('reference-edition').value.trim(),meta={year:p.year,provider:p.provider,gender:p.gender,edition};
 const id=$('reference-round').value,score=$('reference-value').value.trim(),csv=$('reference-csv').value.trim();
 if(!$('reference-rights').checked)throw Error('正当に自己利用できる資料を確認してください。');
 if((id&&!score)||(!id&&score))throw Error('試験と値の両方を指定してください。');
 const text=[csv,id&&score?id+','+score:''].filter(Boolean).join('\n');
 const added=parseReferenceInput(text,meta,catalog);const same=reference&&reference.edition===added.edition&&reference.year===added.year&&reference.provider===added.provider&&reference.gender===added.gender;
 if(reference&&!same&&!window.confirm('別の資料の参考値に置き換えます。現在の登録値を削除してよいですか？'))return;
 const scores=same?{...reference.scores,...added.scores}:added.scores;reference={...added,scores};
 try{localStorage.setItem(REF_KEY,JSON.stringify(reference))}catch{notice('端末保存できません。現在の画面内だけで並び替えます。')}
 $('reference-value').value='';$('reference-csv').value='';$('reference-dialog').close();updateReferenceStatus();renderPicker();
 }catch(ex){$('reference-error').textContent=ex.message;$('reference-error').hidden=false}
}
function openShare(){
 try{const data=makeShare(p,catalog);$('share-link').value='https://naojun.jp/tools/admission-planner-v2/'+data.fragment;$('share-description').textContent=(p.selected.length-data.omitted)+'回の公式試験と志望順を共有します。'+(data.omitted?' 手入力の試験 '+data.omitted+'回は含まれません。':'');$('share-status').textContent='';$('share-dialog').showModal();$('share-link').focus();$('share-link').select()}catch(ex){notice(ex.message)}
}
function clearShareHash(){if(location.hash.startsWith('#plan='))history.replaceState(null,'',location.pathname+location.search)}
function openIncomingShare(){
 if(!location.hash.startsWith('#plan='))return;
 try{
 pendingImport=decodeShare(location.hash,catalog);const rows=pendingImport.selected.map(id=>catalog.rounds.find(r=>r.id===id));
 $('import-description').textContent=pendingImport.year+'年度・'+rows.length+'回。'+(p.selected.length||p.manual.length?'現在の保存済みプランと手入力を置き換えます。':'取り込みはまだ行っていません。');
 const list=$('import-preview');list.replaceChildren();for(const id of pendingImport.ranks){const chosen=rows.filter(r=>r.schoolId===id);list.append(node('li','',school(chosen[0]).name+' ｜ '+chosen.map(r=>dateLabel(r.examDate)+' '+r.name).join(' ／ ')+(chosen.some(r=>r.prerequisite)?'（一次通過の確認が必要）':'')))}
 if(!$('import-dialog').open)$('import-dialog').showModal();
 }catch(ex){pendingImport=null;notice(ex.message+' 保存済みプランは変更していません。');clearShareHash()}
}
function cancelImport(){pendingImport=null;if($('import-dialog').open)$('import-dialog').close();clearShareHash()}
function confirmImport(){
 if(!pendingImport)return;
 try{p=materializeShare(pendingImport,catalog);pendingImport=null;$('import-dialog').close();clearShareHash();activeDay='jan';activeSlot='AM';scale='week';hourDate=null;hourCount=1;$('gantt-scale').value='week';$('school-search').value='';save();render();notice('共有プランを取り込みました。一次通過・出願・応募資格は確認し直してください。')}catch(ex){notice(ex.message)}
}
function clearReference(){if(!reference||!window.confirm('端末内に保存した学校別の参考値をすべて消します。'))return;reference=null;try{localStorage.removeItem(REF_KEY)}catch{}if($('reference-dialog').open)$('reference-dialog').close();updateReferenceStatus();renderPicker()}
function bind(){
 document.querySelectorAll('[data-share-open]').forEach((b,i)=>{
  b.onclick=openShare;
  const note=node('span','planner-note','手入力の試験は共有URLに含められません。予定表から印刷・PDF保存できます。');
  note.id='share-note-'+i;
  note.hidden=true;
  b.after(note);
  shareNotes.set(b,note);
 });
 $('share-close').onclick=()=>$('share-dialog').close();
 $('share-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('share-link').value);$('share-status').textContent='共有URLをコピーしました。'}catch{$('share-link').focus();$('share-link').select();$('share-status').textContent='自動コピーできませんでした。選択したURLを手動でコピーしてください。'}};
 $('import-cancel').onclick=cancelImport;$('import-confirm').onclick=confirmImport;$('import-dialog').addEventListener('cancel',e=>{e.preventDefault();cancelImport()});window.addEventListener('hashchange',openIncomingShare);
 $('reference-open').onclick=()=>openReference();$('reference-cancel').onclick=()=>$('reference-dialog').close();$('reference-form').onsubmit=submitReference;
 $('reference-clear').onclick=clearReference;$('reference-clear-inline').onclick=clearReference;
 $('search-jump').onclick=()=>{
  const input=$('school-search');
  input.focus({preventScroll:true});
  input.scrollIntoView({block:'center',behavior:'instant'});
 };
 $('selection-jump').onclick=e=>{e.preventDefault();$('selection-title').setAttribute('tabindex','-1');$('selection-title').focus({preventScroll:true});$('selection-title').scrollIntoView({block:'start'});};
 $('year').onchange=()=>{pendingYear=Number($('year').value);if(p.selected.length||p.manual.length){$('year').value=p.year;$('year-change').showModal()}else setYear()};
 $('year-cancel').onclick=()=>$('year-change').close();$('year-confirm').onclick=()=>{$('year-change').close();setYear()};
 function setYear(){p={...createPlan(pendingYear),provider:p.provider,band:p.band,gender:p.gender};activeDay='jan';activeSlot='AM';scale='week';hourDate=null;hourCount=1;$('gantt-scale').value='week';$('school-search').value='';save();render()}
 $('gender').onchange=()=>{pendingGender=$('gender').value;if(selectedRounds(p,catalog).some(r=>!eligible(r,{...p,gender:pendingGender},catalog))){$('gender').value=p.gender;$('gender-change').showModal()}else setGender()};$('gender-cancel').onclick=()=>$('gender-change').close();$('gender-confirm').onclick=()=>{$('gender-change').close();setGender()};function setGender(){p.gender=pendingGender;for(const r of selectedRounds(p,catalog))if(!eligible(r,p,catalog))p=removeRound(p,r.id,catalog);save();render()}
 $('provider').onchange=()=>{p.provider=$('provider').value;save();syncSettings();renderPicker()};$('band').onchange=()=>{p.band=$('band').value;save();syncSettings()};
 $('school-search').oninput=renderPicker;$('jan-date').onchange=renderPicker;
 $('day-strip').onclick=e=>{const b=e.target.closest('[data-day]');if(b)activateSlot(b.dataset.day,b.dataset.slot,{scroll:true});};
 $('next-slot').onclick=advanceSlot;
 $('candidate-list').onclick=e=>{if(e.target.closest('[data-manual-missing]')){openManual(true);return}
 const other=e.target.closest('[data-related-day]');if(other){activeDay=other.dataset.relatedDay;activeSlot=other.dataset.relatedSlot;renderPicker();if(activeDay==='jan'){$('jan-date').value=other.dataset.relatedDate;renderPicker()}$('picker-title').setAttribute('tabindex','-1');$('picker-title').focus({preventScroll:true});return}
 const ref=e.target.closest('[data-reference-round]');if(ref){openReference(ref.dataset.referenceRound);return}
 const stage=e.target.closest('[data-prior-stage]');if(stage){confirmStage(stage.dataset.priorStage);return}
 const b=e.target.closest('[data-round]');if(!b)return;const id=b.dataset.round;const r=[...catalog.rounds,...p.manual].find(r=>r.id===id);
 try{const removing=p.selected.includes(id);p=removing?removeRound(p,id,catalog):addRound(p,r,catalog);save();renderPicker();renderSelected();notice('');if(!removing&&activeDay!=='jan')advanceSlot();else restoreFocus(`[data-round="${CSS.escape(id)}"]`)}catch(ex){notice(ex.message)}};
 function confirmStage(id){const r=catalog.rounds.find(x=>x.id===id);p=confirmPriorStage(p,r,catalog,true);save();renderPicker();renderSelected();notice('一次通過済みとして確認しました。ほかの併願・日程条件も確認してください。');restoreFocus(`[data-round="${CSS.escape(id)}"]`)}
 $('selected-list').onclick=e=>{const stage=e.target.closest('[data-prior-stage]');if(stage){confirmStage(stage.dataset.priorStage);return}const b=e.target.closest('[data-remove]');if(b){p=removeRound(p,b.dataset.remove,catalog);save();renderPicker();renderSelected();$('selection-title').setAttribute('tabindex','-1');$('selection-title').focus({preventScroll:true})}};
 document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>changeStep(Number(b.dataset.step)));$('choose-next').onclick=()=>changeStep(2);$('rank-next').onclick=()=>changeStep(3);$('edit-plan').onclick=()=>changeStep(1);
 $('rank-list').onclick=e=>{const up=e.target.closest('[data-rank-up]'),down=e.target.closest('[data-rank-down]'),b=up||down;if(!b)return;const id=up?up.dataset.rankUp:down.dataset.rankDown;p=moveRank(p,id,up?-1:1);save();renderRanks();restoreFocus('[data-rank-'+(up?'up':'down')+'="'+CSS.escape(id)+'"]');if(!document.activeElement?.closest('#rank-list'))$('rank-list').querySelector('[data-rank-'+(up?'down':'up')+'="'+CSS.escape(id)+'"]')?.focus()};
 $('manual-open').onclick=()=>openManual(true);
 $('manual-cancel').onclick=()=>$('manual-dialog').close();$('manual-form').onsubmit=e=>{e.preventDefault();try{
 const m=makeManual(p,{name:$('manual-name').value,round:$('manual-round').value,date:$('manual-date').value,slot:$('manual-slot').value,arrival:$('manual-arrival').value,finish:$('manual-finish').value,applicationStart:manualStamp('start'),application:manualStamp('application'),result:manualStamp('result'),payment:manualStamp('payment'),source:$('manual-source').value});
 if(p.manual.some(x=>x.id===m.id))throw Error('同じ手入力の試験が既にあります。');
 if(p.manual.length>=64)throw Error('手入力できる試験は64回までです。');
 const n={...p,manual:[...p.manual,m]};p=addRound(n,m,catalog);activeDay=m.examDate.slice(5,7)==='01'?'jan':m.examDate;activeSlot=m.slot==='PM'?'PM':'AM';$('school-search').value='';$('manual-dialog').close();save();render();if(activeDay!=='jan')advanceSlot();
 }catch(ex){$('manual-error').textContent=ex.message;$('manual-error').hidden=false}};
 $('gantt-scale').onchange=()=>{scale=$('gantt-scale').value;saveView();renderChart()};
 for(const id of ['chart-date'])$(id).onchange=()=>{if($(id).validity.valid&&$(id).value)jumpChart($(id).value)};
 $('chart-prev').onclick=()=>shiftChart(scale==='week'?-7:-1);$('chart-next').onclick=()=>shiftChart(scale==='week'?7:1);
 for(const prefix of ['chart']){$(prefix+'-feb1').onclick=()=>jumpChart(p.year+'-02-01');$(prefix+'-earliest').onclick=()=>jumpChart(navigationBounds().earliest)};
 $('hour-status-list').onchange=e=>{const select=e.target.closest('[data-hour-application]');if(select){p=setApplicationStatus(p,select.dataset.hourApplication,select.value);save();renderHourly(undefined,{preserveStatus:true})}};
 $('alternate-round').onchange=renderAlternatives;$('alternate-list').onclick=e=>{const b=e.target.closest('[data-preview-alt]');if(b)previewAlt(b.dataset.previewAlt)};
 $('alternate-preview').onclick=e=>{if(e.target.id==='close-alt'){renderAlternatives()}if(e.target.id==='apply-alt'&&altCandidate){p=altCandidate.plan;save();renderResults();$('overview').scrollIntoView({block:'start'});notice('比較した日程へ変更しました。')}};
 $('print-plan').onclick=()=>beginPrint('full');$('print-chart').onclick=()=>beginPrint('chart');window.addEventListener('afterprint',endPrint);
 $('reset-plan').onclick=()=>$('reset-dialog').showModal();$('reset-cancel').onclick=()=>$('reset-dialog').close();$('reset-confirm').onclick=()=>{try{localStorage.removeItem(KEY);localStorage.removeItem(PREVIOUS4_KEY);localStorage.removeItem(PREVIOUS3_KEY);localStorage.removeItem(PREVIOUS2_KEY);localStorage.removeItem(PREVIOUS_KEY);localStorage.removeItem(EXPANDED_KEY);localStorage.removeItem(LEGACY_KEY)}catch{}p=createPlan();activeDay='jan';activeSlot='AM';hourDate=null;hourCount=1;scale='week';$('gantt-scale').value='week';$('school-search').value='';$('reset-dialog').close();render();$('year').focus()};
}
try{
 const response=await fetch(new URL('catalog-growth4.json?v=20261229e',base));if(!response.ok)throw Error('catalog');
 const raw=await response.arrayBuffer();catalog=JSON.parse(new TextDecoder().decode(raw));if(validateCatalog(catalog).length)throw Error('catalog invalid');
 try{const digest=await crypto.subtle.digest('SHA-256',raw);orderCatalogMatched=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===CATALOG_SHA}catch{}
 let stored=null,migrated=false;try{stored=localStorage.getItem(KEY);if(stored===null){stored=localStorage.getItem(PREVIOUS4_KEY)??localStorage.getItem(PREVIOUS3_KEY)??localStorage.getItem(PREVIOUS2_KEY)??localStorage.getItem(PREVIOUS_KEY)??localStorage.getItem(EXPANDED_KEY)??localStorage.getItem(LEGACY_KEY);migrated=stored!==null}}catch{}
 p=parseSaved(stored,catalog);if(migrated){try{localStorage.setItem(KEY,JSON.stringify(p))}catch{}}scale=p.chartView.scale;hourDate=p.chartView.date;hourCount=p.chartView.count;$('gantt-scale').value=scale;const conflict=selectionConflicts(p,catalog)[0];if(conflict){activeDay=conflict.date.slice(5,7)==='02'?conflict.date:'jan';activeSlot='AM'}try{reference=restoreReference(localStorage.getItem(REF_KEY),catalog)}catch{}bind();$('load-status').hidden=true;$('planner-ready').hidden=false;render();openIncomingShare();
}catch{$('load-status').textContent='日程データを読み込めませんでした。ページを再読み込みしてください。未確認の予定は作成しません。'}
