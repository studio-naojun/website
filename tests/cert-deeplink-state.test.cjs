// Real-browser storage regression. Run with Playwright installed:
// node --test tests/cert-deeplink-state.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..');
test('a question link previews without consuming saved exam time or changing saved progress',async t=>{
  const server=http.createServer((req,res)=>{
    try{
      const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
      if(!file.startsWith(root+path.sep)||req.method!=='GET')return res.writeHead(403).end();
      const f=fs.statSync(file).isDirectory()?path.join(file,'index.html'):file;
      const ct={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'}[path.extname(f)]||'application/octet-stream';
      res.writeHead(200,{'Content-Type':ct});fs.createReadStream(f).pipe(res);
    }catch(e){res.writeHead(404).end()}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const br=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
  t.after(()=>br.close());
  const fixture={mode:'exam',examSubmitted:false,currentIndex:8,selections:{1:[0],4:[1],8:[2]},committed:{},flags:{8:true},strikes:{},remainingSec:6000};
  const last='naojun_ccao_f_v1_1_set',key=last+'1_v3',url=origin+'/claude-cert/ccao-f/';
  async function newPage(seed,width=390,intercept=null){
    const ctx=await br.newContext({viewport:{width,height:900},locale:'ja-JP',reducedMotion:'reduce'});
    await ctx.route('**/*',async r=>{
      if(new URL(r.request().url()).origin!==origin||r.request().method()!=='GET')return r.abort();
      if(intercept&&await intercept(r))return;
      return r.continue();
    });
    await ctx.addInitScript(v=>{if(!sessionStorage.getItem('seeded')){Object.entries(v).forEach(([k,data])=>localStorage.setItem(k,data));sessionStorage.setItem('seeded','1');}},seed);
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));return {p,ctx,errors};
  }
  const read=async(p,k=key)=>p.evaluate(k=>localStorage.getItem(k),k);
  await t.test('existing exam: deep link, timer tick and practice answers must not write exam',async()=>{
    const {p,ctx,errors}=await newPage({[last]:'2',[key]:JSON.stringify(fixture)});
    try{
      await p.goto(url+'?set=1&q=1&utm_source=x&utm_medium=organic_social&utm_campaign=claude_quiz_20261230');
      await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問1 \/ 70/);
      await p.waitForTimeout(1300);
      assert.deepEqual(JSON.parse(await read(p)),fixture,'clicking promotion link overwrote saved exam');
      assert.equal(await p.locator('#timerPill').isVisible(),false);
      // Re-clicking the currently displayed round is not an explicit exam resume.
      await p.locator('#setTabs button[data-set="1"]').click();
      await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問1 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),false);
      await p.locator('#optionsContainer .opt').first().click();
      await p.locator('#explanationBox').waitFor({state:'visible'});
      await p.locator('#btnNext').click();
      assert.deepEqual(JSON.parse(await read(p)),fixture,'temporary exercise overwrote exam answers or progress');
      assert.equal(await read(p,last),'2');
      await p.getByRole('button',{name:'模試を再開',exact:true}).click();
      await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問9 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),true);
      assert.deepEqual(JSON.parse(await read(p)),fixture);
      assert.equal(await read(p,last),'1');
      assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  });
  function delayFirstSet1(fail=false){
    let release,begin,held=false;
    const gate=new Promise(r=>release=r),started=new Promise(r=>begin=r);
    const intercept=async r=>{
      if(held||!new URL(r.request().url()).pathname.endsWith('/set1.json'))return false;
      held=true;begin();await gate;
      if(fail){await r.fulfill({status:500,body:''});return true;}
      return false;
    };
    return {intercept,started,release};
  }
  await t.test('a same-round click during deep-link loading does not resume the exam or consume time',async()=>{
    const hold=delayFirstSet1();
    const {p,ctx,errors}=await newPage({[last]:'2',[key]:JSON.stringify(fixture)},390,hold.intercept);
    try{
      await p.goto(url+'?set=1&q=1',{waitUntil:'domcontentloaded'});await hold.started;
      await p.locator('#setTabs button[data-set="1"]').waitFor({state:'visible'});
      await p.locator('#setTabs button[data-set="1"]').click();
      assert.equal(await read(p,last),'2','same-round click during load overwrote last set');
      hold.release();await p.locator('#qNumTag').waitFor({state:'visible'});
      await p.waitForTimeout(1300);
      assert.match(await p.locator('#qNumTag').innerText(),/問1 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),false);
      assert.deepEqual(JSON.parse(await read(p)),fixture);
      assert.equal(await read(p,last),'2');
      await p.getByRole('button',{name:'模試を再開',exact:true}).click();
      await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問9 \/ 70/);assert.deepEqual(errors,[]);
    }finally{hold.release();await ctx.close()}
  });
  await t.test('after a failed question load, clicking its round retries the preview rather than the exam',async()=>{
    const hold=delayFirstSet1(true);
    const {p,ctx,errors}=await newPage({[last]:'2',[key]:JSON.stringify(fixture)},390,hold.intercept);
    try{
      await p.goto(url+'?set=1&q=1',{waitUntil:'domcontentloaded'});await hold.started;hold.release();
      await p.getByText('問題を読み込めませんでした。通信を確認して、ページを再読み込みしてください。',{exact:true}).waitFor({state:'visible'});
      assert.equal(await read(p,last),'2');assert.deepEqual(JSON.parse(await read(p)),fixture);
      await p.locator('#setTabs button[data-set="1"]').click();
      await p.locator('#qNumTag').waitFor({state:'visible'});assert.match(await p.locator('#qNumTag').innerText(),/問1 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),false);assert.equal(await read(p,last),'2');assert.deepEqual(JSON.parse(await read(p)),fixture);assert.deepEqual(errors,[]);
    }finally{hold.release();await ctx.close()}
  });
  for(const fail of [false,true])await t.test('superseded '+(fail?'failed':'successful')+' load cannot change a new same-round selection',async()=>{
    const hold=delayFirstSet1(fail);
    const {p,ctx,errors}=await newPage({[last]:'2',[key]:JSON.stringify(fixture)},390,hold.intercept);
    try{
      await p.goto(url+'?set=1&q=1',{waitUntil:'domcontentloaded'});await hold.started;
      await p.locator('#setTabs button[data-set="2"]').click();await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/第2回/);
      await p.locator('#setTabs button[data-set="1"]').click();await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問9 \/ 70/);assert.equal(await p.locator('#timerPill').isVisible(),true);
      const response=p.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/set1.json'));hold.release();await response;
      await p.waitForTimeout(100);
      assert.match(await p.locator('#qNumTag').innerText(),/問9 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),true);
      assert.equal(await p.locator('#loadMsg').isVisible(),false);
      assert.equal(await read(p,last),'1');assert.deepEqual(JSON.parse(await read(p)).selections,fixture.selections);assert.deepEqual(errors,[]);
    }finally{hold.release();await ctx.close()}
  });
  await t.test('fresh link: answer and navigate still persist the normal practice record',async()=>{
    const {p,ctx,errors}=await newPage({});
    try{
      await p.goto(url+'?set=1&q=1');await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問1 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),false);assert.equal(await read(p),null);
      await p.locator('#optionsContainer .opt').first().click();
      await p.locator('#explanationBox').waitFor({state:'visible'});
      const s=JSON.parse(await read(p));assert.equal(s.mode,'practice');assert.deepEqual(s.selections['1'],[0]);
      await p.locator('#btnNext').click();assert.equal(JSON.parse(await read(p)).currentIndex,1);assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  });
  await t.test('shared AI-901 engine also preserves an unfinished exam',async()=>{
    const k='naojun_ai_901_v1_set1_v1',f={...fixture,remainingSec:1800};
    const {p,ctx,errors}=await newPage({[k]:JSON.stringify(f)});
    try{
      await p.goto(origin+'/cert/ai-901/?set=1&q=1');await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問1 \/ 50/);
      await p.waitForTimeout(1300);assert.deepEqual(JSON.parse(await read(p,k)),f);
      await p.getByRole('button',{name:'模試を再開',exact:true}).click();await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問9 \/ 50/);assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  });
  await t.test('ordinary resume link starts the existing exam at its saved question',async()=>{
    const {p,ctx,errors}=await newPage({[last]:'1',[key]:JSON.stringify(fixture)},1440);
    try{
      await p.goto(url+'?set=1');await p.locator('#qNumTag').waitFor({state:'visible'});
      assert.match(await p.locator('#qNumTag').innerText(),/問9 \/ 70/);
      assert.equal(await p.locator('#timerPill').isVisible(),true);
      await p.waitForTimeout(1300);const s=JSON.parse(await read(p));assert.equal(s.currentIndex,8);assert.ok(s.remainingSec<6000);assert.deepEqual(s.selections,fixture.selections);assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  });
});
