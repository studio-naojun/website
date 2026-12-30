import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const evidence=process.env.PLANNER_EVIDENCE;
if(evidence)fs.mkdirSync(evidence,{recursive:true});
const server=http.createServer((req,res)=>{
 let f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
 if(!f.startsWith(root)||!fs.existsSync(f))return res.writeHead(404).end();
 if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');
 if(!fs.existsSync(f))return res.writeHead(404).end();
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png'};
 res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const url=base+'/tools/admission-planner-v2/';
const browser=await (process.env.PLANNER_WEBKIT?webkit:chromium).launch({headless:true,...(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{})});let count=0;
try{
 for(const width of process.env.PLANNER_WEBKIT?[390,1440]:[320,390,430,768,1024,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}); const page=await ctx.newPage();const errors=[],outside=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{if(!route.request().url().startsWith(base)){outside.push(route.request().url());return route.abort()}return route.continue()});
  async function fit(){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);assert.deepEqual(outside,[])}
  async function shot(name){if(evidence)await page.screenshot({path:path.join(evidence,(process.env.PLANNER_WEBKIT?'webkit-':'')+name+'-'+width+'.png'),fullPage:true})}
  await page.goto(url);await page.locator('#planner-ready').waitFor();if(evidence)await page.screenshot({path:path.join(evidence,(process.env.PLANNER_WEBKIT?'webkit-':'')+'initial-'+width+'.png')});if(await page.locator('#planner-options:not([open])').count())await page.locator('#planner-options > summary').click();await page.selectOption('#provider','yotsuya');if(await page.locator('#planner-options:not([open])').count())await page.locator('#planner-options > summary').click();await page.selectOption('#band','50-54');
  await page.locator('[data-day="jan"]').click();await page.locator('#school-search').fill('浦和明の星');await page.locator('[data-round="urawa-1"]').click();
  await page.locator('[data-day="2027-02-01"][data-slot="AM"]').click();await page.locator('#school-search').fill('中央大学');await page.locator('[data-round="chuo-1"]').click();
  await page.locator('[data-day="2027-02-01"][data-slot="PM"]').click();await page.locator('#school-search').fill('晃華');await page.locator('[data-round="koka-2"]').click();
  await page.locator('[data-day="2027-02-01"][data-slot="AM"]').click();await page.locator('#school-search').fill('雙葉');assert.ok(await page.locator('[data-round="futaba-1"]').isDisabled());
  await page.locator('#school-search').fill('');await fit();await shot('selection');
  await page.locator('#choose-next').click();await page.locator('[data-rank-up="chuo"]').click();assert.match(await page.locator('#rank-list li').first().innerText(),/中央大学/);
  await fit();await shot('rank');
  await page.locator('#rank-next').click();await page.locator('#overview').waitFor();if(await page.locator('#detail-advice:not([open])').count())await page.locator('#detail-advice summary').click();assert.match(await page.locator('#advice').innerText(),/上位校の結果前|移動時間/);
  if(await page.locator('#detail-schedule:not([open])').count())await page.locator('#detail-schedule summary').click();assert.match(await page.locator('#schedule-list').innerText(),/延納申請|入学金/);if(await page.locator('#detail-unknown:not([open])').count())await page.locator('#detail-unknown summary').click();assert.match(await page.locator('#unknowns').innerText(),/主要未確認/);if(await page.locator('#detail-unknown:not([open])').count())await page.locator('#detail-unknown summary').click();assert.match(await page.locator('#unknowns').innerText(),/入学手続書類 持参.*来校時刻/);assert.match(await page.locator('#unknown-summary').innerText(),/0でも全項目確定ではない/);
  await fit();await shot('results');
  const old=await page.locator('#overview').innerText();
  await page.locator('#detail-alternate summary').click();await page.locator('#alternate-round').selectOption('chuo-1');await page.locator('[data-preview-alt="chuo-2"]').click();assert.match(await page.locator('#alternate-preview').innerText(),/第2回/);
  assert.equal(await page.locator('#overview').innerText(),old);
  await page.reload();await page.locator('#overview').waitFor();if(await page.locator('#detail-schedule:not([open])').count())await page.locator('#detail-schedule summary').click();assert.match(await page.locator('#schedule-list').innerText(),/浦和明の星/);await fit();
  if(width===1440&&!process.env.PLANNER_WEBKIT&&evidence){await page.emulateMedia({media:'print'});await page.pdf({path:path.join(evidence,'admission-plan.pdf'),preferCSSPageSize:true,printBackground:true});await page.emulateMedia({media:'screen'})}
  await page.locator('#edit-plan').click();await page.selectOption('#year','2028');await page.locator('#year-change').waitFor();await page.locator('#year-confirm').click();if(await page.locator('#planner-options:not([open])').count())await page.locator('#planner-options > summary').click();assert.match(await page.locator('#coverage').innerText(),/2028|未公表/);
  await page.locator('#manual-open').click();await page.locator('#manual-name').fill('検証用・非常に長い名称の学校 A B C <script>');await page.locator('#manual-date').fill('2028-02-05');await page.locator('#manual-slot').selectOption('AM');await page.locator('#manual-payment').fill('2028-02-06');await page.locator('#manual-payment-time').fill('12:00');await page.locator('#manual-application').fill('2028-01-20');await page.locator('#manual-save').click();
  await page.locator('#choose-next').click();await page.locator('#rank-next').click();if(await page.locator('#detail-schedule:not([open])').count())await page.locator('#detail-schedule summary').click();assert.match(await page.locator('#schedule-list').innerText(),/手入力/);if(await page.locator('#detail-unknown:not([open])').count())await page.locator('#detail-unknown summary').click();assert.match(await page.locator('#unknowns').innerText(),/未確認/);if(await page.locator('#detail-schedule:not([open])').count())await page.locator('#detail-schedule summary').click();assert.match(await page.locator('#schedule-list').innerText(),/2028\/1\/20（日付のみ・時刻未確認）/);await fit();await shot('2028-unknown');
  await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.activeElement!==document.body));
  await page.locator('#reset-plan').click();await page.locator('#reset-confirm').click();assert.equal(await page.locator('#year').inputValue(),'2027');await fit();
  if(width===1440){
   // Three official examples with high-stakes deadlines: no synthetic dates.
   const choose=async(day,query,id)=>{const data=JSON.parse(fs.readFileSync(path.join(root,'tools/admission-planner-v2/catalog.json')));const r=data.rounds.find(x=>x.id===id);await page.locator('[data-day="'+day+'"]'+(day==='jan'?'':'[data-slot="'+r.slot+'"]')).click();await page.locator('#school-search').fill(query);await page.locator('[data-round="'+id+'"]').focus();await page.keyboard.press('Enter')};
   await choose('2027-02-04','田園調布','denenchofu-3');
   await choose('jan','市川','ichikawa-1');
   await page.locator('#choose-next').focus();await page.keyboard.press('Enter');await page.locator('#rank-next').focus();await page.keyboard.press('Enter');
   if(await page.locator('#detail-advice:not([open])').count())await page.locator('#detail-advice summary').click();assert.match(await page.locator('#advice').innerText(),/26時間30分/);if(await page.locator('#detail-schedule:not([open])').count())await page.locator('#detail-schedule summary').click();assert.match(await page.locator('#schedule-list').innerText(),/延納手続|2\/9/);
   await fit();await shot('ichikawa-denenchofu');
   if(evidence&&!process.env.PLANNER_WEBKIT){await page.emulateMedia({media:'print'});await page.pdf({path:path.join(evidence,'conditional-deadlines.pdf'),preferCSSPageSize:true,printBackground:true});await page.emulateMedia({media:'screen'});}
   await page.locator('#edit-plan').click();await page.locator('#reset-plan').click();await page.locator('#reset-confirm').click();
   await choose('2027-02-02','法政大学第二','hosei2-1');await choose('2027-02-01','雙葉','futaba-1');
   await page.locator('#choose-next').click();await page.locator('#rank-next').click();
   if(await page.locator('#detail-advice:not([open])').count())await page.locator('#detail-advice summary').click();assert.match(await page.locator('#advice').innerText(),/入学書類受取/);await fit();await shot('documents-before-result');
   await page.locator('#edit-plan').click();await page.locator('#gender').selectOption('boys');await page.locator('#gender-cancel').click();
   assert.match(await page.locator('#selected-list').innerText(),/雙葉/);
   await page.locator('#reset-plan').click();await page.locator('#reset-confirm').click();await choose('2027-02-05','法政大学中','hosei-3');
   await page.locator('#choose-next').click();await page.locator('#rank-next').click();
   if(await page.locator('#detail-schedule:not([open])').count())await page.locator('#detail-schedule summary').click();assert.match(await page.locator('#schedule-list').innerText(),/金額未確認/);if(await page.locator('#detail-unknown:not([open])').count())await page.locator('#detail-unknown summary').click();assert.match(await page.locator('#unknowns').innerText(),/発表時刻/);
   await shot('unknown-time');
   await page.evaluate(()=>document.documentElement.style.zoom='2');
   await fit();await shot('zoom200');await page.evaluate(()=>document.documentElement.style.zoom='');
  }
  await ctx.close();count++;console.log('PASS '+width);
 }
 console.log('PASS widths '+count);
}finally{await browser.close();server.close()}
