import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import{fileURLToPath}from'node:url';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),{chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=fileURLToPath(new URL('../',import.meta.url)),evidence=process.env.PLANNER_EVIDENCE;if(evidence)fs.mkdirSync(evidence,{recursive:true});
const server=http.createServer((req,res)=>{let f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root)||!fs.existsSync(f))return res.writeHead(404).end();if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.png':'image/png'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,url=base+'/tools/admission-planner-v2/';
const browser=await(process.env.PLANNER_WEBKIT?webkit:chromium).launch({headless:true,...(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{})});
const widths=process.env.PLANNER_ONLY_WIDTH?[Number(process.env.PLANNER_ONLY_WIDTH)]:process.env.PLANNER_WEBKIT?[390,1440]:[320,360,390,430,768,1024,1440];
const KEY='naojun-admission-planner-v2:growth:5',REF='naojun-admission-planner-v2:reference:1';
try{for(const width of widths){
 const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),p=await ctx.newPage(),err=[],outside=[];
 p.on('pageerror',e=>err.push(e.message));await p.route('**/*',r=>{if(!r.request().url().startsWith(base)||r.request().method()!=='GET'){outside.push(r.request().url());return r.abort()}return r.continue()});
 const shot=async(label,sel=null)=>{if(evidence){const file=path.join(evidence,label+'-'+width+'.png');if(sel)await p.locator(sel).screenshot({path:file});else await p.screenshot({path:file,fullPage:true})}};
 const fit=async()=>{const x=await p.evaluate(()=>{const d=document.documentElement,f=document.querySelector('footer');return {wide:d.scrollWidth-innerWidth,doc:d.scrollHeight,footer:Math.round(f.getBoundingClientRect().bottom+scrollY),height:innerHeight}});assert.ok(x.wide<=1,JSON.stringify(x));assert.ok(x.doc<=Math.max(x.footer,x.height)+8,JSON.stringify(x));assert.deepEqual(err,[]);assert.deepEqual(outside,[])};
 const slot=async(day,s)=>p.locator('[data-day="'+day+'"][data-slot="'+s+'"]').click();
 await p.goto(url);await p.locator('#planner-ready').waitFor();const keys=await p.locator('#day-strip [data-flow-slot]').evaluateAll(x=>x.map(y=>y.dataset.flowSlot));assert.deepEqual(keys,['jan','2027-02-01-AM','2027-02-01-PM','2027-02-02-AM','2027-02-02-PM','2027-02-03-AM','2027-02-03-PM','2027-02-04-AM','2027-02-04-PM','2027-02-05-AM','2027-02-05-PM']);
 assert.equal(await p.locator('[data-flow-slot="jan"] #picker-panel').count(),1);await shot('initial');
 await p.locator('#search-jump').press('Enter');
 assert.ok(await p.locator('#school-search').evaluate(e=>{
  const rect=e.getBoundingClientRect();
  return document.activeElement===e && rect.top>=0 && rect.bottom<=innerHeight;
 }));
 await fit();
 if(evidence)await p.screenshot({path:path.join(evidence,'search-focus-'+width+'.png')});
 await p.locator('#next-slot').click();assert.equal(await p.locator('[data-flow-slot="2027-02-01-AM"] #picker-panel').count(),1);
 if(await p.locator('#rank-order-disclosure:not([open])').count())await p.locator('#rank-order-disclosure summary').click();assert.match(await p.locator('#rank-order-note').innerText(),/偏差値順ではありません/);
 await p.locator('#school-search').fill('中央大学附属');await p.locator('[data-round="chuo-1"]').click();assert.equal(await p.locator('[data-flow-slot="2027-02-01-PM"] #picker-panel').count(),1);assert.ok(await p.locator('[data-remove="chuo-1"]').isVisible());
 await p.locator('#school-search').fill('晃華');await p.locator('[data-round="koka-2"]').click();assert.equal(await p.locator('[data-flow-slot="2027-02-02-AM"] #picker-panel').count(),1);await fit();await shot('after-selection');
 // Return and change an earlier slot; no silent replacement, empty slot allowed.
 await slot('2027-02-01','AM');await p.locator('#school-search').fill('雙葉');assert.ok(await p.locator('[data-round="futaba-1"]').isDisabled());await p.locator('#next-slot').click();assert.equal(await p.locator('[data-flow-slot="2027-02-01-PM"] #picker-panel').count(),1);
 await p.locator('#share-open').click();assert.ok(await p.locator('#share-dialog').isVisible());const shared=await p.locator('#share-link').inputValue();assert.match(shared,/^https:\/\/naojun.jp\/tools\/admission-planner-v2\/#plan=v1\./);await shot('share','#share-dialog');await p.locator('#share-close').click();await fit();
 if(width===390||width===1440){
  await p.locator('#reset-plan').click();await p.locator('#reset-confirm').click();await p.locator('#gender').selectOption('girls');if(await p.locator('#planner-options:not([open])').count())await p.locator('#planner-options > summary').click();await p.locator('#provider').selectOption('yotsuya');if(await p.locator('#planner-options:not([open])').count())await p.locator('#planner-options > summary').click();await p.locator('#band').selectOption('55-59');await slot('2027-02-01','AM');
  await p.locator('#reference-open').click();await p.locator('#reference-edition').fill('架空資料・第6回');await p.locator('#reference-dialog details summary').click();await p.locator('#reference-csv').fill('futaba-1,88.77\nchuo-1,73.42\nkoka-1,73.42');await p.locator('#reference-rights').check();await p.locator('#reference-form button[type=submit]').click();
  const sorted=await p.locator('#candidate-list [data-round]').evaluateAll(x=>x.slice(0,3).map(y=>y.dataset.round));assert.deepEqual(sorted,['futaba-1','koka-1','chuo-1']);assert.doesNotMatch(await p.locator('#candidate-list').innerText(),/88\.77|73\.42/);if(await p.locator('#planner-options:not([open])').count())await p.locator('#planner-options > summary').click();assert.match(await p.locator('#reference-status').innerText(),/登録済み 3試験/);await shot('reference-sorted','#candidate-list');
  if(await p.locator('#planner-options:not([open])').count())await p.locator('#planner-options > summary').click();await p.locator('#provider').selectOption('sapix');if(await p.locator('#rank-order-disclosure:not([open])').count())await p.locator('#rank-order-disclosure summary').click();assert.match(await p.locator('#rank-order-note').innerText(),/偏差値順ではありません/);if(await p.locator('#planner-options:not([open])').count())await p.locator('#planner-options > summary').click();await p.locator('#provider').selectOption('yotsuya');assert.deepEqual(await p.locator('#candidate-list [data-round]').evaluateAll(x=>x.slice(0,3).map(y=>y.dataset.round)),sorted);
  await p.locator('#school-search').fill('中央大学附属');await p.locator('[data-round="chuo-1"]').click();await p.locator('#school-search').fill('晃華');await p.locator('[data-round="koka-2"]').click();
  await slot('2027-02-04','PM');await p.locator('#school-search').fill('架空手入力');await p.locator('[data-manual-missing]').click();await p.locator('#manual-save').click();
  await p.locator('#choose-next').click();await p.locator('[data-rank-up="koka"]').click();await p.locator('#rank-next').click();assert.equal(await p.locator('#chart-date').inputValue(),'2027-02-01');await p.locator('#panel-3 [data-share-open]').click();
  assert.match(await p.locator('#share-description').innerText(),/手入力の試験 1回/);const share=await p.locator('#share-link').inputValue(),h=new URL(share).hash;const raw=JSON.parse(atob(h.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));assert.deepEqual(Object.keys(raw).sort(),['ranks','selected','year']);assert.deepEqual(raw.ranks,['koka','chuo']);assert.deepEqual(raw.selected,['chuo-1','koka-2']);await p.locator('#share-copy').click();await p.waitForFunction(()=>/コピーしました|手動でコピー/.test(document.querySelector('#share-status').textContent));assert.match(await p.locator('#share-status').innerText(),/コピーしました|手動でコピー/);await p.locator('#share-close').click();
  await p.evaluate(()=>window.print=()=>{});await p.locator('#print-chart').click();await p.emulateMedia({media:'print'});const print=await p.locator('#planner-chart-print-sheet').innerText();assert.doesNotMatch(print,/四谷大塚|55-59|88\.77|73\.42/);if(evidence&&!process.env.PLANNER_WEBKIT)await p.pdf({path:path.join(evidence,'shared-chart-'+width+'.pdf'),preferCSSPageSize:true,printBackground:true});await p.emulateMedia({media:'screen'});await p.evaluate(()=>dispatchEvent(new Event('afterprint')));
  const receiver=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),r=await receiver.newPage();let errors=[];r.on('pageerror',e=>errors.push(e.message));await r.route('**/*',q=>q.request().url().startsWith(base)&&q.request().method()==='GET'?q.continue():q.abort());
  await r.goto(url);await r.locator('#planner-ready').waitFor();await r.locator('[data-day="2027-02-02"][data-slot="AM"]').click();await r.locator('#school-search').fill('洗足');await r.locator('[data-round="senzoku-2"]').click();const before=await r.evaluate(k=>localStorage.getItem(k),KEY);
  await r.goto(url+h);await r.locator('#import-dialog').waitFor();assert.match(await r.locator('#import-description').innerText(),/置き換え/);assert.equal(await r.evaluate(k=>localStorage.getItem(k),KEY),before);await r.locator('#import-cancel').click();assert.equal(await r.evaluate(k=>localStorage.getItem(k),KEY),before);
  await r.goto(url+h);await r.locator('#import-dialog').waitFor();await r.locator('#import-confirm').click();assert.ok(await r.locator('[data-remove="chuo-1"]').isVisible());assert.ok(await r.locator('[data-remove="koka-2"]').isVisible());assert.equal(await r.locator('[data-remove="senzoku-2"]').count(),0);const got=JSON.parse(await r.evaluate(k=>localStorage.getItem(k),KEY));assert.deepEqual(got.ranks,['koka','chuo']);assert.equal(got.band,'');assert.equal(got.provider,'');assert.deepEqual(got.applications,{});assert.deepEqual(got.priorStages,[]);assert.equal(await r.evaluate(k=>localStorage.getItem(k),REF),null);
  const saved=await r.evaluate(k=>localStorage.getItem(k),KEY);await r.goto(url+'#plan=v1.bad');assert.match(await r.locator('#planner-alert').innerText(),/無効/);assert.equal(await r.evaluate(k=>localStorage.getItem(k),KEY),saved);
  assert.deepEqual(errors,[]);await receiver.close();
 }
 // Manual-only plans explain the disabled controls through selection, restore and edit.
 const reset=async()=>{await p.locator('#reset-plan').click();await p.locator('#reset-confirm').click()};
 await reset();
 await p.selectOption('#year','2028');
 assert.equal(await p.locator('[data-round]').count(),0);
 await slot('2028-02-01','AM');
 await p.locator('#school-search').fill('架空の学校法人附属中学校国際日本語教育特別選抜'.repeat(3));
 await p.locator('[data-manual-missing]').click();
 await p.locator('#manual-save').click();
 const checkReason=async()=>{
  const buttons=p.locator('[data-share-open]:visible');
  assert.equal(await buttons.count(),2);
  for(const b of await buttons.all()){
   assert.ok(await b.isDisabled());
   const reason=p.locator('#'+await b.getAttribute('aria-describedby'));
   assert.ok(await reason.isVisible());
   assert.match(await reason.innerText(),/手入力.*共有URL.*PDF/);
  }
  await fit();
 };
 await checkReason();
 await shot('manual-only','.planner-next');
 await p.locator('#choose-next').click();
 await p.locator('#rank-next').click();
 await p.reload();
 await p.locator('#overview').waitFor();
 await checkReason();
 await p.locator('#edit-plan').click();
 await checkReason();
 await reset();
 await p.locator('#search-jump').click();
 await p.locator('#school-search').fill('豊島岡');
 await p.locator('[data-related-date="2027-02-02"]').first().click();
 await p.locator('[data-round="toshima-1"]').click();
 await slot('jan','AM');
 await p.locator('#school-search').fill('浦和明の星');
 await p.locator('[data-round="urawa-1"]').click();
 assert.equal(await p.locator('[data-share-open][aria-describedby]').count(),0);
 await p.locator('#choose-next').click();
 await p.locator('#rank-next').click();
 if(await p.locator('#detail-advice:not([open])').count())await p.locator('#detail-advice summary').click();assert.match(await p.locator('#advice').innerText(),/発表 .*19:00頃/);
 if(await p.locator('#detail-schedule:not([open])').count())await p.locator('#detail-schedule summary').click();const clocks=p.locator('#schedule-list li strong:first-child');
 assert.ok((await clocks.allTextContents()).some(s=>s.trim()==='19:00頃'));
 if(await p.locator('#detail-advice:not([open])').count())await p.locator('#detail-advice summary').click();await shot('approximate','#advice');
 await fit();
 await ctx.close();console.log('PASS',width);
}}finally{await browser.close();server.close()}
