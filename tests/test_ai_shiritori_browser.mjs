import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const exe=process.env.SHIRITORI_CHROMIUM||join(process.env.LOCALAPPDATA,'ms-playwright','chromium_headless_shell-1234','chrome-headless-shell-win64','chrome-headless-shell.exe');
const evidence=process.env.SHIRITORI_EVIDENCE;
if(evidence)mkdirSync(evidence,{recursive:true});
const browser=spawn(exe,['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--no-first-run','--disable-background-networking','--disable-component-update','--disable-features=OptimizationHints','about:blank'],{stdio:['ignore','ignore','pipe'],windowsHide:true});
const wait=t=>new Promise(ok=>setTimeout(ok,t));
let sock;
try{
const addr=await new Promise((ok,no)=>{
 let buffer=''; const timer=setTimeout(()=>no(Error(buffer||'No Chrome CDP URL')),10000);
 browser.once('error',no);browser.stderr.on('data',data=>{buffer+=data;const m=buffer.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);ok('http://127.0.0.1:'+m[1]);}});
});
const pages=await (await fetch(addr+'/json/list')).json();
sock=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
await new Promise((ok,no)=>{sock.addEventListener('open',ok,{once:true});sock.addEventListener('error',no,{once:true});});
let n=0, pending=new Map(),errors=[],unexpected=[];
sock.addEventListener('message',event=>{
 const data=JSON.parse(event.data);
 if(data.id&&pending.has(data.id)){const o=pending.get(data.id);pending.delete(data.id);if(data.error)o.no(data.error);else o.ok(data.result);}
 if(data.method==='Runtime.exceptionThrown')errors.push(data.params.exceptionDetails);
 if(data.method==='Network.requestWillBeSent'&&/^https?:\/\//.test(data.params.request.url))unexpected.push(data.params.request.url);
});
const cmd=(method,params={})=>new Promise((ok,no)=>{n++;pending.set(n,{ok,no});sock.send(JSON.stringify({id:n,method,params}));});
const evalJS=async expression=>{
 const result=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));
 return result.result.value;
};
const page=pathToFileURL(fileURLToPath(new URL('../ai-shiritori/index.html',import.meta.url))).href;
const read=id=>evalJS("document.getElementById("+JSON.stringify(id)+").textContent");
const event=async snippet=>evalJS("(() => {"+snippet+"})()");
const click=id=>event("document.getElementById("+JSON.stringify(id)+").click()");
// People, character etc. are radio groups; sound settings are still <select>.
const select=(id,value)=>event("const v="+JSON.stringify(String(value))+";const radio=[...document.querySelectorAll('input[type=radio][name="+id+"]')].find(r=>r.value===v);if(radio){radio.click();return;}const e=document.getElementById("+JSON.stringify(id)+"); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true}));");
const level=x=>event("document.querySelector('input[name=level][value="+x+"]').click()");
await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Network.enable');
await cmd('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
async function load(width,mobile=width<=430){
 errors=[];await cmd('Emulation.setDeviceMetricsOverride',{width,height:840,deviceScaleFactor:1,mobile,screenWidth:width,screenHeight:840});
 await cmd('Page.navigate',{url:page+'?viewport='+width});
 for(let i=0;i<35;i++){await wait(100);if(await evalJS('document.readyState==="complete"&&!!document.getElementById("name1")'))return;}
 throw Error("Game failed to load for "+width);
}
async function screenshot(name){
 if(!evidence)return;
 const img=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 writeFileSync(join(evidence,name+'.png'),Buffer.from(img.data,'base64'));
}
async function layout(width){
 const x=await evalJS("({inner:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth,shapes:[...document.querySelectorAll('button,select')].filter(b=>b.getClientRects().length).filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.left<0||r.right>innerWidth}).length})");
 assert.equal(x.scroll,x.inner,'horizontal overflow width '+width+' '+JSON.stringify(x));
 assert.equal(x.shapes,0,'controls cut off at '+width);
}
function log(s){console.log('PASS '+s)}

async function until(isCurrent,reason,limit=3200){
  const start=Date.now();
  for(;;){if(await isCurrent())return;if(Date.now()-start>limit)throw Error(reason);await wait(35);}
}
const active=()=>until(()=>evalJS("!document.querySelector('#saidBox').hidden"),'spoken-answer button did not activate automatically');
const doubleTap=()=>event("const b=document.querySelector('#said');b.click();b.click();");
const gameHasNoEditor=()=>evalJS("document.querySelectorAll('#game input,#game textarea,#game [contenteditable]').length===0");
for(const width of [320,390,430,768,1024,1440]){
  await load(width);await layout(width);await screenshot('setup-'+width);
  await click('sound');await select('people',4);await click('startGame');await active();await layout(width);await screenshot('game-'+width);
  assert.equal(await evalJS("document.querySelectorAll('#playerList li').length"),4);
}
log('setup and active four-person play at 320/390/430/768/1024/1440');
await load(390);await click('sound');await select('people',2);
await event("document.querySelector('#name1').value='アオ';document.querySelector('#name2').value='リク';");
await click('startGame');await active();assert.equal(await read('turnTitle'),'アオの番');
await doubleTap();
assert.equal(await read('turnTitle'),'リクの番','one tap immediately advances to the next person even before countdown');
assert.equal(await gameHasNoEditor(),true,'spoken-only game has no word editing controls');
assert.equal(await evalJS("document.querySelectorAll('#history li').length"),1,'double tap must count once');
await active();await click('said');assert.equal(await read('turnTitle'),'アオの番');
await active();await click('pass');assert.match(await read('resultDesc'),/ギブアップ/);
assert.match(await read('feedback'),/降参も早め|次はもうちょい粘ろ/,'pass shows a give-up line');
await click('nextRound');assert.equal(await read('turnTitle'),'リクの番');
log('two-player immediate one-tap handoff, automatic next count, double tap, no word input, replay');
await load(390);await click('sound');await select('people',4);await click('startGame');await layout(390);
for(let i=0;i<4;i++){
 await active();await click('said');
 assert.equal(await read('turnTitle'),'プレイヤー '+((i+1)%4+1)+'の番');
}
assert.equal(await evalJS("document.querySelectorAll('#history li').length"),4);
log('four-person turns wrap correctly');
await load(390);await click('sound');await click('startGame');await active();
await click('pause');assert.equal(await read('clockLabel'),'一時停止');await click('pause');
assert.equal(await read('clockLabel'),'残り秒');
await wait(5350);assert.match(await read('resultDesc'),/時間切れ/);
assert.match(await read('feedback'),/ノーカン|次いこ、次/,'timeout with no answers shows a zero-count line');
await click('nextRound');await active();await click('said');await active();await click('pass');
assert.match(await read('feedback'),/新記録|自己ベストだって/,'beating an earlier round shows a best line');
log('pause/resume and genuine timeout, no new history on a failed turn');
await load(390);await click('sound');await level('high');
assert.match(await read('modeHelp'),/4文字.*4文字.*8文字/);
await click('startGame');await active();await click('said');await active();await click('said');
assert.match(await read('challengeText'),/8文字/);assert.match(await read('calcText'),/4 \+ 4 ＝ 8/);
log('high uses both completed turn lengths; example + calculation visible');
await load(390);await click('sound');await level('super');
assert.match(await read('modeHelp'),/りすざる.*「り」/);
await click('startGame');assert.equal(await read('clockNum'),'10');
await active();await click('said');await active();await click('said');
assert.match(await read('challengeText'),/8文字/);
assert.match(await read('startRule'),/左から1文字目/);
assert.match(await read('calcText'),/差.*0.*1文字目/);
await active();await click('said');assert.match(await read('calcText'),/2〜8文字の外/);
await screenshot('super-390');
log('super uses exact example (first kana of previous word), ten seconds, position & out-of-range fallback');
await load(390);await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:740,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:740});
const cast=()=>evalJS("(() => {const s=document.querySelector('#cast svg');return {name:document.body.dataset.cast,mood:s.dataset.mood,drawn:s.getBBox().width>200,moods:['idle','think','count','win','cheer','out'].map(k=>[...s.querySelectorAll('.m.'+k)].filter(g=>getComputedStyle(g).display!=='none').length)}})()");
for(const who of ['tobari','rino','noto']){
 await select('character',who);const c=await cast();
 assert.equal(c.name,who);assert.equal(c.drawn,true);assert.equal(c.mood,'idle');assert.ok(c.moods[0]>0);assert.deepEqual(c.moods.slice(1),[0,0,0,0,0]);
}
await click('sound');await select('people',4);await level('super');await event("document.querySelector('input[name=seconds][value=\"5\"]').click()");
await click('startGame');await active();
for(let i=0;i<4;i++){await click('said');assert.equal((await cast()).mood,'win');await active();}
await until(async()=>(await cast()).mood==='think','thinking expression',3000);
assert.deepEqual((await cast()).moods,[0,1,0,0,0,0]);
await click('said');assert.equal((await cast()).mood,'cheer','every fifth word is a big cheer');await active();
const button=await evalJS("(() => {const r=document.querySelector('#said').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,scroll:scrollY}})()");
assert.ok(button.scroll===0&&button.top>=0&&button.bottom<=740&&button.height>=44,'言えた！ must be visible without scrolling at 390x740 '+JSON.stringify(button));
await until(async()=>(await cast()).mood==='count','urgent expression');
await until(async()=>(await cast()).mood==='out','time-up expression',5000);
assert.match(await read('resultDesc'),/時間切れ/);
assert.equal(await evalJS("Promise.all([...document.querySelectorAll('template')].flatMap(t=>[...t.content.querySelectorAll('image')]).map(e=>{const i=new Image();i.src=e.getAttribute('href');return i.decode().then(()=>i.naturalWidth)})).then(w=>w.length===18&&w.every(x=>x===720))"),true,'all 18 host pictures decode');
log('three original hosts draw and react (idle, think, count, win, cheer, out); 言えた！ stays on screen at 390x740');
const mock="window.spoken=[];window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'remote',localService:false,lang:'ja-JP'},{name:'localJP',localService:true,lang:'ja-JP'},{name:'localEN',localService:true,lang:'en-US'}],speak(x){window.spoken.push([x.text,x.voice?.name]);setTimeout(()=>x.onend?.(),100);},cancel(){},addEventListener(){}}});";
let voiceSpy=await cmd('Page.addScriptToEvaluateOnNewDocument',{source:mock});await load(390);
await select('people',2);
await event("document.querySelector('#name1').value='アオ';document.querySelector('#name2').value='リク';");
assert.equal(await evalJS("document.querySelector('#voice').value"),'kohaku');
await click('startGame');await active();await click('said');
assert.equal(await read('turnTitle'),'リクの番');
await active();
const spoken=await evalJS('window.spoken');
assert.ok(spoken.some(x=>x[0].includes('アオ')) && spoken.some(x=>x[0].includes('リク')),JSON.stringify(spoken));
assert.ok(spoken.every(x=>x[1]==='localJP'));
assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
log('reads named players through securely local Japanese voices with Kohaku still the default countdown');

async function gesture(id){
 const xy=await evalJS("(() => {const el=document.getElementById("+JSON.stringify(id)+");el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()");
 await cmd('Input.dispatchMouseEvent',{type:'mousePressed',...xy,button:'left',clickCount:1});
 await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',...xy,button:'left',clickCount:1});
}
const audioSpy="window.played=[];const labels=new WeakMap();const d=BaseAudioContext.prototype.decodeAudioData;BaseAudioContext.prototype.decodeAudioData=function(bytes,...args){const raw=new Uint8Array(bytes);let str='';for(let i=0;i<raw.length;i+=8192)str+=String.fromCharCode(...raw.subarray(i,i+8192));const b=btoa(str);const key=Object.entries(JSON.parse(document.getElementById('mediaPack').textContent).audio).find(x=>x[1]===b)?.[0];return d.call(this,bytes,...args).then(buffer=>{labels.set(buffer,key);return buffer})};const f=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.played.push(labels.get(this.buffer));return f.apply(this,args)};";
await cmd('Page.addScriptToEvaluateOnNewDocument',{source:audioSpy});
async function voiceMode(code){
 await cmd('Page.removeScriptToEvaluateOnNewDocument',voiceSpy);
 voiceSpy=await cmd('Page.addScriptToEvaluateOnNewDocument',{source:code});
 await load(390);
}
const remoteOnly=mock.replace("localService:true,lang:'ja-JP'","localService:false,lang:'ja-JP'");
await voiceMode(remoteOnly);await select('people',2);await gesture('startGame');await active();
assert.ok(await evalJS("window.played.includes('turn1')"),'bundled ordinal 1 was played');
assert.ok(await evalJS("window.played.includes('5')"),'bundled count 5 was played');
await gesture('said');await active();
assert.ok(await evalJS("window.played.includes('turn2')"),'bundled ordinal 2 was played');
assert.equal(await evalJS('window.spoken.length'),0,'no remote/local-non-Japanese voice chosen');
log('missing local Japanese voice uses actual bundled numbered audio and still counts with Kohaku');
await voiceMode(mock.replace("setTimeout(()=>x.onend?.(),100)","setTimeout(()=>x.onerror?.({error:'audio-hardware'}),50)"));
await gesture('startGame');await active();
assert.ok(await evalJS("window.played.includes('turn1')"),'device audio error uses bundled ordinal');
log('device voice error does not block game');
const never=mock.replace("setTimeout(()=>x.onend?.(),100)","window.lastUtterance=x");
await voiceMode(never);await gesture('startGame');await click('back');await wait(2450);
assert.equal(await evalJS("document.querySelector('#game').hidden"),true);
assert.equal(await evalJS("window.played.length"),0);
await event("window.lastUtterance.onend?.()");
assert.equal(await evalJS("document.querySelector('#game').hidden"),true);
await gesture('startGame');await active();
await click('pause');await event("window.lastUtterance.onend?.()");
assert.equal(await read('clockLabel'),'一時停止');
await click('back');await gesture('startGame');
await click('toggleGameSound');await active();
assert.match(await read('voiceState'),/音はオフ/);
assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
log('never-ending speech has capped handoff; late callbacks after back or pause are ignored; mute advances safely');
}finally{sock?.close();browser.kill();}
