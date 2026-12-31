import { chromium } from 'playwright';

const baseUrl = process.env.STAY_ATLAS_BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const browserErrors = [];

// Keep browser smoke deterministic and independent of the production Supabase project.
// stay/supabase-config.js preserves an existing global, so this init script forces the
// public page and Live Admin into the bundled/offline path before page scripts execute.
await context.addInitScript(() => {
  window.STAY_ATLAS_SUPABASE_CONFIG = {
    enabled: false,
    url: '',
    publishableKey: ''
  };
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function openPage(path, check) {
  const page = await context.newPage();
  page.on('pageerror', error => browserErrors.push(`${path}: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push(`${path}: console error: ${message.text()}`);
  });
  const response = await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' });
  assert(response && response.ok(), `${path} returned HTTP ${response?.status() ?? 'unknown'}`);
  await check(page);
  await page.close();
}

try {
  await openPage('/stay/tests.html', async page => {
    await page.click('#runTests');
    await page.waitForFunction(() => {
      const text = document.querySelector('#testOutput')?.textContent || '';
      return text.includes('All smoke tests passed.') || text.includes('FAIL  ');
    }, { timeout: 30000 });
    const output = await page.locator('#testOutput').innerText();
    console.log(output);
    assert(output.includes('All smoke tests passed.'), `Browser smoke tests did not pass:\n${output}`);
    assert(!output.includes('FAIL  '), `Browser smoke tests reported a failure:\n${output}`);
  });

  await openPage('/stay/', async page => {
    const count = async () => Number(await page.locator('#resultCount').innerText());
    await page.waitForFunction(() => Number(document.querySelector('#resultCount')?.textContent || 0) > 100);
    const initialResults = await count();
    const expectedActive = await page.evaluate(async () => {
      const data = await (await fetch('./data/hotels.json')).json();
      return data.hotels.filter(h => ['open', 'planned'].includes(h.status || 'open')).length;
    });
    assert(initialResults === expectedActive, `Active inventory mismatch: ${initialResults} vs ${expectedActive}`);

    // Verification state is internal: it must never reach visitors.
    const publicText = await page.locator('body').innerText();
    assert(!/未検証|未確認|要確認|競合/.test(publicText), 'Public page exposes internal verification wording');
    assert(await page.locator('.stay-official').count() >= initialResults, 'Every listed hotel needs an official or search link');

    await page.click('[data-amenity="pool"]');
    const poolResults = await count();
    assert(poolResults > 0 && poolResults < initialResults, `Pool filter did not narrow the list: ${poolResults}`);
    await page.waitForFunction(() => location.search === '?pool=1');
    await page.click('#clear');
    assert(await count() === initialResults, 'Clearing the conditions did not restore the list');

    await page.fill('#q', '京都');
    const kyoto = await page.locator('.pref:visible .pref-name').allInnerTexts();
    assert(kyoto.includes('京都府') && !kyoto.includes('東京都'), `Place search is wrong: ${kyoto}`);
    await page.fill('#q', '');

    await page.locator('.stay-name').first().click();
    await page.waitForSelector('#room[open]');
    assert((await page.locator('#roomName').innerText()).length > 0, 'Hotel panel has no name');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#room').open && !location.hash);

    // Pictures of the public page for review (uploaded by the workflow).
    for (const [width, height, name] of [[390, 844, 'phone'], [1440, 900, 'wide']]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(2200);
      await page.screenshot({ path: `stay-shots/${name}-top.png` });
      await page.locator('#results').scrollIntoViewIfNeeded();
      await page.evaluate(() => document.querySelector('#finder').scrollIntoView());
      await page.screenshot({ path: `stay-shots/${name}-list.png` });
      await page.locator('.stay-name').first().click();
      await page.waitForSelector('#room[open]');
      await page.waitForTimeout(500);
      await page.screenshot({ path: `stay-shots/${name}-detail.png` });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#room').open);
    }

    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 0, `Public page scrolls sideways by ${overflow}px at ${width}px`);
    }
  });

  await openPage('/stay/guide/', async page => {
    const data = await page.evaluate(async () => (await (await fetch('/stay/data/hotels.json')).json()).hotels);
    const active = data.filter(h => ['open', 'planned'].includes(h.status || 'open'));
    const inactive = data.filter(h => !['open', 'planned'].includes(h.status || 'open'));
    const rows = page.locator('tbody tr');
    assert(await rows.count() === active.length, 'Static guide inventory differs from active Atlas inventory');
    for (const h of inactive) {
      assert(await rows.filter({ hasText: h.name_ja }).count() === 0, `Inactive record appears in guide: ${h.name_ja}`);
      if (h.status === 'closed' && h.brand_exit) {
        assert(await page.getByText(h.opening_note, {exact: false}).count() === 1, 'Brand-exit notice missing');
      }
    }
  });

  await openPage('/stay/admin.html', async page => {
    await page.waitForFunction(() => Number((document.querySelector('#adminCount')?.textContent || '').replace(/\D/g, '')) > 100);
    const adminCount = Number((await page.locator('#adminCount').innerText()).replace(/\D/g, ''));
    const officialCount = Number(await page.locator('#auditOfficial').innerText());
    assert(adminCount > 100, `Expected >100 admin records, got ${adminCount}`);
    assert(officialCount >= 21, `Expected at least 21 officially curated admin records, got ${officialCount}`);
  });

  await openPage('/stay/live-admin.html', async page => {
    await page.waitForFunction(() => (document.querySelector('#liveStatus')?.textContent || '') !== 'checking');
    const status = await page.locator('#liveStatus').innerText();
    const note = await page.locator('#connectionNote').innerText();
    assert(status === 'NOT CONFIGURED', `Expected CI Supabase override to keep Live Admin unconfigured, got ${status}`);
    assert(note.includes('Publishable Key'), 'Live Admin must explain publishable-key configuration');
    assert(await page.locator('#liveWorkspace').isHidden(), 'Live workspace must stay hidden with the CI Supabase override');
    const mapping = await page.evaluate(() => {
      const record = StayAtlasSupabase.hotelToRecord({
        name_ja:'CI Hotel',name_en:'CI Hotel EN',chain:'Hilton Honors',brand:'Hilton',status:'open',
        region:'関東',prefecture:'東京都',city:'新宿区',child:{raw:'5歳まで'},award:{raw:''},capacity:{raw:'4人まで',value:4},
        facilities:{pool:{raw:'〇',available:true}},quality:'verified',source:{label:'CI',url:'https://example.com',last_checked:'2026-08-07'}
      });
      const hotel = StayAtlasSupabase.rowToHotel({
        id:'00000000-0000-0000-0000-000000000001',slug:'ci-hotel',...record,
        created_at:'2026-08-07T00:00:00Z',updated_at:'2026-08-07T00:00:00Z'
      },{});
      return {record,hotel};
    });
    assert(mapping.record.capacity_json.value === 4, 'Supabase adapter must preserve structured capacity JSON');
    assert(mapping.hotel.source.last_checked === '2026-08-07', 'Supabase adapter must preserve source verification date');
  });

  // The standalone invite callback is already published from main and has its own
  // Stay Atlas Auth Smoke workflow. Do not make the v1 browser suite depend on the
  // production Auth callback or external Supabase/CDN availability.

  assert(browserErrors.length === 0, `Browser errors detected:\n${browserErrors.join('\n')}`);
  console.log('Stay Atlas headless browser validation passed.');
} finally {
  await browser.close();
}
