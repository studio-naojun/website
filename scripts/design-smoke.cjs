/* Browser regression checks. Set PLAYWRIGHT_MODULE to an installed Playwright module.
 * Optional AXE_MODULE enables WCAG checks; DESIGN_ARTIFACTS selects screenshot output.
 * DESIGN_BROWSER selects chromium/webkit. Use DESIGN_TLS_CERT and DESIGN_TLS_KEY
 * for local HTTPS when checking pages with upgrade-insecure-requests CSP. */
const browserType = require(process.env.PLAYWRIGHT_MODULE || 'playwright')[process.env.DESIGN_BROWSER || 'chromium'];
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const works = JSON.parse(fs.readFileSync(path.join(root,'content/works.json'),'utf8'));
const site = JSON.parse(fs.readFileSync(path.join(root,'content/site.json'),'utf8'));
const output = process.env.DESIGN_ARTIFACTS;
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png' };
const tls = process.env.DESIGN_TLS_CERT && process.env.DESIGN_TLS_KEY;
const serve = (req,res) => {
  if (req.url === '/__design-audit/axe.js' && process.env.AXE_MODULE) {
    res.setHeader('Content-Type','text/javascript');fs.createReadStream(process.env.AXE_MODULE).pipe(res);return;
  }
  let file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url,'http://local').pathname));
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file,'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
};
const server = tls ? https.createServer({cert:fs.readFileSync(process.env.DESIGN_TLS_CERT),key:fs.readFileSync(process.env.DESIGN_TLS_KEY)},serve) : http.createServer(serve);

const latest = section => JSON.parse(fs.readFileSync(path.join(root,section,'feed.json'),'utf8')).entries
  .slice().sort((a,b)=>(b.published_at+b.path).localeCompare(a.published_at+a.path))[0];
const article = `investment/${latest('investment').path.replace(/^\/|\/$/g,'')}/`;
const routes = ['','works/','reports/','about/','contact/','privacy/','koechara/','works/ametsuta/','investment/','admissions/','ai-dev/','futurecast/','kanade/','tools/jan/','stay/',article,'admissions/special/r4-2009-2026/'];
const shots = {'':'home','works/':'works','reports/':'reports','about/':'about','contact/':'contact','koechara/':'koechara','investment/':'investment',[article]:'article'};

(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const base = (tls?'https':'http')+'://127.0.0.1:' + server.address().port;
  const browser = await browserType.launch({headless:true});
  const failures = [];
  const check = async (name, fn) => { try { await fn(); console.log('PASS '+name); } catch (error) { failures.push(name+': '+error.message.split('\n')[0]); console.log('FAIL '+name+': '+error.message.split('\n')[0]); } };
  const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',ignoreHTTPSErrors:!!tls});
  page.on('pageerror',error => failures.push('page error '+page.url()+': '+error.message));
  page.on('response',response=>{const u=new URL(response.url());if(u.hostname==='127.0.0.1'&&response.status()>=400&&!u.pathname.startsWith('/favicon'))failures.push('HTTP '+response.status()+' '+u.pathname+' from '+page.url());});
  const shot = async (name, fullPage) => { if(output) await page.screenshot({path:path.join(output,name+'.jpg'),type:'jpeg',quality:78,fullPage}); };
  if(output) fs.mkdirSync(output,{recursive:true});
  try {
    for (const width of [390,768,1440]) {
      await page.setViewportSize({width,height:width<600?844:900});
      for (const route of routes) {
        await page.goto(base+'/'+route,{waitUntil:'load'});
        await page.evaluate(async()=>{await document.fonts.ready;document.querySelectorAll('img[loading="lazy"]').forEach(i=>i.loading='eager');await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));});
        await check(`${route||'/'} @${width}: shared chrome, one h1, no overflow`, async () => {
          const state = await page.evaluate(()=>({
            h1: document.querySelectorAll('h1').length,
            nav: document.querySelectorAll('.site-header #studio-nav a').length,
            youtube: [...document.querySelectorAll('.footer-links a')].find(a=>a.textContent.includes('YouTube'))?.getAttribute('href'),
            overflow: document.documentElement.scrollWidth - innerWidth,
          }));
          assert.equal(state.h1,1,'h1 count');
          assert.equal(state.nav,5,'header links');
          assert.equal(state.youtube,site.youtube_url,'footer YouTube link');
          assert.ok(state.overflow<=1,'horizontal overflow '+state.overflow+'px');
        });
        if (shots[route] && width!==768) {
          await shot(`${shots[route]}-${width}`, true);
          if (route==='') await shot(`home-first-${width}`, false);
        }
        if (process.env.AXE_MODULE && width===390) {
          await page.addScriptTag({url:base+'/__design-audit/axe.js'});
          await check(`${route||'/'}: WCAG 2.1 AA`, async () => {
            const violations = await page.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(', ')));
            assert.deepEqual(violations,[],violations.join(' | '));
          });
        }
      }
    }

    await page.setViewportSize({width:1440,height:900});
    await page.goto(base+'/',{waitUntil:'load'});
    await check('home keeps Koechara, the official channel and the finished hero line', async () => {
      assert.ok(await page.locator('main a[href="/koechara/"]').count()>0,'Koechara link');
      if (works.some(w => w.category === 'film')) {
        assert.ok(await page.locator('main [data-work][data-category="film"]').count() > 0, 'film shelf');
        assert.equal(await page.locator('.footer-links a').filter({hasText:'YouTube'}).getAttribute('href'), site.youtube_url);
      } else {
        assert.equal(await page.locator('main a').filter({hasText:'YouTubeチャンネルへ'}).getAttribute('href'),site.youtube_url);
      }
      assert.equal(await page.locator('.ns-hero__line path').evaluate(el=>getComputedStyle(el).strokeDashoffset),'0px','reduced motion shows the drawn line');
      assert.ok(!/ふたり|夫婦|Two minds/.test(await page.locator('body').innerText()),'retired wording');
    });
    await check('keyboard focus is visible on the dark footer', async () => {
      await page.keyboard.press('Tab');
      const link = page.locator('.footer-links a').first();
      await link.focus();
      const contrast = await link.evaluate(el=>{const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);const lum=s=>rgb(s).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);const fg=lum(getComputedStyle(el).outlineColor),bg=lum(getComputedStyle(el.closest('.site-footer')).backgroundColor);return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);});
      assert.ok(contrast>=3,'focus contrast '+contrast.toFixed(2));
    });

    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/',{waitUntil:'load'});
    await check('mobile menu opens, closes on Escape and returns focus', async () => {
      const button = page.getByRole('button',{name:'メニューを開く',exact:true});
      await button.click();
      assert.equal(await page.locator('#studio-nav').isVisible(),true,'menu open');
      await shot('menu-390', false);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#studio-nav').isVisible(),false,'menu closed');
      assert.equal(await button.evaluate(el=>el===document.activeElement),true,'focus returned');
    });

    await page.goto(base+'/works/',{waitUntil:'load'});
    await check('catalogue filter shows one shelf and restores all works', async () => {
      await page.getByRole('button',{name:'ツール',exact:true}).click();
      assert.equal(await page.locator('[data-work]:visible').count(),works.filter(w=>w.category==='tool').length,'tools');
      assert.equal(await page.locator('[data-work][data-category="companion"]').first().isVisible(),false,'others hidden');
      await page.getByRole('button',{name:'すべて',exact:true}).click();
      assert.equal(await page.locator('[data-work]:visible').count(),works.length,'all restored');
    });

    const nojs = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844},ignoreHTTPSErrors:!!tls});
    await check('catalogue and navigation work without JavaScript', async () => {
      await nojs.goto(base+'/works/');
      assert.equal(await nojs.locator('[data-work]:visible').count(),works.length,'works');
      assert.equal(await nojs.locator('#studio-nav').isVisible(),true,'navigation');
    });
    await nojs.close();
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
  if(output) fs.writeFileSync(path.join(output,'report.txt'),failures.length?failures.join('\n')+'\n':'all checks passed\n');
  console.log(failures.length?`${failures.length} failure(s)`:'All browser checks passed');
  if(failures.length) process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
