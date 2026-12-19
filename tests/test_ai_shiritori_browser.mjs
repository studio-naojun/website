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
const select=(id,value)=>event("const e=document.getElementById("+JSON.stringify(id)+"); e.value="+JSON.stringify(String(value))+"; e.dispatchEvent(new Event('change',{bubbles:true}));");
const level=x=>event("document.querySelector('input[value="+x+"]').click()");
const writeAnswer=word=>event("document.getElementById('answer').value="+JSON.stringify(word)+";document.getElementById('answerPane').requestSubmit()");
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
for(const width of [320,390,430,768,1024,1440]){
 await load(width);await layout(width);await screenshot('setup-'+width);
 await click('sound');await select('people',4);await click('startGame');await layout(width);await screenshot('game-'+width);
 assert.equal((await evalJS("document.querySelectorAll('#playerList li').length")),4);
}
log("setup and active four-person layout 320/390/430/768/1024/1440");
await load(390);await click('sound');await select('people',2);
await event("document.querySelector('#name1').value='アオ'; document.querySelector('#name2').value='リク';");
await click('startGame');assert.equal(await read('turnTitle'),'アオの番');
await click('ready');await click('said');
assert.equal(await read('clockLabel'),'記録タイム');await writeAnswer('しりとり');
assert.equal(await read('turnTitle'),'リクの番');
await click('ready');await click('said');await writeAnswer('リスザル');
assert.equal(await read('turnTitle'),'アオの番');
await click('ready');await click('said');await writeAnswer('ルーレット');
assert.match(await read('feedback'),/5文字だった/);
await writeAnswer('るりいろ');assert.match(await read('challengeText'),/「ろ」.*4文字/);
await click('ready');await click('pass');assert.match(await read('resultDesc'),/ギブアップ/);
await click('nextRound');assert.equal(await read('turnTitle'),'リクの番');
log('spoken manual flow: alternate sample players, count capture, 5-kana rejection, next prompt, give up and replay');
await load(390);await click('sound');await select('inputType','type');await click('startGame');await click('ready');
let ime=await event("const a=document.querySelector('#answer');a.value='しりとり';a.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));const allowed=a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,cancelable:true,bubbles:true}));document.querySelector('#answerPane').requestSubmit();return [allowed,document.querySelectorAll('#history li').length];");
assert.deepEqual(ime,[false,0]);
await event("document.querySelector('#answer').dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));");await writeAnswer('しりとり');
await wait(100);const hist=await read('history');assert.match(hist,/しりとり/);assert.doesNotMatch(hist,/ポポ|AI/);assert.equal(await read('turnTitle'),'プレイヤー 1の番');
await click('ready');await click('pause');assert.equal(await read('clockLabel'),'一時停止');await click('pause');assert.equal(await read('clockLabel'),'残り秒');
await wait(5300);assert.match(await read('resultDesc'),/時間切れ/);
await screenshot('round-end-390');
log('IME guard, offline solo-MC play, pause/resume and real timeout');
await load(390);await click('sound');await level('high');await select('operation','mix');await select('inputType','type');await click('startGame');
assert.equal(await read('clockNum'),'10');
await click('ready');await writeAnswer('しりとり');await click('ready');await writeAnswer('りすざる');
assert.match(await read('challengeText'),/「る」.*8文字/);assert.match(await read('calcText'),/4 \+ 4 ＝ 8/);
log("high mode computation visible");
await load(390);await click('sound');await level('super');await select('inputType','type');await click('startGame');
assert.equal(await read('clockNum'),'10');
await click('ready');await writeAnswer('しりとり');await click('ready');await writeAnswer('りすざる');
assert.match(await read('challengeText'),/「り」.*8文字/);assert.match(await read('calcText'),/差は 0.*1 文字目/);
await click('ready');await writeAnswer('りゅうぐうじょう');assert.match(await read('calcText'),/2〜8文字の外/);
await screenshot('super-390');
log("super mode ten seconds, sum, difference, valid 8-kana answer, overflow fallback");
await load(390);
await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'remote',localService:false,lang:'ja-JP'},{name:'localJP',localService:true,lang:'ja-JP'},{name:'localEN',localService:true,lang:'en-US'}],speak(x){(window.spoken??=[]).push([x.text,x.voice?.name])},cancel(){},addEventListener(){}}});"});
await cmd('Page.reload',{ignoreCache:true});await wait(350);
assert.deepEqual(await evalJS("[...document.querySelector('#voice').options].filter(x=>x.value.startsWith('voice:')).map(x=>x.text)"),['端末：localJP']);
assert.equal(await evalJS("document.querySelector('#voice').value"),'kohaku');
await select('voice','system');await click('sampleVoice');await click('startGame');await click('ready');await wait(1150);
const speech=await evalJS("window.spoken");
assert.ok(speech.some(x=>x[0]==='ご'));assert.ok(speech.some(x=>x[0]==='よん'));assert.ok(speech.every(x=>x[1]==='localJP'));
assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
log("system voice mode filters to local Japanese voices");
await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"window.decoded=[];window.played=[];const labels=new WeakMap();const d=BaseAudioContext.prototype.decodeAudioData;BaseAudioContext.prototype.decodeAudioData=function(bytes,...args){const b64=btoa(String.fromCharCode(...new Uint8Array(bytes)));const key=Object.entries(JSON.parse(document.getElementById('mediaPack').textContent).audio).find(x=>x[1]===b64)?.[0];window.decoded.push(key);return d.call(this,bytes,...args).then(buffer=>{labels.set(buffer,key);return buffer})};const f=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.played.push({key:labels.get(this.buffer),seconds:this.buffer?.duration});return f.apply(this,args)};"});
await cmd('Page.reload',{ignoreCache:true});await wait(350);
async function gesture(id){
 const xy=await evalJS("(() => {const el=document.getElementById("+JSON.stringify(id)+");el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()");
 await cmd('Input.dispatchMouseEvent',{type:'mousePressed',...xy,button:'left',clickCount:1});
 await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',...xy,button:'left',clickCount:1});
}
await gesture('sampleVoice');await wait(750);
assert.equal(await evalJS('window.decoded.length'),11);
assert.ok((await evalJS('window.played')).some(s=>s.key==='sample'&&s.seconds>2&&s.seconds<3));
const faceBefore=await evalJS('document.querySelector("#face").src');
await select('character','sumi');
assert.ok(await evalJS("document.querySelector('#face').naturalWidth>0"));
assert.notEqual(await evalJS('document.querySelector("#face").src'),faceBefore);
await screenshot('new-setup-390');
await gesture('startGame');await wait(250);await gesture('ready');await wait(1280);
const replay=await evalJS('window.played');
assert.ok(replay.some(x=>x.key==='5'&&x.seconds>0.25&&x.seconds<1),'5 second prerecorded buffer playback '+JSON.stringify(replay));
assert.ok(replay.some(x=>x.key==='4'&&x.seconds>0.25&&x.seconds<1),'4 second prerecorded buffer playback '+JSON.stringify(replay));
assert.equal(await evalJS('window.spoken?.length||0'),0);
await screenshot('new-game-390');
assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
log("bundled Kohaku WAVs really decoded and their buffers played in offline Chromium; avatar switch and zero HTTP");
}finally{sock?.close();browser.kill();}
