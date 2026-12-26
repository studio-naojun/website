/**
 * FLOCK RUNNER の二つの版と、そのあいだを行き来する隠れた開発メニュー。
 * <head> で読む普通のスクリプト。play/ は、前に選んだ版があれば絵を出す前にそちらへ渡す。
 * play/ と play/v1/ で共用。記録には一切さわらない（版ごとに別の記録として残る）。
 */
(() => {
  const KEY = 'flock-runner-version', TAPS = 5, TAP_GAP = 1500;
  const LIST = [
    {id: '2', name: '二代「風のつながり」', note: '五つの空と五体の主。すれすれでつなぐ、手ごわい渡り', dir: ''},
    {id: '1', name: '初代「ひとつめの空」', note: '最初に公開した版。記録は二代と別', dir: 'v1/'}
  ];
  const me = document.currentScript?.dataset.version || '2', params = new URLSearchParams(location.search);
  const hook = typeof globalThis.__FLOCK_SWITCH === 'function' ? globalThis.__FLOCK_SWITCH : null; // 一枚ものの試写や家族版が、自分で画面を入れかえるとき
  const find = id => LIST.find(v => v.id === id);
  let chosen = null; try { chosen = localStorage.getItem(KEY); } catch {}
  const urlOf = (id, dev) => {
    const q = new URLSearchParams(location.search); if (!dev) q.delete('dev'); const s = q.toString();
    return (me === '2' ? './' : '../') + find(id).dir + (location.protocol === 'file:' ? 'index.html' : '') + (s ? '?' + s : '') + location.hash;
  };
  if (!hook && me === '2' && chosen !== '2' && find(chosen)) { location.replace(urlOf(chosen, true)); return; }

  let known = Boolean(find(chosen) || params.get('dev') === '1'), taps = 0, lastTap = 0, tag, menu, back = null;
  function choose(id) {
    if (!find(id)) return;
    try { localStorage.setItem(KEY, id); } catch {}
    if (id === me) { known = true; paintTag(); close(); return; }
    if (hook) hook(id); else location.assign(urlOf(id, false));
  }
  const el = (name, cls, text) => { const e = document.createElement(name); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  function paintTag() { tag.textContent = known ? find(me).name + ' ・ 開発メニュー' : find(me).name; tag.classList.toggle('known', known); }
  function open() {
    if (menu) return; known = true; taps = 0; paintTag(); back = document.activeElement;
    menu = el('div'); menu.id = 'version-menu'; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-modal', 'true'); menu.setAttribute('aria-label', '開発メニュー');
    const page = el('div', 'v-page'); page.append(el('h2', '', '開発メニュー'), el('p', '', '遊ぶ版を選べます。選んだ版は次からも開きます。'));
    for (const v of LIST) { const b = el('button', v.id === me ? 'now' : ''); b.type = 'button'; b.dataset.id = v.id; if (v.id === me) b.setAttribute('aria-current', 'true'); b.append(el('b', '', v.name), el('small', '', v.note)); if (v.id === me) b.append(el('i', '', 'いま')); page.append(b); }
    const c = el('button', 'v-close', '閉じる'); c.type = 'button'; page.append(c); menu.append(page); document.querySelector('main').append(menu);
    menu.querySelector('.now').focus({preventScroll: true});
  }
  function close() { if (!menu) return; menu.remove(); menu = null; (back?.isConnected && back !== document.body ? back : document.querySelector('canvas'))?.focus({preventScroll: true}); }
  function click(target) {
    if (menu) { const b = target.closest('button'); if (b?.dataset.id) choose(b.dataset.id); else if (b || target === menu) close(); return; }
    if (known) { open(); return; }
    const now = Date.now(); taps = now - lastTap < TAP_GAP ? taps + 1 : 1; lastTap = now; if (taps >= TAPS) open();
  }
  // 遊びのほうは window で操作を聞いているので、名札とメニューの中のできごとはここで止める。
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'keyup']) window.addEventListener(type, e => {
    const inside = e.target instanceof Element && e.target.closest('#version-menu,#version-tag'); if (!inside && !menu) return;
    e.stopImmediatePropagation();
    if (type === 'click') { e.preventDefault(); if (inside) click(e.target); }
    else if (type === 'keydown' && menu) {
      if (e.code === 'Escape') { e.preventDefault(); close(); }
      else if (e.code === 'Tab') { const all = [...menu.querySelectorAll('button')], i = all.indexOf(document.activeElement); e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
    }
  }, true);
  document.addEventListener('DOMContentLoaded', () => {
    tag = el('button'); tag.id = 'version-tag'; tag.type = 'button'; paintTag(); document.querySelector('main').append(tag);
    if (params.get('dev') === '1') open();
  });
  globalThis.FlockVersions = Object.freeze({current: me, list: LIST, open, choose});
})();
