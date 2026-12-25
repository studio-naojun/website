/* NaoJun Stay Atlas — public page.
 * Pure logic comes first and is exported for Node tests; the DOM part runs only in a browser.
 * Data: window.STAY_ATLAS_DATA, otherwise ./data/hotels.json. No other network access. */
(function (root) {
  'use strict';

  /* ---------- Places ----------
   * [name, region, reading, romaji, column, row, width, height] on the tile map. */
  const PREFECTURES = [
    ['北海道', '北海道', 'ほっかいどう', 'hokkaido', 11, 0, 3, 2],
    ['青森県', '東北', 'あおもり', 'aomori', 11, 2, 2, 1],
    ['岩手県', '東北', 'いわて', 'iwate', 12, 3, 1, 1],
    ['宮城県', '東北', 'みやぎ', 'miyagi', 12, 4, 1, 1],
    ['秋田県', '東北', 'あきた', 'akita', 11, 3, 1, 1],
    ['山形県', '東北', 'やまがた', 'yamagata', 11, 4, 1, 1],
    ['福島県', '東北', 'ふくしま', 'fukushima', 11, 5, 2, 1],
    ['茨城県', '関東', 'いばらき', 'ibaraki', 13, 6, 1, 1],
    ['栃木県', '関東', 'とちぎ', 'tochigi', 12, 6, 1, 1],
    ['群馬県', '関東', 'ぐんま', 'gunma', 11, 6, 1, 1],
    ['埼玉県', '関東', 'さいたま', 'saitama', 11, 7, 1, 1],
    ['千葉県', '関東', 'ちば', 'chiba', 13, 7, 1, 2],
    ['東京都', '関東', 'とうきょう', 'tokyo', 12, 7, 1, 1],
    ['神奈川県', '関東', 'かながわ', 'kanagawa', 11, 8, 2, 1],
    ['新潟県', '中部', 'にいがた', 'niigata', 10, 5, 1, 1],
    ['富山県', '中部', 'とやま', 'toyama', 9, 5, 1, 1],
    ['石川県', '中部', 'いしかわ', 'ishikawa', 8, 5, 1, 1],
    ['福井県', '中部', 'ふくい', 'fukui', 8, 6, 1, 1],
    ['山梨県', '中部', 'やまなし', 'yamanashi', 10, 7, 1, 1],
    ['長野県', '中部', 'ながの', 'nagano', 10, 6, 1, 1],
    ['岐阜県', '中部', 'ぎふ', 'gifu', 9, 6, 1, 1],
    ['静岡県', '中部', 'しずおか', 'shizuoka', 9, 8, 2, 1],
    ['愛知県', '中部', 'あいち', 'aichi', 9, 7, 1, 1],
    ['三重県', '近畿', 'みえ', 'mie', 8, 8, 1, 1],
    ['滋賀県', '近畿', 'しが', 'shiga', 8, 7, 1, 1],
    ['京都府', '近畿', 'きょうと', 'kyoto', 7, 6, 1, 1],
    ['大阪府', '近畿', 'おおさか', 'osaka', 7, 7, 1, 1],
    ['兵庫県', '近畿', 'ひょうご', 'hyogo', 6, 6, 1, 2],
    ['奈良県', '近畿', 'なら', 'nara', 7, 8, 1, 1],
    ['和歌山県', '近畿', 'わかやま', 'wakayama', 7, 9, 1, 1],
    ['鳥取県', '中国', 'とっとり', 'tottori', 5, 6, 1, 1],
    ['島根県', '中国', 'しまね', 'shimane', 4, 6, 1, 1],
    ['岡山県', '中国', 'おかやま', 'okayama', 5, 7, 1, 1],
    ['広島県', '中国', 'ひろしま', 'hiroshima', 4, 7, 1, 1],
    ['山口県', '中国', 'やまぐち', 'yamaguchi', 3, 6, 1, 2],
    ['徳島県', '四国', 'とくしま', 'tokushima', 5, 10, 1, 1],
    ['香川県', '四国', 'かがわ', 'kagawa', 5, 9, 1, 1],
    ['愛媛県', '四国', 'えひめ', 'ehime', 4, 9, 1, 1],
    ['高知県', '四国', 'こうち', 'kochi', 4, 10, 1, 1],
    ['福岡県', '九州・沖縄', 'ふくおか', 'fukuoka', 1, 7, 1, 1],
    ['佐賀県', '九州・沖縄', 'さが', 'saga', 0, 7, 1, 1],
    ['長崎県', '九州・沖縄', 'ながさき', 'nagasaki', 0, 8, 1, 1],
    ['熊本県', '九州・沖縄', 'くまもと', 'kumamoto', 1, 8, 1, 1],
    ['大分県', '九州・沖縄', 'おおいた', 'oita', 2, 7, 1, 1],
    ['宮崎県', '九州・沖縄', 'みやざき', 'miyazaki', 2, 8, 1, 1],
    ['鹿児島県', '九州・沖縄', 'かごしま', 'kagoshima', 1, 9, 2, 1],
    ['沖縄県', '九州・沖縄', 'おきなわ', 'okinawa', 0, 10.4, 2, 1]
  ].map(([name, region, kana, romaji, x, y, w, h]) => ({ name, region, kana, romaji, x, y, w, h }));

  /* Straits and borders: how far each region sits from the plain grid, and where its name goes. */
  const REGIONS = [
    { name: '北海道', dx: 32, dy: 0, label: [462, 46, 'end'] },
    { name: '東北', dx: 32, dy: 8, label: [462, 152, 'end'] },
    { name: '関東', dx: 32, dy: 14, label: [472, 392, 'start'] },
    { name: '中部', dx: 26, dy: 14, label: [386, 204, 'middle'] },
    { name: '近畿', dx: 20, dy: 14, label: [348, 396, 'start'] },
    { name: '中国', dx: 14, dy: 14, label: [214, 244, 'middle'] },
    { name: '四国', dx: 14, dy: -4, label: [262, 422, 'start'] },
    { name: '九州・沖縄', dx: 0, dy: 14, label: [92, 460, 'start'] }
  ];
  const PREF = new Map(PREFECTURES.map((p, i) => [p.name, { ...p, order: i }]));
  const REGION_NAMES = new Set(REGIONS.map(r => r.name));
  // Everyday names for areas. Narrower ones belong to prefectures, so 北陸 does not bring up 愛知県.
  const ALIAS = {
    近畿: ['関西', 'かんさい', 'きんき'], 関東: ['首都圏', 'かんとう'], 中部: ['ちゅうぶ'], 東北: ['とうほく'], 中国: ['ちゅうごく'], 四国: ['しこく'], '九州・沖縄': ['きゅうしゅう'],
    富山県: ['北陸'], 石川県: ['北陸'], 福井県: ['北陸'], 愛知県: ['東海'], 岐阜県: ['東海'], 三重県: ['東海'], 静岡県: ['東海'],
    鳥取県: ['山陰'], 島根県: ['山陰'], 岡山県: ['山陽'], 広島県: ['山陽'], 山口県: ['山陽']
  };
  const AMENITIES = [['pool', 'プール'], ['onsen', '温泉'], ['lounge', 'ラウンジ']];

  /* ---------- Text ---------- */
  // Notes meant for editors must never surface, whatever the data file contains.
  const INTERNAL = /未検証|未確認|要確認|再確認|確認中|競合|不明|検索一覧/;
  function clean(value) {
    if (typeof value !== 'string') return '';
    const text = value.trim().replace(/^[〇○◯✕×]\s*/, '').trim();
    if (!text || /^[-—–ー?？]+$/.test(text) || INTERNAL.test(text)) return '';
    return text;
  }
  function httpsUrl(value) {
    try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; }
  }
  // Width, case, kana and punctuation should not matter when someone types a name.
  function normalize(value) {
    return String(value || '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .replace(/[\s・･.,、，。'’\-‐–&/]/g, '');
  }
  const wholeNumber = v => (Number.isFinite(v) && v >= 0 ? v : null);

  /* ---------- Hotels ---------- */
  function prepare(raw) {
    const list = (raw && Array.isArray(raw.hotels) ? raw.hotels : [])
      .filter(h => h && h.id && h.name_ja && ['open', 'planned'].includes(h.status || 'open'));
    const collator = new Intl.Collator('ja');
    return list.map(h => {
      const pref = PREF.get(h.prefecture);
      const region = pref ? pref.region : (REGION_NAMES.has(h.region) ? h.region : '');
      const amenity = key => {
        const f = h[key] || {};
        return { has: f.available === true, text: clean(f.text) || (f.available === true ? 'あり' : f.available === false ? 'なし' : '') };
      };
      const maxAge = wholeNumber(h.child && h.child.max_age);
      const guests = wholeNumber(h.capacity && h.capacity.max_guests);
      const brand = /^(hilton|marriott) portfolio$/i.test(h.brand || '') ? '' : (h.brand || '');
      const official = httpsUrl(h.official_url);
      return {
        id: String(h.id), name: h.name_ja, nameEn: h.name_en || '', chain: h.chain || '', brand,
        planned: h.status === 'planned', note: h.opening_note === '営業中' ? '' : clean(h.opening_note),
        region, prefecture: pref ? h.prefecture : '', city: h.city || '', order: pref ? pref.order : 999,
        official, search: 'https://www.google.com/search?q=' + encodeURIComponent(h.name_ja + ' 公式'),
        checkedOn: /^\d{4}-\d{2}/.test(h.checked_on || '') ? h.checked_on : '',
        maxAge, guests,
        child: clean(h.child && h.child.text) || (maxAge !== null ? `${maxAge}歳まで添い寝できます` : ''),
        capacity: clean(h.capacity && h.capacity.text) || (guests ? `${guests}人まで` : ''),
        breakfast: clean(h.breakfast && h.breakfast.text), parking: clean(h.parking && h.parking.text),
        lounge: amenity('lounge'), onsen: amenity('onsen'), pool: amenity('pool'),
        words: normalize([h.name_ja, h.name_en, h.city, h.chain, brand].join('|')),
        // Places match from their first letter, so 京都 does not find 東京都.
        places: [h.prefecture, region, pref && pref.kana, pref && pref.romaji, ...(ALIAS[region] || []), ...(ALIAS[h.prefecture] || [])].filter(Boolean).map(normalize)
      };
    }).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name));
  }

  /* ---------- Filters ---------- */
  const EMPTY = Object.freeze({ q: '', area: '', chain: '', brand: '', age: 0, guests: 0, pool: false, onsen: false, lounge: false });

  function matches(h, s, ignoreArea) {
    if (!ignoreArea && s.area && h.region !== s.area && h.prefecture !== s.area) return false;
    if (s.chain && h.chain !== s.chain) return false;
    if (s.brand && h.brand !== s.brand) return false;
    if (s.age && (h.maxAge === null || h.maxAge < s.age)) return false;
    if (s.guests && (h.guests === null || h.guests < s.guests)) return false;
    for (const [key] of AMENITIES) if (s[key] && !h[key].has) return false;
    return s.q.normalize('NFKC').split(/\s+/).map(normalize).filter(Boolean)
      .every(t => h.words.includes(t) || h.places.some(p => p.startsWith(t)));
  }
  function readState(search) {
    const p = new URLSearchParams(search);
    const int = (key, lo, hi) => { const n = parseInt(p.get(key), 10); return n >= lo && n <= hi ? n : 0; };
    const area = p.get('area') || '';
    return {
      q: (p.get('q') || '').slice(0, 80), area: PREF.has(area) || REGION_NAMES.has(area) ? area : '',
      chain: p.get('chain') || '', brand: p.get('brand') || '',
      age: int('age', 1, 17), guests: int('guests', 3, 4),
      pool: p.get('pool') === '1', onsen: p.get('onsen') === '1', lounge: p.get('lounge') === '1'
    };
  }
  function writeState(s) {
    const p = new URLSearchParams();
    for (const key of Object.keys(EMPTY)) if (s[key]) p.set(key, s[key] === true ? '1' : String(s[key]).trim());
    const text = p.toString();
    return text ? '?' + text : '';
  }
  function missingLine(h) {
    const gaps = [['添い寝', h.child], ['客室定員', h.capacity], ['朝食', h.breakfast], ['プール', h.pool.text], ['温泉', h.onsen.text], ['ラウンジ', h.lounge.text], ['駐車場', h.parking]]
      .filter(([, v]) => !v).map(([k]) => k);
    if (!gaps.length) return '';
    return gaps.length === 7 ? '添い寝の年齢や客室の定員、設備は公式サイトで確認できます。' : `${gaps.join('・')}は公式サイトで確認できます。`;
  }
  function tileBox(p) {
    const r = REGIONS.find(x => x.name === p.region);
    return { x: p.x * 40 + r.dx + 1.5, y: p.y * 40 + r.dy + 1.5, w: p.w * 40 - 3, h: p.h * 40 - 3 };
  }
  // n equal windows, as large as the tile allows.
  function windowGrid(box, n) {
    if (!n) return [];
    const pad = 5, w = box.w - pad * 2, h = box.h - pad * 2;
    let cell = 0, cols = 1;
    for (let c = 1; c <= n; c++) {
      const size = Math.min(w / c, h / Math.ceil(n / c), 15);
      if (size > cell + 1e-9) { cell = size; cols = c; }
    }
    const rows = Math.ceil(n / cols), side = cell * 0.7, inset = (cell - side) / 2;
    const x0 = box.x + (box.w - cols * cell) / 2, y0 = box.y + (box.h - rows * cell) / 2;
    return Array.from({ length: n }, (_, i) => ({ x: x0 + (i % cols) * cell + inset, y: y0 + Math.floor(i / cols) * cell + inset, side }));
  }

  const logic = { PREFECTURES, REGIONS, EMPTY, clean, normalize, prepare, matches, readState, writeState, missingLine, tileBox, windowGrid, httpsUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
  if (!root.document) return;

  /* ================================================================ Browser */
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = n => Math.round(n * 10) / 10;
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)');
  const NEW_TAB = '<span class="sr-only">（新しいタブで開きます）</span>';

  let hotels = [], byId = new Map(), state = { ...EMPTY }, lamps = new Map(), rows = new Map(), groups = [];
  let openId = '', openedHere = false, urlTimer = 0;

  /* ---------- Map ---------- */
  function drawMap() {
    let svg = '';
    for (const r of REGIONS) {
      svg += `<g class="region" data-region="${r.name}">`;
      for (const p of PREFECTURES.filter(x => x.region === r.name)) {
        const b = tileBox(p), own = hotels.filter(h => h.prefecture === p.name);
        svg += `<g class="tile" data-pref="${p.name}"><title>${p.name}${own.length ? ` ${own.length}軒` : ''}</title><rect class="ground" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`;
        windowGrid(b, own.length).forEach((w, i) => {
          svg += `<rect class="lamp${own[i].planned ? ' is-planned' : ''}" data-lamp="${esc(own[i].id)}" x="${f1(w.x)}" y="${f1(w.y)}" width="${f1(w.side)}" height="${f1(w.side)}"/>`;
        });
        svg += '</g>';
      }
      const [x, y, anchor] = r.label;
      svg += `<text x="${x}" y="${y}" text-anchor="${anchor}">${r.name}</text></g>`;
    }
    $('#map').innerHTML = svg;
    lamps = new Map([...document.querySelectorAll('[data-lamp]')].map(el => [el.dataset.lamp, el]));
  }
  function lightUp() {
    const map = $('#map');
    if (calm.matches) return;
    [...lamps.values()].forEach((el, i) => { el.style.transitionDelay = `${i * 9}ms`; });
    map.classList.add('is-dark');
    map.getBoundingClientRect();
    root.requestAnimationFrame(() => map.classList.remove('is-dark'));
    root.setTimeout(() => lamps.forEach(el => { el.style.transitionDelay = ''; }), 1900);
  }

  /* ---------- List ---------- */
  function placeOf(h) { return [h.prefecture, h.city].filter(Boolean).join(' '); }
  function plannedLabel(h) { return h.note ? (/予定/.test(h.note) ? h.note : `開業予定・${h.note}`) : '開業予定'; }
  function factWords(h) {
    const list = AMENITIES.filter(([k]) => h[k].has).map(([, label]) => label);
    if (h.maxAge !== null) list.unshift(`${h.maxAge}歳まで添い寝`);
    if (h.guests) list.unshift(`${h.guests}人まで`);
    return list;
  }
  function officialLink(h, cls, label) {
    const words = h.official ? label : (cls === 'ns-btn' ? '公式サイトを検索' : '公式を検索');
    return `<a class="${cls}${h.official ? '' : ' is-search'}" href="${esc(h.official || h.search)}" target="_blank" rel="noopener noreferrer"><span class="sr-only">${esc(h.name)}の</span>${words}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 9 9 3M4 3h5v5"/></svg>${NEW_TAB}</a>`;
  }
  function row(h) {
    const facts = factWords(h);
    return `<li class="stay" data-row="${esc(h.id)}"><a class="stay-name" href="#${encodeURIComponent(h.id)}"><strong>${esc(h.name)}</strong>`
      + `<span class="stay-meta">${[h.city, h.brand || h.chain].filter(Boolean).map(v => `<span>${esc(v)}</span>`).join('')}</span>`
      + (h.planned || facts.length ? `<span class="stay-facts">${h.planned ? `<em>${esc(plannedLabel(h))}</em>` : ''}${facts.map(v => `<span>${esc(v)}</span>`).join('')}</span>` : '')
      + `</a>${officialLink(h, 'stay-official', '公式サイト')}</li>`;
  }
  function drawList() {
    const names = [...new Set(hotels.map(h => h.prefecture))];
    $('#list').innerHTML = names.map(name => `<section class="pref"><h3><span class="pref-name">${name || 'そのほか'}</span><span class="pref-count"></span></h3><ul>${hotels.filter(h => h.prefecture === name).map(row).join('')}</ul></section>`).join('');
    rows = new Map([...document.querySelectorAll('[data-row]')].map(el => [el.dataset.row, el]));
    groups = [...document.querySelectorAll('.pref')].map(el => ({ el, count: el.querySelector('.pref-count'), items: [...el.querySelectorAll('.stay')] }));
  }

  /* ---------- Controls ---------- */
  function options(list, value) { return list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join(''); }
  function drawControls() {
    const here = new Set(hotels.map(h => h.prefecture));
    $('#area').innerHTML = '<option value="">日本のどこか</option>' + REGIONS.filter(r => hotels.some(h => h.region === r.name)).map(r => {
      const prefs = PREFECTURES.filter(p => p.region === r.name && here.has(p.name) && p.name !== r.name);
      return `<optgroup label="${r.name}">${options([[r.name, prefs.length ? `${r.name}ぜんぶ` : r.name], ...prefs.map(p => [p.name, p.name])])}</optgroup>`;
    }).join('');
    const oldest = Math.max(0, ...hotels.map(h => h.maxAge || 0));
    $('#ageClause').hidden = !oldest && !state.age;
    $('#age').innerHTML = options([['0', '添い寝の年齢は問わず'], ...Array.from({ length: Math.max(oldest, state.age) }, (_, i) => [i + 1, `${i + 1}歳の子と添い寝できて`])]);
    const roomy = Math.max(0, ...hotels.map(h => h.guests || 0));
    $('#guestsClause').hidden = roomy < 3 && !state.guests;
    $('#guests').innerHTML = options([['0', '何人でも'], ['3', '3人いっしょに'], ...(roomy >= 4 || state.guests === 4 ? [['4', '4人いっしょに']] : [])]);
    $('#chain').innerHTML = options([['', 'すべて'], ...[...new Set(hotels.map(h => h.chain).filter(Boolean))].sort().map(v => [v, v])]);
    $('#amenities').innerHTML = AMENITIES.filter(([k]) => state[k] || hotels.some(h => h[k].has))
      .map(([k, label]) => `<button type="button" class="switch" data-amenity="${k}" aria-pressed="false"><i aria-hidden="true"></i>${label}</button>`).join('');
  }
  function drawBrands() {
    const list = [...new Set(hotels.filter(h => !state.chain || h.chain === state.chain).map(h => h.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (state.brand && !list.includes(state.brand)) state.brand = '';
    $('#brand').innerHTML = options([['', 'すべて'], ...list.map(v => [v, v])], state.brand);
  }
  function drawPlaces(pool) {
    const region = PREF.has(state.area) ? PREF.get(state.area).region : state.area;
    const chip = (area, label, n, cls) => `<button type="button" class="place${cls || ''}" data-area="${area}" aria-pressed="${state.area === area}"${n === 0 ? ' data-empty' : ''}>${label}${n === null ? '' : `<small>${n}<span class="sr-only">軒</span></small>`}</button>`;
    const count = test => pool.filter(test).length;
    let html = '';
    if (!region) html = REGIONS.filter(r => hotels.some(h => h.region === r.name)).map(r => chip(r.name, r.name, count(h => h.region === r.name))).join('');
    else {
      const prefs = PREFECTURES.filter(p => p.region === region && p.name !== region && hotels.some(h => h.prefecture === p.name));
      html = chip('', '全国へもどる', null, ' is-back') + chip(region, prefs.length ? `${region}ぜんぶ` : region, count(h => h.region === region))
        + prefs.map(p => chip(p.name, p.name, count(h => h.prefecture === p.name))).join('');
    }
    // Rebuilding the row must not drop keyboard focus.
    const box = $('#places'), focused = box.contains(document.activeElement) ? document.activeElement.dataset.area : null;
    box.innerHTML = html;
    if (focused !== null) ([...box.children].find(b => b.dataset.area === state.area) || box.firstElementChild).focus({ preventScroll: true });
  }
  function summary() {
    return [state.q && `「${state.q}」`, state.area, state.chain, state.brand, state.age && `${state.age}歳添い寝`, state.guests && `${state.guests}人`, ...AMENITIES.filter(([k]) => state[k]).map(([, t]) => t)].filter(Boolean).join('・');
  }

  /* ---------- Render ---------- */
  function render() {
    drawBrands();
    const pool = hotels.filter(h => matches(h, state, true));
    const lit = new Set(pool.filter(h => matches(h, state)).map(h => h.id));
    lamps.forEach((el, id) => el.classList.toggle('is-off', !lit.has(id)));
    rows.forEach((el, id) => { el.hidden = !lit.has(id); });
    groups.forEach(g => { const n = g.items.filter(el => !el.hidden).length; g.el.hidden = !n; g.count.textContent = `${n}軒`; });
    drawPlaces(pool);
    document.querySelectorAll('.region').forEach(el => el.classList.toggle('is-chosen', el.dataset.region === state.area));
    document.querySelectorAll('.tile').forEach(el => el.classList.toggle('is-chosen', el.dataset.pref === state.area));

    if ($('#q').value !== state.q) $('#q').value = state.q;
    for (const key of ['area', 'age', 'guests', 'chain']) $('#' + key).value = String(state[key]);
    document.querySelectorAll('[data-amenity]').forEach(b => b.setAttribute('aria-pressed', String(state[b.dataset.amenity])));

    const words = summary();
    $('#resultCount').textContent = lit.size;
    $('#jumpCount').textContent = lit.size;
    $('#conditions').textContent = words;
    $('#clear').hidden = !words;
    $('#empty').hidden = lit.size > 0;
    $('#scopeNote').hidden = !lit.size || !(state.age || state.guests || state.pool || state.onsen || state.lounge);
  }
  function commit(delay) {
    root.clearTimeout(urlTimer);
    urlTimer = root.setTimeout(() => history.replaceState(history.state, '', location.pathname + writeState(state) + location.hash), delay || 0);
  }
  function change(patch, delay) { state = { ...state, ...patch }; render(); commit(delay); }

  /* ---------- One hotel ---------- */
  const PANES = {
    family: '<circle cx="23" cy="33" r="9"/><path d="M11 74V57a12 12 0 0 1 24 0v17z"/><circle cx="43" cy="49" r="7"/><path d="M34 74v-8a9 9 0 0 1 18 0v8z"/>',
    pool: '<circle cx="40" cy="36" r="7"/><path class="line" d="M6 51q6-7 12 0t12 0 12 0 12 0M6 62q6-7 12 0t12 0 12 0 12 0"/>',
    onsen: '<path d="M10 52h40c0 13-8 20-20 20S10 65 10 52z"/><path class="line" d="M20 44c-5-7 5-10 0-18M30 44c-5-7 5-10 0-18M40 44c-5-7 5-10 0-18"/>',
    lounge: '<path d="M14 38h28v14a12 12 0 0 1-12 12h-4a12 12 0 0 1-12-12z"/><path class="line" d="M42 42h3a6 6 0 0 1 0 12h-4M12 69h32"/>',
    curtain: '<path d="M0 0h27c0 32-8 46-27 54zM60 0H33c0 32 8 46 27 54z"/>',
    lamp: '<path d="M17 38l6-20h14l6 20zM28 38h4v28h-4zM19 66h22v8H19z"/>',
    plant: '<path d="M20 57h20l-3 17H23zM29 57c0-14-8-19-18-21 0 13 6 21 18 21zM31 57c-1-19 7-28 17-31 2 17-4 29-17 31z"/>'
  };
  function facade(h) {
    const seed = [...h.id].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);
    const spare = ['curtain', 'lamp', 'plant'], turn = seed % 3;
    const own = AMENITIES.filter(([k]) => h[k].has).map(([k]) => k);
    const four = ['family', ...own, ...spare.slice(turn), ...spare.slice(0, turn)].slice(0, 4);
    const shift = seed % 4;
    return `<svg class="facade${h.planned ? ' is-planned' : ''}" viewBox="0 0 312 74" aria-hidden="true">${[...four.slice(shift), ...four.slice(0, shift)].map((k, i) => `<svg x="${i * 84}" width="60" height="74" viewBox="0 0 60 74"><rect class="pane" width="60" height="74"/>${h.planned ? '' : PANES[k]}</svg>`).join('')}</svg>`;
  }
  function detail(h) {
    const facts = [['添い寝', h.child], ['客室定員', h.capacity], ['朝食', h.breakfast], ['プール', h.pool.text], ['温泉', h.onsen.text], ['ラウンジ', h.lounge.text], ['駐車場', h.parking]].filter(([, v]) => v);
    const near = hotels.filter(x => x.id !== h.id && h.prefecture && x.prefecture === h.prefecture)
      .sort((a, b) => (b.city && b.city === h.city) - (a.city && a.city === h.city)).slice(0, 5);
    const gap = missingLine(h), when = h.checkedOn && `${h.checkedOn.slice(0, 4)}年${Number(h.checkedOn.slice(5, 7))}月`;
    return `<div class="room-front">${facade(h)}</div><div class="room-body">`
      + (h.planned || h.note ? `<p class="room-status">${esc(h.planned ? plannedLabel(h) : h.note)}</p>` : '')
      + `<h2 id="roomName" tabindex="-1">${esc(h.name)}</h2>${h.nameEn ? `<p class="room-en" lang="en">${esc(h.nameEn)}</p>` : ''}`
      + `<p class="room-place">${[placeOf(h), h.brand, h.chain].filter(Boolean).map(v => `<span>${esc(v)}</span>`).join('')}</p>`
      + (facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '')
      + (gap ? `<p class="room-gap">${gap}</p>` : '')
      + `<div class="room-actions">${officialLink(h, 'ns-btn', '公式サイトを見る')}<button type="button" class="ns-btn ns-btn--line" id="share">家族に送る</button></div>`
      + (when && h.official ? `<p class="room-date">公式サイトで確認：${when}</p>` : '')
      + (near.length ? `<h3>${h.prefecture}のほかの宿</h3><ul class="near">${near.map(x => `<li><a href="#${encodeURIComponent(x.id)}" data-near="${esc(x.id)}">${esc(x.name)}</a></li>`).join('')}</ul>` : '')
      + '</div>';
  }
  function hashId() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; } }
  function sync() {
    const room = $('#room'), id = hashId(), h = byId.get(id);
    if (!h) { openId = ''; openedHere = false; if (room.open) room.close(); return; }
    if (openId === id && room.open) return;
    openId = id;
    $('#roomContent').innerHTML = detail(h);
    if (!room.open) room.showModal();
    room.scrollTop = 0;
    $('#roomName').focus({ preventScroll: true });
  }
  // Closing goes back one step when the panel was opened from the list, so Back never reopens it.
  function onRoomClosed() {
    if (!openId) return;
    openId = '';
    if (openedHere) { openedHere = false; history.back(); }
    else history.replaceState(null, '', location.pathname + location.search);
  }
  const SHARE_UTM = 'utm_source=share&utm_medium=earned&utm_campaign=stay-atlas-share-202612';
  function withShareUtm(search, hash) {
    const q = search ? search + '&' + SHARE_UTM : '?' + SHARE_UTM;
    return location.origin + location.pathname + q + (hash || '');
  }
  async function share() {
    const h = byId.get(openId), button = $('#share');
    if (!h) return;
    const url = withShareUtm('', '#' + encodeURIComponent(h.id));
    if (navigator.share) { try { await navigator.share({ title: h.name, url }); } catch (e) { /* closed by the visitor */ } return; }
    try { await navigator.clipboard.writeText(url); button.textContent = 'リンクをコピーしました'; }
    catch (e) { root.prompt('このリンクを送れます', url); }
  }
  async function shareFilter() {
    const button = $('#shareFilter');
    if (!button) return;
    const url = withShareUtm(writeState(state), '');
    const title = document.title;
    if (navigator.share) { try { await navigator.share({ title, url }); } catch (e) { /* closed by the visitor */ } return; }
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = 'URLをコピーしました';
      root.setTimeout(() => { button.textContent = '条件URLをコピー'; }, 2400);
    } catch (e) { root.prompt('この条件のURLを共有できます', url); }
  }

  /* ---------- Start ---------- */
  function scrollToEl(el) { el.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); }
  function bindMenu() {
    const toggle = $('.menu-toggle'), nav = $('#studio-nav');
    if (!toggle || !nav) return;
    document.documentElement.classList.add('nav-enhanced');
    toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(nav.classList.toggle('is-open'))));
  }
  function bind() {
    $('#places').addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (b) change({ area: b.dataset.area }); });
    $('#map').addEventListener('click', e => {
      const tile = e.target.closest('[data-pref]'), zone = e.target.closest('[data-region]');
      if (!zone) return;
      const region = zone.dataset.region, pref = tile && tile.dataset.pref;
      const inside = state.area === region || (PREF.has(state.area) && PREF.get(state.area).region === region);
      if (inside && pref === state.area) change({ area: region === pref ? '' : region });
      else if (inside && pref && hotels.some(h => h.prefecture === pref)) change({ area: pref });
      else if (hotels.some(h => h.region === region)) change({ area: region });
    });
    $('#finder').addEventListener('submit', e => { e.preventDefault(); $('#q').blur(); scrollToEl($('#results')); });
    $('#q').addEventListener('input', e => change({ q: e.target.value.slice(0, 80) }, 300));
    $('#area').addEventListener('change', e => change({ area: e.target.value }));
    $('#chain').addEventListener('change', e => change({ chain: e.target.value }));
    $('#brand').addEventListener('change', e => change({ brand: e.target.value }));
    $('#age').addEventListener('change', e => change({ age: Number(e.target.value) }));
    $('#guests').addEventListener('change', e => change({ guests: Number(e.target.value) }));
    $('#amenities').addEventListener('click', e => { const b = e.target.closest('[data-amenity]'); if (b) change({ [b.dataset.amenity]: !state[b.dataset.amenity] }); });
    const clear = () => { change({ ...EMPTY }); $('#area').focus({ preventScroll: true }); };
    $('#clear').addEventListener('click', clear);
    $('#emptyClear').addEventListener('click', clear);
    if ($('#shareFilter')) $('#shareFilter').addEventListener('click', shareFilter);
    $('#jump').addEventListener('click', () => scrollToEl($('#results')));
    $('#edit').addEventListener('click', () => { scrollToEl($('#finder')); $('#area').focus({ preventScroll: true }); });

    $('#list').addEventListener('click', e => {
      const a = e.target.closest('.stay-name');
      if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) openedHere = true;
    });
    $('#room').addEventListener('close', onRoomClosed);
    $('#room').addEventListener('click', e => {
      if (e.target.id === 'room' || e.target.closest('#roomClose')) return $('#room').close();
      if (e.target.closest('#share')) return share();
      const near = e.target.closest('[data-near]');
      if (near && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); history.replaceState(history.state, '', near.getAttribute('href')); sync(); }
    });
    root.addEventListener('popstate', () => {
      root.clearTimeout(urlTimer);
      const next = readState(location.search);
      if (writeState(next) !== writeState(state)) { state = next; render(); }
      sync();
    });
    root.addEventListener('hashchange', sync);
  }
  async function start() {
    bindMenu();
    drawMap();
    try {
      let data = root.STAY_ATLAS_DATA;
      if (!data) {
        const res = await fetch('./data/hotels.json');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        data = await res.json();
      }
      hotels = prepare(data);
      if (!hotels.length) throw new Error('No hotels');
    } catch (e) {
      $('#loading').innerHTML = '宿の一覧を読み込めませんでした。<a href="">もう一度読み込む</a>';
      return;
    }
    byId = new Map(hotels.map(h => [h.id, h]));
    state = readState(location.search);
    if (state.chain && !hotels.some(h => h.chain === state.chain)) state.chain = '';
    if (!hotels.some(h => h.region === state.area || h.prefecture === state.area)) state.area = '';
    drawMap(); drawControls(); drawList(); bind(); render();
    $('#loading').remove();
    document.body.classList.remove('is-loading');
    lightUp();
    sync();
  }
  start();
})(typeof window !== 'undefined' ? window : globalThis);
