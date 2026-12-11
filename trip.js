// Закупка в поездке: данные и чистые функции (без DOM) — проверяются тестами в Node.
// Документ поездки (localStorage 'uchur.trip.v1'):
// {v:1, rate:7.2, params:{board,nsu,launcher}, pos:{"01": {status, offers:[{id,model,spec,price,cur,supplier,contact,note}],
//   pick, req:[индексы требований ТЗ, проверенных у продавца], q:[индексы открытых вопросов], got:[ключи строк «взял»], note, ts,
//   sel:[{id, name, model, price, qty, unit, cat}] — комплектующие, выбранные из базы (снимок строки базы v1)}},
//  extra:[{id:"Д1", name, qty, unit, ...как pos}]}
(function (root) {
  const ST = [
    {id: 'todo', label: 'Не начато', icon: '○'},
    {id: 'search', label: 'Ищем', icon: '◎'},
    {id: 'agreed', label: 'Договорились', icon: '●'},
    {id: 'bought', label: 'Куплено', icon: '✓'},
    {id: 'skip', label: 'Не нужно', icon: '—'},
  ];
  const KEY_REQS = 5;   // сколько требований ТЗ показывать в «Проверить у продавца»

  function newTrip(cat) { return {v: 1, rate: 7.2, params: Object.assign({}, cat.base), pos: {}, extra: []}; }

  function entry(trip, cat, num) {   // запись позиции (создаётся при первом обращении)
    let e = trip.pos[num];
    if (!e) {
      const p = cat && cat.positions.find(x => x.num === num);
      e = trip.pos[num] = {status: p && p.optional ? 'skip' : 'todo', offers: [], pick: null, req: [], q: [], got: [], note: '', ts: 0};
    }
    return e;
  }
  const picked = e => e.offers.find(o => o.id === e.pick) || null;
  const T_picked = picked;

  // Количество позиции на партию: правило каталога; у многострочных — по строкам.
  function lines(cat, trip, pos) {
    const p = Object.assign({}, cat.base, trip.params || {});
    const one = p.board === 1 && p.nsu === 1 && p.launcher === 1;   // «на 1 шт.»: без запаса на стенд у бортовых позиций
    return pos.lines.map((l, i) => {
      const per = ['board', 'nsu', 'launcher'].reduce((s, k) => s + (l.rule[k] || 0) * p[k], 0);
      return {key: pos.num + ':' + i, name: l.name, unit: l.unit, qty: per + (one && per ? 0 : (l.rule.fixed || 0))};
    });
  }
  // Сумма выбранного предложения: у однострочной позиции цена — за единицу, у многострочной — за всю позицию.
  // Сумма позиции: выбранное предложение продавца; если его нет — выбранные из базы комплектующие (цена базы × кол-во, $).
  function selCost(trip, e) {
    const xs = (e.sel || []).filter(x => x.price !== null && x.price !== undefined && x.price !== '');
    if (!xs.length) return null;
    const usd = xs.reduce((s, x) => s + Number(x.price) * (Number(x.qty) || 0), 0);
    return {amount: usd, cur: 'USD', usd, cny: usd * (trip.rate || 7.2), base: true};
  }
  function cost(cat, trip, pos, e) {
    const o = picked(e);
    if (!o) return selCost(trip, e);
    if (o.price === null || o.price === undefined || o.price === '') return null;
    const ls = pos.lines ? lines(cat, trip, pos) : [{qty: Number(pos.qty) || 0}];
    const amount = ls.length === 1 ? Number(o.price) * ls[0].qty : Number(o.price);
    return {amount, cur: o.cur || 'CNY', usd: (o.cur || 'CNY') === 'USD' ? amount : amount / (trip.rate || 7.2),
      cny: (o.cur || 'CNY') === 'CNY' ? amount : amount * (trip.rate || 7.2)};
  }
  // Что не проверено у продавца (для предупреждения перед «Договорились» / «Куплено»).
  function unchecked(pos, e) {
    const reqs = (pos.reqs || []).slice(0, KEY_REQS).map((r, i) => ({i, text: r.param + ': ' + r.value})).filter(r => !e.req.includes(r.i));
    const qs = (pos.open || []).map((o, i) => ({i, text: o.q})).filter(r => !e.q.includes(r.i));
    return {reqs, qs};
  }
  function summary(cat, trip) {
    const all = cat.positions.map(p => [p, entry(trip, cat, p.num)]).concat((trip.extra || []).map(x => [x, x]));
    const by = {}; ST.forEach(s => { by[s.id] = 0; });
    let usd = 0, cny = 0;
    all.forEach(([p, e]) => { by[e.status]++; const c = cost(cat, trip, p, e); if (c && e.status !== 'skip') { usd += c.usd; cny += c.cny; } });
    const need = all.length - by.skip;
    return {by, need, bought: by.bought, usd: Math.round(usd * 100) / 100, cny: Math.round(cny * 100) / 100};
  }
  // Слияние двух копий (два телефона / резервная копия): по каждой позиции побеждает более поздняя правка;
  // предложения объединяются по id.
  function merge(a, b) {
    const out = JSON.parse(JSON.stringify(a));
    Object.entries(b.pos || {}).forEach(([n, eb]) => {
      const ea = out.pos[n];
      if (!ea) { out.pos[n] = eb; return; }
      const win = (eb.ts || 0) > (ea.ts || 0) ? eb : ea, lose = win === eb ? ea : eb;
      const offers = win.offers.slice();
      lose.offers.forEach(o => { if (!offers.some(x => x.id === o.id)) offers.push(o); });
      out.pos[n] = Object.assign({}, win, {offers});
    });
    (b.extra || []).forEach(x => { const i = out.extra.findIndex(y => y.id === x.id); if (i < 0) out.extra.push(x); else if ((x.ts || 0) > (out.extra[i].ts || 0)) out.extra[i] = x; });
    (b.baseAdd || []).forEach(x => { out.baseAdd = out.baseAdd || []; if (!out.baseAdd.some(y => y.id === x.id)) out.baseAdd.push(x); });   // дополнения базы
    ['airframe', 'afAdv'].forEach(k => { if (b[k] && (!out[k] || (b[k].ts || 0) > (out[k].ts || 0))) out[k] = b[k]; });   // геометрия борта и совет по ней
    Object.entries(b.sent || {}).forEach(([g, v]) => { out.sent = out.sent || {}; if (!out.sent[g] || (v.ts || 0) > (out.sent[g].ts || 0)) out.sent[g] = v; });   // переданные в закупку категории
    Object.entries(b.v1fix || {}).forEach(([id, v]) => { out.v1fix = out.v1fix || {}; if (!out.v1fix[id] || (v.ts || 0) > (out.v1fix[id].ts || 0)) out.v1fix[id] = v; });   // масса / цена из интернета
    Object.entries(b.adv || {}).forEach(([n, v]) => { out.adv = out.adv || {}; if (!out.adv[n] || (v.ts || 0) > (out.adv[n].ts || 0)) out.adv[n] = v; });   // советы DeepSeek по ТЗ
    if (b.ds) {   // поставщики из DeepSeek: объединяем магазины и строки, при совпадении — более поздняя запись
      const d = out.ds = out.ds || {shops: {}, items: {}};
      ['shops', 'items', 'chk'].forEach(k => { d[k] = d[k] || {}; Object.entries(b.ds[k] || {}).forEach(([id, v]) => { if (!d[k][id] || (v.ts || 0) > (d[k][id].ts || 0)) d[k][id] = v; }); });
    }
    return out;
  }
  // Перенос из прежних данных конфигуратора: варианты (модели) строки NN:0 → предложения, выбор → pick.
  function migrate(trip, cat, base, cfg) {
    if (!base) return trip;
    Object.entries(base.variants || {}).forEach(([key, vs]) => {
      const [n, i] = key.split(':'); if (i !== '0' || !cat.positions.some(p => p.num === n)) return;
      const e = entry(trip, cat, n);
      vs.forEach(v => { const id = 'm' + v.id; if (!e.offers.some(o => o.id === id))
        e.offers.push({id, model: v.name || '', spec: v.spec || '', price: v.price ?? null, cur: 'USD', supplier: '', contact: '', note: ''}); });
      const pk = cfg && cfg.pick && cfg.pick[key];
      if (!e.pick && e.offers.length) e.pick = pk ? 'm' + pk : e.offers[0].id;
      if (e.status === 'todo') e.status = 'search';
    });
    if (cfg && cfg.params) trip.params = Object.assign({}, cat.base, cfg.params);
    return trip;
  }
  const money = (x, cur, d) => (cur === 'USD' ? '$' : '¥') + Number(x).toLocaleString('ru-RU', {maximumFractionDigits: d === undefined ? 2 : d});
  function report(cat, trip, date) {
    const s = summary(cat, trip), icon = Object.fromEntries(ST.map(x => [x.id, x.icon]));
    const out = [`${date || ''} UAV — закупка. Куплено ${s.bought} из ${s.need}. Сумма ${money(s.cny, 'CNY', 0)} (≈ ${money(s.usd, 'USD', 0)})`.trim()];
    const items = cat.positions.map(p => [p, entry(trip, cat, p.num), p.num, p.title]).concat((trip.extra || []).map(x => [x, x, x.id, x.name]));
    ST.filter(x => x.id !== 'skip').reverse().forEach(st => {
      const rows = items.filter(([, e]) => e.status === st.id);
      if (!rows.length) return;
      if (st.id === 'todo') { out.push('', `${st.icon} ${st.label} (${rows.length}): ` + rows.map(r => r[2]).join(', ')); return; }
      out.push('', `${st.icon} ${st.label} (${rows.length}):`);
      rows.forEach(([p, e, n, t]) => {
        const o = picked(e), c = cost(cat, trip, p, e), u = p.lines ? unchecked(p, e) : {reqs: [], qs: []};
        const sel = !o && (e.sel || []).length ? ` — из базы: ${e.sel.map(x => x.model || x.name).join('; ')}${c ? ' (' + money(c.amount, c.cur) + ')' : ''}` : '';
        out.push(`${n} ${t}` + (o ? ` — ${o.model}${c ? ', ' + money(c.amount, c.cur) : ''}${o.supplier ? ', ' + o.supplier : ''}${o.contact ? ' (' + o.contact + ')' : ''}` : sel) +
          ((st.id === 'agreed' || st.id === 'bought') && (u.reqs.length || u.qs.length) ? `  ⚠ не проверено: ${u.reqs.length + u.qs.length}` : ''));
      });
    });
    return out.join('\n');
  }
  function csv(cat, trip) {
    const q = v => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const label = Object.fromEntries(ST.map(x => [x.id, x.label]));
    const rows = [['Поз.', 'Позиция', 'Кол-во', 'Статус', 'Модель', 'Характеристики', 'Цена', 'Валюта', 'Сумма', 'Сумма, $', 'Поставщик', 'Контакт', 'Не проверено', 'Заметка']];
    cat.positions.map(p => [p, entry(trip, cat, p.num), p.num, p.title, lines(cat, trip, p).map(l => l.qty + ' ' + l.unit).join(' + ')])
      .concat((trip.extra || []).map(x => [x, x, x.id, x.name, (x.qty || '') + ' ' + (x.unit || '')])).forEach(([p, e, n, t, qty]) => {
        const o = picked(e) || {}, c = cost(cat, trip, p, e), u = p.lines ? unchecked(p, e) : {reqs: [], qs: []};
        const bs = !T_picked(e) && (e.sel || []).length ? e.sel.map(x => (x.model || x.name) + (x.price != null ? ` ($${x.price} × ${x.qty})` : '')).join('; ') : '';
        rows.push([n, t, qty, label[e.status], o.model || bs, o.spec, o.price, o.cur || (bs ? 'USD' : ''), c ? Math.round(c.amount * 100) / 100 : '', c ? Math.round(c.usd * 100) / 100 : '',
          o.supplier, o.contact, u.reqs.length + u.qs.length || '', [e.note, o.note].filter(Boolean).join('; ')]);
      });
    return '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n');
  }
  const api = {ST, KEY_REQS, newTrip, entry, picked, lines, cost, unchecked, summary, merge, migrate, report, csv, money};
  if (typeof module !== 'undefined') module.exports = api; else root.TRIP = api;
})(this);
