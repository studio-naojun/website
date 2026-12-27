import { chromium } from 'playwright';
import { verifyScannerLifecycle } from './scanner-lifecycle-smoke.mjs';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });

try {
  // QA must neither add production visits nor open real retailer/camera requests.
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4173' && route.request().method() === 'GET') return route.continue();
    return route.abort();
  });
  await page.goto('http://127.0.0.1:4173/tools/jan/', { waitUntil: 'domcontentloaded' });

  // Real browser click on the new first-visit path, without contacting retailers.
  const example = page.locator('[data-jan-example="1"]');
  await example.click();
  await page.waitForFunction(() => !document.querySelector('#store-search')?.hidden);
  const prefilled = await page.locator('#jan-code').inputValue();
  if (prefilled !== 'USB-C 充電器 65W') {
    throw new Error(`JAN quick-start example did not prefill search: ${prefilled}`);
  }
  if (new URL(page.url()).searchParams.get('q') !== prefilled) {
    throw new Error('JAN example URL did not retain the selected query');
  }
  await page.goto('http://127.0.0.1:4173/tools/jan/', { waitUntil: 'domcontentloaded' });

  await page.locator('#jan-code').fill('   ');
  await page.locator('#jan-search-form').evaluate((form) => form.requestSubmit());
  await page.waitForFunction(() => !document.querySelector('#jan-error')?.hidden);
  const emptyError = await page.locator('#jan-error').textContent();
  if (!emptyError?.includes('検索キーワード')) throw new Error('Empty keyword validation did not run');
  if ((await page.locator('#jan-code').getAttribute('aria-invalid')) !== 'true'
      || (await page.locator('#jan-code').evaluate((el) => el === document.activeElement)) !== true) {
    throw new Error('An empty search must identify and focus the input');
  }

  const query = 'ポケモンカード 151';
  const encodedQuery = encodeURIComponent(query);
  await page.locator('#jan-code').fill(query);
  await page.locator('#jan-search-form').evaluate((form) => form.requestSubmit());
  await page.waitForFunction(() => !document.querySelector('#store-search')?.hidden);

  if ((await page.locator('#jan-code').getAttribute('aria-invalid')) !== 'false'
      || (await page.locator('#jan-results-title').evaluate((el) => el === document.activeElement)) !== true) {
    throw new Error('A valid search must clear the error and focus the result heading');
  }
  const currentQuery = await page.locator('#current-jan').textContent();
  if (currentQuery !== query) throw new Error(`Keyword was not preserved: ${currentQuery}`);

  const queryUrl = new URL(page.url());
  if (queryUrl.searchParams.get('q') !== query) throw new Error(`Keyword query parameter missing: ${page.url()}`);
  if (queryUrl.searchParams.has('jan')) throw new Error(`Legacy JAN parameter should be removed: ${page.url()}`);

  const copyText = await page.locator('#copy-jan').textContent();
  if (!copyText?.includes('検索語')) throw new Error(`Copy action was not updated for keywords: ${copyText}`);

  const tabs = page.locator('.jan-store-tab');
  const tabCount = await tabs.count();
  if (tabCount !== 14) throw new Error(`Expected 14 retailer tabs, got ${tabCount}`);

  const expectedTabs = [
    ['ヨドバシ', `yodobashi.com/?word=${encodedQuery}`],
    ['ビックカメラ', `biccamera.com/bc/category/?q=${encodedQuery}`],
    ['ヤマダ', `yamada-denkiweb.com/search/${encodedQuery}/`],
    ['エディオン', `edion.com/item_list.html?keyword=${encodedQuery}`],
    ['Joshin', `joshinweb.jp/srhzs.html?KEY=ZS_ALL&KEY_M=ALL&QK=${encodedQuery}&REQUEST_CODE=1`],
    ['ソフマップ', `sofmap.com/search_result.aspx?keyword=${encodedQuery}`],
    ['駿河屋', `suruga-ya.jp/search?category=&search_word=${encodedQuery}`],
    ['ゲオ', `geo-online.co.jp/shop/goods/search.aspx?keyword=${encodedQuery}`],
    ['トイザらス', `toysrus.co.jp/search/?q=${encodedQuery}`],
    ['ポケモンセンター', `pokemoncenter-online.com/search/?q=${encodedQuery}`],
    ['あみあみ', `slist.amiami.jp/top/search/list?s_keywords=${encodedQuery}&pagemax=60`],
    ['Amazon', `amazon.co.jp/s?k=${encodedQuery}`],
    ['楽天市場', `search.rakuten.co.jp/search/mall/${encodedQuery}/`],
    ['Yahoo!', `shopping.yahoo.co.jp/search/${encodedQuery}/0/`],
  ];

  for (const [name, expectedUrl] of expectedTabs) {
    const tab = page.getByRole('tab', { name, exact: true });
    const tagName = await tab.evaluate((element) => element.tagName);
    const href = await tab.getAttribute('href');
    const target = await tab.getAttribute('target');
    const rel = await tab.getAttribute('rel');

    if (tagName !== 'A') throw new Error(`${name} tab must be a direct link, got ${tagName}`);
    if (!href?.includes(expectedUrl)) throw new Error(`Unexpected ${name} keyword URL: ${href}`);
    if (target !== '_blank') throw new Error(`${name} tab must open in a new window: ${target}`);
    if (!rel?.includes('noopener')) throw new Error(`${name} tab must use noopener: ${rel}`);
  }

  const tabLayout = await page.locator('#store-tabs').evaluate((element) => {
    const positions = [...element.querySelectorAll('.jan-store-tab')].map((tab) => tab.offsetTop);
    return {
      display: getComputedStyle(element).display,
      rowCount: new Set(positions).size,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    };
  });
  if (tabLayout.display !== 'grid') throw new Error(`Retailer tabs must use grid layout: ${tabLayout.display}`);
  if (tabLayout.rowCount < 2) throw new Error(`Retailer tabs did not wrap to multiple rows: ${tabLayout.rowCount}`);
  if (tabLayout.scrollWidth > tabLayout.clientWidth + 1) {
    throw new Error(`Retailer tabs still require horizontal scrolling: ${tabLayout.scrollWidth}/${tabLayout.clientWidth}`);
  }

  const firstTab = page.getByRole('tab', { name: 'ヨドバシ', exact: true });
  await firstTab.focus();
  await page.keyboard.press('ArrowRight');
  const selectedTab = page.getByRole('tab', { name: 'ビックカメラ', exact: true });
  if (!(await selectedTab.evaluate((el) => el === document.activeElement))
      || (await selectedTab.getAttribute('aria-selected')) !== 'true'
      || (await page.locator('#store-panel').getAttribute('aria-labelledby')) !== 'store-tab-biccamera') {
    throw new Error('Keyboard navigation must change focus, selection and panel label together');
  }
  await page.keyboard.press('End');
  if ((await page.locator('.jan-store-tab[aria-selected="true"]').textContent()) !== 'Yahoo!') {
    throw new Error('End key must select the final retailer');
  }
  await page.keyboard.press('Home');
  if (!(await firstTab.evaluate((el) => el === document.activeElement))) {
    throw new Error('Home key must return focus to first retailer');
  }
  await firstTab.evaluate((element) => {
    element.addEventListener('click', (event) => {
      event.preventDefault();
      element.dataset.keyboardActivated = 'true';
    }, { once: true });
  });
  await page.keyboard.press('Space');
  if ((await firstTab.getAttribute('data-keyboard-activated')) !== 'true') {
    throw new Error('Space key must activate the direct retailer link');
  }

  const joshinTab = page.getByRole('tab', { name: 'Joshin', exact: true });
  const joshinHref = await joshinTab.getAttribute('href');
  if (joshinHref?.includes('/dps/')) throw new Error(`Joshin URL still points to Disc Pier: ${joshinHref}`);

  const yodobashiHref = await page.locator('#store-link').getAttribute('href');
  if (!yodobashiHref?.includes(`yodobashi.com/?word=${encodedQuery}`)) {
    throw new Error(`Unexpected Yodobashi keyword URL: ${yodobashiHref}`);
  }

  const pokemonTab = page.getByRole('tab', { name: 'ポケモンセンター', exact: true });
  await pokemonTab.evaluate((element) => {
    element.addEventListener('click', (event) => event.preventDefault(), { once: true });
  });
  await pokemonTab.click();
  const pokemonHref = await page.locator('#store-link').getAttribute('href');
  if (!pokemonHref?.includes(`pokemoncenter-online.com/search/?q=${encodedQuery}`)) {
    throw new Error(`Unexpected Pokemon Center keyword URL: ${pokemonHref}`);
  }
  if ((await pokemonTab.getAttribute('aria-selected')) !== 'true') {
    throw new Error('Pokemon Center tab did not become selected after click');
  }

  const amiamiTab = page.getByRole('tab', { name: 'あみあみ', exact: true });
  await amiamiTab.evaluate((element) => {
    element.addEventListener('click', (event) => event.preventDefault(), { once: true });
  });
  await amiamiTab.click();
  const amiamiHref = await page.locator('#store-link').getAttribute('href');
  if (!amiamiHref?.includes(`slist.amiami.jp/top/search/list?s_keywords=${encodedQuery}&pagemax=60`)) {
    throw new Error(`Unexpected AmiAmi keyword URL: ${amiamiHref}`);
  }

  await page.locator('#next-store').click();
  const selectedAfterNext = await page.locator('.jan-store-tab[aria-selected="true"]').textContent();
  if (selectedAfterNext !== 'Amazon') throw new Error(`Next-store rotation failed: ${selectedAfterNext}`);

  await page.locator('#scan-button').click();
  const dialogHidden = await page.locator('#scanner-dialog').getAttribute('hidden');
  if (dialogHidden !== null) throw new Error('Scanner dialog did not open');
  const close = page.locator('#scanner-close');
  if (!(await close.evaluate((el) => el === document.activeElement))) throw new Error('Scanner must focus its close button');
  await page.keyboard.press('Tab');
  if (!(await close.evaluate((el) => el === document.activeElement))) throw new Error('Scanner must contain keyboard focus');
  await page.keyboard.press('Shift+Tab');
  if (!(await close.evaluate((el) => el === document.activeElement))) throw new Error('Scanner must contain reverse keyboard focus');
  await page.keyboard.press('Escape');
  const hiddenAfterClose = await page.locator('#scanner-dialog').getAttribute('hidden');
  if (hiddenAfterClose === null) throw new Error('Scanner dialog did not close');
  if (!(await page.locator('#scan-button').evaluate((el) => el === document.activeElement))) throw new Error('Scanner close must return focus');
  if (!(await page.locator('#scanner-status').textContent())?.includes('検索キーワード')) {
    throw new Error('Unavailable scanner must explain the manual search fallback');
  }

  const legacyJan = '4902370550733';
  await page.goto(`http://127.0.0.1:4173/tools/jan/?jan=${legacyJan}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('#store-search')?.hidden);
  const migratedValue = await page.locator('#current-jan').textContent();
  if (migratedValue !== legacyJan) throw new Error(`Legacy JAN URL was not preserved: ${migratedValue}`);
  const migratedUrl = new URL(page.url());
  if (migratedUrl.searchParams.get('q') !== legacyJan || migratedUrl.searchParams.has('jan')) {
    throw new Error(`Legacy JAN URL was not migrated to q: ${page.url()}`);
  }

  await verifyScannerLifecycle(page, 'http://127.0.0.1:4173');
  console.log('Free keyword retailer search with JAN scanner compatibility smoke passed');
} finally {
  await browser.close();
}
