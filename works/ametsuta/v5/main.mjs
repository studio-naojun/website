import {CATALOG,ITEMS,SLOTS,DEFAULTS,collectionItems,effectiveEquipped,conditionText,canEquip} from './catalog.mjs';
import {loadArts,drawCharacter,drawReveal} from './character.mjs';
import {createRepository} from './repository.mjs';
import {equip,refreshUnlocks,toggleFavorite,mergeSaves,previewV4,applyV4,canonicalJson} from './state.mjs';
import {encodeTransfer,decodeTransfer,encodeBackup,decodeBackup,makeTransferUrl,MAX_BACKUP} from './transfer.mjs';
import {drawPhoto,photoLabel,photoOutfit} from './album.mjs';
const $=id=>document.getElementById(id),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fragment=location.hash; // Remove transfer data from the address bar before any optional output.
if(fragment)history.replaceState(null,'',location.pathname+location.search);
const views=['home','wardrobe','album','settings'];
const repo=await createRepository();
let save=await repo.read(),draft={...save.equipped},view='home',slot='outfit',filter='all',albumTab='recent',photoId=null,preview=null,migration=null,arts={},assetsAll=false,assetReady=false,navNonce=0,introAt=null;
const fmt=h=>(h/10).toFixed(1)+' m',collectionCount=s=>collectionItems().filter(i=>s.unlocked.includes(i.id)).length;
const say=(s='')=>{$('status').textContent=s};
function storageState(){const st=repo.status;$('storage-warning').hidden=!st.warning;$('storage-warning').textContent=st.warning;}
function saveSummary(s){return '最高 '+fmt(s.bestHeight)+'・収集 '+collectionCount(s)+'点・写真 '+s.album.recent.length+'枚・お気に入り '+s.album.favorites.length+'枚';}
function lockAssets(message,{loading=false}={}){
 assetReady=false;$('start').setAttribute('aria-disabled','true');$('start').tabIndex=-1;
 for(const id of ['equip-commit','equip-reset','download-photo','favorite'])$(id).disabled=true;
 for(const b of $('items').querySelectorAll('button'))b.disabled=true;
 if(view==='wardrobe')$('items').replaceChildren();
 if(view==='album'){$('album-body').hidden=true;$('album-empty').hidden=true;photoObserver?.disconnect();}
 $('asset-warning').hidden=!message;$('asset-message').textContent=message??'';$('asset-retry').hidden=loading;
}
function assetFail(){lockAssets('画像を読み込めませんでした。記録は変更していません。もう一度読み込み直してください。');say('画像を読み込めませんでした。');}
function allowAssets(){
 assetReady=true;$('asset-warning').hidden=true;$('start').removeAttribute('aria-disabled');$('start').tabIndex=0;
}
function paintInitialHero(next){
 const c=$(next==='home'?'home-hero':'wardrobe-hero'),g=c.getContext('2d');if(!g)throw Error('canvas');
 resize(c);g.clearRect(0,0,c.width,c.height);
 drawCharacter(g,arts,next==='home'?save.equipped:draft,{x:c.width*.49,y:c.height*.91,H:Math.min(c.height*.85,c.width*1.05),reduced:true,mode:next==='home'?'title':'wardrobe'});
}
async function show(next,{focus=true,replace=true,reveal=false}={}){
 const nonce=++navNonce;
 if(!views.includes(next))next='home';view=next;
 for(const v of views)$('view-'+v).hidden=v!==next;
 for(const b of document.querySelectorAll('.nav button[data-view]')){if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 if(replace){const u=new URL(location.href);u.hash='';if(next==='home')u.searchParams.delete('view');else u.searchParams.set('view',next);history.replaceState(null,'',u.pathname+u.search);}
 if(next!=='home'&&introAt!==null)finishReveal();
 if(next==='settings'){lockAssets(null);renderSettings();renderHome();storageState();}
 else{
   lockAssets('画像を準備しています…',{loading:true});
   try{
    const all=next==='wardrobe'||next==='album';
    if(all&&!assetsAll){const loaded=await loadArts({all:true});arts={...arts,...loaded};assetsAll=true;}
    if(next==='home'){const loaded=await loadArts({equipped:save.equipped,all:false,reveal});arts={...arts,...loaded};}
    if(nonce!==navNonce)return;
    // Ready only after all required assets have decoded, then synchronously render.
    allowAssets();
    if(next==='wardrobe'){draft={...save.equipped};paintInitialHero(next);renderWardrobe();}
    else if(next==='album'){renderAlbum();}
    else if(next==='home'){paintInitialHero(next);}
    if(assetReady)say('');
   }catch(e){if(nonce===navNonce)assetFail();return;}
   renderHome();storageState();
 }
 if(focus){window.scrollTo(0,0);$('view-'+next).querySelector('h1').focus({preventScroll:true});}
}
$('asset-retry').addEventListener('click',()=>show(view,{reveal:view==='home'&&playReveal}));
function update(next){save=next;storageState();renderHome();renderSettings();}
const initialView=new URLSearchParams(location.search).get('view')??'home';
const playReveal=initialView==='home'&&!fragment&&!save.settings.introSeen&&save.bestHeight===0&&!reduced.matches;
const fresh=refreshUnlocks(save);if(JSON.stringify(fresh.unlocked)!==JSON.stringify(save.unlocked))save=await repo.update(refreshUnlocks);
function renderHome(){
 $('home-best').textContent=(save.bestHeight/10).toFixed(1);
 $('home-collection').textContent='集めた贈り物 '+collectionCount(save)+'点';
 $('home-photos').textContent='思い出 '+save.album.recent.length+'枚';
 const e=effectiveEquipped(save.equipped);$('home-outfit').textContent=ITEMS[e.outfit].name;
 const h=CATALOG.filter(i=>i.ready&&i.at>0&&!save.unlocked.includes(i.id)).sort((a,b)=>a.at-b.at)[0];
 $('home-goal').textContent=h?'次の贈り物：'+h.name+' · '+conditionText(h):'空からの贈り物を集めました。';
}
function makeButton(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',fn);return b;}
function makeCanvas(label,w=180,h=220){const c=document.createElement('canvas');c.width=w;c.height=h;c.setAttribute('aria-hidden','true');return c;}
function renderWardrobe(){
 if(view!=='wardrobe'||!assetReady||!assetsAll)return;try{
 const oldScroll=$('items').scrollTop,focusItem=document.activeElement?.dataset?.item;
 $('slots').replaceChildren();
 for(const [id,name] of SLOTS){const b=makeButton(name,()=>{slot=id;$('items').scrollTop=0;renderWardrobe();});b.dataset.slot=id;b.setAttribute('aria-pressed',String(slot===id));$('slots').append(b);}
 for(const b of document.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(filter===b.dataset.filter));
 const root=$('items');root.replaceChildren();
 const list=CATALOG.filter(i=>i.slot===slot&&(filter==='all'||filter==='owned'&&save.unlocked.includes(i.id)||filter==='locked'&&!save.unlocked.includes(i.id))).sort((a,b)=>(a.default?-1:b.default?1:0)||((a.at??a.need??0)-(b.at??b.need??0)));
 if(!list.length){const p=document.createElement('p');p.className='note';p.textContent='この種類の装備はありません。';root.append(p);}
 for(const i of list){
  const got=save.unlocked.includes(i.id),selected=draft[slot]===i.id,b=makeButton('',()=>{draft[slot]=i.id;renderWardrobe();});b.dataset.item=i.id;b.className='item';b.disabled=!i.ready||!arts;b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',i.name+'・'+(got?'取得済み':conditionText(i)));
  if(i.ready&&arts){const c=makeCanvas(i.name);drawCharacter(c.getContext('2d'),arts,{...draft,[slot]:i.id},{x:c.width*.50,y:c.height*.94,H:c.height*.88,reduced:true,shadow:false});b.append(c);}
  else{const tag=document.createElement('span');tag.className='work';tag.textContent='制作準備中';b.append(tag);}
  const n=document.createElement('strong'),d=document.createElement('small');n.textContent=i.name;d.textContent=got?'✓ 取得済み':conditionText(i);d.className=got?'got':'';b.append(n,d);root.append(b);
 }
 root.scrollTop=oldScroll;if(focusItem){const b=[...root.querySelectorAll('button[data-item]')].find(b=>b.dataset.item===focusItem);b?.focus({preventScroll:true});}
 const selected=ITEMS[draft[slot]],effective=effectiveEquipped(draft);
 const locked=Object.entries(draft).filter(([k,v])=>v!==save.equipped[k]&&!save.unlocked.includes(v)).map(([,v])=>ITEMS[v]?.name??'未対応装備');
 const unchanged=canonicalJson(draft)===canonicalJson(save.equipped);
 const hood=effective.hood!=='hood-none'&&effective.head!=='head-none',ring=draft.body==='body-ring'&&effective.body==='body-none';
 $('preview-label').textContent=locked.length?'未獲得の試着':ITEMS[effective.outfit]?.name;
 $('draft-reason').textContent=locked.length?'先に獲得：'+locked.join('、'):ring?'重ね装束の間は浮き輪を隠します（選択は保持）':unchanged?'今の装備':hood?'頭巾の間は髪飾りを隠します（選択は保持）':'この姿で空へのぼれます。';
 $('equip-commit').disabled=unchanged||!canEquip(save,draft)||!arts;
 $('equip-reset').disabled=unchanged;
 $('closet-count').textContent=collectionCount(save)+' / '+collectionItems().filter(i=>i.ready).length+' 点';
 $('closet-detail').textContent=selected?(selected.name+' · '+(save.unlocked.includes(selected.id)?'取得済み':conditionText(selected)))+'。未獲得品は試着のみ。':'未対応の装備は記録に残し、見た目は初期装備を使います。';
 }catch(e){assetFail();}
}
$('equip-reset').addEventListener('click',()=>{draft={...save.equipped};renderWardrobe();});
$('equip-commit').addEventListener('click',async()=>{
 if(view!=='wardrobe'||!assetReady||!assetsAll)return;const btn=$('equip-commit'),choice={...draft};btn.disabled=true;
 try{update(await repo.update(s=>equip(s,choice)));draft={...save.equipped};say(repo.status.durable?'この姿を保存しました。':'試着をメモリに反映しました。バックアップを保存してください。');renderWardrobe();}
 catch(e){say(e.message);renderWardrobe();}
});
for(const b of document.querySelectorAll('[data-filter]'))b.addEventListener('click',()=>{filter=b.dataset.filter;$('items').scrollTop=0;renderWardrobe()});
let photoObserver;
function renderAlbum(){
 if(view!=='album'||!assetReady||!assetsAll)return;try{
 $('download-photo').disabled=true;$('favorite').disabled=true;
 const recent=save.album.recent,favs=save.album.favorites,all=[...new Map([...recent,...favs].map(p=>[p.id,p])).values()];
 $('album-empty').hidden=all.length>0;$('album-body').hidden=!all.length;if(!all.length)return;
 const list=albumTab==='recent'?[...recent].reverse():[...favs].reverse();
 if(!all.some(p=>p.id===photoId))photoId=(list[0]??all.at(-1)).id;
 const current=all.find(p=>p.id===photoId);drawPhoto($('photo-hero'),arts,current);$('download-photo').disabled=false;$('favorite').disabled=false;
 $('photo-scene').textContent=photoLabel(current);$('photo-height').textContent=fmt(current.height);$('photo-outfit').textContent=photoOutfit(current);
 $('photo-pet').textContent=ITEMS[effectiveEquipped(current.equipped).pet]?.name??'';
 $('photo-caption').textContent='そのときの装備を記録。着替えてもこの一枚は変わりません。';
 const favorite=favs.some(p=>p.id===photoId);$('favorite').setAttribute('aria-pressed',String(favorite));$('favorite').textContent=favorite?'★ お気に入り':'☆ お気に入り';
 $('photo-count').textContent=recent.length+' / 24 枚・★ '+favs.length+' / 12';
 for(const b of document.querySelectorAll('[data-album]'))b.setAttribute('aria-pressed',String(b.dataset.album===albumTab));
 photoObserver?.disconnect();const root=$('photos');root.replaceChildren();
 if(!list.length){const p=document.createElement('p');p.className='note';p.textContent='まだ写真はありません。';root.append(p);return;}
 photoObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const c=entry.target,photo=list.find(p=>p.id===c.dataset.photo);if(!assetReady||view!=='album')return;try{if(photo)drawPhoto(c,arts,photo);}catch(e){assetFail();return;}photoObserver.unobserve(c);}}, {rootMargin:'120px'});
 for(const p of list){const b=makeButton('',()=>{photoId=p.id;renderAlbum();});b.dataset.photoId=p.id;b.setAttribute('aria-pressed',String(p.id===photoId));b.setAttribute('aria-label',photoLabel(p)+' '+fmt(p.height));
 const c=makeCanvas('',200,140);c.dataset.photo=p.id;const n=document.createElement('strong'),d=document.createElement('small');n.textContent=fmt(p.height);d.textContent=photoLabel(p);b.append(c,n,d);root.append(b);photoObserver.observe(c);}
 }catch(e){assetFail();}
}
$('download-photo').addEventListener('click',()=>{if(view!=='album'||!assetReady||$('download-photo').disabled||!photoId)return;$('photo-hero').toBlob(blob=>{if(!blob){say('画像を保存できませんでした。');return;}const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='ametsuta-memory.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);say('写真を画像に書き出しました。');},'image/png')});
$('favorite').addEventListener('click',async()=>{if(view!=='album'||!assetReady||$('favorite').disabled)return;try{update(await repo.update(s=>toggleFavorite(s,photoId)));renderAlbum();say('お気に入りを更新しました。')}catch(e){say(e.message);}});
for(const b of document.querySelectorAll('[data-album]'))b.addEventListener('click',()=>{albumTab=b.dataset.album;const pics=albumTab==='recent'?save.album.recent:save.album.favorites;photoId=pics.at(-1)?.id??photoId;renderAlbum()});
function renderSettings(){$('settings-summary').textContent=saveSummary(save);$('muted').checked=save.settings.muted;if(save.migration){$('v4-summary').textContent='四代の記録を取り込み済みです。四代は変更していません。';$('migrate-preview').disabled=true;$('migrate-confirm').hidden=true;}}
$('muted').addEventListener('change',async()=>{const muted=$('muted').checked;update(await repo.update(s=>({...s,settings:{...s.settings,muted}})));});
$('backup').addEventListener('click',async()=>{try{save=await repo.read();const data=await encodeBackup(save),b=new Blob([data],{type:'application/json'}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='ametsuta-v5-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);say('バックアップを作成しました。');}catch(e){say(e.message);}});
$('make-url').addEventListener('click',async()=>{try{save=await repo.read();const token=await encodeTransfer(save),url=makeTransferUrl(location.href,token);$('transfer-url').value=url;$('url-output').hidden=false;say('引継ぎURLを作りました。');}catch(e){$('url-output').hidden=true;say(e.message);}});
$('copy-url').addEventListener('click',async()=>{const a=$('transfer-url');try{await navigator.clipboard.writeText(a.value);say('URLをコピーしました。');}catch{a.focus();a.select();say('URLを選択しました。コピーしてください。');}});
function extractToken(input){
 if(typeof input!=='string'||input.length>1800)throw Error('引継ぎURLの長さを超えています。');
 const v=input.trim();if(/^[12]\./.test(v))return v;
 let u;try{u=new URL(v)}catch{throw Error('引継ぎURL形式が不正です');}
 if(!['https:','http:'].includes(u.protocol)||!u.hash.startsWith('#transfer='))throw Error('引継ぎURL形式が不正です');return u.hash.slice(10);
}
function clearPreview(){preview=null;$('import-preview').hidden=true;$('confirm-import').disabled=true;$('photo-conflict').hidden=true;$('import-result').textContent='';}
function pref(){return document.querySelector('input[name="photo-preference"]:checked')?.value??null;}
function renderImport(){
 if(!preview)return;
 const {data,base}=preview,r=data.save;
 $('import-summary').textContent='この端末：'+saveSummary(base)+' ／ 受取：'+saveSummary(r);
 const rc=new Set([...base.album.recent,...r.album.recent].map(p=>p.id)).size,fc=new Set([...base.album.favorites,...r.album.favorites].map(p=>p.id)).size;
 $('photo-conflict').hidden=rc<=24&&fc<=12;
 try{const merged=mergeSaves(base,r,{photoPreference:pref(),preferEquip:$('use-outfit').checked,transferId:data.transferId});
 $('import-result').textContent=base.imports.includes(data.transferId)?'このデータは取り込み済みです。':(repo.status.corrupted?'破損記録を退避し復旧します。 ':'')+'統合後：'+saveSummary(merged);
 $('confirm-import').disabled=base.imports.includes(data.transferId);}
 catch(e){$('import-result').textContent=e.message;$('confirm-import').disabled=true;}
}
async function beginImport(data){
 const base=await repo.read();save=base;preview={data,base};$('import-preview').hidden=false;$('use-outfit').checked=base.bestHeight===0;for(const r of document.querySelectorAll('input[name="photo-preference"]'))r.checked=false;renderImport();
}
$('preview-url').addEventListener('click',async()=>{clearPreview();try{await beginImport(await decodeTransfer(extractToken($('import-url').value)));say('取り込み前の内容を確認してください。');}catch(e){say(e.message);}});
$('import-file').addEventListener('change',async()=>{clearPreview();try{const f=$('import-file').files[0];if(!f)return;if(f.size>MAX_BACKUP)throw Error('ファイルが大きすぎます。');await beginImport(await decodeBackup(await f.text()));say('取り込み前の内容を確認してください。');}catch(e){say(e.message);}});
for(const e of document.querySelectorAll('#use-outfit,input[name="photo-preference"]'))e.addEventListener('change',renderImport);
$('cancel-import').addEventListener('click',()=>{clearPreview();say('取り込みを取り消しました。');});
$('confirm-import').addEventListener('click',async()=>{
 if(!preview)return;const p=preview,options={photoPreference:pref(),preferEquip:$('use-outfit').checked,transferId:p.data.transferId};$('confirm-import').disabled=true;
 try{const s=await repo.update(current=>{if(current.revision!==p.base.revision)throw Error('別の画面で記録が変わりました。内容を確認し直してください。');return mergeSaves(current,p.data.save,options);},{recovery:true});
 update(s);draft={...save.equipped};clearPreview();$('import-url').value='';$('import-file').value='';say(repo.status.durable?'記録を取り込み、保存しました。':'記録をメモリに取り込みました。保存できないためバックアップを保管してください。');}
 catch(e){say(e.message);clearPreview();}
});
$('migrate-preview').addEventListener('click',()=>{
 try{migration=previewV4(localStorage.getItem('ametsuta-v4-save'),localStorage.getItem('ametsuta-v4-pb'));if(!migration){$('v4-summary').textContent='四代の保存が見つかりません。';return;}
 $('v4-summary').textContent='四代：最高 '+fmt(migration.height)+'、頭巾 '+migration.unlocked.length+'。確認後に五代に複製します。';$('migrate-confirm').hidden=false;
 }catch(e){$('v4-summary').textContent=e.message;}
});
$('migrate-confirm').addEventListener('click',async()=>{
 if(!migration)return;try{const current=previewV4(localStorage.getItem('ametsuta-v4-save'),localStorage.getItem('ametsuta-v4-pb'));if(canonicalJson(current)!==canonicalJson(migration))throw Error('四代の保存が変わりました。確認し直してください。');update(await repo.update(s=>applyV4(s,migration),{recovery:true}));say('四代の記録を取り込みました。元データはそのままです。');}catch(e){say(e.message);}
});
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>{say('');show(b.dataset.view);});
for(const a of document.querySelectorAll('a[href="./play.html"]'))a.addEventListener('click',async e=>{
 if(!assetReady){e.preventDefault();return;}
 if(!repo.status.durable&&!window.confirm('端末に保存できません。ゲームへ移動するとメモリ内の記録が消える場合があります。続けますか？')){e.preventDefault();return;}
 if(introAt!==null){e.preventDefault();await finishReveal();location.href=a.href;}
});
const heroes=[$('home-hero'),$('wardrobe-hero')];
function resize(c){const box=c.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);if(box.width&&box.height){const w=Math.round(box.width*d),h=Math.round(box.height*d);if(c.width!==w||c.height!==h){c.width=w;c.height=h;}}}
for(const c of heroes)new ResizeObserver(()=>resize(c)).observe(c);
function frame(at){if(assetReady&&arts.atlas&&['home','wardrobe'].includes(view)){try{const c=heroes[view==='home'?0:1];resize(c);const w=c.width,h=c.height,g=c.getContext('2d');g.clearRect(0,0,w,h);const opts={x:w*.49,y:h*.91,H:Math.min(h*.85,w*1.05),t:at/1000,reduced:reduced.matches,mode:view==='home'?'title':'wardrobe'};
 if(view==='home'&&introAt!==null&&!reduced.matches&&at-introAt<3200){drawReveal(g,arts,{...opts,elapsed:at-introAt});}
 else{if(view==='home'&&introAt!==null)finishReveal();drawCharacter(g,arts,view==='home'?save.equipped:draft,opts);}}catch(e){assetFail();}}requestAnimationFrame(frame);}
function finishReveal(){
 if(introAt===null)return Promise.resolve();introAt=null;$('skip-reveal').hidden=true;$('home-outfit').hidden=false;
 return repo.update(s=>({...s,settings:{...s.settings,introSeen:true}})).then(update).catch(()=>{});
}
$('skip-reveal').addEventListener('click',finishReveal);
document.addEventListener('keydown',e=>{if(e.code==='Space'&&introAt!==null&&!(e.target instanceof Element&&e.target.closest('button,a,input,textarea'))){e.preventDefault();finishReveal();}});
requestAnimationFrame(frame);
await show(initialView,{focus:false,reveal:playReveal});
if(playReveal&&assetReady&&arts.reveal&&view==='home'){introAt=performance.now();$('skip-reveal').hidden=false;$('home-outfit').hidden=true;}

async function receiveFragment(raw){
 if(!raw.startsWith('#transfer='))return;
 history.replaceState(null,'',location.pathname+location.search);clearPreview();await show('settings',{focus:false});
 try{await beginImport(await decodeTransfer(raw.slice(10)));say('引継ぎを確認してください。まだ取り込んでいません。');}catch(e){say(e.message);}
}
window.addEventListener('hashchange',()=>{receiveFragment(location.hash);});
if(fragment.startsWith('#transfer='))await receiveFragment(fragment);
window.addEventListener('pageshow',async e=>{if(e.persisted){update(await repo.read());if(view==='wardrobe'){draft={...save.equipped};renderWardrobe()}if(view==='album')renderAlbum();}});
document.addEventListener('visibilitychange',async()=>{if(!document.hidden){const current=await repo.read();if(current.revision!==save.revision){if(view==='home'&&canonicalJson(current.equipped)!==canonicalJson(save.equipped)){update(current);await show('home',{focus:false});return;}const dirty=canonicalJson(draft)!==canonicalJson(save.equipped);update(current);if(view==='wardrobe'&&!dirty){draft={...save.equipped};renderWardrobe()}if(view==='album')renderAlbum();if(preview){clearPreview();say('記録が変わったため引継ぎ内容を確認し直してください。');}}}});
Object.defineProperty(window,'ametsutaV5Home',{value:Object.freeze({read:()=>({save:structuredClone(save),draft:structuredClone(draft),view,durable:repo.status.durable,preview:Boolean(preview),assetReady})})});
