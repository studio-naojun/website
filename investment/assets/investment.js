/* 月次の投資地図（state.json）を一覧ページに表示する。記事の一覧は静的HTMLで、scripts/sync_studio.py が生成する。 */
(() => {
  const byId = (id) => document.getElementById(id);
  const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function renderState(state) {
    if (!state || typeof state !== 'object') return;

    const regime = byId('regime-title');
    if (regime && state.regime?.name) regime.textContent = state.regime.name;

    const confidence = byId('regime-confidence');
    if (confidence) {
      const bits = [];
      if (state.regime?.confidence) bits.push(`確信度 ${state.regime.confidence}`);
      if (state.as_of) bits.push(`基準日 ${state.as_of}`);
      confidence.textContent = bits.join('　');
    }

    const scenarioRoot = byId('scenario-bars');
    if (scenarioRoot) {
      scenarioRoot.replaceChildren(...(state.scenarios || []).map((scenario) => {
        const probability = number(scenario.probability);
        const row = el('div', 'inv-scenario');
        const track = el('span', 'inv-scenario__track');
        track.setAttribute('aria-hidden', 'true');
        const fill = el('span', 'inv-scenario__fill');
        fill.style.width = `${Math.max(0, Math.min(100, probability))}%`;
        track.append(fill);
        row.append(el('span', '', scenario.label || scenario.id || 'シナリオ'), el('strong', '', `${probability}%`), track);
        return row;
      }));
    }

    const forecastRoot = byId('forecast-grid');
    if (forecastRoot) {
      forecastRoot.replaceChildren(...(state.forecasts || []).map((item) => {
        const row = el('div');
        const value = el('dd');
        value.append(el('strong', '', item.value ?? '—'));
        const range = item.range ? `範囲 ${item.range}` : (item.note || '');
        if (range) value.append(el('span', '', range));
        row.append(el('dt', '', item.label || item.id || ''), value);
        return row;
      }));
    }

    const updated = byId('state-updated');
    if (updated && state.updated_note) updated.textContent = state.updated_note;
  }

  fetch('state.json', { cache: 'no-store' })
    .then((response) => response.ok ? response.json() : null)
    .then(renderState)
    .catch(() => {});
})();
