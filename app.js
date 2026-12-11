// UAV v2 — интерфейс сервиса «Конфигуратор».
// Два шага: «1 · База комплектующих» (цены, правки, новые позиции, удаление — общая для всех конфигураций)
// и «2 · Конфигурация БПЛА» (состав партии, схема, масса и ЛТХ, ведомость).
// Раскладка: шапка (состав партии, ЛТХ, итоги, действия); слева — три проекции, геометрия и массовый баланс, разделы;
// справа — выбранный раздел: поиск, варианты, ведомость (или «Масса и ЛТХ»).
// Работает в двух режимах: с сервером (FastAPI, /api/…) и без него (catalog.json рядом, данные в браузере).
{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = q => (Math.round(q * 100) / 100).toLocaleString('ru-RU');
const usd = x => '$' + Number(x).toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const f1 = (x, d = 1) => Number(x).toLocaleString('ru-RU', {minimumFractionDigits: d, maximumFractionDigits: d});
const LS = 'uchur.cfg.current', LS_SAVED = 'uchur.cfg.saved', LS_UI = 'uchur.ui', LS_BASE = 'uchur.base';
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* нет хранилища */ } },
};

let cat = null, api = false, bom = null, afData = null;
let cfg = {params: {}, exclude: [], choices: {}, prices: {}, custom: []};
// База комплектующих — одна на все конфигурации; cfg ссылается на те же объекты (link), конфигурация хранит только свой выбор.
let base = {prices: {}, custom: [], edits: {}, removed: [], variants: {}};
const ui = Object.assign({active: 'all', onlyInc: false, view: 'base', bSec: 'all'}, ls.get(LS_UI, {}));   // active: 'all' | номер раздела | 'mass'
const CFG_KEYS = ['params', 'exclude', 'choices', 'pick', 'airframe'];
const cfgOnly = () => Object.fromEntries(CFG_KEYS.filter(k => cfg[k] !== undefined).map(k => [k, cfg[k]]));
function link() { ['prices', 'custom', 'edits', 'removed', 'variants'].forEach(k => { cfg[k] = base[k]; }); }
// Старые конфигурации хранили цены и добавленные позиции у себя — переносим их в базу, ничего не затирая.
function absorb(c) {
  let n = 0;
  Object.entries(c.prices || {}).forEach(([k, v]) => { if (!(k in base.prices) && v !== null && v !== '') { base.prices[k] = v; n++; } });
  (c.custom || []).forEach(x => { if (!base.custom.some(y => y.id === x.id && y.name === x.name)) {
    const id = base.custom.some(y => y.id === x.id) ? nextId() : x.id; base.custom.push({...x, id}); n++; } });
  return n;
}
function nextId() { return 'Д' + (base.custom.reduce((m, x) => Math.max(m, parseInt(String(x.id).slice(1), 10) || 0), 0) + 1); }
function saveBase() {
  ls.set(LS_BASE, base);
  if (!api) return;
  clearTimeout(saveBase.t);
  saveBase.t = setTimeout(() => fetch('api/base', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(base)}).catch(() => {}), 500);
}
let query = '';

function toast(t, undo) {
  const el = $('#toast');
  el.innerHTML = esc(t) + (undo ? ' <button type="button" id="tUndo">Вернуть</button>' : '');
  el.classList.add('on'); el.classList.toggle('act', !!undo);
  if (undo) $('#tUndo').onclick = () => { undo(); el.classList.remove('on', 'act'); };
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on', 'act'), undo ? 6000 : 2200);
}

async function load() {
  try {
    const r = await fetch('api/catalog');
    if (!r.ok) throw 0;
    cat = await r.json(); api = true;
  } catch (e) {
    const r = await fetch('catalog.json');
    cat = await r.json();
  }
  try { afData = await (await fetch('airframe.json')).json(); } catch (e) { afData = null; }
  $('#mode').textContent = (api ? 'сервер' : 'без сервера — данные в этом браузере') + ' · позиции 01–36 по заявке и ТЗ';
  const saved = ls.get(LS, null);
  cfg = saved || {params: {...cat.base}, exclude: [], choices: {}, pick: {}};
  cfg.pick = cfg.pick || {};
  cfg.params = {...cat.base, ...cfg.params};
  let b = null;
  if (api) { try { const x = await (await fetch('api/base')).json(); if (x && Object.keys(x).length) b = x; } catch (e) { /* офлайн */ } }
  b = b || ls.get(LS_BASE, null);
  base = Object.assign({prices: {}, custom: [], edits: {}, removed: [], variants: {}}, b || {});
  if (!b && saved) absorb(saved);   // переход со старого формата: цены и «Д…» из текущей конфигурации
  saveBase(); link();
  $('#bSec').innerHTML = '<option value="all">Все разделы</option>' + cat.sections.map(x => `<option value="${x.id}">${esc(x.id + '. ' + x.title)}</option>`).join('');
  $('#terms').innerHTML = cat.terms.map(t => `<li>${esc(t)}</li>`).join('');
  $('#onlyInc').checked = ui.onlyInc;
  if (!afData && ui.active === 'mass') ui.active = 'all';
  renderParams();
  if (afData) AF.init(afData, cat, cfg, update); else $('#afV').innerHTML = '<p class="muted">Нет данных борта (airframe.json).</p>';
  update();
  setActive(ui.active);
  setView(ui.view);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---- шапка ----
function renderParams() {
  $('#params').innerHTML = cat.params.map(p => `
    <div class="step"><label for="p_${p.id}">${esc(p.label)}</label>
      <button type="button" data-d="-1" data-p="${p.id}" aria-label="Меньше: ${esc(p.label)}">−</button>
      <input id="p_${p.id}" inputmode="numeric" type="number" min="${p.min}" max="${p.max}" value="${cfg.params[p.id]}">
      <button type="button" data-d="1" data-p="${p.id}" aria-label="Больше: ${esc(p.label)}">+</button></div>`).join('');
}
function setParam(id, v) {
  const p = cat.params.find(x => x.id === id);
  v = Math.min(p.max, Math.max(p.min, parseInt(v, 10) || p.min));
  cfg.params[id] = v; $('#p_' + id).value = v; update();
}

function update() {
  bom = BOM.compute(cat, cfg);
  // масса выбранного варианта (если задана в базе) заменяет массу узла этой позиции в балансе
  cfg.varMass = {};
  bom.rows.forEach(rw => { if (rw.included && rw.lines.length === 1 && rw.lines[0].mass_kg !== null) cfg.varMass[rw.num] = rw.lines[0].mass_kg; });
  ls.set(LS, cfgOnly());
  const s = bom.summary;
  $('#sum').innerHTML = `
    <div><span>Позиций · строк</span><b>${s.positions} · ${s.lines}</b></div><i class="vr"></i>
    <div><span>Сумма по ценам</span><b class="acc">${s.priced ? usd(s.total_usd) : '—'}</b></div>
    <div class="hint">${s.priced ? `по ${s.priced} строкам, без цены ${s.unpriced}` : 'цены — после КП'}</div>`;
  if (afData) {
    AF.refresh();
    const r = AF.result(), over = r.takeoff > r.mtow;
    $('#stats').innerHTML = `
      <button type="button" class="st" data-go="mass"><span>Взлётная масса</span><b class="${over ? 'neg' : ''}">${f1(r.takeoff)} кг <small class="${over ? 'neg' : 'pos'}">/ ${r.mtow} кг · ТЗ ${afData.tz.mtow_tz.join('–')}${r.overTz > 0 ? ` · перевес по ТЗ +${f1(r.overTz, 2)}` : ''}</small></b></button><i class="vr"></i>
      <button type="button" class="st" data-go="mass"><span>Потолок</span><b class="${r.ceiling < afData.tz.ceiling_min ? 'neg' : ''}">${r.ceiling > 8000 ? '> 8 000' : f1(Math.round(r.ceiling / 50) * 50, 0)} м</b></button><i class="vr"></i>
      <button type="button" class="st" data-go="mass"><span>Время полёта</span><b class="${r.endurance.hours < afData.tz.endurance_min ? 'neg' : ''}">${f1(r.endurance.hours)} ч</b></button>`;
  }
  renderTags();
  if (ui.view === 'base') { if (!soft) renderBase(); return; }
  if (ui.active === 'mass') renderRightHead(); else renderRight();
}

// ---- левая колонка: разделы ----
function secCost(id) {
  const rows = bom.rows.filter(r => r.included && (id === 'all' || r.section === id));
  let sum = 0, any = false;
  rows.forEach(r => r.lines.forEach(l => { if (l.cost !== null) { sum += l.cost; any = true; } }));
  return {n: rows.length, sum, any};
}
function renderTags() {
  const chip = (id, label, extra) => `<button type="button" class="tag${String(ui.active) === String(id) ? ' on' : ''}" data-sec="${id}"
    ${id !== 'all' && id !== 'mass' && afData ? `data-zs="${AF.zonesOfSection(String(id)).join(' ')}"` : ''}>${esc(label)} <span>${extra}</span></button>`;
  const all = secCost('all');
  $('#tags').innerHTML = chip('all', 'Все', all.any ? usd(all.sum) : all.n + ' поз.') +
    cat.sections.map(s => { const c = secCost(s.id); return chip(s.id, s.title, c.any ? usd(c.sum) : c.n + ' поз.'); }).join('') +
    (afData ? chip('mass', 'Масса и ЛТХ', f1(AF.result().takeoff) + ' кг') : '');
}
function setActive(a) {
  ui.active = a === 'all' || a === 'mass' ? a : Number(a);
  ls.set(LS_UI, ui);
  const b = $('#rBody'); delete b.dataset.mass;
  renderTags(); renderRight();
  if (afData) AF.setSection(ui.active === 'all' || ui.active === 'mass' ? [] : AF.zonesOfSection(String(ui.active)));
}

// ---- правая колонка ----
function renderRightHead() {
  if (ui.active === 'mass') {
    const r = AF.result();
    $('#rTitle').textContent = 'Масса и ЛТХ борта';
    $('#rPill').innerHTML = `<span>Взлётная: <b class="${r.takeoff > r.mtow ? 'neg' : ''}">${f1(r.takeoff, 2)} кг</b></span><i class="vr"></i><span>Полёт: <b>${f1(r.endurance.hours)} ч</b></span>`;
    return;
  }
  const sec = cat.sections.find(s => s.id === ui.active), c = secCost(ui.active);
  $('#rTitle').textContent = sec ? sec.title : 'Все позиции';
  $('#rPill').innerHTML = `<span>Позиций: <b>${c.n}</b></span><i class="vr"></i><span>Партия: <b class="acc">${c.any ? usd(c.sum) : '—'}</b></span>`;
}

function renderRight() {
  renderRightHead();
  const mass = ui.active === 'mass';
  $('.right .bar').hidden = mass; $('#vars').hidden = mass;
  if (mass) { $('#vars').innerHTML = ''; AF.buildMass($('#rBody')); return; }
  renderVars(); renderList();
}

function match(pos) {
  if (!query) return true;
  const hay = [pos.num, pos.title, pos.tz_title, pos.basis, ...(pos.model || []), ...pos.lines.map(l => l.name),
    ...(pos.reqs || []).map(r => r.param + ' ' + r.value)].join(' ').toLowerCase();
  return query.split(/\s+/).every(w => hay.includes(w));
}

// Варианты раздела: выбор размера (поз. 27) и включение позиций «по решению» (поз. 17).
function renderVars() {
  if (ui.active === 'all') { $('#vars').innerHTML = ''; return; }   // варианты — только внутри раздела
  const secs = cat.sections.filter(s => s.id === ui.active);
  const pos = secs.flatMap(s => s.positions).map(n => cat.positions.find(p => p.num === n)).filter(p => p.choice || p.optional);
  $('#vars').innerHTML = pos.length ? `<div class="vars">${pos.map(p => {
    const row = bom.rows.find(r => r.num === p.num);
    if (p.choice) return `<label class="var"><span>${esc(p.choice.label)} (поз. ${esc(p.num)})</span>
      <select data-choice="${esc(p.choice.id)}">${p.choice.options.map(o => `<option${o === row.choice ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    return `<label class="var sw"><input type="checkbox" data-opt="${esc(p.num)}"${row.included ? ' checked' : ''}> <span>Поз. ${esc(p.num)} — ${esc(p.title)}: в закупке</span></label>`;
  }).join('')}</div>` : '';
}

function qtyText(row) {
  const ls_ = row.lines.filter(l => !l.removed);
  if (ls_.length > 2) return `${ls_.length} строк`;
  return ls_.map(l => `<b>${fmt(l.qty)}</b> ${esc(l.unit)}`).join(' + ');
}
function renderList() {
  const byNum = Object.fromEntries(bom.rows.map(r => [r.num, r]));
  const secs = ui.active === 'all' ? cat.sections : cat.sections.filter(s => s.id === ui.active);
  const body = secs.map(sec => {
    const items = sec.positions.map(n => cat.positions.find(p => p.num === n))
      .concat(cfg.custom.filter(c => c.section === sec.id).map(customPos))
      .filter(match).filter(p => !ui.onlyInc || byNum[p.num].included).filter(p => byNum[p.num].lines.some(l => !l.removed));
    if (!items.length) return '';
    const rows = items.map(pos => {
      const r = byNum[pos.num];
      const cost = r.lines.reduce((s, l) => s + (l.cost ?? 0), 0), anyPrice = r.lines.some(l => l.cost !== null);
      const zs = afData ? AF.zonesOfPos(pos.num).join(' ') : '';
      const live = r.lines.filter(l => !l.removed);
      const sub = live.length > 1 ? live.slice(0, 2).map(l => esc(l.name)).join(' · ') + (live.length > 2 ? ' …' : '') : esc(pos.tz_title || pos.basis || '');
      return `<tr class="pos${r.included ? '' : ' off'}" data-num="${esc(pos.num)}"${zs ? ` data-zs="${zs}"` : ''} tabindex="0">
        <td class="n">${esc(pos.num)}</td>
        <td><div class="t">${esc(pos.title)}${pos.custom ? ' <span class="tag0 v">добавлено</span>' : ''}${/^https?:\/\//i.test(pos.url || '') ? ` <a class="ext" href="${esc(pos.url)}" target="_blank" rel="noopener">ссылка ↗</a>` : ''}${!r.included ? ' <span class="tag0">не закупается</span>' : pos.optional ? ' <span class="tag0">по решению</span>' : ''}${r.choice ? ` <span class="tag0 v">${esc(r.choice)}</span>` : ''}</div>
          <div class="d">${sub}</div>${pickHtml(r)}</td>
        <td class="r q">${qtyText(r)}</td>
        <td class="r c">${anyPrice ? usd(cost) : '<span class="muted">—</span>'}</td></tr>`;
    }).join('');
    return (ui.active === 'all' ? `<tr class="g"><td colspan="4">${esc(sec.id + '. ' + sec.title)}</td></tr>` : '') + rows;
  }).join('');
  $('#rBody').innerHTML = body ? `<table class="bom"><thead><tr><th>Поз.</th><th>Наименование</th><th class="r">Кол-во на партию</th><th class="r">Сумма, $</th></tr></thead><tbody>${body}</tbody></table>`
    : '<p class="muted">Ничего не найдено.</p>';
}

// Выбор варианта (модели) для строк, у которых в базе несколько вариантов: «Модель (характеристики) ($цена)».
const money = x => '$' + Number(x).toLocaleString('ru-RU', {maximumFractionDigits: 2});
function varText(v) { return (v.name || 'без названия') + (v.spec ? ` (${v.spec})` : '') + ` (${v.price === null || v.price === undefined || v.price === '' ? 'цена после КП' : money(v.price)})`; }
function pickHtml(row) {
  const ls_ = row.lines.filter(l => l.nvar > 0 && !l.removed);
  if (!ls_.length) {   // моделей ещё нет — подсказка, где их выбрать
    const pos = cat.positions.find(p => p.num === row.num);
    return pos && tzModels(pos).length ? '<div class="pickh">▸ выбрать модель: ' + tzModels(pos).map(esc).join(' / ') + '</div>' : '';
  }
  return ls_.map(l => `<label class="pick">${row.lines.length > 1 ? `<span>${esc(l.role)}</span>` : ''}
    <select data-pick="${esc(l.key)}" aria-label="Вариант: ${esc(l.role)}">${base.variants[l.key].map(v =>
      `<option value="${esc(v.id)}"${v.id === l.variant ? ' selected' : ''}>${esc(varText(v))}</option>`).join('')}</select></label>`).join('');
}

// Модели из текста ТЗ («Основной — …», «Допустимый аналог — …», «Рекомендуемая модель: …») — подсказки для быстрого добавления.
function tzModels(pos) {
  return (pos.model || []).filter(t => /^(Основн|Допустим|Рекомендуем|Альтернатив)/.test(t) && !/не (выбрана|определена)|по каналам|других (сборщиков|производителей)|производителей КНР|по КП/.test(t.slice(0, 120)))
    .map(t => t.replace(/^[^—:]*[—:]\s*/, '').split(/\s[(—;:]|,|\s(на|или|в исполнении)\s/)[0].trim()).filter(x => x && x.length < 60 && /[A-Za-z0-9]/.test(x));
}
function shLines(pos, row) {
  return row.lines.filter(l => !l.removed).map(l => { const o = pos.lines[Number(l.key.split(':')[1])] || {}; return `<tr>
      <td data-l="Строка">${esc(l.name)}${l.nvar ? `<div class="muted small">${esc(l.role)}</div>` : ''}${o.doc ? `<div class="muted small">в документе: ${esc(o.doc)}</div>` : ''}</td>
      <td class="r" data-l="Кол-во"><b>${fmt(l.qty)}</b> ${esc(l.unit)}</td>
      <td class="r" data-l="Цена за ед., $">${l.nvar ? `${l.price === null ? '—' : usd(l.price)}<div class="muted small">по модели</div>` : `<input inputmode="decimal" data-key="${l.key}" value="${l.price ?? ''}" aria-label="Цена за единицу, $">`}</td>
      <td class="r" data-l="Сумма" data-cost="${l.key}">${l.cost === null ? '' : usd(l.cost)}</td></tr>`; }).join('');
}
function pkBlock(pos, row) {
  const sug = tzModels(pos);
  return row.lines.filter(l => !l.removed).map(l => {
    const vs = base.variants[l.key] || [], have = new Set(vs.map(v => v.name.toLowerCase()));
    const chips = sug.filter(s => !have.has(s.toLowerCase()));
    return `<div class="pk" data-key="${esc(l.key)}">
      ${row.lines.length > 1 ? `<div class="pkl">${esc(l.role)}</div>` : ''}
      ${vs.length ? `<label class="pick big"><span>Выбрано в этой конфигурации</span><select data-pk="${esc(l.key)}">${vs.map(v =>
        `<option value="${esc(v.id)}"${v.id === l.variant ? ' selected' : ''}>${esc(varText(v))}</option>`).join('')}</select></label>
      <table class="pkt"><thead><tr><th></th><th>Модель</th><th>Характеристики</th><th class="r">Цена, $</th><th class="r">кг/борт</th><th></th></tr></thead><tbody>${vs.map((v, i) => `
        <tr data-v="${esc(v.id)}"><td><input type="radio" name="pk${esc(l.key)}" data-pv${v.id === l.variant ? ' checked' : ''} aria-label="Выбрать"></td>
        <td><input class="ci v" data-vf="name" value="${esc(v.name)}" placeholder="Модель"></td>
        <td><input class="ci sp" data-vf="spec" value="${esc(v.spec || '')}" placeholder="характеристики"></td>
        <td class="r"><input class="ci n p" data-vf="price" inputmode="decimal" value="${nv(v.price)}" placeholder="—"></td>
        <td class="r"><input class="ci n" data-vf="mass_kg" inputmode="decimal" value="${nv(v.mass_kg)}" placeholder="·"></td>
        <td class="act">${i ? '<button type="button" class="ib" data-pa="top" title="Сделать моделью по умолчанию">★</button>' : '<span class="muted small" title="по умолчанию">осн.</span>'}<button type="button" class="ib del" data-pa="del" title="Удалить модель">✕</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted small">Моделей пока нет — добавьте вручную или из ТЗ, затем выберите нужную.</p>'}
      <div class="pkb"><button type="button" data-pa="add">+ Модель</button>${chips.map(s => `<button type="button" class="chip" data-pa="sug" data-s="${esc(s)}">+ ${esc(s)} <span class="muted">из ТЗ</span></button>`).join('')}</div>
    </div>`;
  }).join('');
}
function openPos(num, keepScroll) {
  if (cfg.custom.some(c => c.id === num)) return addMenu(num);
  const pos = cat.positions.find(p => p.num === num), row = bom.rows.find(r => r.num === num);
  const reqs = (pos.reqs || []).map(r => `<tr><td data-l="Параметр">${esc(r.param)}</td><td data-l="Требование">${esc(r.value)}</td></tr>`).join('');
  const choice = pos.choice ? `<h3>${esc(pos.choice.label)}</h3><select id="choice">${pos.choice.options.map(o =>
      `<option${o === row.choice ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : '';
  const dlg = $('#sheet'), sc = dlg.querySelector('.sb'), top = keepScroll && sc ? sc.scrollTop : 0;
  $('#sheetBody').innerHTML = `
    <div class="sh"><h2><span class="n">${esc(pos.num)}</span> ${esc(pos.title)}</h2><button type="button" id="close">Закрыть</button></div>
    <div class="sb">
      ${pos.tz_title ? `<p class="muted">${esc(pos.tz_title)}</p>` : ''}
      <p><b>Основание:</b> ${esc(pos.basis)}</p>
      <p><b>Документы:</b> ${esc(pos.refs)}${pos.tz_file ? ` · <span class="muted">${esc(pos.tz_file)}</span>` : ''}</p>
      ${pos.note ? `<div class="note">${esc(pos.note)}</div>` : ''}
      ${pos.optional ? `<label class="sw"><input type="checkbox" id="inc"${row.included ? ' checked' : ''}> Включить в закупку</label>` : ''}
      ${choice}
      <h3>Модель</h3>
      <div id="pkBox">${pkBlock(pos, row)}</div>
      <h3>Количество на партию (${bom.params.board} бортов / ${bom.params.nsu} НСУ / ${bom.params.launcher} катапульт)</h3>
      <table class="stack"><thead><tr><th>Строка</th><th class="r">Кол-во</th><th class="r">Цена за ед., $</th><th class="r">Сумма</th></tr></thead><tbody id="shLines">${shLines(pos, row)}</tbody></table>
      ${(pos.purpose || []).length ? `<h3>Назначение</h3>${pos.purpose.map(t => `<p>${esc(t)}</p>`).join('')}` : ''}
      ${(pos.model || []).length ? `<h3>Модель и аналоги (ТЗ)</h3><ul class="list">${pos.model.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${reqs ? `<h3>Технические требования (ТЗ)</h3><table class="stack"><thead><tr><th>Параметр</th><th>Требование</th></tr></thead><tbody>${reqs}</tbody></table>` : ''}
      ${(pos.open || []).length ? `<h3>Открытые вопросы</h3><ul class="list">${pos.open.map(o => `<li>${esc(o.q)} <span class="muted">— ${esc(o.who)}</span></li>`).join('')}</ul>` : ''}
    </div>`;
  if (!dlg.open) dlg.showModal();
  if (top) dlg.querySelector('.sb').scrollTop = top;
  $('#close').onclick = () => dlg.close();
  const inc = $('#inc');
  if (inc) inc.onchange = () => setOpt(num, inc.checked);
  const ch = $('#choice');
  if (ch) ch.onchange = () => { cfg.choices[pos.choice.id] = ch.value; update(); };
  const cur = () => bom.rows.find(r => r.num === num);
  const lines = () => { $('#shLines').innerHTML = shLines(pos, cur()); };
  const rebuild = () => { update(); openPos(num, true); };
  const body = $('#sheetBody');
  body.oninput = e => {
    const el = e.target;
    if (el.dataset.key) {   // цена строки без моделей
      const v = num_(el.value);
      if (v === null) delete base.prices[el.dataset.key]; else base.prices[el.dataset.key] = v;
      saveBase(); update();
      const l = cur().lines.find(x => x.key === el.dataset.key);
      dlg.querySelector(`[data-cost="${el.dataset.key}"]`).textContent = l.cost === null ? '' : usd(l.cost);
      return;
    }
    if (!el.dataset.vf) return;
    const key = el.closest('.pk').dataset.key, v = base.variants[key].find(x => x.id === el.closest('tr').dataset.v), f = el.dataset.vf;
    v[f] = f === 'name' || f === 'spec' ? el.value.trim() : num_(el.value);
    saveBase(); update(); lines();
    const o = body.querySelector(`select[data-pk="${CSS.escape(key)}"] option[value="${v.id}"]`); if (o) o.textContent = varText(v);
  };
  body.onchange = e => {
    const el = e.target, pk = el.closest('.pk'); if (!pk) return;
    const key = pk.dataset.key;
    if (el.dataset.pk) { cfg.pick[key] = el.value; return rebuild(); }
    if (el.hasAttribute('data-pv')) { cfg.pick[key] = el.closest('tr').dataset.v; return rebuild(); }
  };
  body.onclick = e => {
    const b = e.target.closest('button[data-pa]'); if (!b) return;
    const key = b.closest('.pk').dataset.key, a = b.dataset.pa;
    let vs = base.variants[key];
    if (a === 'add' || a === 'sug') {
      if (!vs || !vs.length) {   // без моделей: текущая строка не становится моделью, если её название — общее (как в каталоге)
        vs = base.variants[key] = [];
        const pr = base.prices[key];
        if (a === 'add' && pr !== undefined) vs.push({id: 'v1', name: cur().lines.find(x => x.key === key).role, spec: '', price: pr, mass_kg: null});
      }
      const id = 'v' + (vs.reduce((m, x) => Math.max(m, parseInt(x.id.slice(1), 10) || 0), 0) + 1);
      vs.push({id, name: a === 'sug' ? b.dataset.s : '', spec: '', price: null, mass_kg: null});
      if (vs.length === 1 || a === 'add') cfg.pick[key] = id;
      saveBase(); rebuild();
      const inp = $(`#pkBox .pk[data-key="${CSS.escape(key)}"] tr[data-v="${id}"] input[data-vf="${a === 'sug' ? 'price' : 'name'}"]`);
      if (inp) { inp.focus(); inp.scrollIntoView({block: 'nearest'}); }
      return;
    }
    const tr = b.closest('tr'), i = vs.findIndex(x => x.id === tr.dataset.v), v = vs[i];
    if (a === 'top') { vs.splice(i, 1); vs.unshift(v); saveBase(); return rebuild(); }
    if (a === 'del') {
      vs.splice(i, 1); if (!vs.length) delete base.variants[key];
      saveBase(); rebuild();
      toast('Модель удалена: ' + (v.name || 'без названия'), () => { const arr = base.variants[key] = base.variants[key] || []; arr.splice(i, 0, v); saveBase(); rebuild(); });
    }
  };
}
const num_ = v => { const t = String(v ?? '').trim(), x = Number(t.replace(',', '.')); return t === '' || isNaN(x) ? null : x; };
function setOpt(num, on) {
  cfg.exclude = cfg.exclude.filter(n => n !== num);
  if (!on) cfg.exclude.push(num);
  update();
}

// ---- комплектующие, добавленные вручную ----
// Позиция «Д1, Д2…»: количество — то же правило, что у каталога (на борт / НСУ / катапульту + на партию).
function customPos(c) {
  return {num: c.id, title: c.name, section: c.section, custom: true, url: c.url, tz_title: c.desc, basis: c.desc || '',
    lines: [{name: c.name}], reqs: [], model: []};
}
function addMenu(id) {
  const c = id ? cfg.custom.find(x => x.id === id) : null, rl = (c && c.rule) || {board: 1};
  const sec = c ? c.section : (typeof ui.active === 'number' ? ui.active : cat.sections[0].id);
  const zones = afData ? afData.zones : [];
  const v = x => x == null ? '' : String(x).replace('.', ',');
  menu(`<h2>${c ? `Комплектующее ${esc(c.id)}` : 'Добавить комплектующее в ведомость'}</h2>
    <form id="addF" class="addf">
      <label class="fld wide"><span>Раздел</span><select id="aSec">${cat.sections.map(s => `<option value="${s.id}"${s.id === sec ? ' selected' : ''}>${esc(s.id + '. ' + s.title)}</option>`).join('')}</select></label>
      <label class="fld wide"><span>Наименование *</span><input id="aName" required value="${esc(c ? c.name : '')}" placeholder="Например: сервопривод отцепа купола"></label>
      <label class="fld wide"><span>Описание / характеристики</span><textarea id="aDesc" rows="2" placeholder="Модель, параметры, примечания по установке">${esc(c ? c.desc : '')}</textarea></label>
      <label class="fld wide"><span>Ссылка на поставщика / артикул</span><input id="aUrl" type="url" inputmode="url" value="${esc(c ? c.url : '')}" placeholder="https://…"></label>
      <div class="q4 wide"><span class="muted small">Количество на партию = на борт × бортов + на НСУ × НСУ + на катапульту × катапульт + на партию</span>
        <label class="fld"><span>На борт</span><input id="aB" inputmode="decimal" value="${v(rl.board)}"></label>
        <label class="fld"><span>На НСУ</span><input id="aN" inputmode="decimal" value="${v(rl.nsu)}"></label>
        <label class="fld"><span>На катапульту</span><input id="aL" inputmode="decimal" value="${v(rl.launcher)}"></label>
        <label class="fld"><span>На партию (фикс.)</span><input id="aF" inputmode="decimal" value="${v(rl.fixed)}"></label></div>
      <label class="fld"><span>Ед. изм.</span><input id="aUnit" value="${esc(c ? c.unit : 'шт.')}"></label>
      <label class="fld"><span>Цена за ед., $</span><input id="aPrice" inputmode="decimal" value="${v(c && c.price)}" placeholder="после КП"></label>
      <label class="fld"><span>Масса на борт, кг</span><input id="aMass" inputmode="decimal" value="${v(c && c.mass_kg)}" placeholder="0 — не на борту"></label>
      ${zones.length ? `<label class="fld"><span>Узел на схеме</span><select id="aZone">${zones.map(z => `<option value="${z.id}"${(c ? c.zone : 'fuselage') === z.id ? ' selected' : ''}>${esc(z.name)}</option>`).join('')}</select></label>` : ''}
      <p class="muted small wide" id="aQty"></p>
      <div class="row wide">${c ? '<button type="button" id="aDel" class="danger">Удалить</button>' : ''}<button type="submit" class="primary">${c ? 'Сохранить' : 'Добавить позицию'}</button></div>
    </form>`);
  const n = s => { const t = $(s).value.trim(), x = Number(t.replace(',', '.')); return t === '' || isNaN(x) ? null : x; };
  const rule = () => { const r = {}; [['board', '#aB'], ['nsu', '#aN'], ['launcher', '#aL'], ['fixed', '#aF']].forEach(([k, s]) => { const x = n(s); if (x) r[k] = x; }); return r; };
  const preview = () => {
    const q = BOM.qty(rule(), bom.params), pr = n('#aPrice');
    $('#aQty').textContent = `На партию ${bom.params.board} / ${bom.params.nsu} / ${bom.params.launcher}: ${fmt(q)} ${$('#aUnit').value || 'шт.'}` + (pr !== null ? ` · сумма ${usd(q * pr)}` : '');
  };
  $('#addF').addEventListener('input', preview); preview();
  $('#addF').onsubmit = e => {
    e.preventDefault();
    const name = $('#aName').value.trim(); if (!name) return;
    const next = nextId();
    const item = {id: c ? c.id : next, section: Number($('#aSec').value), name, desc: $('#aDesc').value.trim(), url: $('#aUrl').value.trim(),
      rule: rule(), unit: $('#aUnit').value.trim() || 'шт.', price: n('#aPrice'), mass_kg: n('#aMass') || 0, zone: $('#aZone') ? $('#aZone').value : 'fuselage'};
    if (c) Object.assign(c, item); else base.custom.push(item);
    saveBase(); $('#menu').close();
    if (ui.view === 'cfg' && ui.active !== 'all' && ui.active !== 'mass' && ui.active !== item.section) setActive(item.section);
    update();
    toast((c ? 'Сохранено: ' : 'Добавлено: ') + item.id + ' — ' + name);
  };
  const d = $('#aDel');
  if (d) d.onclick = () => {
    if (d.dataset.sure !== '1') { d.dataset.sure = '1'; d.textContent = 'Точно удалить?'; return; }
    $('#menu').close(); delCustom(c.id);
  };
}

// ---- сохранение / открытие ----
async function listSaved() {
  if (api) { try { const r = await fetch('api/configs'); if (r.ok) return (await r.json()).map(x => x.name); } catch (e) { /* офлайн */ } }
  return Object.keys(ls.get(LS_SAVED, {}));
}
async function saveAs(name) {
  if (api) {
    const r = await fetch('api/configs/' + encodeURIComponent(name), {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(cfgOnly())});
    if (r.ok) return true;
  }
  const all = ls.get(LS_SAVED, {}); all[name] = cfgOnly(); ls.set(LS_SAVED, all); return true;
}
async function loadSaved(name) {
  if (api) { const r = await fetch('api/configs/' + encodeURIComponent(name)); if (r.ok) return r.json(); }
  return ls.get(LS_SAVED, {})[name];
}
async function delSaved(name) {
  if (api) { const r = await fetch('api/configs/' + encodeURIComponent(name), {method: 'DELETE'}); if (r.ok) return; }
  const all = ls.get(LS_SAVED, {}); delete all[name]; ls.set(LS_SAVED, all);
}
function applyCfg(c) {
  const n = absorb(c); if (n) { saveBase(); toast(`В базу перенесено из конфигурации: ${n}`); }
  cfg = {exclude: [], choices: {}, pick: {}, ...Object.fromEntries(CFG_KEYS.map(k => [k, c[k]]).filter(e => e[1] !== undefined))};
  cfg.params = {...cat.base, ...c.params}; link();
  renderParams(); if (afData) AF.setCfg(cfg); update(); if (ui.active === 'mass') renderRight();
}
function resetCfg() { applyCfg({params: {...cat.base}}); toast('Базовая партия: 10 / 3 / 2'); }

function menu(html) { $('#menuBody').innerHTML = `<div class="menu">${html}<div class="row"><button type="button" id="mClose">Закрыть</button></div></div>`; $('#menu').showModal(); $('#mClose').onclick = () => $('#menu').close(); }

function saveMenu() {
  const p = cfg.params;
  menu(`<h2>Сохранить конфигурацию</h2><div class="row"><input id="mName" value="Партия ${p.board}-${p.nsu}-${p.launcher}" aria-label="Название"><button class="primary" type="button" id="mOk">Сохранить</button></div>`);
  $('#mOk').onclick = async () => { const n = $('#mName').value.trim(); if (!n) return; await saveAs(n); $('#menu').close(); toast('Сохранено: ' + n); };
}
async function loadMenu() {
  const names = await listSaved();
  menu(`<h2>Сохранённые конфигурации</h2>${names.length ? names.map(n => `<div class="it"><span>${esc(n)}</span><span><button type="button" data-open="${esc(n)}">Открыть</button> <button type="button" data-del="${esc(n)}">Удалить</button></span></div>`).join('') : '<p class="muted">Пока нет сохранённых.</p>'}
    <div class="row"><button type="button" id="mReset">Сбросить к базовой партии</button></div>`);
  $('#menuBody').querySelectorAll('[data-open]').forEach(b => b.onclick = async () => {
    const c = await loadSaved(b.dataset.open); if (!c) return;
    applyCfg(c); $('#menu').close(); toast('Открыто: ' + b.dataset.open);
  });
  $('#menuBody').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await delSaved(b.dataset.del); loadMenu(); });
  $('#mReset').onclick = () => { resetCfg(); $('#menu').close(); };
}

function tsv() {
  const p = bom.params, out = [[`UAV — ведомость партии: ${p.board} бортов, ${p.nsu} НСУ, ${p.launcher} катапульт`],
    ['Поз.', 'Позиция', 'Строка', 'Кол-во', 'Ед.', 'Цена за ед., $', 'Сумма, $']];
  bom.rows.filter(r => r.included).forEach(r => r.lines.filter(l => !l.removed).forEach(l => out.push([r.num, r.title, l.name, fmt(l.qty), l.unit, l.price ?? '', l.cost === null ? '' : fmt(l.cost)])));
  out.push([]); out.push(['Итого по строкам с ценой, $', fmt(bom.summary.total_usd), `без цены: ${bom.summary.unpriced}`]);
  return out.map(r => r.join('\t')).join('\n');
}
function exportMenu() {
  menu(`<h2>Экспорт ведомости</h2>
    <p class="muted">Таблица вставляется в Excel / Numbers / Google Таблицы.</p>
    <div class="row"><button class="primary" type="button" id="mCopy">Копировать таблицу</button>${api ? '<button type="button" id="mCsv">Скачать CSV</button>' : ''}</div>`);
  $('#mCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(tsv()); toast('Таблица скопирована'); $('#menu').close(); }
    catch (e) { toast('Копирование запрещено браузером'); }
  };
  const b = $('#mCsv');
  if (b) b.onclick = async () => {
    const r = await fetch('api/export.csv', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(cfg)});
    const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
    a.href = url; a.download = 'uchur_bom.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
}

// ---- шаг 1: база комплектующих ----
// Компактная таблица: всё правится прямо в строке и сохраняется сразу; удаление — с «Вернуть» во всплывающей подсказке.
// Строки каталога 01–36 не меняются в catalog.json: правки и удаление хранятся в базе (edits / removed), ↺ возвращает исходное.
let bQuery = '';
const RK = ['board', 'nsu', 'launcher', 'fixed'];
const RL = {board: 'на борт', nsu: 'на НСУ', launcher: 'на катапульту', fixed: 'на партию сверх'};
const num = v => { const t = String(v ?? '').trim(), x = Number(t.replace(',', '.')); return t === '' || isNaN(x) ? null : x; };
const nv = v => v === null || v === undefined || v === '' ? '' : String(v).replace('.', ',');
const cleanRule = r => Object.fromEntries(RK.filter(k => Number(r[k])).map(k => [k, Number(r[k])]));
const sameRule = (a, b) => JSON.stringify(cleanRule(a || {})) === JSON.stringify(cleanRule(b || {}));
function origLine(key) { const [n, i] = key.split(':'); const p = cat.positions.find(x => x.num === n); return p && p.lines[Number(i)]; }

function setView(v) {
  ui.view = v === 'cfg' ? 'cfg' : 'base'; ls.set(LS_UI, ui);
  document.body.dataset.view = ui.view;
  document.querySelectorAll('#tabs [data-view]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === ui.view)));
  update();
  if (ui.view === 'cfg') { if (afData) AF.refresh(true); setActive(ui.active); }
  window.scrollTo(0, 0);
}

function baseMatch(pos, row) {
  if (!bQuery) return true;
  const hay = [pos.num, pos.title, pos.tz_title, ...row.lines.map(l => l.role + ' ' + (base.variants[l.key] || []).map(v => v.name + ' ' + v.spec).join(' '))].join(' ').toLowerCase();
  return bQuery.split(/\s+/).every(w => hay.includes(w));
}
function lineHtml(pos, row, l, i, c) {
  const o = c ? null : origLine(l.key), e = c ? {} : (base.edits[l.key] || {});
  const rule = c ? (c.rule || {}) : (e.rule || o.rule);
  const multi = row.lines.length > 1, gone = l.removed;
  const price = c ? c.price : l.price, hasV = l.nvar > 0;
  const ru = RK.map(k => `<td class="r"><input class="ci n" data-f="${k}" inputmode="decimal" value="${nv(rule[k])}" placeholder="·" aria-label="${RL[k]}"${gone ? ' disabled' : ''}></td>`).join('');
  return `<tr class="ln${gone ? ' gone' : ''}${l.edited ? ' ed' : ''}${row.included ? '' : ' off'}" data-key="${esc(l.key)}" data-num="${esc(pos.num)}"${c ? ` data-c="${esc(c.id)}"` : ''}>
    <td class="n">${multi ? '' : esc(pos.num)}</td>
    <td class="nm"><input class="ci t" data-f="name" value="${esc(l.role)}" aria-label="Наименование"${gone ? ' disabled' : ''}${o ? ` title="${esc(pos.title + (o.name !== l.name ? ' · в каталоге: ' + o.name : ''))}"` : ''}>${c ? '<span class="tag0 v">новая</span>' : ''}${l.edited ? '<span class="tag0 e">изменено</span>' : ''}${gone ? '<span class="tag0">убрано</span>' : ''}</td>
    <td><input class="ci u" data-f="unit" value="${esc(l.unit)}" aria-label="Ед. изм."${gone ? ' disabled' : ''}></td>
    ${ru}
    <td class="r q">${fmt(l.qty)}</td>
    <td class="r pv">${hasV ? pvHtml(l) : `<input class="ci n p" data-f="price" inputmode="decimal" value="${nv(price)}" placeholder="—" aria-label="Цена за ед., $"${gone ? ' disabled' : ''}>`}</td>
    <td class="r s">${l.cost === null || gone ? '<span class="muted">—</span>' : usd(l.cost)}</td>
    <td class="r">${c ? `<input class="ci n" data-f="mass_kg" inputmode="decimal" value="${nv(c.mass_kg || '')}" placeholder="·" aria-label="Масса на борт, кг">` : ''}</td>
    <td class="act">${actHtml(l, c, multi)}</td></tr>` + (gone ? '' : varRows(l, pos));
}
const pvHtml = l => `<span class="muted" title="цена выбранного варианта">${l.price === null ? '—' : nv(l.price)}</span>`;
function varRows(l, pos) {
  return (base.variants[l.key] || []).map((v, i) => {
    const sel = v.id === l.variant, pr = num(v.price);
    return `<tr class="vr${sel ? ' sel' : ''}" data-key="${esc(l.key)}" data-v="${esc(v.id)}" data-num="${esc(pos.num)}">
      <td class="n"></td>
      <td class="nm"><button type="button" class="vm" data-a="vpick" title="${sel ? 'Выбран в текущей конфигурации' : 'Выбрать в текущей конфигурации'}" aria-label="Выбрать вариант">${sel ? '●' : '○'}</button><input class="ci v" data-vf="name" value="${esc(v.name)}" placeholder="Модель" aria-label="Модель"><input class="ci sp" data-vf="spec" value="${esc(v.spec || '')}" placeholder="характеристики" aria-label="Характеристики"></td>
      <td colspan="5" class="muted small">${i === 0 ? 'вариант по умолчанию' : 'вариант ' + (i + 1)}</td>
      <td class="r q"></td>
      <td class="r"><input class="ci n p" data-vf="price" inputmode="decimal" value="${nv(v.price)}" placeholder="—" aria-label="Цена варианта, $"></td>
      <td class="r s">${pr === null ? '<span class="muted">—</span>' : usd(Math.round(pr * l.qty * 100) / 100)}</td>
      <td class="r"><input class="ci n" data-vf="mass_kg" inputmode="decimal" value="${nv(v.mass_kg)}" placeholder="·" aria-label="Масса на борт, кг" title="масса на борт, кг — заменит массу узла в балансе"></td>
      <td class="act">${i ? '<button type="button" class="ib" data-a="vtop" title="Сделать вариантом по умолчанию" aria-label="Сделать вариантом по умолчанию">★</button>' : ''}<button type="button" class="ib del" data-a="vdel" title="Удалить вариант" aria-label="Удалить вариант">✕</button></td></tr>`;
  }).join('');
}
function actHtml(l, c, multi) {
  const addV = `<button type="button" class="ib" data-a="var" title="Добавить вариант (модель) — будет выбираться в конфигурации" aria-label="Добавить вариант">⊕</button>`;
  const det = multi ? '' : `<button type="button" class="ib" data-a="det" title="Карточка позиции" aria-label="Карточка позиции">✎</button>`;
  if (l.removed) return `<button type="button" class="ib" data-a="res" title="Вернуть строку" aria-label="Вернуть строку">↺</button>`;
  return addV + det + (l.edited ? `<button type="button" class="ib" data-a="res" title="Вернуть значения каталога" aria-label="Вернуть значения каталога">↺</button>` : '') +
    `<button type="button" class="ib del" data-a="del" title="${c ? 'Удалить позицию' : 'Убрать строку из базы'}" aria-label="Удалить">✕</button>`;
}
function renderBase() {
  if (!bom) return;
  const byNum = Object.fromEntries(bom.rows.map(r => [r.num, r]));
  const secs = ui.bSec === 'all' ? cat.sections : cat.sections.filter(s => s.id === ui.bSec);
  $('#bSec').value = String(ui.bSec);
  const body = secs.map(sec => {
    const items = sec.positions.map(n => [cat.positions.find(p => p.num === n), null])
      .concat(base.custom.filter(c => c.section === sec.id).map(c => [customPos(c), c]))
      .filter(([p]) => baseMatch(p, byNum[p.num]));
    if (!items.length) return '';
    let sum = 0;
    const rows = items.map(([pos, c]) => {
      const row = byNum[pos.num];
      row.lines.forEach(l => { if (!l.removed && row.included && l.cost !== null) sum += l.cost; });
      const head = row.lines.length > 1 ? `<tr class="ph" data-num="${esc(pos.num)}"><td class="n">${esc(pos.num)}</td><td colspan="10">${esc(pos.title)}${row.included ? '' : ' <span class="tag0">не закупается</span>'}</td>
        <td class="act"><button type="button" class="ib" data-a="det" title="Карточка позиции" aria-label="Карточка позиции">✎</button></td></tr>` : '';
      return head + row.lines.map((l, i) => lineHtml(pos, row, l, i, c)).join('');
    }).join('');
    return `<tr class="g"><td colspan="12">${esc(sec.id + '. ' + sec.title)}<span>${sum ? usd(sum) : ''}</span></td></tr>` + rows;
  }).join('');
  const p = bom.params;
  $('#bTable').innerHTML = body ? `<table class="base"><thead><tr><th>Поз.</th><th>Наименование</th><th>Ед.</th>
    <th class="r" title="на один борт">Борт</th><th class="r" title="на одну НСУ">НСУ</th><th class="r" title="на одну катапульту">Кат.</th><th class="r" title="на партию сверх расчёта">+Партия</th>
    <th class="r" title="${p.board} бортов / ${p.nsu} НСУ / ${p.launcher} катапульт">Кол-во</th><th class="r">Цена, $</th><th class="r">Сумма, $</th><th class="r" title="масса на борт — для новых позиций">кг</th><th></th></tr></thead>
    <tbody>${body}</tbody></table>` : '<p class="muted">Ничего не найдено.</p>';
  baseSum();
}
function baseSum() {
  const s = bom.summary, gone = base.removed.length, ed = Object.keys(base.edits).length;
  $('#bInfo').innerHTML = `<span>Строк: <b>${s.lines}</b></span><i class="vr"></i><span>с ценой <b>${s.priced}</b> · без цены <b>${s.unpriced}</b></span><i class="vr"></i>
    <span>Партия ${bom.params.board}/${bom.params.nsu}/${bom.params.launcher}: <b class="acc">${s.priced ? usd(s.total_usd) : '—'}</b></span>` +
    (base.custom.length || ed || gone ? `<i class="vr"></i><span class="muted">новых ${base.custom.length} · изменено ${ed} · убрано ${gone}</span>` : '');
}
function refreshRow(tr) {
  const row = bom.rows.find(r => r.num === tr.dataset.num), l = row && row.lines.find(x => x.key === tr.dataset.key);
  if (!l) return;
  tr.querySelector('.q').textContent = fmt(l.qty);
  tr.querySelector('.s').innerHTML = l.cost === null ? '<span class="muted">—</span>' : usd(l.cost);
  if (l.nvar) tr.querySelector('.pv').innerHTML = pvHtml(l);
  document.querySelectorAll(`#bTable tr.vr[data-key="${CSS.escape(l.key)}"]`).forEach(vt => {
    const v = (base.variants[l.key] || []).find(x => x.id === vt.dataset.v), pr = v ? num(v.price) : null;
    vt.querySelector('.s').innerHTML = pr === null ? '<span class="muted">—</span>' : usd(Math.round(pr * l.qty * 100) / 100);
  });
  if (!tr.dataset.c && tr.classList.contains('ed') !== l.edited) {
    tr.classList.toggle('ed', l.edited);
    const nm = tr.querySelector('.nm'), t = nm.querySelector('.tag0.e');
    if (l.edited && !t) nm.insertAdjacentHTML('beforeend', '<span class="tag0 e">изменено</span>'); else if (!l.edited && t) t.remove();
    tr.querySelector('.act').innerHTML = actHtml(l, null, row.lines.length > 1);
  }
  baseSum();
}
function setEdit(key, f, v) {
  const o = origLine(key), e = Object.assign({}, base.edits[key]);
  const same = f === 'rule' ? sameRule(v, o.rule) : (v === '' || v === o[f]);
  if (same) delete e[f]; else e[f] = v;
  if (Object.keys(e).length) base.edits[key] = e; else delete base.edits[key];
}
let soft = false;
function onBaseInput(e) {
  if (e.target.dataset.vf) return onVarInput(e.target);
  const el = e.target, tr = el.closest('tr.ln'), f = el.dataset.f;
  if (!tr || !f) return;
  const key = tr.dataset.key, c = tr.dataset.c ? base.custom.find(x => x.id === tr.dataset.c) : null;
  if (f === 'price') {
    const v = num(el.value);
    if (c) c.price = v; else if (v === null) delete base.prices[key]; else base.prices[key] = v;
  } else if (f === 'name' || f === 'unit') {
    const v = el.value.trim();
    if (c) c[f] = v || (f === 'unit' ? 'шт.' : c[f]); else setEdit(key, f, v);
  } else if (RK.includes(f)) {
    const r = {}; tr.querySelectorAll('input[data-f]').forEach(x => { if (RK.includes(x.dataset.f)) { const v = num(x.value); if (v) r[x.dataset.f] = v; } });
    if (c) c.rule = r; else setEdit(key, 'rule', r);
  } else if (f === 'mass_kg' && c) c.mass_kg = num(el.value) || 0;
  saveBase();
  soft = true; update(); soft = false;
  refreshRow(tr);
}
function onVarInput(el) {
  const tr = el.closest('tr.vr'), key = tr.dataset.key, v = (base.variants[key] || []).find(x => x.id === tr.dataset.v), f = el.dataset.vf;
  if (!v) return;
  v[f] = f === 'name' || f === 'spec' ? el.value.trim() : num(el.value);
  saveBase();
  soft = true; update(); soft = false;
  const lt = $(`#bTable tr.ln[data-key="${CSS.escape(key)}"]`); if (lt) refreshRow(lt);
}
function addVariant(key, c) {
  let vs = base.variants[key];
  if (!vs || !vs.length) {   // первый вариант — текущая строка как есть
    const l = bom.rows.flatMap(r => r.lines).find(x => x.key === key);
    const pr = c ? c.price : base.prices[key];
    vs = base.variants[key] = [{id: 'v1', name: l ? l.role : '', spec: '', price: pr === undefined ? null : pr, mass_kg: null}];
  }
  const id = 'v' + (vs.reduce((m, x) => Math.max(m, parseInt(x.id.slice(1), 10) || 0), 0) + 1);
  vs.push({id, name: '', spec: '', price: null, mass_kg: null});
  saveBase(); update();
  const inp = $(`#bTable tr.vr[data-key="${CSS.escape(key)}"][data-v="${id}"] input.v`);
  if (inp) { inp.focus(); inp.scrollIntoView({block: 'nearest'}); }
}
function onBaseChange(e) {   // после ввода — привести вид поля к сохранённому значению
  const el = e.target;
  if (el.dataset.vf === 'price' || el.dataset.vf === 'mass_kg') { const v = num(el.value); el.value = v === null ? '' : nv(v); return; }
  const tr = el.closest('tr.ln');
  if (!tr || el.dataset.f === 'name' || el.dataset.f === 'unit') return;
  const v = num(el.value); el.value = v ? nv(v) : (el.dataset.f === 'price' && v === 0 ? '0' : '');
}
function onBaseClick(e) {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const tr = b.closest('tr'), n = tr.dataset.num, key = tr.dataset.key, cid = tr.dataset.c;
  if (b.dataset.a === 'det') return cid ? addMenu(cid) : openPos(n);
  if (b.dataset.a === 'var') return addVariant(key, cid ? base.custom.find(x => x.id === cid) : null);
  if (tr.classList.contains('vr')) {
    const vs = base.variants[key], i = vs.findIndex(x => x.id === tr.dataset.v), v = vs[i];
    if (b.dataset.a === 'vpick') { cfg.pick[key] = v.id; update(); return toast('В конфигурации выбрано: ' + (v.name || 'вариант')); }
    if (b.dataset.a === 'vtop') { vs.splice(i, 1); vs.unshift(v); saveBase(); update(); return toast('По умолчанию: ' + (v.name || 'вариант')); }
    if (b.dataset.a === 'vdel') {
      vs.splice(i, 1); if (!vs.length) delete base.variants[key];
      saveBase(); update();
      return toast('Вариант удалён: ' + (v.name || 'без названия'), () => { const a = base.variants[key] = base.variants[key] || []; a.splice(i, 0, v); saveBase(); update(); });
    }
  }
  if (b.dataset.a === 'del') {
    if (cid) return delCustom(cid);
    const name = tr.querySelector('input.t').value;
    base.removed.push(key); saveBase(); update();
    toast('Убрано из базы: ' + name, () => { base.removed.splice(base.removed.indexOf(key), 1); saveBase(); update(); });
  }
  if (b.dataset.a === 'res') {
    const i = base.removed.indexOf(key);
    if (i >= 0) { base.removed.splice(i, 1); saveBase(); update(); return toast('Строка возвращена'); }
    const old = base.edits[key]; delete base.edits[key]; saveBase(); update();
    toast('Возвращены значения каталога', () => { base.edits[key] = old; saveBase(); update(); });
  }
}
function delCustom(id) {
  const i = base.custom.findIndex(x => x.id === id); if (i < 0) return;
  const c = base.custom[i], wasEx = cfg.exclude.includes(id);
  base.custom.splice(i, 1); cfg.exclude = cfg.exclude.filter(x => x !== id);
  saveBase(); update();
  toast(`Удалено: ${c.id} — ${c.name}`, () => { base.custom.splice(i, 0, c); if (wasEx) cfg.exclude.push(id); saveBase(); update(); });
}
function newCustom() {
  const sec = ui.bSec === 'all' ? cat.sections[cat.sections.length - 1].id : ui.bSec;
  const c = {id: nextId(), section: sec, name: 'Новая позиция', desc: '', url: '', rule: {board: 1}, unit: 'шт.', price: null, mass_kg: 0, zone: 'fuselage'};
  base.custom.push(c); saveBase();
  bQuery = ''; $('#bq').value = '';
  update();
  const inp = $(`#bTable tr[data-c="${c.id}"] input.t`);
  if (inp) { inp.scrollIntoView({block: 'center'}); inp.focus(); inp.select(); }
  toast(`${c.id} добавлена в раздел ${sec}. Раздел, описание и ссылка — в ✎`);
}

// ---- события ----
$('#params').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) setParam(b.dataset.p, cfg.params[b.dataset.p] + Number(b.dataset.d)); });
$('#params').addEventListener('change', e => { if (e.target.id?.startsWith('p_')) setParam(e.target.id.slice(2), e.target.value); });
$('#stats').addEventListener('click', e => { if (e.target.closest('[data-go]')) setActive('mass'); });
$('#tags').addEventListener('click', e => { const b = e.target.closest('[data-sec]'); if (b) setActive(b.dataset.sec); });
$('#rBody').addEventListener('change', e => { const t = e.target; if (t.dataset.pick) { cfg.pick[t.dataset.pick] = t.value; update(); toast('Выбрано: ' + t.selectedOptions[0].text); } });
$('#rBody').addEventListener('click', e => { if (e.target.closest('a, .pick')) return; const p = e.target.closest('tr.pos'); if (p) openPos(p.dataset.num); });
$('#rBody').addEventListener('keydown', e => { if (e.target.closest('.pick')) return; const p = e.target.closest('tr.pos'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPos(p.dataset.num); } });
$('#vars').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.choice) { cfg.choices[t.dataset.choice] = t.value; update(); }
  if (t.dataset.opt) setOpt(t.dataset.opt, t.checked);
});
$('#q').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); renderList(); });
$('#onlyInc').addEventListener('change', e => { ui.onlyInc = e.target.checked; ls.set(LS_UI, ui); renderList(); });
$('#bAdd').onclick = () => { if (typeof ui.active === 'number') ui.bSec = ui.active; setView('base'); };
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
$('#bq').addEventListener('input', e => { bQuery = e.target.value.trim().toLowerCase(); renderBase(); });
$('#bSec').addEventListener('change', e => { ui.bSec = e.target.value === 'all' ? 'all' : Number(e.target.value); ls.set(LS_UI, ui); renderBase(); });
$('#bNew').onclick = newCustom;
$('#bNext').onclick = () => setView('cfg');
$('#bTable').addEventListener('input', onBaseInput);
$('#bTable').addEventListener('change', onBaseChange);
$('#bTable').addEventListener('click', onBaseClick);
$('#bTable').addEventListener('focusin', e => { if (e.target.matches('input.ci')) e.target.select(); });
$('#bSave').onclick = saveMenu;
$('#bLoad').onclick = loadMenu;
$('#bExport').onclick = exportMenu;
$('#bReset').onclick = resetCfg;
$('#sheet').addEventListener('close', () => { if (ui.view === 'base') renderBase(); else if (ui.active !== 'mass') renderList(); });

load().catch(e => { $('#rBody').innerHTML = '<p class="muted">Не удалось загрузить каталог.</p>'; console.error(e); });
}
