/**
 * The four generations of アメツタ and the hidden 開発メニュー that switches between them.
 * Classic script in <head>: play/ hands over to the remembered version before it paints.
 * Shared by play/ and play/v1..v3/; it never touches records.
 */
(() => {
  const KEY = 'ametsuta-version', TAPS = 5, TAP_GAP = 1500;
  const LIST = [
    {id: '4', name: '四代「てるこ」', note: 'てるてる坊主の女の子。揺れる葉と小鳥', dir: ''},
    {id: '3', name: '三代「篠こはる」', note: '立体モデルの舞巫女。初代と同じ記録', dir: 'v3/'},
    {id: '2', name: '二代「まんまるこはる」', note: 'まるい絵の舞巫女。初代と同じ記録', dir: 'v2/'},
    {id: '1', name: '初代「雨の森」', note: '暗い森と小さな巫女', dir: 'v1/'}
  ];
  const me = document.currentScript?.dataset.version || '4', params = new URLSearchParams(location.search);
  const hook = typeof globalThis.__AMETSUTA_SWITCH === 'function' ? globalThis.__AMETSUTA_SWITCH : null; // the one-file preview swaps frames itself
  const find = id => LIST.find(v => v.id === id);
  let chosen = null; try { chosen = localStorage.getItem(KEY); } catch {}
  const urlOf = (id, dev) => {
    const q = new URLSearchParams(location.search); if (!dev) q.delete('dev'); const s = q.toString();
    return (me === '4' ? './' : '../') + find(id).dir + (s ? '?' + s : '') + location.hash;
  };
  if (!hook && me === '4' && chosen !== '4' && find(chosen)) { location.replace(urlOf(chosen, true)); return; }

  // Someone who has already chosen a version knows the menu: one tap is enough for them.
  let known = Boolean(hook || find(chosen) || params.get('dev') === '1'), taps = 0, lastTap = 0, tag, menu, back = null;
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
    const page = el('div', 'v-page'); page.append(el('h2', '', '開発メニュー'), el('p', '', '遊ぶアメツタを選べます。選んだ版は次からも開きます。自己ベストは、四代と、初代〜三代で分けています。'));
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
  // The games listen on document and window; what happens in the tag or menu stays here.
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
  globalThis.AmetsutaVersions = Object.freeze({current: me, list: LIST, open, choose});
})();
