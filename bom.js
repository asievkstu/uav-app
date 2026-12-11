// Расчёт ведомости — то же правило, что app/bom.py (проверяется тестом паритета).
// qty = board·N + nsu·M + launcher·K + fixed
(function (root) {
  const PARAMS = ['board', 'nsu', 'launcher'];
  const qty = (rule, p) => PARAMS.reduce((s, k) => s + (rule[k] || 0) * p[k], 0) + (rule.fixed || 0);
  const r2 = x => Math.round(x * 100) / 100;
  const blank = v => v === undefined || v === null || v === '';
  // Варианты строки (база: variants{"NN:i": [{id, name, spec, price, mass_kg}]}); выбор — в конфигурации: pick{"NN:i": id}, иначе первый.
  function pickVar(cfg, key) {
    const vs = (cfg.variants || {})[key];
    if (!vs || !vs.length) return null;
    return vs.find(v => v.id === (cfg.pick || {})[key]) || vs[0];
  }
  function compute(catalog, cfg) {
    const p = Object.assign({}, catalog.base, cfg.params || {});
    PARAMS.forEach(k => { p[k] = Math.max(0, parseInt(p[k], 10) || 0); });
    const exclude = new Set(cfg.exclude || []), prices = cfg.prices || {}, choices = cfg.choices || {};
    const edits = cfg.edits || {}, removed = new Set(cfg.removed || []);
    let total = 0, priced = 0, unpriced = 0;
    const rows = catalog.positions.map(pos => {
      const on = !exclude.has(pos.num);
      const lines = pos.lines.map((ln0, i) => {
        const key = pos.num + ':' + i, e = edits[key] || {}, ln = Object.assign({}, ln0);
        ['name', 'unit', 'rule'].forEach(f => { if (e[f] !== undefined && e[f] !== null && e[f] !== '') ln[f] = e[f]; });
        const v = pickVar(cfg, key), gone = removed.has(key);
        const q = qty(ln.rule, p), price = v ? (blank(v.price) ? null : v.price) : prices[key];
        const cost = (price === undefined || price === null || price === '') ? null : r2(Number(price) * q);
        if (on && !gone) { if (cost === null) unpriced++; else { priced++; total += cost; } }
        return { key, name: v && v.name ? v.name : ln.name, role: ln.name, qty: q, unit: ln.unit, price: price === undefined ? null : price, cost,
          edited: Object.keys(e).length > 0, removed: gone, variant: v ? v.id : null, nvar: v ? cfg.variants[key].length : 0, mass_kg: v && !blank(v.mass_kg) ? Number(v.mass_kg) : null };
      });
      const row = { num: pos.num, title: pos.title, section: pos.section, included: on, lines };
      if (pos.choice) row.choice = choices[pos.choice.id] || pos.choice.default;
      return row;
    });
    (cfg.custom || []).forEach(c => {   // комплектующие, добавленные вручную (номера Д1, Д2…)
      const key = c.id + ':0', v = pickVar(cfg, key);
      const on = !exclude.has(c.id), q = qty(c.rule || {}, p), price = v ? (blank(v.price) ? null : v.price) : c.price;
      const cost = (price === undefined || price === null || price === '') ? null : r2(Number(price) * q);
      if (on) { if (cost === null) unpriced++; else { priced++; total += cost; } }
      rows.push({num: c.id, title: c.name || '', section: c.section, included: on, custom: true,
        lines: [{key, name: v && v.name ? v.name : (c.name || ''), role: c.name || '', qty: q, unit: c.unit || 'шт.', price: price === undefined ? null : price, cost,
          edited: false, removed: false, variant: v ? v.id : null, nvar: v ? cfg.variants[key].length : 0, mass_kg: v && !blank(v.mass_kg) ? Number(v.mass_kg) : null}]});
    });
    const inc = rows.filter(r => r.included);
    return { params: p, rows, summary: { positions: inc.length, lines: inc.reduce((s, r) => s + r.lines.filter(l => !l.removed).length, 0),
      priced, unpriced, total_usd: r2(total) } };
  }
  const api = { compute, qty, pickVar };
  if (typeof module !== 'undefined') module.exports = api; else root.BOM = api;
})(this);
