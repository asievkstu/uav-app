// UAV — закупка в поездке. Один экран: список позиций со статусом → карточка: что брать, что проверить у продавца,
// предложения (модель, цена, поставщик). Всё хранится в телефоне (localStorage), работает без интернета.
// Инженерная часть (база, конфигурация, масса, ЛТХ, чертежи) — eng.html.
{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = v => { const t = String(v ?? '').trim().replace(/\s/g, ''), x = Number(t.replace(',', '.')); return t === '' || isNaN(x) ? null : x; };
const nv = v => v === null || v === undefined || v === '' ? '' : String(v).replace('.', ',');
const fq = q => (Math.round(q * 100) / 100).toLocaleString('ru-RU');
const T = TRIP, LS = 'uchur.trip.v1', LS_BAK = 'uchur.trip.bak', LS_UI = 'uchur.buy.ui';
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
const STL = Object.fromEntries(T.ST.map(s => [s.id, s]));
let cat = null, trip = null, open = null, af = null, v1 = null;   // v1 — база комплектующих v1 (base_v1.json)
const ui = Object.assign({f: 'open', q: '', g: 'all', vw: 'side', view: 'pick'}, ls.get(LS_UI, {}));   // f: open | all | bought; g: группа
delete ui.rOpen; delete ui.rf;   // остатки удалённой вкладки «Отчёт ТЗ»
if (!['open', 'all', 'bought'].includes(ui.f)) ui.f = 'open';
// Группы для закупщика — по узлам борта и наземной части; zones — узлы на чертеже (пусто — наземное).
const GROUPS = [
  {id: 'eng', name: 'ДВС и винт', pos: ['13', '27', '31'], zones: ['engine']},
  {id: 'nav', name: 'Автопилот и навигация', pos: ['01', '02', '03', '04', '05', '06', '07'], zones: ['avionics', 'servos']},
  {id: 'comm', name: 'Связь', pos: ['08', '09', '10', '11'], zones: ['comms']},
  {id: 'pay', name: 'Целевая нагрузка (камера)', pos: ['12'], zones: ['payload']},
  {id: 'pwr', name: 'Топливо и питание', pos: ['14', '15', '32'], zones: ['fuel', 'power']},
  {id: 'heat', name: 'Обогрев', pos: ['16', '17'], zones: ['ice']},
  {id: 'rec', name: 'Спасение (парашют, подушка)', pos: ['19', '20'], zones: ['recovery']},
  {id: 'air', name: 'Планер', pos: ['28', '29', '30'], zones: ['wing', 'fuselage', 'tail']},
  {id: 'wire', name: 'Проводка и маркировка', pos: ['23', '24', '25'], zones: ['wiring']},
  {id: 'gcs', name: 'НСУ, катапульта, кейсы', pos: ['18', '21', '22', '33', '34', '35'], zones: ['gcs', 'launcher', 'cases', 'refuel']},
  {id: 'kb', name: 'Оснащение КБ', pos: ['26', '36'], zones: ['kbstand', 'kbtool']},
  {id: 'extra', name: 'Дополнительно', pos: [], zones: []},
];
const G = Object.fromEntries(GROUPS.map(g => [g.id, g]));
// место позиции в общем порядке категорий (ДВС, автопилот, связь, камера, …) — для сортировки магазинов и строк
const POS_ORD = Object.fromEntries(GROUPS.flatMap(g => g.pos).map((n, i) => [n, i]));
const posOrd = n => POS_ORD[n] ?? 900 + (parseInt(n, 10) || 0);
const groupOf = n => (GROUPS.find(g => g.pos.includes(n)) || G.extra).id;
function zonesOfPos(n) {   // как в инженерной части: узлы из airframe.json (items.pos, pos_zones)
  if (!af) return [];
  const z = new Set(), k = parseInt(n, 10);
  af.items.forEach(i => { const m = String(i.pos).split(/[–-]/).map(x => parseInt(x, 10)); if (m[0] && k >= m[0] && k <= (m[1] || m[0])) z.add(i.zone); });
  ((af.pos_zones || {})[n] || []).forEach(x => z.add(x));
  if (groupOf(n) === 'gcs' || groupOf(n) === 'kb') z.clear();
  (POS_Z[n] || []).forEach(x => z.add(x));
  return [...z];
}
// наземные узлы и обогрев — на схеме, но не в airframe.json (массы борта)
const POS_Z = {'16': ['ice'], '17': ['ice'], '18': ['launcher'], '21': ['gcs'], '33': ['gcs'], '22': ['cases'], '34': ['cases'], '35': ['refuel'], '26': ['kbstand'], '36': ['kbtool']};
const GROUND_Z = ['gcs', 'launcher', 'cases', 'refuel', 'kbstand', 'kbtool'];
const ZN_X = {gcs: 'НСУ', launcher: 'Катапульта', cases: 'Транспортные кейсы', refuel: 'Заправочное оборудование', kbstand: 'Стенд испытаний ДВС', kbtool: 'Инструмент и рабочие места КБ', ice: 'Обогрев и ПОС'};
const zoneName = id => ((af && af.zones.find(z => z.id === id)) || {name: ZN_X[id] || id}).name;

function toast(t, undo) {
  const el = $('#toast');
  el.innerHTML = esc(t) + (undo ? ' <button type="button" id="tUndo">Вернуть</button>' : '');
  el.className = 'on' + (undo ? ' act' : '');
  if (undo) $('#tUndo').onclick = () => { undo(); el.className = ''; };
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.className = ''; }, Math.max(undo ? 6000 : 2200, String(t).length * 55));   // длинное — дольше
}
function save() { trip.updated = Date.now(); if (!ls.set(LS, trip)) toast('Не удалось сохранить в телефоне — сделайте резервную копию'); }
function touch(e) { e.ts = Date.now(); save(); }

async function load() {
  try { const r = await fetch('api/catalog'); if (!r.ok) throw 0; cat = await r.json(); }
  catch (e) { cat = await (await fetch('catalog.json')).json(); }
  try { af = await (await fetch('airframe.json')).json(); } catch (e) { af = null; }
  try { v1 = await (await fetch('base_v1.json')).json(); } catch (e) { v1 = null; }
  trip = ls.get(LS, null);
  if (!trip) {   // первый запуск: переносим модели и выбор из прежнего конфигуратора (если были)
    trip = T.migrate(T.newTrip(cat), cat, ls.get('uchur.base', null), ls.get('uchur.cfg.current', null));
    save();
  } else ls.set(LS_BAK, trip);   // снимок при каждом запуске
  trip.extra = trip.extra || [];
  trip.baseAdd = trip.baseAdd || []; dbApply();
  await phLoad();   // свои фото из IndexedDB   // модели, добавленные в базу через DeepSeek
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!trip.one) { trip.params = {board: 1, nsu: 1, launcher: 1}; trip.one = true; save(); }   // считаем на 1 шт.
  ensureSel();
  setView(ui.view);
  // напоминание: данные только в этом устройстве — копия не реже раза в день, если что-то менялось
  if (trip.updated && (!trip.backup || trip.updated - trip.backup > 864e5) && Date.now() - (trip.backup || 0) > 864e5)
    setTimeout(() => toast(inFrame ? 'Давно не было резервной копии: «⋯» → «Скопировать копию» → вставить в «Заметки»' : 'Давно не было резервной копии: «⋯» → «Сохранить копию (файл)» → «Сохранить в Файлы»'), 1500);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---- список ----
const items = () => cat.positions.map(p => ({p, e: T.entry(trip, cat, p.num), n: p.num, t: p.title, sec: groupOf(p.num)}))
  .concat(trip.extra.map(x => ({p: x, e: x, n: x.id, t: x.name, sec: 'extra'})));
function costText(it) {
  const c = T.cost(cat, trip, it.p, it.e);
  return c ? T.money(c.amount, c.cur) : '';
}
function qtyText(it) {
  if (!it.p.lines) return `${fq(Number(it.p.qty) || 0)} ${esc(it.p.unit || 'шт.')}`;
  const ls_ = T.lines(cat, trip, it.p);
  return ls_.length === 1 ? `${fq(ls_[0].qty)} ${esc(ls_[0].unit)}` : `${ls_.length} строк`;
}
function renderHead() {
  const s = T.summary(cat, trip);
  $('#hBought').textContent = `Куплено ${s.bought} из ${s.need}`;
  const pp = trip.params, is1 = pp.board === 1 && pp.nsu === 1 && pp.launcher === 1;
  $('#hSum').textContent = s.usd ? `${is1 ? 'На 1 шт.' : `На ${pp.board} бортов`}: ${T.money(s.usd, 'USD', 0)} · ≈ ${T.money(s.cny, 'CNY', 0)}` : '';
  $('#hSum').title = '1 борт, 1 НСУ, 1 катапульта, оснастка';
  $('#hBar').innerHTML = ['bought', 'agreed', 'search'].map(k => `<i class="s-${k}" style="width:${s.need ? s.by[k] / s.need * 100 : 0}%"></i>`).join('');
  const chips = [['open', 'Не куплено', s.need - s.bought], ['all', 'Все', ''], ['bought', 'Куплено', s.bought]];
  $('#chips').innerHTML = chips.map(([id, l, n]) => `<button type="button" class="${ui.f === id ? 'on' : ''}" data-f="${id}" aria-pressed="${ui.f === id}">${esc(l)}${n !== '' ? ' ' + n : ''}</button>`).join('');
  renderGroups(); renderPlane();
}
// «01–07» для подряд идущих номеров, иначе «13, 27, 31»
const numsText = ps => ps.every((n, i) => !i || Number(n) === Number(ps[i - 1]) + 1) && ps.length > 2 ? ps[0] + '–' + ps[ps.length - 1] : ps.join(', ');
function renderGroups() {
  const all = items();
  const gs = GROUPS.filter(g => g.id !== 'extra' || trip.extra.length);
  const need = all.filter(it => it.e.status !== 'skip'), got = need.filter(it => it.e.status === 'bought');
  $('#groups').innerHTML = `<button type="button" class="grp${ui.g === 'all' ? ' on' : ''}" data-g="all"><b>Все узлы</b><i>${got.length}/${need.length}</i></button>` +
    gs.map(g => {
      const its = all.filter(it => it.sec === g.id), nd = its.filter(it => it.e.status !== 'skip'), gt = nd.filter(it => it.e.status === 'bought');
      return `<button type="button" class="grp${ui.g === g.id ? ' on' : ''}${nd.length && gt.length === nd.length ? ' done' : ''}" data-g="${g.id}"${g.zones.length ? ` data-zs="${g.zones.join(' ')}"` : ''}>
        <b>${esc(g.name)}</b>${g.pos.length ? `<span>${numsText(g.pos).length > 12 ? numsText(g.pos.slice(0, 2)) + '…' : numsText(g.pos)}</span>` : ''}<i title="куплено">${gt.length}/${nd.length}</i></button>`;
    }).join('');
}
function paintZones(root, active, hover) {
  root.querySelectorAll('[data-z]').forEach(el => {
    el.classList.toggle('is-active', active.includes(el.dataset.z));
    el.classList.toggle('is-hover', (hover || []).includes(el.dataset.z));
  });
}
function renderPlane(hover) {
  const box = $('#pSvg');
  if (!window.DRAWING) { $('.plane').hidden = true; return; }
  if (box.dataset.shown !== ui.vw) { box.innerHTML = DRAWING[ui.vw]; box.dataset.shown = ui.vw; }
  document.querySelectorAll('.plane [data-vw]').forEach(b => b.classList.toggle('on', b.dataset.vw === ui.vw));
  const g = G[ui.g], zones = g ? g.zones : [];
  if (!hover && zones.length) {   // наземная группа — показать вид «Наземная», бортовая — вернуться к виду борта
    const gr = zones.every(z => GROUND_Z.includes(z));
    if (gr !== (ui.vw === 'ground')) { ui.vw = gr ? 'ground' : 'side'; ls.set(LS_UI, ui); return renderPlane(); }
  }
  paintZones(box, zones, hover);
  $('#pHint').textContent = !g ? 'Нажмите на узел на чертеже или на группу ниже' :
    zones.length ? `${g.name}: ${zones.map(zoneName).join(', ')}` : `${g.name} — наземное оборудование, на борту не стоит`;
}
// Поиск: «труба» находит «трубка», «трубки» — у слов от 5 букв отбрасываем окончание (до 2 букв, основа ≥ 4)
function qStems(q) { return String(q || '').toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean).map(w => w.length >= 5 && /^[а-я]+$/.test(w) ? w.slice(0, Math.max(4, w.length - 2)) : w); }
function qHit(text, st) { const t = String(text || '').toLowerCase().replace(/ё/g, 'е'); return st.every(w => t.includes(w)); }
function qMark(text, st) { let h = esc(text); st.forEach(w => { if (w.length < 2) return; const re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); h = h.replace(re, '<mark>$1</mark>'); }); return h; }
function lineHay(x, b) { b = b || {}; return [x.name, x.model, b.kw || x.kw].join(' '); }
// Строки позиции, подходящие под поиск: сначала из закупки, затем из базы (не выбраны)
function qLines(it, st) {
  if (!st.length || !it.p.lines) return [];
  const B = v1 ? byIdV1() : new Map(), sel = it.e.sel || [], ids = new Set(sel.map(x => x.id)), gs = it.e.gs || [];
  const a = sel.filter(x => qHit(lineHay(x, B.get(x.id)), st)).map(x => ({x, b: B.get(x.id) || {}, buy: true, got: gs.includes(x.id)}));
  const c = v1Items(it.n).filter(x => !ids.has(x.id) && qHit(lineHay(x, x), st)).map(x => ({x, b: x, buy: false}));
  return [...a, ...c];
}
function qHitsHtml(it) {
  const st = qStems(ui.q), L = qLines(it, st); if (!L.length) return '';
  const N = 8, li = ({x, b, buy, got}) => `<div class="qhit${buy ? '' : ' nob'}"><button type="button" class="qhb" data-n="${esc(it.n)}" data-id="${x.id}">
    <span class="qn"><span>${qMark(x.model || x.name, st)}</span>${x.model && x.model !== x.name ? `<small>${qMark(String(x.name).slice(0, 120), st)}</small>` : ''}</span>
    <span class="qe">${x.price != null ? usd(x.price) : ''}<small>${buy ? (got ? '✓ куплено' : 'в закупке') : 'не выбрано'}</small></span></button>${s1688(b.kw || x.model || x.name)}</div>`;
  return `<div class="qhits">${L.slice(0, N).map(li).join('')}${L.length > N ? `<p class="muted small">Ещё ${L.length - N} — откройте позицию или уточните слово.</p>` : ''}</div>`;
}
function pass(it) {
  const st = it.e.status;
  if (ui.f === 'open' && (st === 'bought' || st === 'skip')) return false;
  if (ui.f === 'bought' && st !== 'bought') return false;
  if (ui.g !== 'all' && it.sec !== ui.g) return false;
  if (!ui.q) return true;
  const o = T.picked(it.e);
  const hay = [it.n, it.t, it.p.tz_title, o && o.model, o && o.supplier, ...(it.p.lines || []).map(l => l.name),
    ...v1Items(it.n).map(x => [x.name, x.model, x.kw].join(' '))].join(' ').toLowerCase();
  const qs = qStems(ui.q);
  return qHit(hay + ' ' + (it.e.sel || []).map(x => [x.name, x.model].join(' ')).join(' '), qs) || qLines(it, qs).length > 0;
}
function rowHtml(it) {
  const st = STL[it.e.status], u = it.p.lines ? T.unchecked(it.p, it.e) : {reqs: [], qs: []}, o = T.picked(it.e);
  const c = costText(it);
  const zs = it.p.lines ? zonesOfPos(it.n) : [];
  const sel = it.e.sel || [], gotN = sel.filter(x => (it.e.gs || []).includes(x.id)).length;
  return `<button type="button" class="row s-${st.id}" data-n="${esc(it.n)}"${zs.length ? ` data-zs="${zs.join(' ')}"` : ''}>
    <span class="num">${esc(it.n)}</span>
    <span class="mid"><span class="tt">${esc(it.t)}</span>
      <span class="sub">${o && o.model ? esc(o.model) : sel.length ? esc(sel[0].model || sel[0].name) : qtyText(it)}${o && o.supplier ? ` · ${esc(o.supplier)}` : ''}</span>
      ${sel.length > 1 && it.e.status !== 'skip' ? `<span class="sub gs${gotN === sel.length ? ' all' : ''}">взято ${gotN} из ${sel.length}</span>` : ''}</span>
    <span class="end">${c ? `<b>${esc(c)}</b>` : ''}<span class="st" title="${esc(st.label)}">${st.icon} ${esc(st.label)}</span></span></button>`;
}
function renderList() {
  const all = items(), secs = GROUPS.filter(g => ui.g === 'all' || g.id === ui.g).map(g => ({id: g.id, title: g.name}));
  const html = secs.map(sec => {
    const inSec = all.filter(it => it.sec === sec.id), vis = inSec.filter(pass);
    const need = inSec.filter(it => it.e.status !== 'skip').length, got = inSec.filter(it => it.e.status === 'bought').length;
    if (!vis.length) return '';
    return `<section class="sec"><h2>${esc(sec.title)} <span>${got}/${need}</span></h2>${vis.map(it => rowHtml(it) + (ui.q ? qHitsHtml(it) : '')).join('')}</section>`;
  }).join('');
  $('#list').innerHTML = (html || `<p class="muted pad">${ui.f === 'open' ? 'Здесь всё куплено 🎉' : 'Ничего не найдено.'}</p>`) +
    `<div class="pad"><button type="button" id="bExtra" class="wide">+ Своя позиция (не из ТЗ)</button></div>`;
  $('#bExtra').onclick = addExtra;
}
function renderAll() { renderHead(); if (ui.view === 'pick') renderPick(); else if (ui.view === 'sup') renderSup(); else renderList(); }

// ---- шаг 1: выбор комплектующих — по каждой позиции выпадающие списки моделей из базы ----
// Список на каждую категорию вариантов базы (двигатель, камера, сервоприводы элеронов…) + «Комплект / обвязка» —
// остальные строки базы, выбранные в v1. По умолчанию — выбор v1. Выбор хранится в e.pv, снимок строк — в e.sel.
function choiceModel(n) {
  const xs = v1Items(n), cats = [];
  xs.filter(x => x.type === 'choice' && !/ЗИП/.test((x.cat || '') + x.name)).forEach(x => { let c = cats.find(y => y.cat === (x.cat || 'Вариант')); if (!c) cats.push(c = {cat: x.cat || 'Вариант', opts: []}); c.opts.push(x); });
  // Кабели и модули — каждая строка отдельно: отмеченные в v1 включены, остальные (альтернативы) — выключены. ЗИП не покупается.
  const kit = xs.filter(x => x.type !== 'choice' && !/ЗИП/.test(x.name)).sort((a, b) => (b.inc ? 1 : 0) - (a.inc ? 1 : 0));
  return {cats, kit};
}
// Шаг «Выбор» считается на 1 борт (1 штука изделия): цена × кол-во на 1 изделие из базы
const one = x => x.qty1 != null ? Number(x.qty1) : (Number(x.qty) || 0) / 10;
const lineCost = x => x.price != null ? Number(x.price) * one(x) : 0;
// Включена ли строка комплекта. По умолчанию — по выбранным моделям (связи v1): строка «по контроллеру» (links)
// включается, если выбрана одна из её моделей; gate — строка нужна только при этих строках. Ручные правки — pv._ov {id: да/нет}.
let autoMemo = null;
const byIdV1 = () => v1._by || (v1._by = new Map(v1.items.map(x => [x.id, x])));
function autoOn(x, d = 0) {
  if (!autoMemo) { const ch = new Set(); Object.values(trip.pos).forEach(e => Object.keys(e.pv || {}).forEach(k => { if (k[0] !== '_' && e.pv[k]) ch.add(e.pv[k]); })); autoMemo = {ch, m: new Map()}; }
  if (autoMemo.m.has(x.id)) return autoMemo.m.get(x.id);
  if (d > 6) return false;
  const B = byIdV1(), any = ids => ids.some(i => B.get(i) && autoOn(B.get(i), d + 1));
  const r = (x.gate || []).length && !any(x.gate) ? false
    : x.type === 'choice' ? autoMemo.ch.has(x.id)
    : x.type === 'linked' ? any(x.links || []) : true;
  autoMemo.m.set(x.id, r); return r;
}
const kitOn = (x, pv) => pv._ov && x.id in pv._ov ? pv._ov[x.id] : autoOn(x);
function resel() {   // пересчёт снимков выбора всех позиций (выбор модели в одной позиции меняет строки в других)
  autoMemo = null; let changed = false;
  cat.positions.forEach(p => {
    const e = T.entry(trip, cat, p.num); if (!e.pv) return;
    if (e.sel) return;   // закупка меняется только кнопкой «Сохранить и передать в закупку»; здесь — лишь первое заполнение
    e.sel = deriveSel(choiceModel(p.num), e.pv); changed = true;
  });
  return changed;
}
const draft = n => { const e = T.entry(trip, cat, n); return e.pv ? deriveSel(choiceModel(n), e.pv) : (e.sel || []); };   // выбор на шаге «Выбор» (ещё не переданный)
const pickSum = (m, pv) => m.cats.reduce((s, c) => { const x = c.opts.find(o => o.id === pv[c.cat]); return s + (x ? lineCost(x) : 0); }, 0)
  + m.kit.reduce((s, x) => s + (kitOn(x, pv) ? lineCost(x) : 0), 0);
const pickTotal = () => cat.positions.reduce((s, p) => { const e = T.entry(trip, cat, p.num); return s + (e.status === 'skip' ? 0 : pickSum(choiceModel(p.num), e.pv || {})); }, 0);
function defaultsPv(m) {
  const pv = {};
  m.cats.forEach(c => { const d = c.opts.find(x => x.inc); pv[c.cat] = d ? d.id : null; });
  return pv;
}
function deriveSel(m, pv) {
  const out = [];
  m.cats.forEach(c => { const x = c.opts.find(o => o.id === pv[c.cat]); if (x) out.push(x); });
  out.push(...m.kit.filter(x => kitOn(x, pv)));
  return out.map(x => ({id: x.id, name: x.name, model: x.var || x.model || '', price: x.price ?? null, qty: one(x), unit: x.unit || '', cat: x.cat || ''}));
}
function ensureSel() {   // первый запуск после подключения базы: выбор как в v1
  if (!v1) return;
  let changed = false;
  cat.positions.forEach(p => {
    const e = T.entry(trip, cat, p.num), m = choiceModel(p.num);
    if (!m.cats.length && !m.kit.length) return;
    if (e.pv && (e.pv._kit !== undefined || e.pv._off || e.pv._on)) {   // старые форматы: «весь комплект да/нет», _off/_on
      const ov = e.pv._ov || {};
      if (e.pv._kit === false) m.kit.forEach(x => { ov[x.id] = false; });
      (e.pv._off || []).forEach(id => { ov[id] = false; }); (e.pv._on || []).forEach(id => { ov[id] = true; });
      delete e.pv._kit; delete e.pv._off; delete e.pv._on; e.pv._ov = ov; changed = true;
    }
    if (!e.pv || (!trip.fill && ['03', '10'].includes(p.num))) { e.pv = defaultsPv(m); changed = true; }   // дополнение базы по ТЗ
  });
  if (resel()) changed = true;   // пересчёт при каждом запуске: база могла обновиться
  if (!trip.fill) { trip.fill = true; changed = true; }
  if (changed) save();
}
// короткое имя модели для списка
const shortName = x => String(x.model || x.name).replace(/\s*[(—:].*$/, '').replace(/^(Кабель|Модуль|Внешний)\s+/, '').slice(0, 28).replace(/\s+\S{0,2}$/, '').trim();
const optText = x => `${x.var && !/^(да|нет)$/i.test(x.var) ? x.var : shortName(x)} (${x.price != null ? usd(Math.round(lineCost(x) * 100) / 100) : 'цена после КП'})`;
const kitName = x => { const t = String(x.model || x.name); return t.length > 80 ? t.slice(0, 78).replace(/\s+\S*$/, '') + '…' : t; };
// фото на шаге выбора: у выбранной модели — миниатюра (нажать — крупно), у строк комплекта — 📷
const phOpen = id => (ui.phOpen || []).includes(id);
const anCap = x => x && x.photo_an && !PH.has(x.id) ? '<span class="phan">фото аналога</span>' : '';
const phBig = (x) => phSrc(x) && phOpen(x.id) ? `<img class="ppi" src="${esc(phSrc(x))}" alt="${esc(x.model || x.name)}" loading="lazy" data-a="ph1" data-id="${x.id}">${anCap(x)}${phMine(x.id)}` : '';
const kitRow = (n, x, pv) => `<div class="krw"><label class="kr${kitOn(x, pv) ? ' on' : ''}"><input type="checkbox" data-pn="${n}" data-kit="${x.id}"${kitOn(x, pv) ? ' checked' : ''}>
  <span class="kn">${esc(kitName(x))}${one(x) !== 1 ? ` <i>× ${fq(one(x))}</i>` : ''}</span><b>${x.price != null ? usd(Math.round(lineCost(x) * 100) / 100) : 'КП'}</b></label>
  ${phSrc(x) ? `<button type="button" class="phb${phOpen(x.id) ? ' on' : ''}" data-a="ph1" data-id="${x.id}" aria-label="Фото">📷</button>` : phAdd(x.id)}</div>${phBig(x)}`;
// «Сохранить и передать в закупку»: отпечаток выбора категории (строки и количества) — видно, изменён ли выбор после передачи
// сравнение выбора с закупкой по строкам: add — нет в закупке, upd — есть, но другое кол-во/цена/модель, del — в закупке, но больше не выбрано
const lnEq = (a, b) => a.qty === b.qty && (a.price ?? null) === (b.price ?? null) && a.model === b.model && a.name === b.name;
function pdiff(n) {
  const e = T.entry(trip, cat, n), old = e.sel || [], nw = draft(n), O = new Map(old.map(x => [x.id, x])), N = new Map(nw.map(x => [x.id, x]));
  return {n, e, old, nw, add: nw.filter(x => !O.has(x.id)), upd: nw.filter(x => O.has(x.id) && !lnEq(O.get(x.id), x)).map(x => [O.get(x.id), x]), del: old.filter(x => !N.has(x.id))};
}
const pgNs = g => g.pos.filter(n => cat.positions.some(x => x.num === n));
const pgChanged = ns => ns.some(n => { const d = pdiff(n); return d.add.length || d.upd.length || d.del.length; });
function pgMark(gid) {   // обновить отметку категории без перерисовки
  const d = $(`#pickV details[data-pg="${gid}"]`); if (!d) return;
  const g = G[gid], ch = pgChanged(pgNs(g)), sn = (trip.sent || {})[gid];
  const c = d.querySelector('summary .lk'); if (c) { c.className = 'lk ' + (ch ? 'warn' : 'ok'); c.textContent = ch ? '● изменено' : '✓ в закупке'; }
  const m = d.querySelector('.pgsave small'); if (m) m.textContent = pgNote(ch, sn);
}
const pgNote = (ch, sn) => ch ? (sn ? 'выбор отличается от закупки — передайте снова' : 'выбор отличается от закупки — передайте') : sn ? 'передано ' + new Date(sn.ts).toLocaleString('ru-RU', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : 'совпадает с закупкой';
const pgOpen = () => ui.pg === undefined ? GROUPS[0].id : ui.pg;   // какая категория раскрыта на шаге «Выбор» ('' — ни одной)
function renderPick() {
  const box = $('#pickV');
  const nAdd = (trip.baseAdd || []).length;
  box.innerHTML = afSecHtml() + `<div class="ptot">Цены — за 1 шт. <small>(1 борт, 1 НСУ, 1 катапульта, оснастка)</small>${nAdd ? ` <button type="button" class="mini2" data-a="dblist">Добавлено в базу: ${nAdd}</button>` : ''} <button type="button" class="mini2" data-a="phdlg">📷 Фото через DeepSeek</button> <button type="button" class="mini2 advgo" data-a="advsel">🧭 Подбор по ТЗ через DeepSeek</button></div>` + `<div class="shq pkq"><input id="pkQ" type="search" class="f" value="${esc(ui.pkQ || '')}" placeholder="Поиск: труба, XT60, Pixhawk, камера, 01…" autocomplete="off" enterkeyhint="search"><span id="pkQn" class="muted small"></span></div>` + GROUPS.filter(g => g.pos.length).map(g => { const ns = g.pos.filter(n => cat.positions.some(x => x.num === n)); if (!ns.length) return '';
    const gs = ns.reduce((t, n) => { const e = T.entry(trip, cat, n); return t + (e.status === 'skip' ? 0 : pickSum(choiceModel(n), e.pv || {})); }, 0);
    const sn = (trip.sent || {})[g.id], st = pgChanged(ns) ? 'chg' : 'ok';
    return `<details class="pgrp" data-pg="${g.id}"${pgOpen() === g.id ? ' open' : ''}><summary><span class="pgn">${esc(g.name)}</span>${st ? `<span class="lk ${st === 'ok' ? 'ok' : 'warn'}">${st === 'ok' ? '✓ в закупке' : '● изменено'}</span>` : ''}<small>${ns.length} поз. · ${usd(Math.round(gs))}</small></summary>` + ns.map(n => {
    const p = cat.positions.find(x => x.num === n), e = T.entry(trip, cat, n), m = choiceModel(n), pv = e.pv || {};
    const c = (m.cats.length || m.kit.length) ? pickSum(m, pv) : null;
    const sels = m.cats.map(c_ => { const cx = c_.opts.find(o => o.id === pv[c_.cat]);
      return `<label>${esc(c_.cat)}</label><div class="sr">${cx && !phSrc(cx) ? phAdd(cx.id, '＋📷', 'pth add') : ''}${cx && phSrc(cx) ? `<img class="pth${phOpen(cx.id) ? ' on' : ''}" src="${esc(phSrc(cx))}" alt="Фото" loading="lazy" data-a="ph1" data-id="${cx.id}" title="${cx.photo_an ? 'Фото аналога. ' : ''}Нажмите — крупнее">${cx.photo_an && !PH.has(cx.id) ? '<i class="pan">≈</i>' : ''}` : ''}<select data-pn="${n}" data-cat="${esc(c_.cat)}" class="${pv[c_.cat] ? 'on' : ''}" aria-label="${esc(c_.cat)}">
        <option value="">— не выбрано —</option>${c_.opts.map(x => `<option value="${x.id}"${pv[c_.cat] === x.id ? ' selected' : ''}>${esc(optText(x))}</option>`).join('')}</select></div>${cx ? phBig(cx) : ''}`; }).join('') +
      (m.kit.length ? `<div class="kit"><div class="kh">${m.cats.length ? 'Кабели и модули к позиции' : 'Что покупать (из базы)'}</div>${m.kit.map(x => kitRow(n, x, pv)).join('')}</div>` : '');
    return `<div class="pp${e.status === 'skip' ? ' off' : ''}" data-n="${n}"><div class="pt"><span><span class="n">${n}</span>${esc(p.title)}</span><span class="s" data-sum="${n}">${c ? usd(Math.round(c)) : ''}</span></div>
      ${sels || '<div class="none">В базе нет — модель выбирается на шаге «Закупка» (из ТЗ).</div>'}
      ${advHtml(n, m, e.pv || defaultsPv(m))}
      <div class="dbb"><button type="button" class="dbadd adv" data-a="adv" data-n="${n}">🧭 Подбор по ТЗ (DeepSeek)</button><button type="button" class="dbadd" data-a="dbadd" data-n="${n}">＋ Модель через DeepSeek</button></div></div>`;
  }).join('') + `<div class="pgsave"><button type="button" class="primary" data-a="pgsend" data-g="${g.id}">💾 Сохранить и передать в закупку</button>
    <small class="muted">${pgNote(st === 'chg', sn)}</small></div></details>`; }).join('');
  // аккордеон: раскрыта одна категория; открыли следующую — предыдущая скрывается
  box.querySelectorAll('details.pgrp').forEach(d => d.addEventListener('toggle', () => {
    if (ui.pkQ) return;   // идёт поиск — раскрыты все найденные категории
    if (d.open) {
      if (pgOpen() === d.dataset.pg) return;   // уже раскрыта (событие при отрисовке)
      ui.pg = d.dataset.pg; ls.set(LS_UI, ui);
      box.querySelectorAll('details.pgrp[open]').forEach(o => { if (o !== d) o.open = false; });
      if (afOn) AF.setSection((G[d.dataset.pg] || {}).zones || []);   // узлы категории — подсветить на схеме
      const hd = $('.hd'), top = d.getBoundingClientRect().top + window.scrollY - (hd ? hd.offsetHeight : 0) - 6;   // под закреплённой шапкой
      window.scrollTo(0, Math.max(0, top));
    } else if (ui.pg === d.dataset.pg) { ui.pg = ''; ls.set(LS_UI, ui); if (afOn) AF.setSection([]); }
  }));
  afMount(); if (afOn) AF.setSection((G[pgOpen()] || {}).zones || []);
  const pq = $('#pkQ'); if (pq) { pq.oninput = () => { ui.pkQ = pq.value.trim(); ls.set(LS_UI, ui); pkFilter(); };
    pq.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); pq.blur(); } }; if (ui.pkQ) pkFilter(); }
}
// Поиск в «Выборе»: по позиции и по всем вариантам в списках и строкам комплекта; найденный вариант можно выбрать кнопкой
function pkFilter() {
  const box = $('#pickV'), st = qStems(ui.pkQ), on = st.length > 0; let np = 0, nl = 0;
  box.querySelectorAll('.pkhits').forEach(x => x.remove());
  box.querySelectorAll('.krw.qm').forEach(x => x.classList.remove('qm'));
  box.querySelectorAll('.pp[data-n]').forEach(pp => {
    if (!on) { pp.hidden = false; return; }
    const n = pp.dataset.n, p = cat.positions.find(x => x.num === n) || {}, m = choiceModel(n), pv = (T.entry(trip, cat, n).pv) || defaultsPv(m);
    const hitP = qHit(`${n} ${p.title || ''} ${p.tz_title || ''}`, st);
    const ho = []; m.cats.forEach(c => c.opts.forEach(x => { if (qHit(lineHay(x, x) + ' ' + (x.var || ''), st)) ho.push({c, x}); }));
    const hk = m.kit.filter(x => qHit(lineHay(x, x), st));
    hk.forEach(x => { const r = pp.querySelector(`[data-kit="${x.id}"]`); if (r) r.closest('.krw').classList.add('qm'); });
    const show = hitP || ho.length || hk.length; pp.hidden = !show; if (!show) return;
    np++; nl += ho.length + hk.length;
    if (ho.length) { const N = 8, d = document.createElement('div'); d.className = 'pkhits qhits';
      d.innerHTML = ho.slice(0, N).map(({c, x}) => `<div class="qhit"><span class="qhb"><span class="qn"><span>${qMark(x.model || x.name, st)}</span><small>${esc(c.cat)} · ${qMark(String(x.name).slice(0, 100), st)}</small></span><span class="qe">${x.price != null ? usd(Math.round(lineCost(x) * 100) / 100) : 'КП'}</span></span>${pv[c.cat] === x.id ? '<span class="lk ok">✓ выбрано</span>' : `<button type="button" class="mini2" data-pkpick="${esc(n)}" data-cat="${esc(c.cat)}" data-id="${x.id}">Выбрать</button>`}</div>`).join('') + (ho.length > N ? `<p class="muted small">Ещё ${ho.length - N} — уточните слово.</p>` : '');
      pp.querySelector('.pt').after(d); }
  });
  box.querySelectorAll('details.pgrp').forEach(g => {
    const vis = [...g.querySelectorAll('.pp[data-n]')].some(pp => !pp.hidden);
    g.hidden = on && !vis;
    if (on) g.open = vis; else g.open = g.dataset.pg === pgOpen();
  });
  const c = $('#pkQn'); if (c) c.textContent = on ? (np ? `найдено позиций: ${np}${nl ? `, вариантов и строк: ${nl}` : ''}` : 'ничего не найдено') : '';
}
// ---- чертёж, геометрия и массовый баланс по ТЗ (модуль инженерной части airframe.js + perf.js) ----
// Ключевые характеристики (размах, длина, высота, площадь крыла, топливо, ДВС, режим) — trip.airframe; массы выбранных моделей (mass_g в базе) — в баланс.
let afOn = false;
function afCfg() {
  trip.airframe = trip.airframe || {};
  const varMass = {};
  cat.positions.forEach(p => { const e = T.entry(trip, cat, p.num); if (e.status === 'skip' || !e.pv) return;
    const B = byIdV1(), xs = draft(p.num).map(s_ => B.get(s_.id)).filter(x => x && Number(x.mass_g) > 0);
    if (xs.some(x => x.type === 'choice')) varMass[p.num] = Math.round(xs.reduce((t, x) => t + Number(x.mass_g) * one(x), 0)) / 1000; });
  return {airframe: trip.airframe, choices: {}, varMass};
}
function afSecHtml() {
  if (!af || !window.AF || !window.PERF || !window.DRAWING) return '';
  const r = PERF.compute(af, afCfg()), bad = r.warnings.filter(w => w.lvl === 'err').length;
  return `<details class="afsec" id="afSec"${ui.afOpen ? ' open' : ''}><summary>📐 Чертёж и ключевые характеристики по ТЗ
      <small>размах ${String(r.a.span).replace('.', ',')} м · взлётная ${r.takeoff.toFixed(2).replace('.', ',')} кг${bad ? ` · <b style="color:var(--err)">✗ ${bad} не по ТЗ</b>` : ' · ✓ по ТЗ'}</small></summary>
    <div class="afbody"><p class="muted small">Поставьте ключевые характеристики (серым — значения по ТЗ / по умолчанию), массы выбранных моделей берутся из базы. Затем — совет DeepSeek.</p>
      <div class="bal" id="afBal"></div><p class="muted small afhint">👇 Нажмите узел на схеме — ниже раскроется его категория комплектующих.</p><div class="views" id="afV"></div>
      ${afAdvHtml()}
      <div class="ra"><button type="button" class="primary" data-a="afadv">🧭 Совет DeepSeek по геометрии и массе</button>${trip.airframe && Object.keys(trip.airframe).some(k => k !== 'ts') ? '<button type="button" data-a="afreset">Вернуть значения ТЗ</button>' : ''}<span class="afsaved" id="afSaved">${afSavedTxt()}</span></div></div></details>`;
}
function afMount() {
  if (!$('#afSec')) return;
  const cfg = afCfg();
  if (!afOn) { afOn = true; AF.init(af, cat, cfg, () => { trip.airframe.ts = Date.now(); save(); AF.refresh(); afSum(); afSaved(); }); }
  else AF.setCfg(cfg);
  $('#afSec').ontoggle = () => { ui.afOpen = $('#afSec').open; ls.set(LS_UI, ui); };
}
// изменения в разделе сохраняются сразу (в этом устройстве, вместе с партией) — показываем это явно
const afSavedTxt = () => { const t = (trip.airframe || {}).ts; return t ? '✓ Сохранено автоматически · ' + new Date(t).toLocaleString('ru-RU', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : 'Значения ТЗ · изменения сохраняются автоматически'; };
function afSaved() {
  const el = $('#afSaved'); if (!el) return; el.textContent = afSavedTxt(); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  if (!$('#afSec [data-a="afreset"]')) el.insertAdjacentHTML('beforebegin', '<button type="button" data-a="afreset">Вернуть значения ТЗ</button>');
}
function afSum() {   // строка в заголовке раздела
  const sm = $('#afSec > summary small'); if (!sm) return;
  const r = AF.result(), bad = r.warnings.filter(w => w.lvl === 'err').length;
  sm.innerHTML = `размах ${String(r.a.span).replace('.', ',')} м · взлётная ${r.takeoff.toFixed(2).replace('.', ',')} кг${bad ? ` · <b style="color:var(--err)">✗ ${bad} не по ТЗ</b>` : ' · ✓ по ТЗ'}`;
}
const AF_KEYS = {span: ['Размах крыла', 'м'], length: ['Длина фюзеляжа', 'м'], height: ['Высота', 'м'], wing_area: ['Площадь крыла', 'м²'], tail_span: ['Размах ГО', 'м'],
  fuel_l: ['Топливо', 'л'], cruise_ias_kmh: ['Крейсерская скорость', 'км/ч'], cruise_alt: ['Высота полёта', 'м'], engine_cc: ['ДВС, рабочий объём', 'см³'], takeoff_kg: ['Взлётная масса', 'кг']};
function afPrompt() {
  const r = AF.result() || PERF.compute(af, afCfg()), a = r.a, t = af.tz, n2 = x => Math.round(x * 100) / 100;
  const sel = cat.positions.filter(p => p.kind === 'main').map(p => { const s_ = draft(p.num)[0], x = s_ && byIdV1().get(s_.id);
    return s_ ? `  • поз. ${p.num} «${anon(p.title)}»: ${anon(s_.model || s_.name)}${x && x.mass_g ? ` — ${x.mass_g} г` : ''}` : ''; }).filter(Boolean).join('\n');
  const heavy = r.items.filter(i => i.included).sort((x, y) => y.kg - x.kg).slice(0, 15).map(i => `  • ${anon(i.name)}: ${n2(i.kg)} кг (${af.kinds[i.kind] || i.kind})`).join('\n');
  return `Ты — инженер-конструктор лёгких БПЛА самолётного типа. Проверь ключевые характеристики UAV на соответствие ТЗ и подскажи, какие значения поставить. Используй поиск в интернете (аналоги в классе 15–20 кг, datasheet ДВС и комплектующих из КНР).

UAV: беспилотный самолёт-высокоплан с ДВС, толкающий/тянущий винт, катапультный старт, посадка на парашюте. Площадка старта 3 500–4 000 м, −40…+50 °C.

ТРЕБОВАНИЯ ТЗ
  • Взлётная масса: ТЗ ${t.mtow_tz.join('–')} кг; предел КБ ${t.mtow} кг (${anon(t.mtow_note || '')})
  • Полезная нагрузка не менее ${t.payload_min} кг (ОЭС, навигация, связь)
  • Размах крыла ≤ ${t.span_max} м; длина фюзеляжа ≤ ${t.length_max} м; высота ≤ ${t.height_max} м
  • Практический потолок ≥ ${t.ceiling_min} м; продолжительность ≥ ${t.endurance_min} ч
  • Крейсерская ${t.cruise_kmh.join('–')} км/ч; максимальная ${t.vmax_kmh} км/ч
  • ДВС ${t.engine_cc[0]}–55 см³ (не более ${t.engine_cc[1]}); мощность на 5000 м ≥ ${t.p5000_min} кВт

ТЕКУЩИЕ ЗНАЧЕНИЯ (наш расчёт: МСА, Гагг–Феррар, поляра Cx0 ${a.cx0}, e ${a.oswald})
  • Размах ${a.span} м · длина ${a.length} м · высота ${a.height} м · площадь крыла ${a.S} м² (удлинение ${n2(a.ar)}) · размах ГО ${Number(trip.airframe.tail_span) || af.defaults.tail_span} м
  • Топливо ${a.fuelL} л (${n2(r.fuelKg)} кг) · ДВС ${a.cc} см³ ${a.type} (${n2(a.p0kw)} кВт у земли, ${n2(PERF.pAvail(a.p0kw, 5000) / 1000)} кВт на 5000 м)
  • Крейсерская ${a.ias} км/ч на ${a.alt} м
  • Массы: пустой ${n2(r.empty)} кг (в т. ч. ЦН ${n2(r.payload)} кг), топливо ${n2(r.fuelKg)} кг, взлётная ${n2(r.takeoff)} кг${r.manual ? ' (введена вручную)' : ''}
  • Нагрузка на крыло ${n2(r.wingLoad)} кг/м², сваливание на ${a.site} м ≈ ${Math.round(r.vStallKmh)} км/ч, скороподъёмность ${n2(r.climb.vy)} м/с
  • Продолжительность ≈ ${n2(r.endurance.hours)} ч, потолок ≈ ${Math.round(r.ceiling)} м
  • Замечания расчёта: ${r.warnings.map(w => w.t).join('; ') || 'нет'}

Самые тяжёлые узлы:
${heavy}
${sel ? '\nВыбранные основные комплектующие:\n' + sel + '\n' : ''}
ЗАДАЧА
1. По каждой ключевой характеристике (span, length, height, wing_area, tail_span, fuel_l, cruise_ias_kmh, cruise_alt, engine_cc) — соответствует ли ТЗ и какое значение рекомендуешь, почему.
2. Где масса выходит за предел или запас мал — что облегчить (узел, сколько можно снять, чем заменить из КНР).
3. Реальны ли продолжительность и потолок по ТЗ при этих значениях; риски на высоте и в холод (запуск ДВС, катапульта, парашют).
4. НЕ ВЫДУМЫВАЙ. Оценки помечай как оценки.
Ответ: ОДИН блок \`\`\`json по схеме, затем коротко пояснение по-русски:
{"airframe":{"params":[{"key":"span","value":3.0,"ok":"да|нет|частично","why":""}],"mass":[{"node":"","now_kg":0,"save_kg":0,"advice":""}],"perf":"","risks":"","summary":""}}`;
}
function afAdvHtml() {
  const a = trip.afAdv; if (!a) return '';
  const cur = k => { const v = (trip.airframe || {})[k]; return v == null || v === '' ? af.defaults[k] : v; };
  const ps = (a.params || []).filter(p => AF_KEYS[p.key]).map(p => { const L = AF_KEYS[p.key], same = Number(cur(p.key)) === Number(p.value);
    return `<li><span><b>${esc(L[0])}: ${esc(String(p.value).replace('.', ','))} ${L[1]}</b>${p.why ? `<small>${esc(p.why)}</small>` : ''}</span><span class="end"><span class="lk ${advK(p.ok)}">ТЗ: ${esc(p.ok || '?')}</span>
      ${p.value == null || isNaN(Number(p.value)) ? '' : same ? '<span class="lk ok">✓ стоит</span>' : `<button type="button" class="lk ok" data-a="afset" data-k="${esc(p.key)}" data-v="${esc(p.value)}">Поставить (сейчас ${esc(String(cur(p.key)).replace('.', ','))})</button>`}</span></li>`; }).join('');
  const ms = (a.mass || []).filter(m => m && m.node).map(m => `<li><span><b>${esc(m.node)}</b>${m.advice ? `<small>${esc(m.advice)}</small>` : ''}</span><span class="end">${m.now_kg ? `${esc(m.now_kg)} кг` : ''}${m.save_kg ? `<span class="lk ok">−${esc(m.save_kg)} кг</span>` : ''}</span></li>`).join('');
  return `<div class="advb"><div class="adh"><b>🧭 Совет DeepSeek по геометрии и массе</b> <small class="muted">${new Date(a.ts).toLocaleDateString('ru-RU')} · проверьте расчётом и у КБ</small></div>
    ${a.summary ? `<p class="small">${esc(a.summary)}</p>` : ''}
    ${ps ? `<div class="adc"><span class="muted">Ключевые характеристики:</span><ul class="shl">${ps}</ul>${(a.params || []).some(p => AF_KEYS[p.key] && !isNaN(Number(p.value)) && Number(cur(p.key)) !== Number(p.value)) ? '<div class="ra"><button type="button" class="lk ok" data-a="afsetall">Поставить все рекомендованные</button></div>' : ''}</div>` : ''}
    ${ms ? `<div class="adc"><span class="muted">Где облегчить:</span><ul class="shl">${ms}</ul></div>` : ''}
    ${a.perf ? `<p class="small"><b>ЛТХ:</b> ${esc(a.perf)}</p>` : ''}${a.risks ? `<p class="small"><b>Риски:</b> ${esc(a.risks)}</p>` : ''}
    <div class="ra"><button type="button" class="lk" data-a="afadvdel">Убрать совет</button></div></div>`;
}
function afAdvDialog() {
  dlg(`<h2>Совет DeepSeek: геометрия и масса по ТЗ</h2>
    <p class="small">DeepSeek получит требования ТЗ (масса, размеры, потолок, продолжительность, ДВС), ваши ключевые характеристики, расчёт масс и ЛТХ, самые тяжёлые узлы и выбранные модели — и подскажет значения, где облегчить и какие риски.</p>
    ${FLOW_STEPS}
    <textarea class="f" id="afIn" rows="3" placeholder="Сюда — задание, потом ответ DeepSeek"></textarea>${flowBar()}
    <div class="row2"><button type="button" id="afX">Закрыть</button></div>`);
  $('#afX').onclick = () => $('#dlg').close();
  flowBind($('#dlgBody'), $('#afIn'), afPrompt, t => {
    try { const d = dsParse(t), a = d && (d.airframe || d); if (!a || (!Array.isArray(a.params) && !Array.isArray(a.mass))) throw new Error('нет airframe');
      trip.afAdv = Object.assign({}, a, {ts: Date.now()}); save(); $('#dlg').close(); ui.afOpen = true; ls.set(LS_UI, ui); renderPick();
      const el = $('#afSec .advb'); if (el) el.scrollIntoView({block: 'start'}); toast('Совет загружен'); return true; }
    catch (err) { toast('Нет блока json в ответе — скопируйте ответ DeepSeek целиком'); return false; }
  });
}
// «Сохранить и передать в закупку»: новое ставится сразу; то, что уже есть в закупке и отличается, — только после подтверждения
function pgSend(g) {
  const ns = pgNs(g), ds = ns.map(pdiff), nA = ds.reduce((t, d) => t + d.add.length, 0), nU = ds.reduce((t, d) => t + d.upd.length + d.del.length, 0);
  const go = (mode) => {
    let k = 0;
    ds.forEach(d => { if (!d.add.length && !d.upd.length && !d.del.length) return;
      if (mode === 'all') { d.e.sel = d.nw; k += d.add.length + d.upd.length + d.del.length; }
      else { if (!d.add.length) return; d.e.sel = d.old.concat(d.add); k += d.add.length; }
      d.e.ts = Date.now(); });
    trip.sent = trip.sent || {}; trip.sent[g.id] = {ts: Date.now()}; save();
    if ($('#dlg').open) $('#dlg').close();
    ui.g = g.id; ls.set(LS_UI, ui); setView('buy'); renderHead();
    toast(`«${g.name}»: ${mode === 'all' ? 'передано в закупку' : 'добавлено новое'} — строк изменено: ${k}`);
  };
  if (!nU) {   // перезаписывать нечего
    if (nA) return go('all');
    return dlg(`<h3>Повторная передача — «${esc(g.name)}»</h3><p>Выбор этой категории уже в закупке, отличий нет. Ничего не меняю.</p>
      <div class="row2"><button type="button" class="primary" id="psGo">Перейти в закупку</button><button type="button" id="psX">Закрыть</button></div>`), $('#psGo').onclick = () => { $('#dlg').close(); ui.g = g.id; ls.set(LS_UI, ui); setView('buy'); renderHead(); }, $('#psX').onclick = () => $('#dlg').close();
  }
  const got = d => new Set(d.e.gs || []), ln = x => `${esc(x.model || x.name)} <b>× ${fq(x.qty)}${x.unit ? ' ' + esc(x.unit) : ''}</b>${x.price != null ? ' · ' + usd(x.price) : ''}`;
  const body = ds.filter(d => d.add.length || d.upd.length || d.del.length).map(d => { const p = cat.positions.find(x => x.num === d.n), G_ = got(d), bt = x => G_.has(x.id) ? ' <span class="lk warn">уже куплено</span>' : '';
    return `<div class="psp"><div class="pst"><span class="n">${d.n}</span>${esc(p.title)}</div>
      ${d.add.map(x => `<div class="psl add">＋ новое: ${ln(x)}</div>`).join('')}
      ${d.upd.map(([o, x]) => `<div class="psl upd">✎ перезапись: ${ln(o)}${bt(o)}<br>→ ${ln(x)}</div>`).join('')}
      ${d.del.map(x => `<div class="psl del">✖ убрать из закупки: ${ln(x)}${bt(x)}</div>`).join('')}</div>`; }).join('');
  dlg(`<h3>Уже в закупке — перезаписать? «${esc(g.name)}»</h3>
    <p class="muted">Часть строк этой категории уже есть в закупке и отличается от выбора. «Перезаписать» — закупка станет как выбор. «Только добавить новое» — ставит строки ＋, остальное в закупке не трогает. «Отмена» — ничего не меняется.</p>
    <div class="row2 pstop"><button type="button" class="primary" id="psAll">Перезаписать${nA ? ' и добавить новое' : ''}</button>${nA ? '<button type="button" id="psAdd">Только добавить новое</button>' : ''}<button type="button" id="psX">Отмена</button></div>
    <div class="pslist">${body}</div>`);
  $('#psAll').onclick = () => go('all'); if ($('#psAdd')) $('#psAdd').onclick = () => go('add'); $('#psX').onclick = () => $('#dlg').close();
}
// узел на схеме → раскрыть его категорию в списке ниже
const zoneGroup = z => GROUPS.find(g => g.zones.includes(z));
function pgGo(id) {
  const d = $(`#pickV details.pgrp[data-pg="${id}"]`); if (!d) return;
  if (!d.open) { d.open = true; return; }   // откроется — обработчик закроет остальные и прокрутит
  const hd = $('.hd'); window.scrollTo(0, Math.max(0, d.getBoundingClientRect().top + window.scrollY - (hd ? hd.offsetHeight : 0) - 6));
}
$('#pickV').addEventListener('click', e => {
  const pk = e.target.closest('[data-pkpick]');
  if (pk) { const sel = [...$('#pickV').querySelectorAll('select[data-pn]')].find(x => x.dataset.pn === pk.dataset.pkpick && x.dataset.cat === pk.dataset.cat);
    if (sel) { sel.value = pk.dataset.id; sel.dispatchEvent(new Event('change', {bubbles: true})); toast('Выбрано. Не забудьте «Сохранить и передать в закупку»'); } return; }
  const zn = e.target.closest('#afV [data-z]');
  if (zn) { const g = zoneGroup(zn.dataset.z); if (g) { pgGo(g.id); toast(`Категория «${g.name}»`); } else toast('У этого узла нет категории комплектующих'); return; }
  const sv = e.target.closest('[data-a="pgsend"]');
  if (sv) return pgSend(G[sv.dataset.g]);
  const w = e.target.closest('[data-a^="af"]');
  if (w) {
    const y = window.scrollY, a = w.dataset.a, A = trip.airframe = trip.airframe || {};
    const put = (k, v) => { const x = Number(String(v).replace(',', '.')); if (AF_KEYS[k] && !isNaN(x)) A[k] = x; };
    if (a === 'afadv') return afAdvDialog();
    if (a === 'afset') put(w.dataset.k, w.dataset.v);
    else if (a === 'afsetall') (trip.afAdv.params || []).forEach(p => put(p.key, p.value));
    const was = JSON.stringify({af: trip.airframe, ad: trip.afAdv});   // для «Вернуть» во всплывающем сообщении (системные окна в артефакте не открываются)
    const undo = () => { const o = JSON.parse(was); trip.airframe = Object.assign(o.af || {}, {ts: Date.now()}); if (o.ad) trip.afAdv = o.ad; save(); renderPick(); window.scrollTo(0, y); };
    if (a === 'afreset') trip.airframe = {};
    else if (a === 'afadvdel') delete trip.afAdv;
    else if (a !== 'afset' && a !== 'afsetall') return;
    if (trip.airframe) trip.airframe.ts = Date.now();
    save(); renderPick(); window.scrollTo(0, y);
    toast(a === 'afreset' ? 'Вернули значения ТЗ — сохранено' : a === 'afadvdel' ? 'Совет убран' : 'Поставлено и сохранено — расчёт обновлён', undo); return;
  }
  const v = e.target.closest('[data-a^="adv"]');
  if (v) {
    const n = v.dataset.n, y = window.scrollY, a = v.dataset.a, back = msg => { renderHead(); renderPick(); window.scrollTo(0, y); if (msg) toast(msg); };
    if (a === 'adv') advDialog(n);
    else if (a === 'advsel') advDialog();
    else if (a === 'advdel') { const old = trip.adv[n]; delete trip.adv[n]; save(); back(); toast('Совет по позиции ' + n + ' убран', () => { trip.adv[n] = old; save(); back(); }); }
    else if (a === 'advpick') { advApply(n, [{t: 'pick', cat: v.dataset.cat, id: Number(v.dataset.id)}]); back('Включено в конфигурацию'); }
    else if (a === 'advkit') { advApply(n, [{t: 'kit', id: Number(v.dataset.id), on: v.dataset.on === '1'}]); back(v.dataset.on === '1' ? 'Строка включена' : 'Строка выключена'); }
    else if (a === 'advall') { const k = advApply(n, advTodo(n)); back(`Включено в конфигурацию: ${k}`); }
    else if (a === 'advunfix') { delete (trip.v1fix || {})[Number(v.dataset.id)]; dbApply(); resel(); save(); back('Вернули значения базы'); }
    else if (a === 'advfix') {
      const id = Number(v.dataset.id), f = (trip.v1fix = trip.v1fix || {})[id] = Object.assign({}, trip.v1fix[id], {ts: Date.now()});
      if (v.dataset.mass) f.mass_g = Number(v.dataset.mass); if (v.dataset.price) f.price = Number(v.dataset.price);
      dbApply(); resel(); save(); back('Принято в базу (масса / цена из интернета)');
    } else if (a === 'advdb') {
      const m = choiceModel(n); dbCtx = {n, cat: m.cats.length ? m.cats[0].cat : DB_NEW, q: v.dataset.q, newCat: ''}; dbDialog(n);
    }
    return;
  }
  const d = e.target.closest('[data-a="dbadd"], [data-a="dblist"], [data-a="phdlg"]');
  if (d) { if (d.dataset.a === 'dbadd') dbDialog(d.dataset.n); else if (d.dataset.a === 'phdlg') phDialog(); else dbList(); return; }
  const t = e.target.closest('[data-a="ph1"]'); if (!t) return;
  const id = Number(t.dataset.id), o = ui.phOpen = ui.phOpen || [], k = o.indexOf(id);
  if (k >= 0) o.splice(k, 1); else o.push(id);
  const y = window.scrollY; renderPick(); window.scrollTo(0, y);
});
$('#pickV').addEventListener('change', e => {
  const t = e.target; if (!t.dataset.pn) return;
  const n = t.dataset.pn, en = T.entry(trip, cat, n), m = choiceModel(n);
  en.pv = en.pv || defaultsPv(m);
  if (t.dataset.kit) {
    const id = Number(t.dataset.kit), x = m.kit.find(k => k.id === id), ov = en.pv._ov = en.pv._ov || {};
    if (x && autoOn(x) === t.checked) delete ov[id]; else ov[id] = t.checked;
    t.closest('.kr').classList.toggle('on', t.checked); pgMark(groupOf(n));
  } else {
    en.pv[t.dataset.cat] = t.value ? Number(t.value) : null;
    // новая модель — кабели и модули «по модели» снова по умолчанию (ручные галочки по ним сбрасываются)
    if (en.pv._ov) m.kit.filter(x => x.type === 'linked').forEach(x => { delete en.pv._ov[x.id]; });
    resel(); const y = window.scrollY; renderPick(); window.scrollTo(0, y);
  }
  touch(en); renderHead();
  $(`#pickV [data-sum="${n}"]`).textContent = usd(Math.round(pickSum(m, en.pv)));
});
// ---- шаг 1: подбор комплектующих по ТЗ через DeepSeek ----
// Сначала DeepSeek проверяет строки нашей базы по интернету (характеристики, масса, цена), сверяет с ТЗ,
// и только проверенные и подходящие предлагает включить в конфигурацию. Ответ — trip.adv[позиция].
const ADV_MAX = 30;   // строк базы в одном задании
const advRows = n => { const m = choiceModel(n); return m.cats.reduce((s, c) => s + c.opts.length, 0) + Math.min(m.kit.length, 25); };
function advBlock(n) {
  const p = cat.positions.find(x => x.num === n), e = T.entry(trip, cat, n), m = choiceModel(n), pv = e.pv || defaultsPv(m);
  const row = x => `[L${x.id}] ${anon(x.model || x.var || x.name)}${x.model && x.name !== x.model ? ' — ' + anon(x.name) : ''}${x.spec ? ' · ' + anon(String(x.spec).slice(0, 200)) : ''} · в базе: ${x.price != null ? '$' + x.price : 'цена —'}, ${x.mass_g ? x.mass_g + ' г' : 'масса —'}${x.url ? ' · ' + x.url : ''}`;
  const reqs = (p.reqs || []).slice(0, 15).map(r => `  • ${anon(r.param)}: ${anon(r.value)}`).join('\n') || '  (нет)';
  const tz = (p.model || []).slice(0, 4).map(t => '  • ' + anon(t)).join('\n');
  const cats = m.cats.map(c => `Варианты выбора — категория «${c.cat}» (сейчас: ${anon((c.opts.find(o => o.id === pv[c.cat]) || {}).model || 'ничего')}):\n` + c.opts.map(x => '  ' + row(x)).join('\n')).join('\n');
  const kit = m.kit.slice(0, 25).map(x => `  ${kitOn(x, pv) ? '✓' : '·'} ${row(x)}`).join('\n');
  return `=== Позиция ${n}: «${anon(p.title)}» ===
Требования ТЗ:
${reqs}
${tz ? 'Условия ТЗ по модели и поставщику:\n' + tz + '\n' : ''}${cats ? cats + '\n' : ''}${kit ? `Строки комплекта (✓ — сейчас включена, · — нет):\n${kit}\n` : ''}${!cats && !kit ? 'В базе строк нет — предложи модели (alt).\n' : ''}`;
}
function advPrompt(ns) {
  ns = [].concat(ns);
  const other = cat.positions.filter(q => q.kind === 'main' && !ns.includes(q.num)).map(q => { const s_ = draft(q.num)[0]; return s_ ? `  • поз. ${q.num}: ${anon(s_.model || s_.name)}` : ''; }).filter(Boolean).join('\n');
  return `Ты — инженер-конструктор и снабженец. Помоги подобрать комплектующие для UAV (беспилотный самолёт с ДВС, катапультный старт, посадка на парашюте; эксплуатация на высоте 3 500–4 000 м, −40…+50 °C, бортовая сеть 24 В / 12 В). Производители и поставщики — материковый Китай.

ПОРЯДОК РАБОТЫ
1. СНАЧАЛА ПРОВЕРЬ НАШУ БАЗУ. По КАЖДОЙ строке [L…] ниже найди в интернете (сайт производителя, datasheet, официальный магазин на 1688 / Tmall / JD) и сверь: модель существует и выпускается, характеристики, масса, цена.
   verified: "да" — совпадает; "частично" — есть расхождения; "нет" — в базе ошибка или модели нет; "нет данных" — не нашёл.
   Если в базе неверно — опиши в fix и дай верные mass_g / price_usd; источник — в source.
2. Сверь каждую строку с требованиями ТЗ позиции: tz = да / частично / нет / нет данных.
3. Только из проверенных (verified да / частично) и подходящих по ТЗ строк предложи, что ВКЛЮЧИТЬ В КОНФИГУРАЦИЮ:
   в каждой категории выбора — один вариант (picks); по строкам комплекта — включить или нет (kit) и почему.
4. Если в базе ничего не подходит — до 3 альтернатив из КНР (alt).
5. Совместимость между позициями и с уже выбранными узлами; риски на высоте и в холод; что уточнить у продавца.
6. НЕ ВЫДУМЫВАЙ характеристики, массы и цены. Нет данных — так и пиши.

${ns.map(advBlock).join('\n')}
${other ? 'Уже выбрано в других основных узлах (проверь совместимость):\n' + other + '\n' : ''}
Ответ: ОДИН блок \`\`\`json по схеме (по каждой позиции из задания), затем коротко пояснение по-русски:
{"advice":[{"pos":"${ns[0]}","check":[{"id":"L<id>","verified":"да|частично|нет|нет данных","tz":"да|частично|нет|нет данных","mass_g":null,"price_usd":null,"fix":"","source":""}],"picks":[{"cat":"категория","id":"L<id>","why":""}],"kit":[{"id":"L<id>","include":"да|нет","why":""}],"alt":[{"model":"","maker":"","why":"","price_usd":null,"url":""}],"compat":"","risks":"","questions":[""]}]}`;
}
function advPacks() {   // задания: позиции со строками базы по группам, до ADV_MAX строк
  const out = [];
  GROUPS.forEach(g => { let cur = null;
    g.pos.filter(n => cat.positions.some(p => p.num === n) && T.entry(trip, cat, n).status !== 'skip' && advRows(n)).forEach(n => {
      const k = advRows(n); if (!cur || cur.rows + k > ADV_MAX) out.push(cur = {name: g.name, ns: [], rows: 0}); cur.ns.push(n); cur.rows += k; }); });
  return out.map((p, i) => Object.assign(p, {id: i}));
}
const advId = v => Number(String(v || '').replace(/\D/g, ''));
function advImport(t) {
  const d = dsParse(t), arr = d && (Array.isArray(d.advice) ? d.advice : d.advice ? [d.advice] : Array.isArray(d) ? d : []);
  const ok = arr.filter(a => a && cat.positions.some(p => p.num === String(a.pos).padStart(2, '0')));
  if (!ok.length) throw new Error('нет advice');
  trip.adv = trip.adv || {}; ok.forEach(a => { const n = String(a.pos).padStart(2, '0'); trip.adv[n] = Object.assign({}, a, {pos: n, ts: Date.now()}); });
  save(); return ok.map(a => String(a.pos).padStart(2, '0'));
}
// предложения совета, которые ещё не в конфигурации: [{t: 'pick'|'kit', cat, id, on}]
function advTodo(n) {
  const a = (trip.adv || {})[n]; if (!a) return [];
  const m = choiceModel(n), e = T.entry(trip, cat, n), pv = e.pv || defaultsPv(m), out = [];
  (a.picks || []).forEach(p => { const id = advId(p.id), c = m.cats.find(q => q.opts.some(o => o.id === id)); if (c && pv[c.cat] !== id) out.push({t: 'pick', cat: c.cat, id}); });
  (a.kit || []).forEach(k => { const id = advId(k.id), x = m.kit.find(q => q.id === id); if (!x) return; const on = /^да/i.test(k.include || ''); if (kitOn(x, pv) !== on) out.push({t: 'kit', id, on}); });
  return out;
}
function advApply(n, list) {
  if (!list.length) return 0;
  const en = T.entry(trip, cat, n), m = choiceModel(n); en.pv = en.pv || defaultsPv(m);
  list.filter(x => x.t === 'pick').forEach(x => { en.pv[x.cat] = x.id; if (en.pv._ov) m.kit.filter(k => k.type === 'linked').forEach(k => { delete en.pv._ov[k.id]; }); });
  resel(); autoMemo = null;
  list.filter(x => x.t === 'kit').forEach(x => { const k = m.kit.find(q => q.id === x.id), ov = en.pv._ov = en.pv._ov || {}; if (k && autoOn(k) === x.on) delete ov[x.id]; else ov[x.id] = x.on; });
  resel(); touch(en); return list.length;
}
function advDialog(n) {
  const packs = advPacks(); let cur = n ? {name: 'Позиция ' + n, ns: [n]} : packs[0];
  const done = Object.keys(trip.adv || {}).sort(), todo = done.reduce((s, k) => s + advTodo(k).length, 0);
  dlg(`<h2>🧭 Подбор комплектующих по ТЗ — DeepSeek</h2>
    <p class="small">DeepSeek сначала <b>проверит строки нашей базы по интернету</b> (модель, характеристики, масса, цена), сверит с ТЗ и только проверенные и подходящие <b>предложит включить в конфигурацию</b>. Под позицией появятся кнопки «Включить в конфигурацию» и «Принять в базу».</p>
    ${n ? `<p class="small">Задание: <b>позиция ${esc(n)}</b> — ${esc(cat.positions.find(p => p.num === n).title)}</p>`
      : `<p class="small">Задание (группа позиций, до ${ADV_MAX} строк базы):</p><div class="ra seg3">${packs.map((p, i) => `<button type="button" class="${i ? '' : 'on'}" data-advk="${i}">${esc(p.name)} · поз. ${p.ns.join(', ')}</button>`).join('')}</div>`}
    ${FLOW_STEPS}
    <textarea class="f" id="advIn" rows="3" placeholder="Сюда — задание, потом ответ DeepSeek"></textarea>${flowBar()}
    ${done.length ? `<p class="small">Советы есть по позициям: ${done.join(', ')}${todo ? ` · не включено предложений: <b>${todo}</b>` : ' · всё предложенное включено'}</p>${todo ? '<div class="ra"><button type="button" class="primary" id="advAll">Включить все предложения DeepSeek</button></div>' : ''}` : ''}
    <div class="row2"><button type="button" id="advX">Закрыть</button></div>`);
  $('#advX').onclick = () => $('#dlg').close();
  $('#dlgBody').querySelectorAll('[data-advk]').forEach(b => { b.onclick = () => { cur = packs[Number(b.dataset.advk)]; $('#dlgBody').querySelectorAll('[data-advk]').forEach(x => x.classList.toggle('on', x === b)); toast('Выбрано: поз. ' + cur.ns.join(', ') + ' → «1 · Вставить задание»'); }; });
  if ($('#advAll')) $('#advAll').onclick = () => { let k = 0; done.forEach(p => { k += advApply(p, advTodo(p)); }); $('#dlg').close(); renderHead(); renderPick(); toast(`Включено в конфигурацию: ${k}`); };
  flowBind($('#dlgBody'), $('#advIn'), () => cur ? advPrompt(cur.ns) : null, t => {
    try { const ps = advImport(t); $('#dlg').close(); ui.pg = groupOf(ps[0]); ls.set(LS_UI, ui); renderPick(); const el = $(`#pickV [data-adv="${ps[0]}"]`); if (el) el.scrollIntoView({block: 'start'}); toast(`Совет загружен: поз. ${ps.join(', ')}`); return true; }
    catch (err) { toast('Нет блока json в ответе — скопируйте ответ DeepSeek целиком'); return false; }
  });
}
const advK = v => /^да/i.test(v || '') ? 'ok' : /^нет д|^\?/i.test(v || '') ? 'unk' : /^нет/i.test(v || '') ? 'bad' : /частич/i.test(v || '') ? 'warn' : 'unk';
function advHtml(n, m, pv) {
  const a = (trip.adv || {})[n]; if (!a) return '';
  const B = byIdV1(), nm = x => esc(x ? x.var || x.model || x.name : '—'), todo = advTodo(n);
  const picks = (a.picks || []).map(p => { const id = advId(p.id), x = B.get(id), c = m.cats.find(q => q.opts.some(o => o.id === id)), on = c && pv[c.cat] === id;
    return `<div class="adc"><div><span class="muted">${esc(c ? c.cat : p.cat || '')}:</span> <b>${nm(x)}</b>
      ${on ? '<span class="lk ok">✓ в конфигурации</span>' : c ? `<button type="button" class="lk ok" data-a="advpick" data-n="${esc(n)}" data-cat="${esc(c.cat)}" data-id="${id}">Включить в конфигурацию</button>` : '<span class="lk unk">нет в базе</span>'}</div>${p.why ? `<small>${esc(p.why)}</small>` : ''}</div>`; }).join('');
  const kit = (a.kit || []).map(k => { const id = advId(k.id), x = m.kit.find(q => q.id === id); if (!x) return ''; const want = /^да/i.test(k.include || ''), now = kitOn(x, pv);
    return `<li><span><b>${nm(x)}</b>${k.why ? `<small>${esc(k.why)}</small>` : ''}</span><span class="end"><span class="lk ${want ? 'ok' : 'bad'}">${want ? 'включить' : 'не включать'}</span>
      ${want === now ? '<span class="lk ok">✓ так и есть</span>' : `<button type="button" class="lk ${want ? 'ok' : 'warn'}" data-a="advkit" data-n="${esc(n)}" data-id="${id}" data-on="${want ? 1 : 0}">${want ? 'Включить' : 'Выключить'}</button>`}</span></li>`; }).join('');
  const ch = (a.check || []).filter(c => B.get(advId(c.id)));
  const cnt = k => ch.filter(c => advK(c.verified) === k).length;
  const chk = ch.map(c => { const id = advId(c.id), x = B.get(id), f = (trip.v1fix || {})[id];
    const dm = c.mass_g != null && Number(c.mass_g) > 0 && Number(c.mass_g) !== Number(x.mass_g), dp = c.price_usd != null && Number(c.price_usd) > 0 && Number(c.price_usd) !== Number(x.price);
    return `<li><span><b>${nm(x)}</b><small>в базе: ${x.price != null ? '$' + esc(x.price) : 'цена —'}, ${x.mass_g ? esc(x.mass_g) + ' г' : 'масса —'}${f ? ` (принято из интернета) <button type="button" class="lk" data-a="advunfix" data-id="${id}">Вернуть как было</button>` : ''}${dm || dp ? ` → интернет: ${dp ? '$' + esc(c.price_usd) : ''}${dp && dm ? ', ' : ''}${dm ? esc(c.mass_g) + ' г' : ''}` : ''}</small>
      ${c.fix ? `<small class="alt">${esc(c.fix)}</small>` : ''}${c.source ? `<a href="${esc(c.source)}" target="_blank" rel="noopener">источник ↗</a>` : ''}</span>
      <span class="end"><span class="lk ${advK(c.verified)}">база: ${esc(c.verified || '?')}</span><span class="lk ${advK(c.tz)}">ТЗ: ${esc(c.tz || '?')}</span>
      ${dm || dp ? `<button type="button" class="lk warn" data-a="advfix" data-id="${id}"${dm ? ` data-mass="${esc(c.mass_g)}"` : ''}${dp ? ` data-price="${esc(c.price_usd)}"` : ''}>Принять в базу</button>` : ''}</span></li>`; }).join('');
  const alt = (a.alt || []).filter(x => x && x.model).map(x => `<li><span><b>${esc(x.model)}</b>${x.maker ? ` <small>${esc(x.maker)}</small>` : ''}${x.why ? `<small>${esc(x.why)}</small>` : ''}</span>
    <span class="end">${x.price_usd ? `~$${esc(x.price_usd)}` : ''}${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">ссылка ↗</a>` : ''}<button type="button" class="lk" data-a="advdb" data-n="${esc(n)}" data-q="${esc(x.model)}">＋ В базу</button></span></li>`).join('');
  const qs = (a.questions || []).filter(Boolean);
  return `<div class="advb" data-adv="${esc(n)}"><div class="adh"><b>🧭 Подбор по ТЗ — DeepSeek</b> <small class="muted">${new Date(a.ts).toLocaleDateString('ru-RU')} · проверьте сами — DeepSeek может ошибаться</small></div>
    ${ch.length ? `<details class="adt"${cnt('bad') ? ' open' : ''}><summary>1. Проверка базы по интернету (${ch.length}): ${[['ok', '✓'], ['warn', '±'], ['bad', '✗'], ['unk', '?']].map(([k, s_]) => cnt(k) ? `<span class="lk ${k}">${s_} ${cnt(k)}</span>` : '').join(' ')}</summary><ul class="shl">${chk}</ul></details>` : ''}
    ${picks || kit ? `<div class="adc"><span class="muted">2. Предлагает включить в конфигурацию:</span></div>${picks}${kit ? `<ul class="shl">${kit}</ul>` : ''}` : ''}
    ${todo.length > 1 ? `<div class="ra"><button type="button" class="lk ok" data-a="advall" data-n="${esc(n)}">Включить всё предложенное (${todo.length})</button></div>` : ''}
    ${alt ? `<div class="adc"><span class="muted">Альтернативы из КНР:</span><ul class="shl">${alt}</ul></div>` : ''}
    ${a.compat ? `<p class="small"><b>Совместимость:</b> ${esc(a.compat)}</p>` : ''}${a.risks ? `<p class="small"><b>Риски:</b> ${esc(a.risks)}</p>` : ''}
    ${qs.length ? `<details class="adt"><summary>Уточнить у продавца (${qs.length})</summary><ul>${qs.map(q => `<li class="small">${esc(q)}</li>`).join('')}</ul></details>` : ''}
    <div class="ra"><button type="button" class="lk" data-a="adv" data-n="${esc(n)}">Обновить совет</button><button type="button" class="lk" data-a="advdel" data-n="${esc(n)}">Убрать</button></div></div>`;
}
function setView(v) {
  ui.view = ['buy', 'sup'].includes(v) ? v : 'pick'; ls.set(LS_UI, ui);
  document.body.dataset.view = ui.view;
  document.querySelectorAll('#tabs [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === ui.view));
  renderAll(); window.scrollTo(0, 0);
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });

const normM = s => String(s || '').toLowerCase().replace(/[^a-z0-9а-яё]+/g, '');   // модель без пробелов и знаков (для сравнения)

// ---- шаг 3: поставщики — поиск через DeepSeek (chat.deepseek.com) ----
// Приложение собирает задание по пакетам (кабели и разъёмы — из всех позиций одним пакетом, остальное — по узлам),
// закупщик вставляет его в DeepSeek с «Умным поиском», а ответ (JSON) — обратно сюда: магазины с адресами,
// строки по магазинам, предложения в позициях. Хранится в trip.ds {shops, items}.
const DS_URL = 'https://chat.deepseek.com/';
const DS_MAX = 25;   // строк в одном пакете — чтобы ответ DeepSeek не обрывался
const CABLE = /кабел|разъ[её]м|провод(?!ник)|штекер|коннектор|JST|XT[369]0|SMA|DT0\d|GX16|Micro-Fit|термоусад|гильз|клемм|обжим|стриппер|удлинител|RG316|RG174|LMR|HDMI|маркировк/i;
const anon = s => String(s ?? '').replace(/UAV/gi, 'UAV').replace(/БПЛА|\bБАК\b/g, 'UAV').replace(/ГУ «?заказчик[^,;.)»]*»?|заказчик|/g, '');
function dsLines() {   // что ещё купить: выбранные строки позиций, без «не нужно», «куплено» и отмеченных галочкой
  const out = [];
  cat.positions.forEach(p => { const e = T.entry(trip, cat, p.num); if (e.status === 'skip' || e.status === 'bought') return;
    (e.sel || []).forEach(s => { if ((e.gs || []).includes(s.id)) return; const x = byIdV1().get(s.id) || {};
      out.push({id: s.id, pos: p.num, name: x.name || s.name, model: s.model || x.model || '', kw: x.kw || '', q1: s.qty, unit: s.unit || x.unit || 'шт.', qty: x.qty, price: x.price}); }); });
  return out;
}
function dsBundles() {
  const L = dsLines(), cab = L.filter(l => ['23', '24', '25'].includes(l.pos) || CABLE.test(l.name + ' ' + l.model)), ids = new Set(cab.map(l => l.id));
  const bs = [];
  GROUPS.forEach(g => { if (g.id === 'wire') { bs.push({id: 'wire', name: 'Кабели, разъёмы, штекеры (все позиции)', lines: cab}); return; }
    const ls = L.filter(l => g.pos.includes(l.pos) && !ids.has(l.id)); if (ls.length) bs.push({id: g.id, name: g.name, lines: ls}); });
  const out = [];
  bs.filter(b => b.lines.length).forEach(b => { const k = Math.ceil(b.lines.length / DS_MAX);
    for (let i = 0; i < k; i++) out.push({id: b.id + (k > 1 ? '-' + (i + 1) : ''), name: b.name + (k > 1 ? ` — часть ${i + 1} из ${k}` : ''), lines: b.lines.slice(i * DS_MAX, (i + 1) * DS_MAX)}); });
  return out;
}
// Поштучно: задание по одной строке (из списка «что купить» или любой строки базы)
function dsOne(id) {
  id = Number(id); const l = dsLines().find(q => q.id === id), x = byIdV1().get(id); if (!l && !x) return null;
  const ln = l || {id, pos: x.pos, name: x.name, model: x.model || '', kw: x.kw || '', q1: x.qty1 || 1, unit: x.unit || 'шт.', qty: x.qty, price: x.price};
  return {id: 'one-' + id, name: `Поштучно: поз. ${ln.pos} · ${ln.model || ln.name}`, lines: [ln]};
}
// Свободный поиск по тексту (ключевое слово / модель, которых может не быть в базе)
const dsTxtB = q => ({id: 'txt', name: `Поиск по тексту: «${q}»`, lines: [{id: 'Q1', pos: 'свободный поиск', name: q, model: '', kw: '', q1: 1, unit: 'шт.'}]});
function dsFind(q) {   // строки «что купить» и базы по ключевому слову
  const w = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return [];
  const hit = t => { t = String(t).toLowerCase(); return w.every(x => t.includes(x)); }, L = dsLines(), ids = new Set(L.map(l => l.id));
  return [...L.filter(l => hit(`${l.name} ${l.model} ${l.kw}`)).map(l => ({id: l.id, pos: l.pos, t: l.model || l.name, buy: true})),
    ...(v1 ? v1.items : []).filter(x => !ids.has(x.id) && hit(`${x.name} ${x.model || ''} ${x.kw || ''}`)).map(x => ({id: x.id, pos: x.pos, t: x.model || x.name}))];
}
function dsCurB(B_) { const c = String(ui.dsCur || ''); if (c === 'txt' && ui.dsTxt) return dsTxtB(ui.dsTxt);
  if (c === 'chka') { const S = adShops().filter(adNeed).slice(0, 30); if (S.length) return {id: 'chka', name: `Проверка адресов (${S.length})`, prompt: adPrompt(S), S}; }
  if (c === 'chk') { const L = lkUrls().filter(lkNeed).slice(0, 30); if (L.length) return {id: 'chk', name: `Проверка ссылок (${L.length})`, prompt: chkPrompt(L), L}; } return (c.startsWith('one-') && dsOne(c.slice(4))) || B_.find(x => x.id === c) || B_[0] || null; }
// Где искать: только Шэньчжэнь / Шэньчжэнь + рядом (Дунгуань, Гуанчжоу) / весь материковый Китай
const DS_SZ = 'производители и их официальные дистрибьюторы, рынки электроники 华强北 (SEG 赛格电子市场, 华强电子世界, 远望数码城 и др.)';
const DS_GEO = {
  sz: {name: 'Только Шэньчжэнь', rule: `Только поставщики в Шэньчжэне (深圳): ${DS_SZ}. Если строку в Шэньчжэне купить нельзя — не подставляй другой город в адрес: оставь shop пустым, напиши «в Шэньчжэне нет» в tz_note и назови ближайший вариант в материковой КНР (компания, город) в поле alt.`},
  gd: {name: 'Шэньчжэнь + рядом', rule: `Только поставщики материковой КНР. В приоритете Шэньчжэнь: ${DS_SZ}; если в Шэньчжэне нет — Дунгуань, Гуанчжоу (пров. Гуандун); только если нет и там — другие города КНР.`},
  a1688: {name: '1688 · Шэньчжэнь', rule: `Ищи на 1688.com (阿里巴巴) продавцов, которые находятся в Шэньчжэне: фильтр 所在地区 = 广东 深圳. В приоритете 生产厂家 (производитель) и 源头工厂, отметки 实力商家 / 深度验厂 / 超级工厂, больше лет на 1688 (诚信通年限). Для каждого магазина: url — ссылка на магазин 1688 (xxx.1688.com) или на товар (detail.1688.com/offer/…), name_cn — название компании как на 1688, адрес — фактический адрес из 公司档案 (для визита: склад / офис / цех), contact — 联系人 и телефон, если указаны. В items: url — ссылка на товар 1688, price_cny — цена за 1 шт. при нашем количестве (по таблице 起批量), moq — 起批量. Если в Шэньчжэне на 1688 строки нет — shop пустой, в tz_note «на 1688 в Шэньчжэне нет», в alt — продавец 1688 из другого города (компания, город, ссылка).`},
  cn: {name: 'Весь Китай', rule: `Поставщики в любом городе материковой КНР; в приоритете производитель или его официальный дистрибьютор, затем крупные магазины. Шэньчжэнь (${DS_SZ}) — при равных условиях. Обязательно укажи город.`},
};
const dsGeo = () => DS_GEO[ui.dsGeo] ? ui.dsGeo : 'gd';
function dsPrompt(b) {
  const pos = [...new Set(b.lines.map(l => l.pos))].filter(n => !b.id.startsWith('wire') || ['23', '24', '25'].includes(n));   // кабелям — только требования поз. 23–25
  const reqs = pos.map(n => { const p = cat.positions.find(q => q.num === n); if (!p) return ''; const r = (p.reqs || []).slice(0, T.KEY_REQS);
    return r.length ? `Поз. ${n} «${anon(p.title)}» — ключевые требования ТЗ:\n` + r.map(x => `  • ${anon(x.param)}: ${anon(x.value)}`).join('\n') : ''; }).filter(Boolean).join('\n');
  const lines = b.lines.map(l => `[L${l.id}] поз. ${l.pos} · ${anon(l.name)}${l.model && l.model !== l.name ? ` · модель: ${anon(l.model)}` : ''}${l.kw ? ` · 关键词: ${l.kw}` : ''} · ${fq(l.q1)} ${l.unit} на 1 комплект${l.qty ? `, на партию ≈ ${fq(l.qty)}` : ''}${l.price != null ? ` · ориентир $${l.price}` : ''}`).join('\n');
  return `Ты — опытный снабженец в Шэньчжэне (КНР). Найди, где купить комплектующие для UAV (беспилотный самолёт с ДВС, катапультный старт, посадка на парашюте; эксплуатация 3 500–4 000 м, −40…+50 °C). Используй поиск в интернете.

ПРАВИЛА
1. ${DS_GEO[dsGeo()].rule}
2. По каждой строке: магазин / компания, адрес (по-китайски и латиницей), ссылка (официальный сайт, 1688, Taobao / Tmall, JD), цена ориентир в ¥, MOQ, срок.
3. ГРУППИРУЙ: если несколько строк продаются в одном месте (например, кабели, разъёмы, штекеры, термоусадка — один магазин на 华强北), укажи ОДИН магазин для всех этих строк.
4. Сверь модель с ключевыми требованиями ТЗ (ниже). Если не соответствует или снята с производства — предложи замену из КНР в поле alt.
5. НЕ ВЫДУМЫВАЙ. Адрес, магазин или ссылку, не подтверждённые поиском, не пиши; ставь verified: false и confidence: "низкая".
6. Ответ: ОДИН блок \`\`\`json строго по схеме, после него — коротко замечания текстом по-русски.

СХЕМА
{"shops":[{"key":"S1","name_cn":"","name":"","type":"производитель | дистрибьютор | магазин | интернет-магазин","city":"","market":"","address_cn":"","address":"","url":"","contact":"","verified":true,"note":""}],
 "items":[{"id":"L00000","shop":"S1","model":"","price_cny":0,"moq":"","lead":"","url":"","tz":"да | нет | проверить","tz_note":"","alt":"","confidence":"высокая | средняя | низкая"}]}
id — как в квадратных скобках в списке; shop — key магазина из shops. Строку можно указать у двух магазинов (основной и запасной).

ПАКЕТ «${anon(b.name)}» — ${b.lines.length} строк
${lines}

${reqs ? 'ТРЕБОВАНИЯ ТЗ\n' + reqs : ''}`.trim();
}
// Разбор ответа DeepSeek — терпимо к тому, как ответ копируется на iPad: текст до и после, несколько блоков кода,
// лишние запятые, комментарии, кавычки “ ”, неразрывные пробелы. Оборванный ответ: берутся все целые записи, d._cut = true.
function jsonFix(s) {   // один проход с учётом строк: убрать комментарии и лишние запятые, “ ” вне строк → "
  let o = '', q = '', i = 0;   // q: '' — вне строки, 'n' — в обычной "…", 's' — в “…”
  while (i < s.length) {
    const c = s[i];
    if (q) {
      if (c === '\\') { o += c + (s[i + 1] || ''); i += 2; continue; }
      if (q === 'n' && c === '"') { o += c; q = ''; i++; continue; }
      if (q === 's' && (c === '\u201d' || c === '\u201c' || c === '"')) { o += '"'; q = ''; i++; continue; }
      o += q === 's' && c === '"' ? '\\"' : c; i++; continue;
    }
    if (c === '"') { o += c; q = 'n'; i++; continue; }
    if (c === '\u201c' || c === '\u201d' || c === '\u201e') { o += '"'; q = 's'; i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const k = s.indexOf('*/', i + 2); i = k < 0 ? s.length : k + 2; continue; }
    if (c === ',') { let k = i + 1; while (/\s/.test(s[k] || '')) k++; if (s[k] === '}' || s[k] === ']') { i++; continue; } }
    o += c; i++;
  }
  return o;
}
function jsonBlocks(t) {   // все JSON-значения верхнего уровня { … } / [ … ] в тексте, в т. ч. оборванное последнее
  const out = []; let i = 0;
  while (i < t.length) {
    const a = t.slice(i).search(/[{[]/); if (a < 0) break;
    let k = i + a, st = [], q = '', cuts = [];
    for (; k < t.length; k++) {
      const c = t[k];
      if (q) { if (c === '\\') k++; else if (q === 'n' ? c === '"' : (c === '\u201d' || c === '\u201c' || c === '"')) q = ''; continue; }
      if (c === '"') q = 'n'; else if (c === '\u201c' || c === '\u201d' || c === '\u201e') q = 's';
      else if (c === '{' || c === '[') st.push(c);
      else if (c === '}' || c === ']') { st.pop(); if (!st.length) break; if (st[st.length - 1] === '[') cuts.push({at: k + 1, st: st.slice()}); }
    }
    if (st.length && k >= t.length) {   // оборвано: до последней целой записи в массиве, закрыть скобки
      const c = cuts[cuts.length - 1];
      if (c) out.push({s: t.slice(i + a, c.at) + c.st.reverse().map(x => x === '{' ? '}' : ']').join(''), cut: true});
      break;
    }
    out.push({s: t.slice(i + a, k + 1)}); i = k + 1;
  }
  return out;
}
function dsParse(txt) {
  dsParse.cut = false;
  const t = String(txt || '').replace(/[\u00a0\u202f\u2007]/g, ' ').replace(/\r/g, '');
  const fences = [...t.matchAll(/```(?:json|JSON)?\s*([\s\S]*?)(?:```|$)/g)].map(m => m[1]);
  const cand = [];
  (fences.length ? fences : [t]).forEach(f => jsonBlocks(f).forEach(b => cand.push(b)));
  if (!cand.length) throw new Error('нет блока json');
  let best = null, err = null;
  cand.forEach(b => {
    let d; try { d = JSON.parse(b.s); } catch (e) { try { d = JSON.parse(jsonFix(b.s)); } catch (e2) { err = e2; return; } }
    const w = JSON.stringify(d).length;   // самый крупный разобранный блок — ответ, мелкие — примеры
    if (!best || w > best.w) best = {d, w, cut: b.cut};
  });
  if (!best) throw err || new Error('не json');
  if (best.cut && best.d && typeof best.d === 'object') Object.defineProperty(best.d, '_cut', {value: true});
  dsParse.cut = !!best.cut;
  return best.d;
}
function shopsGo() {   // прокрутить к магазинам (под закреплённой шапкой)
  const h = $('#shopsH'), hd = $('.hd'); if (!h) return;
  window.scrollTo({top: Math.max(0, h.getBoundingClientRect().top + window.scrollY - (hd ? hd.offsetHeight : 0) - 8), behavior: 'smooth'});
}
function dsImport(txt) {
  const d = dsParse(txt); if (!d || !Array.isArray(d.items)) throw new Error('нет items');
  const ds = trip.ds = trip.ds || {shops: {}, items: {}}, now = Date.now(), km = {};
  (d.shops || []).forEach((s, j) => { const k = shopKey(s.name_cn) || shopKey(s.name) || shopKey(s.key) || 's' + now + '_' + j; km[s.key] = k; ds.shops[k] = Object.assign({}, ds.shops[k] || {}, s, {key: k, ts: now}); });
  let n = 0;
  d.items.forEach(it => {
    if (/^L?Q/i.test(String(it.id))) {   // свободный поиск по тексту — только в список магазинов
      const k = km[it.shop] || shopKey(it.shop), q = ui.dsTxt || '';
      ds.items['q:' + normM(q + ' ' + (it.model || '')) + '@' + k] = Object.assign({}, it, {id: 'q', qname: q, shop: k, pos: '—', ts: now}); n++; return;
    }
    const id = Number(String(it.id).replace(/\D/g, '')), x = byIdV1().get(id); if (!x) return;
    const k = km[it.shop] || shopKey(it.shop), sh = ds.shops[k] || {};
    ds.items[id + '@' + k] = Object.assign({}, it, {id, shop: k, pos: x.pos, ts: now}); n++;
    const e = T.entry(trip, cat, x.pos), oid = 'ds' + id + '_' + String(k).slice(0, 16), pr = num(it.price_cny);
    const o = {id: oid, model: it.model || x.model || x.name, spec: [it.tz && it.tz !== 'да' ? 'ТЗ: ' + it.tz : '', it.tz_note, it.alt ? 'замена: ' + it.alt : ''].filter(Boolean).join(' · '),
      price: pr, cur: 'CNY', supplier: sh.name || sh.name_cn || '', contact: sh.contact || '', note: [sh.address_cn || sh.address, it.moq && 'MOQ ' + it.moq, it.lead, 'DeepSeek · ' + (it.confidence || '?')].filter(Boolean).join(' · '), src: 'ds'};
    const i = e.offers.findIndex(q => q.id === oid); if (i >= 0) e.offers[i] = o; else e.offers.push(o);
    if (e.status === 'todo') e.status = 'search';
    e.ts = now;
  });
  save(); return {n, shops: (d.shops || []).length, keys: [...new Set(d.items.map(it => km[it.shop] || shopKey(it.shop)))]};
}
// ---- проверка ссылок, которые дал DeepSeek: вручную (открыл → метка), через DeepSeek, с компьютера (/api/links/check) ----
const LK = {ok: ['✓ открывается', 'ok'], bad: ['✗ сайт не доступен', 'bad'], warn: ['⚠ товара нет на странице', 'warn'], blocked: ['? не пускает робота — откройте сами', 'unk'], unk: ['? не проверено', 'unk']};
const LK_BY = {me: 'вы', ds: 'DeepSeek', pc: 'компьютер'};
const lkGet = u => ((trip.ds || {}).chk || {})[u];
function lkSet(u, st, by, note, title) {
  const ds = trip.ds = trip.ds || {shops: {}, items: {}}, c = ds.chk = ds.chk || {};
  c[u] = st ? {st, by, note: note || '', title: title || '', ts: Date.now()} : {st: '', by, ts: Date.now()};
}
// адреса магазинов — те же метки, ключ «addr:<магазин>»
const AD = {ok: ['✓ адрес подтверждён', 'ok'], bad: ['✗ адрес не найден', 'bad'], warn: ['⚠ адрес другой', 'warn'], blocked: ['? не проверено', 'unk'], unk: ['? адрес не проверен', 'unk']};
function lkChip(u) {
  const ad = u.startsWith('addr:'), M = ad ? AD : LK, c = lkGet(u), k = c && M[c.st] ? c.st : 'unk', by = c && c.st ? LK_BY[c.by] || '' : '';
  return `<button type="button" class="lk ${M[k][1]}" data-lkc="${esc(u)}" title="${esc(c && c.note || (ad ? 'Побывали на месте — нажмите: магазин есть / нет' : 'Откройте ссылку, затем нажмите: открылась / нет'))}">${M[k][0]}${by ? ` <small>(${by})</small>` : ''}</button>${c && c.note && c.st ? `<small class="lkn">${esc(c.note)}</small>` : ''}${ad && c && c.fix && c.st ? `<button type="button" class="lk warn" data-adfix="${esc(u.slice(5))}">Заменить адрес на верный</button>` : ''}`;
}
// Магазины формируются из закупки: показываем найденное только по строкам, которые сейчас в «2 · Закупка»
// (позиция не «не нужно»). Поиск по ключевому слову (id 'q') — всегда. ui.dsAll — показать и убранное из закупки.
function buyMap() {
  const m = new Map();
  cat.positions.forEach(p => { const e = T.entry(trip, cat, p.num); if (e.status === 'skip') return;
    (e.sel || []).forEach(x => m.set(x.id, {pos: p.num, bought: e.status === 'bought' || (e.gs || []).includes(x.id)})); });
  return m;
}
function dsIts(all) {
  const ds = trip.ds || {shops: {}, items: {}}, its = Object.values(ds.items || {});
  if (all || ui.dsAll) return its;
  const B = buyMap(); return its.filter(i => i.id === 'q' || B.has(i.id));
}
function lkUrls() {   // все ссылки ответа DeepSeek: [{url, what}]
  const ds = trip.ds || {shops: {}, items: {}}, m = new Map(), its = dsIts(), used = new Set(its.map(i => i.shop));
  Object.values(ds.shops).forEach(s => { if (s.url && used.has(s.key)) m.set(s.url, `сайт магазина «${s.name_cn || s.name}»${s.city ? ', ' + s.city : ''}`); });
  its.forEach(i => { if (!i.url || m.has(i.url)) return; const sh = ds.shops[i.shop] || {};
    m.set(i.url, `товар «${anon(i.model || (byIdV1().get(i.id) || {}).model || i.qname || '')}»${sh.name || sh.name_cn ? ` в магазине «${sh.name_cn || sh.name}»` : ''}`); });
  return [...m].map(([url, what]) => ({url, what}));
}
// адреса: магазины, у которых есть строки
const adShops = () => { const ds = trip.ds || {shops: {}, items: {}}, used = new Set(dsIts().map(i => i.shop)); return Object.values(ds.shops).filter(s => used.has(s.key) && (s.address_cn || s.address || s.name_cn || s.name)); };
const adNeed = s => { const c = lkGet('addr:' + s.key); return !c || !c.st || c.by === 'ds'; };
function adPrompt(S) {
  return `Ты — проверяющий. Ранее были даны магазины и компании в Китае с адресами. Проверь КАЖДЫЙ адрес ниже с помощью поиска в интернете:
карты (高德地图 Amap, 百度地图), реестры компаний (企查查, 天眼查, 爱企查), официальный сайт, страницы магазина на 1688 / Taobao, каталоги рынков 华强北.
По каждому:
1. Существует ли такой магазин / компания (то же название по-китайски).
2. Находится ли он по этому адресу сейчас (не переехал, не закрыт). Для рынков 华强北 — здание, этаж, номер павильона.
3. Если адрес неверный или устарел — дай правильный (по-китайски) и источник.
НЕ ДОГАДЫВАЙСЯ. Если подтвердить нечем — status "unknown".
Ответ: ОДИН блок \`\`\`json по схеме, затем коротко замечания по-русски:
{"addresses":[{"n":1,"key":"…","status":"ok|wrong|moved|closed|not_found|unknown","address_cn":"верный адрес, если другой","phone":"","source":"ссылка на источник","note":"кратко по-русски"}]}

Магазины:
${S.map((s, i) => `${i + 1}. key: ${s.key} · ${s.name_cn || ''}${s.name ? ' / ' + s.name : ''}${s.market ? ' · рынок: ' + s.market : ''}${s.city ? ' · ' + s.city : ''} · адрес: ${s.address_cn || s.address || 'не указан'}${s.contact ? ' · контакт: ' + s.contact : ''}`).join('\n')}`;
}
function adImport(d, S) {
  const ds = trip.ds = trip.ds || {shops: {}, items: {}}; let n = 0;
  (d.addresses || []).forEach(a => {
    const key = a.key && ds.shops[a.key] ? a.key : S && a.n && S[a.n - 1] ? S[a.n - 1].key : ''; if (!key) return;
    const u = 'addr:' + key, cur = lkGet(u); if (cur && cur.st && cur.by === 'me') return;
    const st = {ok: 'ok', wrong: 'warn', moved: 'warn', closed: 'bad', not_found: 'bad'}[a.status]; if (!st) return;
    const old = ds.shops[key].address_cn || ds.shops[key].address || '', fix = a.address_cn && a.address_cn !== old ? a.address_cn : '';
    const note = [{wrong: 'адрес неверный', moved: 'переехал', closed: 'закрыт', not_found: 'не найден'}[a.status], fix && 'верный адрес: ' + fix, a.phone && 'тел. ' + a.phone, a.note, a.source && 'источник: ' + a.source].filter(Boolean).join(' · ');
    lkSet(u, st, 'ds', note); if (fix) Object.assign(lkGet(u), {fix, phone: a.phone || ''}); n++;
  });
  save(); return n;
}
const lkNeed = l => { const c = lkGet(l.url); return !c || !c.st || c.by === 'ds' || c.st === 'blocked'; };
function chkPrompt(L) {
  return `Ты — проверяющий. Ранее были даны ссылки на магазины и товары в Китае. Проверь КАЖДУЮ ссылку ниже: открой её (переход по ссылке / поиск в интернете).
По каждой:
1. Открывается ли страница: домен существует, нет ошибки 404, страница не пустая.
2. Совпадает ли содержимое с описанием рядом (тот магазин / компания, тот товар).
3. Если ссылка выдумана или ведёт не туда — так и напиши; если нашёл правильную — дай её в real_url.
НЕ ДОГАДЫВАЙСЯ. Если открыть страницу не удалось и подтвердить нечем — status "unknown".
Ответ: ОДИН блок \`\`\`json по схеме, затем коротко замечания по-русски:
{"links":[{"n":1,"url":"…","status":"ok|bad|no_product|unknown","title":"заголовок страницы","real_url":"","note":"кратко по-русски"}]}

Ссылки:
${L.map((l, i) => `${i + 1}. ${l.url} — ${l.what}`).join('\n')}`;
}
function chkImport(d, L) {
  let n = 0;
  (d.links || []).forEach(l => {
    const u = (L && l.n && L[l.n - 1] && !(l.url && lkGet(l.url)) ? L[l.n - 1].url : l.url) || ''; if (!u) return;
    const cur = lkGet(u); if (cur && cur.st && (cur.by === 'me' || (cur.by === 'pc' && cur.st !== 'blocked'))) return;
    const st = {ok: 'ok', bad: 'bad', no_product: 'warn'}[l.status]; if (!st) return;
    lkSet(u, st, 'ds', [l.note, l.real_url && l.real_url !== u ? 'верная ссылка: ' + l.real_url : ''].filter(Boolean).join(' · '), l.title); n++;
  });
  save(); return n;
}
function lkRefresh(u) { document.querySelectorAll('[data-lkc]').forEach(b => { if (b.dataset.lkc !== u) return; let n = b.nextElementSibling; while (n && (n.classList.contains('lkn') || n.dataset.adfix)) { const x = n.nextElementSibling; n.remove(); n = x; } b.outerHTML = lkChip(u); }); }
function lkHtml() {
  const L = lkUrls(), S = adShops(); if (!L.length && !S.length) return '';
  const ac = k => S.filter(x => { const c = lkGet('addr:' + x.key); return k === 'unk' ? !c || !c.st : c && c.st === k; }).length;
  const cnt = k => L.filter(l => { const c = lkGet(l.url); return k === 'unk' ? !c || !c.st || c.st === 'blocked' : c && c.st === k; }).length;
  const host = u => { try { return new URL(u).host; } catch (e) { return u.slice(0, 40); } };
  return `<div class="lkh">${L.length ? `<p class="small"><b>Ссылки</b> · всего ${L.length} · <span class="lk ok">✓ ${cnt('ok')}</span> <span class="lk bad">✗ ${cnt('bad')}</span> <span class="lk warn">⚠ ${cnt('warn')}</span> <span class="lk unk">? ${cnt('unk')}</span></p>` : ''}
    <p class="muted small">DeepSeek может ошибаться и выдумывать ссылки и адреса. Надёжнее всего — проверить самому и нажать на метку: ${L.length ? 'ссылка — «✓ открывается» → ещё раз «✗ сайт не доступен»' : ''}${L.length && S.length ? '; ' : ''}${S.length ? 'адрес (в карточке магазина) — «✓ адрес подтверждён» → ещё раз «✗ адрес не найден»' : ''} → ещё раз — сброс.</p>
    ${S.length ? `<p class="small"><b>Адреса</b> · магазинов ${S.length} · <span class="lk ok">✓ ${ac('ok')}</span> <span class="lk bad">✗ ${ac('bad')}</span> <span class="lk warn">⚠ ${ac('warn')}</span> <span class="lk unk">? ${ac('unk')}</span></p>` : ''}
    <div class="ra">${S.length ? '<button type="button" data-a="adds">Проверить адреса через DeepSeek</button>' : ''}${L.length ? `<button type="button" data-a="lkds">Проверить ссылки через DeepSeek</button>${dsSt ? '<button type="button" data-a="lkpc">Проверить ссылки с компьютера</button>' : ''}` : ''}</div>
    ${L.length ? `<details class="shp"><summary><span class="mid"><b>Проверить ссылки по одной</b><small>открыть → вернуться → метка</small></span><span class="cnt">${L.length}</span></summary>
      <div class="shb"><ul class="shl lkl">${L.map(l => `<li><span><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(host(l.url))} ↗</a><small>${esc(l.what)}</small></span><span class="end">${lkChip(l.url)}</span></li>`).join('')}</ul></div></details>` : ''}</div>`;
}
// ключ магазина: латиница, кириллица и иероглифы (normM иероглифы выбрасывает — магазины с китайским названием слились бы)
const shopKey = v => String(v || '').toLowerCase().replace(/[^a-z0-9а-яё\u3400-\u9fff]+/g, '').slice(0, 60);
const mapUrl = s => `https://uri.amap.com/search?keyword=${encodeURIComponent(s)}`;
// Поиск в магазинах: по самому магазину (название, адрес, рынок…) и по строкам внутри; совпавшие строки подсвечены
function shFilter() {
  const box = $('#shList'); if (!box) return;
  const st = qStems(ui.shQ), on = st.length > 0; let n = 0, m = 0;
  box.querySelectorAll('details.shp').forEach(d => {
    const lis = [...d.querySelectorAll('li')], hitS = on && qHit(d.dataset.q || '', st);
    let hitL = 0;
    lis.forEach(li => { const h = on && qHit((li.dataset.q || '') + ' ' + li.textContent, st); li.classList.toggle('qm', h); if (h) hitL++; });
    const show = !on || hitS || hitL > 0;
    d.hidden = !show;
    if (on) { if (show) { n++; m += hitL; } if (d.dataset.was === undefined) d.dataset.was = d.open ? '1' : ''; d.open = show && hitL > 0 ? true : d.dataset.was === '1'; }
    else if (d.dataset.was !== undefined) { d.open = d.dataset.was === '1'; delete d.dataset.was; }
  });
  const c = $('#shQn'); if (c) c.textContent = on ? (n ? `найдено магазинов: ${n}${m ? `, строк: ${m}` : ''}` : 'ничего не найдено') : '';
}
function renderSup() {
  const B_ = dsBundles(), ds = trip.ds || {shops: {}, items: {}}, its = dsIts(), found = new Set(its.map(i => i.id)), BM = buyMap();
  const hid = dsIts(true).length - dsIts(false).length;   // найдено, но строки уже нет в закупке
  const shops = Object.values(ds.shops).map(s => ({s, its: its.filter(i => i.shop === s.key)})).filter(x => x.its.length)
    .map(x => ({...x, o: Math.min(...x.its.map(i => posOrd(i.pos)))})).sort((a, b) => a.o - b.o || b.its.length - a.its.length);   // по порядку категорий, внутри — где больше строк
  const conf = c => /высок/.test(c || '') ? 'hi' : /средн/.test(c || '') ? 'mid' : 'lo';
  const line = i => { const x = byIdV1().get(i.id) || {}, b = BM.get(i.id);
    return `<li class="${i.id !== 'q' && !b ? 'nob' : b && b.bought ? 'gotb' : ''}" data-q="${esc([i.pos, i.model, x.model, x.name, i.qname, x.kw, i.alt].filter(Boolean).join(' '))}"><span class="num">${esc(i.pos)}</span><span><b>${esc(i.model || x.model || x.name)}</b>${b && b.bought ? ' <i class="gtag">✓ куплено</i>' : i.id !== 'q' && !b ? ' <i class="gtag">не в закупке</i>' : ''}<small>${esc(String(x.name || i.qname || '').slice(0, 80))}</small>
      ${i.alt ? `<small class="alt">замена: ${esc(i.alt)}</small>` : ''}</span>
      <span class="end">${i.price_cny ? `¥${esc(i.price_cny)}` : ''}<i class="cf ${conf(i.confidence)}" title="Уверенность DeepSeek">${esc(i.confidence || '?')}</i>${i.tz && i.tz !== 'да' ? `<i class="tzn">ТЗ: ${esc(i.tz)}</i>` : ''}${i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">ссылка ↗</a>${lkChip(i.url)}` : ''}</span></li>`; };
  const NEW = new Set(ui.dsNew || []), HI = new Set(((B_.find(x => x.id === ui.dsHi) || {}).lines || []).map(l => l.id));
  const shop = ({s, its}) => `<details class="shp${s.verified === false ? ' unv' : ''}${NEW.has(s.key) ? ' new' : ''}${its.some(i => HI.has(i.id)) ? ' hi' : ''}" data-q="${esc([s.name, s.name_cn, s.type, s.city, s.market, s.address_cn, s.address, s.contact, s.note, s.url].filter(Boolean).join(' '))}"><summary><span class="mid"><b>${esc(s.name || s.name_cn)}</b>${s.name_cn && s.name ? ` <span lang="zh">${esc(s.name_cn)}</span>` : ''}
      <small>${esc([s.type, s.city, s.market].filter(Boolean).join(' · '))}${s.verified === false ? ' · ⚠ не проверено' : ''}${s.url && (lkGet(s.url) || {}).st === 'bad' ? ' · ✗ сайт не доступен' : ''}${{bad: ' · ✗ адрес не найден', warn: ' · ⚠ адрес другой', ok: ' · ✓ адрес'}[(lkGet('addr:' + s.key) || {}).st] || ''}</small></span><span class="cnt">${its.length} стр. · поз. ${esc([...new Set(its.map(i => i.pos))].sort((a, b) => posOrd(a) - posOrd(b)).join(', '))}</span></summary>
    <div class="shb">${s.address_cn || s.address ? `<p class="addr"><span lang="zh">${esc(s.address_cn || '')}</span>${s.address ? `<small>${esc(s.address)}</small>` : ''}</p>
      <div class="ra"><button type="button" data-a="dcopy" data-t="${esc(s.address_cn || s.address)}">Копировать адрес (для такси)</button><a class="btn" href="${mapUrl(s.address_cn || s.address)}" target="_blank" rel="noopener">Карта Amap ↗</a>${s.url ? `<a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">Сайт ↗</a>` : ''}</div>` : ''}<p class="small">Адрес: ${lkChip('addr:' + s.key)}</p>${s.url ? `<p class="small">Сайт: ${lkChip(s.url)}</p>` : ''}
      ${s.contact ? `<p class="small">Контакт: ${esc(s.contact)}</p>` : ''}${s.note ? `<p class="small muted">${esc(s.note)}</p>` : ''}
      <ul class="shl">${its.sort((a, b) => posOrd(a.pos) - posOrd(b.pos)).map(line).join('')}</ul></div></details>`;
  const bun = b => { const f = b.lines.filter(l => found.has(l.id)).length;
    return `<div class="bun"><div class="mid"><b>${esc(b.name)}</b><small>${b.lines.length} строк · поз. ${esc([...new Set(b.lines.map(l => l.pos))].join(', '))}${f ? ` · <span class="ok">найдено ${f} из ${b.lines.length}</span>` : ''}</small>
      ${dsBadge(b.id)}</div>
      ${f ? `<button type="button" class="mini2" data-a="dshops" data-b="${esc(b.id)}">Магазины ↓</button>` : ''}
      <button type="button" class="${dsSt && dsSt.available ? '' : 'primary'}" data-a="dprompt" data-b="${esc(b.id)}">${dsSt && dsSt.available ? 'Задание' : 'Скопировать задание'}</button></div>`; };
  const keepIn = $('#dsIn') ? $('#dsIn').value : '';
  $('#supV').innerHTML = `<div class="rhead"><h2>Поставщики в КНР — поиск через DeepSeek</h2>${dsAutoHtml(B_)}
    <ol class="steps small"><li>У нужного пакета — «Скопировать задание» (он станет текущим). Или сразу кнопки под полем внизу:</li>
      <li>«1 · Вставить задание» → «2 · Скопировать для DeepSeek» → «DeepSeek ↗» (приложение или <a href="${DS_URL}" target="_blank" rel="noopener">chat.deepseek.com ↗</a>), включите <b>«Умный поиск»</b>, вставьте, отправьте.</li>
      <li>В DeepSeek «Копировать» под ответом → вернитесь → «3 · Очистить поле» → нажмите в поле → «Вставить».</li><li>«4 · Загрузить ответ» (после вставки загружается сам).</li></ol>
    <p class="muted small">На iPad удобно: Safari и приложение DeepSeek в Split View рядом. Входить в DeepSeek можно по почте или телефону — Google в материковом Китае без VPN не открывается.</p>
    <p class="muted small">Кабели, разъёмы и штекеры собраны в один пакет из всех позиций — DeepSeek сгруппирует их по магазинам. В задании вместо названия проекта — «UAV», заказчик и контакты не передаются.</p></div>
    <h2>Где искать</h2><div class="seg2 geo" role="group" aria-label="Где искать">${Object.entries(DS_GEO).map(([k, g]) => `<button type="button" data-geo="${k}" class="${dsGeo() === k ? 'on' : ''}" aria-pressed="${dsGeo() === k}">${esc(g.name)}</button>`).join('')}</div>
    <p class="muted small">${dsGeo() === 'a1688' ? 'DeepSeek ищет продавцов на 1688 из Шэньчжэня: ссылки на 1688, цена по 起批量, адрес компании для визита. Чего нет — пометит «на 1688 в Шэньчжэне нет».' : dsGeo() === 'sz' ? 'DeepSeek ищет только в Шэньчжэне; чего там нет — пометит «в Шэньчжэне нет» и подскажет, где есть в Китае.' : dsGeo() === 'gd' ? 'Сначала Шэньчжэнь, чего нет — Дунгуань и Гуанчжоу, затем другие города Китая.' : 'Любой город материкового Китая, в приоритете производитель или официальный дистрибьютор.'}</p>
    <h2>Пакеты заданий <span class="muted">(${B_.length})</span></h2>${B_.map(bun).join('') || '<p class="muted pad">Всё куплено.</p>'}
    <h2>Поштучно — одна строка</h2>
    <label class="fl">Ключевое слово, модель или название<input class="f" id="dsQ" value="${esc(ui.dsTxt || '')}" placeholder="например: XT60, RM3100, термоусадка, 碳纤维管" autocomplete="off" enterkeyhint="search"></label>
    <div id="dsQr"></div>
    <label class="fl">Или выбрать из списка<select class="f" id="dsOneSel"><option value="">— выберите строку —</option>${(() => { const L = dsLines(), ps = [...new Set(L.map(l => l.pos))].sort((a, b) => posOrd(a) - posOrd(b));
      return ps.map(n => `<optgroup label="Поз. ${esc(n)}">${L.filter(l => l.pos === n).map(l => `<option value="${l.id}"${ui.dsCur === 'one-' + l.id ? ' selected' : ''}>${esc(String(l.model || l.name).slice(0, 80))}</option>`).join('')}</optgroup>`).join(''); })()}</select></label>
    <p class="muted small">Или кнопка «DeepSeek 🔍» у строки в карточке позиции (шаг «2 · Закупка»). Выбранная строка станет текущим заданием — дальше кнопки 1–4 ниже.</p>
    <h2>Задание и ответ DeepSeek</h2>${dsCurB(B_) ? `<p class="small">Текущее задание: <b class="flowcur">${esc(dsCurB(B_).name)}</b> <span class="muted">— пакет («Скопировать задание») или строка поштучно</span></p>` : ''}
    <textarea id="dsIn" class="f" rows="5" placeholder="Сюда — задание, потом ответ DeepSeek"></textarea>${flowBar()}
    <h2 id="shopsH">Магазины <span class="muted">(${shops.length}${its.length ? ` · ${found.size} строк` : ''})</span></h2>
    ${shops.length ? `<div class="shq"><input id="shQ" type="search" class="f" value="${esc(ui.shQ || '')}" placeholder="Поиск: труба, XT60, 华强北, название магазина…" autocomplete="off" enterkeyhint="search"><span id="shQn" class="muted small"></span></div>` : ''}<div id="shList">
    <p class="muted small dsfrom">Строятся по закупке: только строки, которые сейчас во вкладке «2 · Закупка». Изменили выбор — «Сохранить и передать в закупку», и магазины обновятся.${hid || ui.dsAll ? ` <button type="button" class="mini2" data-a="dsall">${ui.dsAll ? 'Только закупка' : `Показать убранное из закупки (${hid})`}</button>` : ''}</p>
    ${shops.length ? shops.map(shop).join('') : '<p class="muted pad">Пока пусто — загрузите ответ DeepSeek.</p>'}
    ${(() => { const no = its.filter(i => !i.shop || !ds.shops[i.shop]); return no.length ? `<details class="shp unv"><summary><span class="mid"><b>Нет в выбранном районе</b><small>DeepSeek не нашёл магазин — в «замене» указано, где есть в Китае</small></span><span class="cnt">${no.length} стр.</span></summary><div class="shb"><ul class="shl">${no.sort((a, b) => posOrd(a.pos) - posOrd(b.pos)).map(line).join('')}</ul></div></details>` : ''; })()}
    ${(() => { const used = new Set(dsIts(true).map(i => i.shop)), rs = Object.values(ds.shops).filter(x => !used.has(x.key));
      return rs.length ? `<details class="shp rsv"><summary><span class="mid"><b>Запасные магазины</b><small>DeepSeek назвал их как запасной вариант — строк за ними нет</small></span><span class="cnt">${rs.length}</span></summary><div class="shb"><ul class="shl">${rs.map(x => `<li><span><b>${esc(x.name || x.name_cn)}</b>${x.name_cn && x.name !== x.name_cn ? ` <span lang="zh">${esc(x.name_cn)}</span>` : ''}<small>${esc([x.type, x.city].filter(Boolean).join(' · '))}</small>${x.address_cn || x.address ? `<small lang="zh">${esc(x.address_cn || x.address)}</small>` : ''}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span><span class="end">${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">сайт ↗</a>` : ''}</span></li>`).join('')}</ul></div></details>` : ''; })()}
    </div>${lkHtml()}
    ${shops.length ? `<div class="ra"><button type="button" data-a="dshare">Отправить список магазинов текстом</button><button type="button" class="danger" data-a="dclr">Очистить результаты</button></div>` : ''}`;
  if (keepIn) $('#dsIn').value = keepIn;
  if ($('#shQ')) { $('#shQ').oninput = () => { ui.shQ = $('#shQ').value.trim(); ls.set(LS_UI, ui); shFilter(); };
    $('#shQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#shQ').blur(); } }; shFilter(); }
  const qr = () => { const q = $('#dsQ').value.trim(), m = dsFind(q), N = 12;
    $('#dsQr').innerHTML = q ? `<div class="ra dsqr">${m.slice(0, N).map(r => `<button type="button" data-one="${r.id}">поз. ${esc(r.pos)} · ${esc(String(r.t).slice(0, 60))}${r.buy ? '' : ' <small class="muted">(база)</small>'}</button>`).join('')}</div>
      ${m.length > N ? `<p class="muted small">Ещё ${m.length - N} — уточните слово.</p>` : m.length ? '' : '<p class="muted small">В базе не найдено — можно искать этим текстом.</p>'}
      <div class="ra"><button type="button" class="primary" data-a="dtxt">Искать в DeepSeek: «${esc(q.slice(0, 40))}»</button></div>` : ''; };
  $('#dsQ').oninput = () => { ui.dsTxt = $('#dsQ').value.trim(); ls.set(LS_UI, ui); qr(); };
  $('#dsQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#dsQ').blur(); } };
  qr();
  $('#dsOneSel').onchange = e => { if (!e.target.value) return; ui.dsCur = 'one-' + e.target.value; ls.set(LS_UI, ui); const y = window.scrollY; renderSup(); window.scrollTo(0, y); toast('Задание по одной строке → «1 · Вставить задание»'); };
  if (dsCurB(B_)) flowBind($('#supV'), $('#dsIn'), () => { const c = dsCurB(B_); return c ? c.prompt || dsPrompt(c) : null; }, t => {
    try { const d = dsParse(t); if (d && Array.isArray(d.addresses)) { const c = dsCurB(B_), n = adImport(d, c && c.S); $('#dsIn').value = ''; renderAll(); toast(`Проверено адресов: ${n}`); return true; }
      if (d && Array.isArray(d.links)) { const c = dsCurB(B_), n = chkImport(d, c && c.L); $('#dsIn').value = ''; renderAll(); toast(`Проверено ссылок: ${n}`); return true; }
      const r = dsImport(t); ui.dsNew = r.keys; ui.dsHi = ''; ls.set(LS_UI, ui); $('#dsIn').value = ''; renderAll(); shopsGo(); toast(`Загружено: ${r.n} строк, ${r.shops} магазинов — ниже, отмечены «новое»`); return true; }
    catch (err) { toast('Нет блока json в ответе — скопируйте ответ DeepSeek целиком'); return false; } });
}
// ---- автопоиск: сервис на компьютере сам задаёт вопросы в чате DeepSeek (app/deepseek.py), здесь — опрос и загрузка ответов ----
let dsSt = null, dsTimer = null;
const DS_STATE = {idle: 'ждёт', login: 'вход в DeepSeek…', running: 'идёт поиск', error: 'ошибка'};
function dsBadge(id) {
  if (!dsSt) return '';
  const d = (dsSt.done || {})[id];
  if (dsSt.current === id) return '<span class="dsb run">⏳ DeepSeek ищет…</span>';
  if ((dsSt.pending || []).includes(id)) return '<span class="dsb">в очереди</span>';
  if (d) return d.ok ? '<span class="dsb ok">✓ ответ загружен</span>' : `<span class="dsb err" title="${esc(d.error)}">⚠ ${esc(String(d.error).slice(0, 70))}</span>`;
  return '';
}
function dsAutoHtml(B_) {
  if (!dsSt) return `<div class="dsa off"><b>Автопоиск</b><p class="small muted">Работает, когда программа запущена на компьютере (сервис конфигуратора, см. README): она сама задаёт вопросы в DeepSeek и загружает ответы сюда. Здесь — ручной режим ниже.</p></div>`;
  if (!dsSt.available) return `<div class="dsa off"><b>Автопоиск</b><p class="small">На компьютере с программой выполните: <code>pip install playwright</code> и <code>playwright install chromium</code>, затем перезапустите программу.</p></div>`;
  const busy = dsSt.state === 'running' || dsSt.state === 'login' || (dsSt.pending || []).length;
  const left = B_.filter(b => { const d = (dsSt.done || {})[b.id]; return !(d && d.ok); }).length;
  return `<div class="dsa"><div class="dsh"><b>Автопоиск</b><span class="dsb ${dsSt.state === 'error' ? 'err' : busy ? 'run' : 'ok'}">${esc(DS_STATE[dsSt.state] || dsSt.state)}</span></div>
    ${dsSt.msg ? `<p class="small">${esc(dsSt.msg)}</p>` : ''}
    <p class="small muted">${dsSt.logged_in ? 'Вход в DeepSeek выполнен.' : 'Сначала «Войти в DeepSeek»: на компьютере откроется окно браузера — войдите своим логином (пароль вводите только там, он никуда не передаётся).'} Пакеты идут по очереди с паузой; окно браузера не закрывайте.</p>
    <div class="ra"><button type="button" data-a="dlogin"${busy ? ' disabled' : ''}>Войти в DeepSeek</button>
      ${busy ? '<button type="button" class="danger" data-a="dstop">Стоп</button>' : `<button type="button" class="primary" data-a="drun"${left ? '' : ' disabled'}>Найти всё автоматически (${left})</button>`}
      <label class="chk small"><input type="checkbox" id="dsThink"${ui.dsThink ? ' checked' : ''}> Глубокое мышление (дольше)</label></div></div>`;
}
async function dsApi(path, body) {
  const r = await fetch('api/ds/' + path, body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.status);
  return r.json();
}
async function dsPoll() {
  clearTimeout(dsTimer);
  try { dsSt = await dsApi('status'); } catch (e) { dsSt = null; }
  if (dsSt) {
    trip.ds = trip.ds || {shops: {}, items: {}}; const got = trip.ds.got = trip.ds.got || {};
    let imp = 0, bad = 0;
    Object.entries(dsSt.done || {}).forEach(([id, d]) => { if (!d.ok || got[id] === d.ts || /^b\d/.test(id)) return; try { dsImport(d.text); imp++; } catch (e) { bad++; } got[id] = d.ts; });
    if (imp || bad) { save(); toast(`DeepSeek: загружено пакетов ${imp}${bad ? `, не разобрано ${bad}` : ''}`); if (ui.view !== 'sup') renderAll(); }
    if (dsSt.state === 'running' || dsSt.state === 'login' || (dsSt.pending || []).length) dsTimer = setTimeout(dsPoll, 3000);
  }
  if (ui.view === 'sup') { const y = window.scrollY; renderSup(); window.scrollTo(0, y); }
}
if (location.protocol.startsWith('http')) setTimeout(dsPoll, 800);
function dsText() {
  const ds = trip.ds || {shops: {}, items: {}}, its = dsIts(), BM = buyMap();
  const o = s => Math.min(900, ...its.filter(i => i.shop === s.key).map(i => posOrd(i.pos)));
  return Object.values(ds.shops).sort((a, b) => o(a) - o(b)).map(s => { const li = its.filter(i => i.shop === s.key).sort((a, b) => posOrd(a.pos) - posOrd(b.pos)); if (!li.length) return '';
    return `${s.name || s.name_cn}${s.name_cn && s.name ? ' / ' + s.name_cn : ''}${s.verified === false ? ' (не проверено)' : ''}\n${s.address_cn || ''}${s.address ? '\n' + s.address : ''}${s.contact ? '\nКонтакт: ' + s.contact : ''}\n` +
      li.map(i => `  • поз. ${i.pos}: ${i.model || (byIdV1().get(i.id) || {}).name}${i.price_cny ? ' — ¥' + i.price_cny : ''}${(BM.get(i.id) || {}).bought ? ' (куплено)' : ''}`).join('\n'); }).filter(Boolean).join('\n\n');
}
$('#supV').addEventListener('change', e => { if (e.target.id === 'dsThink') { ui.dsThink = e.target.checked; ls.set(LS_UI, ui); } });
$('#supV').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.lkc) {   // ручная метка: ✓ → ✗ → сброс (ссылки и адреса)
    const u = b.dataset.lkc, c = lkGet(u);
    if (!c || !c.st || c.by !== 'me') lkSet(u, 'ok', 'me'); else if (c.st === 'ok') lkSet(u, 'bad', 'me'); else lkSet(u, '', 'me');
    save();
    const op = [...$('#supV').querySelectorAll('details')].map(d => d.open), y = window.scrollY;   // перерисовать, сохранив раскрытые карточки
    renderSup(); $('#supV').querySelectorAll('details').forEach((d, i) => { if (op[i]) d.open = true; }); window.scrollTo(0, y); return;
  }
  if (b.dataset.a === 'adds') {
    if (!adShops().filter(adNeed).length) { toast('Все адреса уже проверены вами'); return; }
    ui.dsCur = 'chka'; ls.set(LS_UI, ui); renderSup(); $('#dsIn').scrollIntoView({block: 'center'}); toast('Задание «Проверка адресов» → «1 · Вставить задание»'); return;
  }
  if (b.dataset.adfix) {
    const k = b.dataset.adfix, sh = (trip.ds.shops || {})[k], c = lkGet('addr:' + k); if (!sh || !c || !c.fix) return;
    sh.address_cn_old = sh.address_cn || sh.address || ''; sh.address_cn = c.fix; if (c.phone && !sh.contact) sh.contact = c.phone;
    lkSet('addr:' + k, 'ok', 'ds', 'адрес заменён на верный · был: ' + sh.address_cn_old); save();
    const y = window.scrollY; renderSup(); window.scrollTo(0, y); toast('Адрес заменён'); return;
  }
  if (b.dataset.a === 'lkds') {
    if (!lkUrls().filter(lkNeed).length) { toast('Все ссылки уже проверены'); return; }
    ui.dsCur = 'chk'; ls.set(LS_UI, ui); renderSup(); $('#dsIn').scrollIntoView({block: 'center'}); toast('Задание «Проверка ссылок» → «1 · Вставить задание»'); return;
  }
  if (b.dataset.a === 'lkpc') {
    const L = lkUrls(); b.disabled = true; b.textContent = 'Проверяю…';
    try {
      const r = await fetch('api/links/check', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({urls: L.map(l => l.url)})});
      if (!r.ok) throw new Error(r.status);
      const d = await r.json(); let bad = 0;
      d.links.forEach(l => { const c = lkGet(l.url); if (c && c.st && (c.by === 'me' || (l.st === 'blocked' && c.st !== 'blocked') || (l.st === 'ok' && c.st === 'warn'))) return; lkSet(l.url, l.st, 'pc', l.note, l.title); if (l.st === 'bad') bad++; });
      save(); const y = window.scrollY; renderSup(); window.scrollTo(0, y); toast(`Проверено: ${d.links.length}, не открываются: ${bad}`);
    } catch (err) { b.disabled = false; b.textContent = 'Проверить с компьютера'; toast('Не удалось: ' + err.message); }
    return;
  }
  if (b.dataset.one || b.dataset.a === 'dtxt') {
    if (b.dataset.a === 'dtxt') { ui.dsTxt = $('#dsQ').value.trim(); if (!ui.dsTxt) return; ui.dsCur = 'txt'; } else ui.dsCur = 'one-' + b.dataset.one;
    ls.set(LS_UI, ui); renderSup(); $('#dsIn').scrollIntoView({block: 'center'}); toast('Задание готово → «1 · Вставить задание»'); return;
  }
  if (b.dataset.a === 'dshops') { ui.dsHi = b.dataset.b; ls.set(LS_UI, ui); renderSup(); shopsGo(); const n = document.querySelectorAll('#supV details.shp.hi').length; toast(n ? `Магазинов по пакету: ${n} — выделены рамкой` : 'По этому пакету магазины ещё не загружены'); return; }
  if (b.dataset.a === 'dsall') { ui.dsAll = !ui.dsAll; ls.set(LS_UI, ui); const y = window.scrollY; renderSup(); window.scrollTo(0, y); return; }
  if (b.dataset.geo) { ui.dsGeo = b.dataset.geo; ls.set(LS_UI, ui); const y = window.scrollY; renderSup(); window.scrollTo(0, y); return; }
  if (b.dataset.a === 'dprompt') {
    const bb = dsBundles().find(x => x.id === b.dataset.b); if (!bb) return;
    const t = dsPrompt(bb); ui.dsCur = bb.id; ls.set(LS_UI, ui);
    const cur = $('#supV .flowcur'); if (cur) cur.textContent = bb.name; if ($('#dsOneSel')) $('#dsOneSel').value = '';
    try { await navigator.clipboard.writeText(t); toast('Задание скопировано — вставьте в DeepSeek'); b.textContent = '✓ Скопировано'; }
    catch (err) { dlg(`<h2>Задание для DeepSeek</h2><textarea class="f" rows="14" readonly>${esc(t)}</textarea><div class="row2"><button type="button" onclick="this.closest('dialog').close()">Закрыть</button></div>`); }
  } else if (b.dataset.a === 'dcopy') { navigator.clipboard.writeText(b.dataset.t).then(() => toast('Адрес скопирован'), () => toast(b.dataset.t)); }
  else if (b.dataset.a === 'dshare') shareText(dsText(), 'Магазины');
  else if (b.dataset.a === 'dlogin') { try { dsSt = await dsApi('login', {}); toast('На компьютере открылось окно DeepSeek — войдите'); } catch (err) { toast('Не удалось: ' + err.message); } dsPoll(); }
  else if (b.dataset.a === 'drun') {
    const jobs = dsBundles().filter(x => { const d = ((dsSt || {}).done || {})[x.id]; return !(d && d.ok); }).map(x => ({id: x.id, name: x.name, prompt: dsPrompt(x)}));
    try { dsSt = await dsApi('run', {jobs, search: true, think: !!ui.dsThink}); toast(`Отправлено пакетов: ${jobs.length}`); } catch (err) { toast('Не удалось: ' + err.message); } dsPoll();
  }
  else if (b.dataset.a === 'dstop') { try { await dsApi('stop', {}); } catch (err) {} dsPoll(); }
  else if (b.dataset.a === 'dclr') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно очистить? (предложения в позициях останутся)'; return; }
    trip.ds = {shops: {}, items: {}}; save(); renderAll();
  }
});

// ---- пополнение базы комплектующих через DeepSeek: «CUAV 7 Pro+» → строка базы (+ обязательные кабели / модули) ----
// Ручной режим (iPad): задание → DeepSeek → «Вставить из буфера»; автопоиск — если программа запущена на компьютере.
// Добавленное хранится в trip.baseAdd (в телефоне / iPad, входит в резервную копию), видно на шаге «Выбор» и в карточке.
const DB_KIT = '__kit', DB_NEW = '__new';
let dbRows = null, dbCtx = null;
function dbApply() {   // дополнения → в базу v1 (при загрузке и после изменений)
  if (!v1) return;
  v1.items = v1.items.filter(x => !x.user).concat((trip.baseAdd || []).map(x => Object.assign({}, x)));
  v1.items.forEach(x => {   // масса / цена, проверенные DeepSeek по интернету и принятые («Принять в базу») — trip.v1fix
    if (x._o) { x.mass_g = x._o.mass_g; x.price = x._o.price; delete x._o; }
    const f = (trip.v1fix || {})[x.id]; if (!f) return;
    x._o = {mass_g: x.mass_g, price: x.price}; if (f.mass_g != null) x.mass_g = f.mass_g; if (f.price != null) x.price = f.price;
  });
  v1._by = null; autoMemo = null;
}
function dbPrompt(n, catName, q) {
  const p = cat.positions.find(x => x.num === n), m = choiceModel(n), c = m.cats.find(x => x.cat === catName);
  const reqs = (p.reqs || []).slice(0, T.KEY_REQS).map(r => `  • ${anon(r.param)}: ${anon(r.value)}`).join('\n');
  const now = (c ? c.opts : m.kit).slice(0, 6).map(x => `  • ${anon(x.model || x.var || x.name)}${x.price != null ? ` — $${x.price}` : ''}`).join('\n');
  const role = catName === DB_KIT ? 'строка комплекта (кабель / модуль / принадлежность) к позиции' : `вариант выбора в категории «${catName === DB_NEW ? 'новая' : anon(catName)}»`;
  return `Ты — инженер-снабженец. С помощью поиска в интернете найди точные данные комплектующего для UAV (беспилотный самолёт с ДВС, бортовая сеть 24 В / 12 В, эксплуатация 3 500–4 000 м, −40…+50 °C) и заполни строку базы комплектующих.

ЗАПРОС: «${q}» — так написал пользователь; уточни точное название модели и производителя.
Позиция ${n} «${anon(p.title)}», ${role}.
${reqs ? 'Ключевые требования ТЗ к позиции:\n' + reqs + '\n' : ''}${now ? 'Сейчас в базе для сравнения:\n' + now + '\n' : ''}
ПРАВИЛА
1. Производитель и продавцы — материковая КНР. Если производитель не из КНР — напиши это в tz_note и предложи аналог из КНР отдельной строкой.
2. НЕ ВЫДУМЫВАЙ: чего не нашёл — null. Цена — с источником (официальный сайт, 1688, Taobao / Tmall, JD), дата.
3. Масса, питание (напряжение, ток, мощность), ключевые характеристики — по паспорту производителя.
4. Отдельными строками (role "kit") — то, что нужно к модели и не входит в комплект поставки: кабели, модули питания, антенны, крепления. Не больше 6.
5. kw_cn — ключевые слова для поиска в Китае: иероглифы / английский.
6. Ответ: ОДИН блок \`\`\`json по схеме, затем коротко замечания по-русски.

СХЕМА
{"items":[{"role":"main | kit","name":"наименование по-русски","model":"точная модель","maker":"производитель, город","spec":"ключевые характеристики","price_usd":null,"price_cny":null,"price_src":"","url":"","kw_cn":"","mass_g":null,"voltage":"","current":"","power_w":null,"qty1":1,"unit":"шт.","moq":"","term":"","tz":"да | нет | проверить","tz_note":"","confidence":"высокая | средняя | низкая"}]}`;
}
function dbParse(txt) {
  const d = dsParse(txt), xs = Array.isArray(d) ? d : d.items;
  if (!Array.isArray(xs) || !xs.length) throw new Error('нет items');
  return xs.filter(x => x && (x.model || x.name)).map((x, i) => ({...x, role: x.role === 'kit' ? 'kit' : (i === 0 || x.role === 'main' ? 'main' : 'kit'), on: true}));
}
function dbPreview() {
  if (!dbRows) return '';
  const pr = x => num(x.price_usd) != null ? usd(num(x.price_usd)) : num(x.price_cny) != null ? `¥${num(x.price_cny)}` : 'цена ?';
  return `<h3>Что добавить в базу</h3>${dbRows.map((x, i) => `<label class="chk dbr${x.role === 'main' ? ' main' : ''}"><input type="checkbox" data-dbi="${i}"${x.on ? ' checked' : ''}>
    <span><b>${esc(x.model || x.name)}</b> <span class="muted">${x.role === 'main' ? 'модель' : 'к ней'} · ${pr(x)}${x.mass_g ? ` · ${esc(x.mass_g)} г` : ''}</span>
    <small>${esc([x.maker, x.spec].filter(Boolean).join(' · ').slice(0, 220))}</small>
    ${x.tz && x.tz !== 'да' ? `<small class="tzn">ТЗ: ${esc(x.tz)}${x.tz_note ? ' — ' + esc(x.tz_note) : ''}</small>` : ''}<small class="muted">уверенность: ${esc(x.confidence || '?')}${x.url ? ` · <a href="${esc(x.url)}" target="_blank" rel="noopener">ссылка ↗</a>` : ''}</small></span></label>`).join('')}
    <label class="chk"><input type="checkbox" id="dbPick" checked> <span>Сразу выбрать эту модель на шаге «Выбор»</span></label>
    <div class="row2"><button type="button" class="primary" id="dbSave">Добавить в базу (${dbRows.filter(x => x.on).length})</button></div>`;
}
function dbDialog(n) {
  const p = cat.positions.find(x => x.num === n), m = choiceModel(n);
  dbCtx = dbCtx && dbCtx.n === n ? dbCtx : {n, cat: m.cats.length ? m.cats[0].cat : DB_NEW, q: '', newCat: ''};
  const auto = dsSt && dsSt.available;
  dlg(`<h2>Добавить в базу — поз. ${n}</h2><p class="muted small">${esc(p.title)}</p>
    <label class="fl">Модель (как знаете)<input class="f" id="dbQ" value="${esc(dbCtx.q)}" placeholder="например: CUAV 7 Pro+" autocomplete="off"></label>
    <label class="fl">Куда<select class="f" id="dbCat">${m.cats.map(c => `<option value="${esc(c.cat)}"${dbCtx.cat === c.cat ? ' selected' : ''}>Вариант: ${esc(c.cat)}</option>`).join('')}
      <option value="${DB_NEW}"${dbCtx.cat === DB_NEW ? ' selected' : ''}>Новая категория выбора…</option><option value="${DB_KIT}"${dbCtx.cat === DB_KIT ? ' selected' : ''}>Строка комплекта (кабель, модуль)</option></select></label>
    <label class="fl" id="dbNewL"${dbCtx.cat === DB_NEW ? '' : ' hidden'}>Название категории<input class="f" id="dbNew" value="${esc(dbCtx.newCat)}" placeholder="например: Полётный контроллер"></label>
    ${FLOW_STEPS}
    <textarea class="f" id="dbIn" rows="3" placeholder="Сюда — задание, потом ответ DeepSeek"></textarea>${flowBar()}${auto ? '<div class="ra"><button type="button" id="dbAuto">Найти автоматически</button></div>' : ''}
    <div id="dbPrev">${dbPreview()}</div>
    <div class="row2"><button type="button" id="dbClose">Закрыть</button></div>`);
  const sync = () => { dbCtx.q = $('#dbQ').value.trim(); dbCtx.cat = $('#dbCat').value; dbCtx.newCat = $('#dbNew').value.trim(); $('#dbNewL').hidden = dbCtx.cat !== DB_NEW; };
  ['#dbQ', '#dbCat', '#dbNew'].forEach(s => { $(s).oninput = sync; $(s).onchange = sync; });
  const need = () => { sync(); if (!dbCtx.q) { toast('Напишите модель'); $('#dbQ').focus(); return false; } if (dbCtx.cat === DB_NEW && !dbCtx.newCat) { toast('Напишите название категории'); $('#dbNew').focus(); return false; } return true; };
  const prompt = () => dbPrompt(n, dbCtx.cat === DB_NEW ? dbCtx.newCat : dbCtx.cat, dbCtx.q);
  const load = t => { try { dbRows = dbParse(t); $('#dbPrev').innerHTML = dbPreview(); bindPrev(); $('#dbPrev').scrollIntoView({block: 'start'}); return true; } catch (err) { $('#dbIn').value = t; toast('Нет блока json в ответе — скопируйте ответ DeepSeek целиком'); return false; } };
  flowBind($('#dlgBody'), $('#dbIn'), () => need() ? prompt() : null, t => { const ok = load(t); if (ok) $('#dbIn').value = ''; return ok; });
  $('#dbClose').onclick = () => $('#dlg').close();
  if ($('#dbAuto')) $('#dbAuto').onclick = async () => {
    if (!need()) return;
    const id = 'b' + Date.now(), b = $('#dbAuto'); b.disabled = true; b.textContent = '⏳ DeepSeek ищет…';
    try { await dsApi('run', {jobs: [{id, name: 'База: ' + dbCtx.q, prompt: prompt()}], search: true, think: !!ui.dsThink}); } catch (err) { toast('Не удалось: ' + err.message); b.disabled = false; return; }
    for (let i = 0; i < 400 && $('#dlg').open; i++) {
      await new Promise(r => setTimeout(r, 3000));
      const st = await dsApi('status').catch(() => null), d = st && st.done[id];
      if (d) { b.disabled = false; b.textContent = 'Найти автоматически'; if (d.ok) load(d.text); else toast('DeepSeek: ' + d.error); dsApi('forget', [id]).catch(() => {}); return; }
    }
  };
  function bindPrev() {
    $('#dbPrev').querySelectorAll('[data-dbi]').forEach(c => { c.onchange = () => { dbRows[c.dataset.dbi].on = c.checked; $('#dbSave').textContent = `Добавить в базу (${dbRows.filter(x => x.on).length})`; }; });
    if ($('#dbSave')) $('#dbSave').onclick = () => { sync(); const k = dbSave(n, dbCtx.cat === DB_NEW ? dbCtx.newCat : dbCtx.cat, dbRows.filter(x => x.on), $('#dbPick').checked); dbRows = null; dbCtx = null; $('#dlg').close(); renderAll(); toast(`Добавлено в базу: ${k}`); };
  }
  bindPrev();
}
function dbSave(n, catName, rows, pick) {
  trip.baseAdd = trip.baseAdd || [];
  const base = Date.now(), rate = trip.rate || 7.2, kitOnly = catName === DB_KIT;
  const mainRow = kitOnly ? null : rows.find(x => x.role === 'main');
  let mainId = null;
  const mk = (x, i, isMain) => {
    const id = 1e12 + base * 10 % 1e12 + i, pu = num(x.price_usd), pc = num(x.price_cny);
    const it = {id, pos: n, inc: false, type: isMain ? 'choice' : (mainId ? 'linked' : 'base'), group: 'Добавлено (DeepSeek)', section: 'Добавлено через DeepSeek',
      name: x.name || x.model, model: x.model || x.name, spec: [x.maker, x.spec].filter(Boolean).join(' · '), unit: x.unit || 'шт.', qty1: num(x.qty1) || 1,
      price: pu != null ? pu : pc != null ? Math.round(pc / rate * 100) / 100 : null,
      src: ['DeepSeek', x.confidence && 'уверенность: ' + x.confidence, x.price_src, new Date().toLocaleDateString('ru-RU')].filter(Boolean).join(' · '),
      term: x.term || '', moq: x.moq || '', url: x.url || '', kw: x.kw_cn || '', mass_g: num(x.mass_g), voltage: x.voltage || '', current: x.current || '', power_w: num(x.power_w),
      tz: x.tz || '', tz_note: x.tz_note || '', user: true, ts: base};
    if (isMain) { it.cat = catName; it.var = x.model || x.name; }
    if (!isMain && mainId) it.links = [mainId];
    if (!isMain && !mainId) it.inc = true;   // строка комплекта без модели — включена
    return it;
  };
  const out = [];
  if (mainRow) { const it = mk(mainRow, 0, true); mainId = it.id; out.push(it); }
  rows.filter(x => x !== mainRow).forEach((x, i) => out.push(mk(x, i + 1, false)));
  trip.baseAdd.push(...out); dbApply();
  const e = T.entry(trip, cat, n); e.pv = e.pv || {};
  if (mainId && pick) { if (e.pv[catName]) (e.pv._prev = e.pv._prev || {})[catName] = e.pv[catName]; e.pv[catName] = mainId; }   // прежний выбор — вернуть при удалении
  resel(); touch(e);
  return out.length;
}
function dbDelete(id) {
  const x = (trip.baseAdd || []).find(y => y.id === id); if (!x) return;
  const gone = new Set([id, ...trip.baseAdd.filter(y => (y.links || []).includes(id)).map(y => y.id)]);
  trip.baseAdd = trip.baseAdd.filter(y => !gone.has(y.id));
  const e = T.entry(trip, cat, x.pos); if (e.pv) { Object.keys(e.pv).forEach(k => { if (k[0] !== '_' && gone.has(e.pv[k])) { const pr = (e.pv._prev || {})[k]; if (pr && byIdV1().has(pr) && !gone.has(pr)) e.pv[k] = pr; else delete e.pv[k]; if (e.pv._prev) delete e.pv._prev[k]; } }); if (e.pv._ov) gone.forEach(g => delete e.pv._ov[g]); }
  dbApply(); resel(); touch(e);
}
function dbList() {
  const xs = (trip.baseAdd || []).slice().sort((a, b) => a.pos.localeCompare(b.pos) || a.id - b.id);
  dlg(`<h2>Добавлено в базу через DeepSeek <span class="muted">(${xs.length})</span></h2>
    <p class="muted small">Хранится в этом устройстве и в резервной копии. «Файл для базы» — отдать инженеру, чтобы внести в общую базу (data/base_add.json).</p>
    ${xs.length ? `<ul class="shl">${xs.map(x => `<li><span class="num">${esc(x.pos)}</span><span><b>${esc(x.model || x.name)}</b><small>${esc(x.cat ? 'вариант: ' + x.cat : x.links ? 'к модели' : 'строка комплекта')} · ${x.price != null ? usd(x.price) : 'цена ?'}</small></span>
      <span class="end"><button type="button" class="mini2" data-dbdel="${x.id}">Удалить</button></span></li>`).join('')}</ul>` : '<p class="muted">Пока ничего. На шаге «Выбор» у позиции — «＋ Модель через DeepSeek».</p>'}
    <div class="row2">${xs.length ? '<button type="button" id="dbExp">Файл для базы (JSON)</button>' : ''}<button type="button" id="dbLc">Закрыть</button></div>`);
  $('#dbLc').onclick = () => $('#dlg').close();
  $('#dlgBody').querySelectorAll('[data-dbdel]').forEach(b => { b.onclick = () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно?'; return; }
    dbDelete(Number(b.dataset.dbdel)); renderAll(); dbList(); }; });
  if ($('#dbExp')) $('#dbExp').onclick = async () => {
    const t = JSON.stringify({items: xs.map(({user, ts, ...x}) => x)}, null, 1);
    if (!await shareFile(`uchur-baza-dopolneniya-${stamp()}.json`, t, 'application/json')) shareText(t, 'Дополнения базы');
  };
}

// ---- свои фото (с iPad: «Фото» / камера) — IndexedDB, уменьшаются до 800 px; поверх фото базы ----
const PH = new Map();   // id строки базы → blob: URL своего фото
const phSrc = x => x ? (PH.get(x.id) || (x.photo ? 'photos/' + x.photo : '')) : '';
const phDbOpen = () => new Promise((ok, no) => { const r = indexedDB.open('uchur-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function phLoad() {
  try {
    const db = await phDbOpen(), st = db.transaction('p').objectStore('p');
    await new Promise(ok => { const q = st.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return ok(); PH.set(Number(c.key), URL.createObjectURL(c.value)); c.continue(); }; q.onerror = ok; });
  } catch (e) { /* нет IndexedDB — без своих фото */ }
}
async function phPut(id, blob) {
  const db = await phDbOpen();
  await new Promise((ok, no) => { const tx = db.transaction('p', 'readwrite'); blob ? tx.objectStore('p').put(blob, id) : tx.objectStore('p').delete(id); tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
  if (PH.has(id)) URL.revokeObjectURL(PH.get(id));
  if (blob) PH.set(id, URL.createObjectURL(blob)); else PH.delete(id);
}
function phResize(file, max = 800) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('toBlob')), 'image/jpeg', 0.82); };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('Не картинка')); };
    im.src = u;
  });
}
// кнопка «＋📷»: label с скрытым input[type=file] — открывает «Фото» / камеру iPad
const phAdd = (id, text = '＋📷', cls = 'phb add') => `<label class="${cls}" title="Добавить своё фото"><input type="file" accept="image/*" data-phadd="${id}" hidden>${text}</label>`;
const phMine = id => PH.has(id) ? `<button type="button" class="mini2" data-phdel="${id}">Убрать своё фото</button>` : '';
document.addEventListener('change', async e => {
  const t = e.target; if (!t.dataset || t.dataset.phadd === undefined || !t.files || !t.files[0]) return;
  try { await phPut(Number(t.dataset.phadd), await phResize(t.files[0])); toast('Фото добавлено'); }
  catch (err) { toast('Не удалось добавить фото: ' + err.message); return; }
  phRefresh();
}, true);
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-phdel]'); if (!b) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно убрать?'; return; }
  await phPut(Number(b.dataset.phdel), null).catch(() => {}); toast('Своё фото убрано'); phRefresh();
}, true);
function phRefresh() {
  const y = window.scrollY; renderAll();
  if ($('#card').open && open) openCard(open, true);
  if ($('#dlg').open && $('#dlgBody').dataset.ph) phDialog(true);
  window.scrollTo(0, y);
}

document.addEventListener('click', e => {   // «＋ фото» внутри плитки (там нельзя вложить label) — общий скрытый выбор файла
  const b = e.target.closest('[data-phpick]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  let f = $('#phFile'); if (!f) { f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.id = 'phFile'; f.hidden = true; document.body.append(f); }
  f.value = ''; f.dataset.phadd = b.dataset.phpick; f.click();
}, true);
// ---- фото через DeepSeek: ссылки на фото и страницы товаров для строк без фото ----
const PH_MAX = 20;
function phLines() {   // выбранные строки без фото (без «не нужно»)
  const out = [], seen = new Set();
  cat.positions.forEach(p => { const e = T.entry(trip, cat, p.num); if (e.status === 'skip') return;
    (e.sel || []).forEach(s => { const x = byIdV1().get(s.id); if (!x || seen.has(x.id) || phSrc(x)) return; seen.add(x.id); out.push(x); }); });
  return out;
}
function phPrompt(xs, k, n) {
  return `Ты — снабженец. С помощью поиска в интернете найди ФОТОГРАФИИ комплектующих для UAV — чтобы показать продавцу в Китае, что нужно купить.

Для каждой строки:
• images — 1–3 прямые ссылки на изображение товара (URL файла .jpg / .png / .webp) с сайта производителя, 1688, Taobao / Tmall, JD, AliExpress;
• page — ссылка на страницу товара, где это фото есть;
• note — коротко, если нашёл похожий товар, а не точную модель (тогда analog: true).
НЕ ВЫДУМЫВАЙ ссылки: только реально найденные поиском. Не нашёл — images: [], page: "".
Ответ: ОДИН блок \`\`\`json по схеме:
{"photos":[{"id":"L00000","images":["https://..."],"page":"https://...","analog":false,"note":""}]}

ПАКЕТ ${k} из ${n} — ${xs.length} строк
${xs.map(x => `[L${x.id}] ${anon(x.name)}${x.model && x.model !== x.name ? ` · модель: ${anon(x.model)}` : ''}${x.kw ? ` · 关键词: ${x.kw}` : ''}`).join('\n')}`;
}
function phImport(txt) {
  const d = dsParse(txt), xs = Array.isArray(d) ? d : d.photos;
  if (!Array.isArray(xs)) throw new Error('нет photos');
  trip.phq = trip.phq || {}; let n = 0;
  xs.forEach(r => { const id = Number(String(r.id).replace(/\D/g, '')); if (!byIdV1().has(id)) return;
    const img = (r.images || []).filter(u => /^https?:\/\//.test(u)).slice(0, 3), page = /^https?:\/\//.test(r.page || '') ? r.page : '';
    trip.phq[id] = {img, page, analog: !!r.analog, note: r.note || '', ts: Date.now()}; if (img.length || page) n++; });
  save(); return n;
}
const baidu = x => `https://image.baidu.com/search/index?tn=baiduimage&word=${encodeURIComponent(String(x.kw || x.model || x.name).split(' / ')[0])}`;
function phDialog(keep) {
  const xs = phLines(), packs = [];
  for (let i = 0; i < xs.length; i += PH_MAX) packs.push(xs.slice(i, i + PH_MAX));
  const q = trip.phq || {}, found = Object.keys(q).map(Number).filter(id => byIdV1().has(id));
  const all = v1 ? v1.items.filter(x => !/ЗИП/.test(x.name)).length : 0, have = v1 ? v1.items.filter(x => phSrc(x)).length : 0;
  const keepIn = keep && $('#phIn') ? $('#phIn').value : '', y = keep ? $('#dlgBody').scrollTop : 0;
  if (!keep) phCur = 0;
  const res = id => { const x = byIdV1().get(id), r = q[id], src = phSrc(x);
    return `<li class="phr${src ? ' done' : ''}">${src ? `<img src="${esc(src)}" alt="">` : '<span class="noph s">нет фото</span>'}<span class="mid"><b>${esc(x.model || x.name)}</b><small>поз. ${esc(x.pos)}${r && r.analog ? ' · похожий товар' : ''}${r && r.note ? ' · ' + esc(r.note) : ''}</small>
      <span class="ra">${(r ? r.img : []).map((u, i) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Фото ${i + 1} ↗</a>`).join('')}${r && r.page ? `<a class="btn" href="${esc(r.page)}" target="_blank" rel="noopener">Страница ↗</a>` : ''}<a class="btn" href="${baidu(x)}" target="_blank" rel="noopener">Baidu 🔍</a>
      ${phAdd(id, src ? 'Заменить фото' : '＋ Добавить фото', 'btn' + (src ? '' : ' primary'))}${phMine(id)}</span></span></li>`; };
  const ids = [...new Set([...found.filter(id => !phSrc(byIdV1().get(id))), ...found.filter(id => phSrc(byIdV1().get(id)))])];
  dlg(`<h2>Фото комплектующих</h2>
    <p class="muted small">Фото есть у ${have} из ${all} строк базы. Без фото в вашем выборе: <b>${xs.length}</b>.</p>
    ${FLOW_STEPS}<ol class="steps small" start="5">
      <li>У строки «Фото ↗» или «Страница ↗» → в Safari нажать на фото и удерживать → «Сохранить в Фото» → вернуться → «＋ Добавить фото».</li></ol>
    ${packs.length ? `<p class="small">Задание (пакет строк без фото):</p><div class="ra seg3">${packs.map((p, i) => `<button type="button" class="${i === phCur ? 'on' : ''}" data-phk="${i}">${i + 1}${packs.length > 1 ? ` из ${packs.length}` : ''} · ${p.length} стр.</button>`).join('')}</div>
    <textarea class="f" id="phIn" rows="3" placeholder="Сюда — задание, потом ответ DeepSeek"></textarea>${flowBar()}` : '<p>У всего выбранного есть фото.</p>'}
    ${ids.length ? `<h3>Найдено DeepSeek (${ids.length})</h3><ul class="phl">${ids.map(res).join('')}</ul>` : ''}
    ${xs.length ? `<details${ids.length ? '' : ' open'}><summary>Без фото — добавить сразу (${xs.length})</summary><ul class="phl">${xs.filter(x => !q[x.id]).map(x => res(x.id).replace('<li class="phr', '<li class="phr')).join('')}</ul></details>` : ''}
    <div class="row2"><button type="button" id="phX">Закрыть</button></div>`);
  $('#dlgBody').dataset.ph = '1'; $('#dlgBody').scrollTop = y;
  if (keepIn) $('#phIn').value = keepIn;
  $('#dlg').addEventListener('close', () => { delete $('#dlgBody').dataset.ph; }, {once: true});
  $('#phX').onclick = () => $('#dlg').close();
  if (!packs.length) return;
  $('#dlgBody').querySelectorAll('[data-phk]').forEach(b => { b.onclick = () => { phCur = Number(b.dataset.phk); $('#dlgBody').querySelectorAll('[data-phk]').forEach(x => x.classList.toggle('on', x === b)); toast(`Выбрано задание ${phCur + 1} — теперь «1 · Вставить задание»`); }; });
  const load = t => { try { const n = phImport(t); $('#phIn').value = ''; toast(`Найдено фото для строк: ${n}`); phDialog(true); return true; } catch (err) { toast('Нет блока json в ответе — скопируйте ответ DeepSeek целиком'); return false; } };
  flowBind($('#dlgBody'), $('#phIn'), () => phPrompt(packs[phCur], phCur + 1, packs.length), load);
}
// Кнопки по шагам под полем: 1 задание в поле → 2 копировать → (DeepSeek) → 3 очистить → вставить ответ → 4 загрузить
let phCur = 0;
const isTask = t => /Ответ: ОДИН блок/.test(t || '');
const FLOW_STEPS = `<ol class="steps small"><li>«1 · Вставить задание» — задание появится в поле.</li><li>«2 · Скопировать для DeepSeek» → «DeepSeek ↗» (включите «Умный поиск») → вставить, отправить.</li>
  <li>В DeepSeek скопировать ответ → вернуться → «3 · Очистить поле» → нажать в поле → «Вставить».</li><li>«4 · Загрузить ответ» (после вставки загружается сам).</li></ol>`;
function flowBar() {
  return `<div class="ra flow"><button type="button" data-fl="task">1 · Вставить задание</button><button type="button" data-fl="copy">2 · Скопировать для DeepSeek</button><a class="btn" href="${DS_URL}" target="_blank" rel="noopener">DeepSeek ↗</a>
    <button type="button" data-fl="clr">3 · Очистить поле</button><button type="button" class="primary" data-fl="load">4 · Загрузить ответ</button></div>`;
}
const cutWarn = () => { if (dsParse.cut) setTimeout(() => toast('⚠ Ответ DeepSeek оборван — загружено только то, что пришло целиком. В DeepSeek: «Продолжить» → скопировать продолжение → загрузить'), 2300); };
function flowBind(root, area, getTask, load) {
  const bar = area.parentNode.querySelector('.flow'); if (!bar) return;
  const mark = k => bar.querySelectorAll('[data-fl]').forEach(x => x.classList.toggle('done', x.dataset.fl === k));
  bar.querySelector('[data-fl="task"]').onclick = () => { const t = getTask(); if (!t) return; area.value = t; area.scrollTop = 0; mark('task'); toast('Задание в поле → «2 · Скопировать для DeepSeek»'); };
  bar.querySelector('[data-fl="copy"]').onclick = async () => {
    let t = area.value.trim(); if (!t) { t = getTask(); if (!t) return; area.value = t; }
    try { await navigator.clipboard.writeText(t); mark('copy'); toast('Скопировано → «DeepSeek ↗», вставьте и отправьте'); }
    catch (err) { area.focus(); area.select(); toast('Выделено — нажмите «Скопировать»'); }
  };
  bar.querySelector('[data-fl="clr"]').onclick = () => { area.value = ''; area.focus(); mark('clr'); toast('Нажмите в поле → «Вставить» ответ DeepSeek'); };
  bar.querySelector('[data-fl="load"]').onclick = async () => {
    let t = area.value;
    if (!t.trim() || isTask(t)) { try { t = await navigator.clipboard.readText(); } catch (err) { t = ''; } }
    if (!t || isTask(t) || !t.includes('{')) { if (isTask(area.value)) area.value = ''; area.focus(); toast('Нажмите в поле → «Вставить» ответ DeepSeek'); return; }
    if (load(t)) { mark(''); cutWarn(); }
  };
  area.addEventListener('paste', () => setTimeout(() => { const v = area.value; if (!isTask(v) && v.includes('{')) { if (load(v)) { mark(''); cutWarn(); } } }, 50));
}

// ---- карточка позиции ----
// Модели, названные в ТЗ: «Основной — …», «Допустимый аналог — …», «Рекомендуемая модель: …»
function tzModels(pos) {
  return (pos.model || []).filter(t => /^(Основн|Допустим|Рекомендуем|Альтернатив)/.test(t) && !/не (выбрана|определена)|по каналам|других (сборщиков|производителей)|производителей КНР|по КП/.test(t.slice(0, 120)))
    .map(t => ({full: t, short: t.replace(/^[^—:]*[—:]\s*/, '').split(/\s[(—;:]|,|\s(на|или|в исполнении)\s/)[0].trim()}))
    .filter(x => x.short && x.short.length < 60 && /[A-Za-z0-9]/.test(x.short));
}
function suppliers() {
  const set = new Set();
  items().forEach(it => it.e.offers.forEach(o => { if (o.supplier) set.add(o.supplier); }));
  return [...set];
}
function offerHtml(e, o, multi) {
  const on = o.id === e.pick;
  return `<div class="offer${on ? ' on' : ''}" data-o="${esc(o.id)}">
    <label class="pick"><input type="radio" name="pk" data-pick${on ? ' checked' : ''}> <span>${on ? 'Выбрано' : 'Выбрать'}</span></label>
    <button type="button" class="x" data-a="odel" aria-label="Удалить предложение">✕</button>
    <input class="f model" data-of="model" value="${esc(o.model)}" placeholder="Модель" aria-label="Модель">
    <input class="f" data-of="spec" value="${esc(o.spec)}" placeholder="Характеристики (необязательно)" aria-label="Характеристики">
    <div class="pr"><input class="f price" data-of="price" inputmode="decimal" value="${esc(nv(o.price))}" placeholder="${multi ? 'Сумма за всю позицию' : 'Цена за шт.'}" aria-label="Цена">
      <span class="cur" role="group" aria-label="Валюта"><button type="button" data-cur="CNY" class="${o.cur !== 'USD' ? 'on' : ''}">¥</button><button type="button" data-cur="USD" class="${o.cur === 'USD' ? 'on' : ''}">$</button></span>
      <span class="tot" data-tot></span></div>
    <input class="f" data-of="supplier" list="supList" value="${esc(o.supplier)}" placeholder="Поставщик (магазин, компания)" aria-label="Поставщик">
    <input class="f" data-of="contact" value="${esc(o.contact)}" placeholder="WeChat / телефон" aria-label="Контакт">
    <input class="f" data-of="note" value="${esc(o.note)}" placeholder="Заметка: срок, гарантия, фото IMG_…" aria-label="Заметка"></div>`;
}
function totText(it, o) {
  if (o.price === null || o.price === undefined || o.price === '') return '';
  const fake = Object.assign({}, it.e, {pick: o.id}), c = T.cost(cat, trip, it.p, fake);
  if (!c) return '';
  const multi = it.p.lines && it.p.lines.length > 1;
  return multi ? `≈ ${T.money(c.cur === 'USD' ? c.cny : c.usd, c.cur === 'USD' ? 'CNY' : 'USD')}` : `× ${qtyText(it)} = ${T.money(c.amount, c.cur)}`;
}
function planeHtml(n, isX) {
  if (isX || !window.DRAWING) return '';
  const zs = zonesOfPos(n);
  if (!zs.length) return `<div class="ground">${esc(G[groupOf(n)].name)} — наземное, на борту не стоит</div>`;
  return `<div class="cardplane" data-zs="${zs.join(' ')}">${DRAWING.side}<div class="muted small">На борту: ${esc(zs.map(zoneName).join(', '))}</div></div>`;
}
// ---- база комплектующих v1: что покупали/выбирали раньше — модель, цена, ссылка, иероглифы для продавца ----
function v1Items(n) {
  if (!v1) return [];
  // сначала выбранный в v1 вариант, затем прочее выбранное, варианты; ЗИП — в конце
  const rank = x => (x.inc ? 0 : 2) + (x.type === 'choice' ? 0 : 1) + (/ЗИП/.test(x.name) ? 4 : 0);
  return v1.items.filter(x => x.pos === n).sort((a, b) => rank(a) - rank(b));
}
const usd = x => '$' + Number(x).toLocaleString('ru-RU', {maximumFractionDigits: 2});
function v1Html(n) {
  const xs = v1Items(n); if (!xs.length) return '';
  const one = x => `<div class="v1i${x.inc ? '' : ' off'}" data-v1="${x.id}">
    <div class="v1h"><b>${esc(x.model || x.name)}</b>${x.price != null ? `<span class="v1p">${usd(x.price)}${x.qty ? ` × ${fq(x.qty)} ${esc(x.unit || '')}` : ''}</span>` : ''}</div>
    ${x.model ? `<div class="muted small">${esc(x.name)}</div>` : ''}
    ${x.spec ? `<details class="v1s"><summary>Характеристики</summary><div class="small">${esc(x.spec)}</div></details>` : ''}
    ${x.kw ? `<div class="kw"><span lang="zh">${esc(x.kw)}</span><button type="button" class="mini2" data-a="kw" aria-label="Копировать ключевые слова">Копировать</button>${s1688(x.kw)}</div>` : ''}
    <div class="v1m small">${[x.inc ? '<span class="ok">выбрано в v1</span>' : '<span class="muted">в v1 не выбрано</span>', x.cat ? 'вариант: ' + esc(x.cat) : '', x.supplier ? 'поставщик: ' + esc(x.supplier) : '', x.term ? 'срок: ' + esc(x.term) : '', x.moq ? 'MOQ: ' + esc(x.moq) : ''].filter(Boolean).join(' · ')}</div>
    <div class="v1b">${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">Открыть ссылку ↗</a>` : ''}<button type="button" data-a="v1add">+ В предложения</button></div>
  </div>`;
  const first = xs.filter(x => x.inc).slice(0, 4), rest = xs.filter(x => !first.includes(x));
  return `<details class="v1d"><summary>Подробно из базы v1 (${xs.length}): цены, ссылки, иероглифы</summary>
    <p class="muted small">Состояние v1 на 07.12.2026: цены ориентировочные, часть решений устарела — сверяйте с «Что брать (ТЗ)». Иероглифы — показать продавцу или искать на Taobao / 1688.</p>
    ${(first.length ? first : xs.slice(0, 3)).map(one).join('')}
    ${rest.length && first.length ? `<details><summary>Ещё из базы v1 (${rest.length})</summary>${rest.map(one).join('')}</details>` : first.length ? '' : (xs.length > 3 ? `<details><summary>Ещё из базы v1 (${xs.length - 3})</summary>${xs.slice(3).map(one).join('')}</details>` : '')}</details>`;
}
// Что купить по позиции — строки, выбранные на шаге 1: галочка «взял», иероглифы для продавца, ссылка
// поиск на 1688 только по продавцам из Шэньчжэня (广东 · 深圳); иероглифы ещё и копируются — если 1688 сбросит фильтр
const kwQ = k => String(k || '').split(' / ')[0].replace(/[–—]/g, '-').trim();
const u1688 = k => `https://s.1688.com/selloffer/offer_search.htm?keywords=${encodeURIComponent(kwQ(k))}&charset=utf8&province=${encodeURIComponent('广东')}&city=${encodeURIComponent('深圳')}`;
const s1688 = k => kwQ(k) ? `<a class="mini2 a1688" href="${esc(u1688(k))}" data-kw="${esc(kwQ(k))}" target="_blank" rel="noopener" title="Поиск на 1688, продавцы из Шэньчжэня">1688 · 深圳 ↗</a>` : '';
document.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('a.a1688'); if (a) navigator.clipboard.writeText(a.dataset.kw).then(() => toast('1688 · Шэньчжэнь. Иероглифы скопированы: ' + a.dataset.kw), () => {}); });
function buyListHtml(n, e) {
  const sel = e.sel || [], gs = e.gs || [];
  if (!sel.length) return '';
  const B = v1 ? byIdV1() : new Map(), gotN = sel.filter(x => gs.includes(x.id)).length;
  const sum = sel.reduce((s, x) => s + (x.price != null ? Number(x.price) * (Number(x.qty) || 0) : 0), 0);
  const photo = ui.ph === 'photo', nPh = sel.filter(x => phSrc(B.get(x.id))).length;
  // поиск картинок по иероглифам (Baidu работает в Китае) — когда своего фото нет
  const find = b => b.kw ? `https://image.baidu.com/search/index?tn=baiduimage&word=${encodeURIComponent(String(b.kw).split(' / ')[0])}` : '';
  const price = x => `${Number(x.qty) !== 1 ? `${fq(x.qty)} × ` : ''}${x.price != null ? usd(x.price) : 'КП'}`;
  const acts = (x, b) => `<div class="ba" data-v1="${x.id}">${b.kw ? `<button type="button" class="mini2" data-a="kw" title="Скопировать для продавца / Taobao">汉字 копировать</button>` : ''}${s1688(b.kw || x.model)}<button type="button" class="mini2" data-a="ds1" title="Найти магазин для этой строки через DeepSeek">DeepSeek 🔍</button>${b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">Ссылка ↗</a>` : ''}</div>`;
  const line = x => { const b = B.get(x.id) || {}, on = gs.includes(x.id), shown = (ui.phOpen || []).includes(x.id);
    return `<div class="bl${on ? ' on' : ''}"><label><input type="checkbox" data-gs="${x.id}"${on ? ' checked' : ''}>
        <span class="bn"><b>${esc(x.model || x.name)}</b>${x.model && x.model !== x.name ? `<small>${esc(String(x.name).slice(0, 90))}</small>` : ''}</span>
        <span class="bp">${price(x)}</span></label>
        ${phSrc(b) ? `<button type="button" class="phb${shown ? ' on' : ''}" data-a="ph1" data-id="${x.id}" aria-label="Фото">📷</button>` : phAdd(x.id)}
        ${phSrc(b) && shown ? `<img class="phi" src="${esc(phSrc(b))}" alt="${esc(x.model || x.name)}" loading="lazy">${anCap(b)}${phMine(x.id)}` : ''}
        ${acts(x, b)}</div>`; };
  const tile = x => { const b = B.get(x.id) || {}, on = gs.includes(x.id);
    return `<label class="pt1${on ? ' on' : ''}">${phSrc(b) ? `<img src="${esc(phSrc(b))}" alt="" loading="lazy">${anCap(b)}`
        : `<span class="noph">нет фото<button type="button" class="mini2" data-phpick="${x.id}">＋ фото</button>${find(b) ? `<a href="${find(b)}" target="_blank" rel="noopener">найти 🔍</a>` : ''}</span>`}
      <span class="ptn"><input type="checkbox" data-gs="${x.id}"${on ? ' checked' : ''}><span>${esc(x.model || x.name)}</span></span><span class="ptp">${price(x)}</span></label>`; };
  return `<div class="buyl"><h3>Купить <span class="muted">— взято ${gotN} из ${sel.length} · ${usd(Math.round(sum))}</span></h3>
    <div class="seg2 phsw" role="group" aria-label="Вид"><button type="button" data-a="phv" data-v="list" class="${photo ? '' : 'on'}">Список</button><button type="button" data-a="phv" data-v="photo" class="${photo ? 'on' : ''}">Фото${nPh ? ` (${nPh})` : ''}</button></div>
    <p class="muted small hint">Галочка — строка куплена. Первая галочка → «Ищем», все галочки → «Куплено».${photo ? '' : ' 📷 — показать фото.'}</p>
    ${photo ? `<div class="ptg">${sel.map(tile).join('')}</div>` : sel.map(line).join('')}
    <div class="adds"><button type="button" class="dash" data-a="topick">Изменить выбор (шаг 1)</button></div></div>`;
}
function openCard(n, keep) {
  const it = items().find(x => x.n === n); if (!it) return;
  open = n;
  const {p, e} = it, isX = !p.lines, multi = !isX && p.lines.length > 1;
  const st = STL[e.status], models = isX ? [] : tzModels(p), have = new Set(e.offers.map(o => (o.model || '').toLowerCase()));
  const ls_ = isX ? [] : T.lines(cat, trip, p), reqs = p.reqs || [], qs = p.open || [];
  const dlg = $('#card'), sc = dlg.querySelector('.cb'), top = keep && sc ? sc.scrollTop : 0;
  $('#cardBody').innerHTML = `
    <div class="ch"><div><span class="num">${esc(n)}</span> <b>${esc(it.t)}</b></div><button type="button" class="x big" id="cClose" aria-label="Закрыть">✕</button></div>
    <div class="cb">
      ${isX ? '' : buyListHtml(n, e)}
      ${isX ? `<div class="grid2"><label>Наименование<input class="f" data-x="name" value="${esc(p.name)}"></label>
        <label>Кол-во<input class="f" data-x="qty" inputmode="decimal" value="${esc(nv(p.qty))}"></label><label>Ед.<input class="f" data-x="unit" value="${esc(p.unit)}"></label></div>`
      : `<div class="qty">${(e.sel || []).length ? '' : multi ? `<p class="muted">Строк в позиции: ${ls_.length} — отмечайте, что взяли:</p>` + ls_.map(l => `<label class="got"><input type="checkbox" data-got="${esc(l.key)}"${e.got.includes(l.key) ? ' checked' : ''}> <span>${esc(l.name)}</span> <b>${fq(l.qty)} ${esc(l.unit)}</b></label>`).join('')
        : `<div>Нужно: <b>${fq(ls_[0].qty)} ${esc(ls_[0].unit)}</b> <span class="muted small">(${trip.params.board === 1 && trip.params.nsu === 1 && trip.params.launcher === 1 ? 'на 1 шт.' : `${trip.params.board} бортов / ${trip.params.nsu} НСУ / ${trip.params.launcher} катапульт`})</span></div>`}
        ${p.note && !(trip.params.board === 1 && /\d+\s*на\s*борт/i.test(p.note)) ? `<div class="muted">${esc(p.note)}</div>` : ''}${p.optional ? '<div class="warn">По решению КБ — покупать, только если решено.</div>' : ''}</div>`}

      ${isX ? '' : `<details class="more"><summary>ТЗ, чертёж и база v1</summary>${planeHtml(n, isX)}`}
      ${models.length || (p.model || []).length ? `<h3>Что брать (ТЗ)</h3><ul class="models">${models.map(m => `<li>${esc(m.full.length > 170 ? m.full.slice(0, 170) + '…' : m.full)}</li>`).join('')}</ul>
        ${(p.model || []).length > models.length ? `<details><summary>Всё про модель и поставщика (${p.model.length})</summary><ul class="models">${p.model.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}` : ''}

      ${isX ? '' : v1Html(n) + '</details>'}
      <h3>Цена у продавца ${e.offers.length ? `<span class="muted">(${e.offers.length})</span>` : ''}</h3>
      <div id="offers">${e.offers.map(o => offerHtml(e, o, multi)).join('') || '<p class="muted small">Цена из базы — ориентир. Запишите, что предложил продавец.</p>'}</div>
      <div class="adds"><button type="button" data-a="oadd">+ Предложение</button>${models.filter(m => !have.has(m.short.toLowerCase())).map(m => `<button type="button" class="dash" data-a="oadd" data-m="${esc(m.short)}">+ ${esc(m.short)}</button>`).join('')}</div>

      ${reqs.length || qs.length ? `<h3>Проверить у продавца <span class="muted">(${reqs.slice(0, T.KEY_REQS).filter((r, i) => e.req.includes(i)).length + e.q.length} из ${Math.min(reqs.length, T.KEY_REQS) + qs.length})</span></h3>
        ${reqs.slice(0, T.KEY_REQS).map((r, i) => `<label class="chk"><input type="checkbox" data-req="${i}"${e.req.includes(i) ? ' checked' : ''}><span><b>${esc(r.param)}:</b> ${esc(r.value)}</span></label>`).join('')}
        ${qs.map((q, i) => `<label class="chk q"><input type="checkbox" data-q="${i}"${e.q.includes(i) ? ' checked' : ''}><span>❓ ${esc(q.q)} <span class="muted">— ${esc(q.who)}</span></span></label>`).join('')}
        ${reqs.length > T.KEY_REQS ? `<details><summary>Все требования ТЗ (${reqs.length})</summary>${reqs.slice(T.KEY_REQS).map((r, j) => { const i = j + T.KEY_REQS; return `<label class="chk"><input type="checkbox" data-req="${i}"${e.req.includes(i) ? ' checked' : ''}><span><b>${esc(r.param)}:</b> ${esc(r.value)}</span></label>`; }).join('')}</details>` : ''}` : ''}

      <h3>Заметка</h3>
      <textarea class="f" data-note rows="2" placeholder="Что важно не забыть по этой позиции">${esc(e.note)}</textarea>
      ${isX ? '<p><button type="button" class="danger" data-a="xdel">Удалить позицию</button></p>' : ''}
      ${!isX && p.tz_file ? `<p class="muted small">ТЗ: ${esc(p.refs || '')} · ${esc(p.tz_file)}</p>` : ''}
    </div>
    <div class="cf" role="group" aria-label="Статус">${T.ST.filter(s => s.id !== 'skip').map(s => `<button type="button" data-st="${s.id}" class="s-${s.id}${e.status === s.id ? ' on' : ''}">${s.icon} ${esc(s.label)}</button>`).join('')}
      <button type="button" data-st="skip" class="s-skip mini${e.status === 'skip' ? ' on' : ''}" title="Не нужно" aria-label="Не нужно">${STL.skip.icon}<br>Не нужно</button></div>
    <datalist id="supList">${suppliers().map(s => `<option value="${esc(s)}">`).join('')}</datalist>`;
  if (!dlg.open) dlg.showModal();
  if (top) dlg.querySelector('.cb').scrollTop = top;
  const cp = $('#cardBody .cardplane'); if (cp) paintZones(cp, cp.dataset.zs.split(' '));
  updTots(it);
}
function updTots(it) {
  $('#cardBody').querySelectorAll('.offer').forEach(el => { const o = it.e.offers.find(x => x.id === el.dataset.o); if (o) el.querySelector('[data-tot]').textContent = totText(it, o); });
}
const cur = () => items().find(x => x.n === open);

function setStatus(it, s) {
  const prev = it.e.status;
  const prevGs = (it.e.gs || []).slice(), ids = (it.e.sel || []).map(x => x.id);
  // статус и галочки связаны: «Куплено» — взяты все строки, «Не начато» — ни одной
  const go = () => {
    it.e.status = s; if (s === 'bought') it.e.gs = ids.slice(); if (s === 'todo') it.e.gs = [];
    touch(it.e); renderAll(); if ($('#card').open) openCard(open, true);
    toast(`${it.n}: ${STL[s].label}`, () => { it.e.status = prev; it.e.gs = prevGs; touch(it.e); renderAll(); if ($('#card').open) openCard(open, true); });
  };
  if ((s === 'agreed' || s === 'bought') && it.p.lines) {
    const u = T.unchecked(it.p, it.e), o = T.picked(it.e);
    const miss = [...u.reqs.map(r => ['req', r]), ...u.qs.map(q => ['q', q])];
    if (miss.length || !o) {
      dlg(`<h2>Не забыть перед «${esc(STL[s].label)}»</h2>
        ${!o ? '<p class="warn">Не выбрано предложение (модель и цена).</p>' : ''}
        ${miss.length ? `<p>Не проверено у продавца: <b>${miss.length}</b>. Отметьте, что уже уточнили:</p>${miss.map(([k, r]) => `<label class="chk"><input type="checkbox" data-mk="${k}" data-i="${r.i}"><span>${k === 'q' ? '❓ ' : ''}${esc(r.text)}</span></label>`).join('')}` : ''}
        <div class="row2"><button type="button" id="dNo">Назад</button><button type="button" class="primary" id="dYes">Отметить «${esc(STL[s].label)}»</button></div>`);
      $('#dNo').onclick = () => $('#dlg').close();
      $('#dYes').onclick = () => {
        $('#dlgBody').querySelectorAll('input[data-mk]:checked').forEach(x => { (x.dataset.mk === 'q' ? it.e.q : it.e.req).push(Number(x.dataset.i)); });
        $('#dlg').close(); go();
      };
      return;
    }
  }
  go();
}
function addOffer(it, model) {
  const id = 'o' + (it.e.offers.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0) + 1);
  const last = it.e.offers[it.e.offers.length - 1];
  it.e.offers.push({id, model: model || '', spec: '', price: null, cur: last ? last.cur : 'CNY', supplier: '', contact: '', note: ''});
  if (!it.e.pick || it.e.offers.length === 1) it.e.pick = id;
  if (it.e.status === 'todo') it.e.status = 'search';
  touch(it.e); renderAll(); openCard(open, true);
  const el = $(`#cardBody .offer[data-o="${id}"] input[data-of="${model ? 'price' : 'model'}"]`);
  if (el) { el.focus(); el.scrollIntoView({block: 'center'}); }
}
function addExtra() {
  const id = 'Д' + (trip.extra.reduce((m, x) => Math.max(m, parseInt(x.id.slice(1), 10) || 0), 0) + 1);
  trip.extra.push({id, name: 'Новая позиция', qty: 1, unit: 'шт.', status: 'search', offers: [], pick: null, req: [], q: [], got: [], note: '', ts: Date.now()});
  save(); renderAll(); openCard(id);
  const el = $('#cardBody input[data-x="name"]'); if (el) { el.focus(); el.select(); }
}

$('#cardBody').addEventListener('input', e => {
  const t = e.target, it = cur(); if (!it) return;
  if (t.dataset.of) {
    const o = it.e.offers.find(x => x.id === t.closest('.offer').dataset.o);
    o[t.dataset.of] = t.dataset.of === 'price' ? num(t.value) : t.value;
    touch(it.e); updTots(it); renderAll(); return;
  }
  if (t.hasAttribute('data-note')) { it.e.note = t.value; touch(it.e); return; }
  if (t.dataset.x) { it.p[t.dataset.x] = t.dataset.x === 'qty' ? num(t.value) : t.value; touch(it.e); updTots(it); renderAll(); }
});
$('#cardBody').addEventListener('change', e => {
  const t = e.target, it = cur(); if (!it) return;
  const tog = (arr, v, on) => { const i = arr.indexOf(v); if (on && i < 0) arr.push(v); if (!on && i >= 0) arr.splice(i, 1); };
  if (t.dataset.req !== undefined) { tog(it.e.req, Number(t.dataset.req), t.checked); touch(it.e); renderAll(); }
  else if (t.dataset.q !== undefined) { tog(it.e.q, Number(t.dataset.q), t.checked); touch(it.e); renderAll(); }
  else if (t.dataset.got !== undefined) { tog(it.e.got, t.dataset.got, t.checked); touch(it.e); }
  else if (t.dataset.gs !== undefined) {
    it.e.gs = it.e.gs || []; tog(it.e.gs, Number(t.dataset.gs), t.checked);
    const all = (it.e.sel || []).every(x => it.e.gs.includes(x.id));
    if (all && it.e.status !== 'bought') { touch(it.e); return setStatus(it, 'bought'); }   // взяли всё — позиция куплена
    if (!all && it.e.status === 'bought') it.e.status = 'agreed';   // сняли галочку — уже не всё куплено
    if (t.checked && it.e.status === 'todo') it.e.status = 'search';
    touch(it.e); renderAll(); openCard(open, true);
  }
  else if (t.hasAttribute('data-pick')) { it.e.pick = t.closest('.offer').dataset.o; touch(it.e); renderAll(); openCard(open, true); }
  else if (t.dataset.of === 'price') t.value = nv(num(t.value));
});
$('#cardBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const it = cur(); if (!it) return;
  if (b.id === 'cClose') return $('#card').close();
  if (b.dataset.st) return setStatus(it, b.dataset.st);
  if (b.dataset.cur) { const o = it.e.offers.find(x => x.id === b.closest('.offer').dataset.o); o.cur = b.dataset.cur; touch(it.e); renderAll(); return openCard(open, true); }
  if (b.dataset.a === 'oadd') return addOffer(it, b.dataset.m);
  if (b.dataset.a === 'phv') { ui.ph = b.dataset.v; ls.set(LS_UI, ui); return openCard(open, true); }
  if (b.dataset.a === 'ph1') { const id = Number(b.dataset.id), o = ui.phOpen = ui.phOpen || []; const k = o.indexOf(id); if (k >= 0) o.splice(k, 1); else o.push(id); return openCard(open, true); }
  if (b.dataset.a === 'topick') {
    $('#card').close(); ui.pg = groupOf(it.n); setView('pick');
    const el = $(`#pickV [data-sum="${it.n}"]`); if (el) el.closest('.pp').scrollIntoView({block: 'start'});
    return;
  }
  if (b.dataset.a === 'ds1') {
    ui.dsCur = 'one-' + b.closest('[data-v1]').dataset.v1; $('#card').close(); setView('sup');
    const el = $('#dsIn'); if (el) el.scrollIntoView({block: 'center'}); toast('Задание по одной строке → «1 · Вставить задание»'); return;
  }
  if (b.dataset.a === 'kw' || b.dataset.a === 'v1add') {
    const x = v1.items.find(y => y.id === Number(b.closest('[data-v1]').dataset.v1));
    if (b.dataset.a === 'kw') { navigator.clipboard.writeText(x.kw).then(() => toast('Скопировано: ' + x.kw), () => toast(x.kw)); return; }
    const id = 'o' + (it.e.offers.reduce((m, y) => Math.max(m, parseInt(String(y.id).replace(/\D/g, ''), 10) || 0), 0) + 1);
    it.e.offers.push({id, model: x.model || x.name, spec: x.spec ? String(x.spec).slice(0, 200) : '', price: x.price ?? null, cur: 'USD',
      supplier: x.supplier || '', contact: '', note: [x.url, 'из базы v1'].filter(Boolean).join(' · ')});
    if (!it.e.pick || it.e.offers.length === 1) it.e.pick = id;
    if (it.e.status === 'todo') it.e.status = 'search';
    touch(it.e); renderAll(); openCard(open, true);
    const el = $(`#cardBody .offer[data-o="${id}"]`); if (el) el.scrollIntoView({block: 'center'});
    return toast('Добавлено в предложения — уточните цену у продавца');
  }
  if (b.dataset.a === 'odel') {
    const i = it.e.offers.findIndex(x => x.id === b.closest('.offer').dataset.o), o = it.e.offers[i], wasPick = it.e.pick;
    it.e.offers.splice(i, 1); if (it.e.pick === o.id) it.e.pick = it.e.offers[0] ? it.e.offers[0].id : null;
    touch(it.e); renderAll(); openCard(open, true);
    return toast('Предложение удалено', () => { it.e.offers.splice(i, 0, o); it.e.pick = wasPick; touch(it.e); renderAll(); openCard(open, true); });
  }
  if (b.dataset.a === 'xdel') {
    const i = trip.extra.indexOf(it.p); trip.extra.splice(i, 1); save(); $('#card').close(); renderAll();
    toast('Удалено: ' + it.p.name, () => { trip.extra.splice(i, 0, it.p); save(); renderAll(); });
  }
});
$('#card').addEventListener('close', () => { open = null; });
$('#card').addEventListener('click', e => { if (e.target === $('#card')) $('#card').close(); });   // нажатие мимо карточки

// ---- меню: отчёт, резервная копия, курс, партия ----
function dlg(html) { $('#dlgBody').innerHTML = html; if (!$('#dlg').open) $('#dlg').showModal(); }
$('#dlg').addEventListener('click', e => { if (e.target === $('#dlg')) $('#dlg').close(); });
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})/, '$1-');
const today = () => new Date().toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit'});
async function shareText(text, title) {
  if (navigator.share) { try { await navigator.share({title, text}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Скопировано — вставьте в WeChat / Telegram'); }
  catch (e) { dlg(`<h2>${esc(title)}</h2><textarea class="f" rows="12" readonly>${esc(text)}</textarea><div class="row2"><button type="button" onclick="this.closest('dialog').close()">Закрыть</button></div>`); }
}
// внутри артефакта claude.ai (окно во фрейме) нет ни «Поделиться», ни скачивания — копия только через буфер обмена
const inFrame = (() => { try { return window.top !== window; } catch (e) { return true; } })();
async function shareFile(name, text, type) {
  if (inFrame) return false;   // скачивание молча не сработает — пусть вызывающий возьмёт путь через буфер
  const f = new File([text], name, {type});
  if (navigator.canShare && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f], title: name}); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  try {
    const url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  } catch (e) { return false; }
}
function menu() {
  const p = trip.params, last = trip.backup ? new Date(trip.backup).toLocaleString('ru-RU') : 'ещё не было';
  dlg(`<h2>Меню</h2>
    <h3>Отчёт</h3>
    <div class="col"><button type="button" class="primary" id="mText">Отправить список текстом (WeChat / Telegram)</button>
      <button type="button" id="mCsv">Таблица CSV для Excel</button></div>
    <h3>Резервная копия <span class="muted small">последняя: ${esc(last)}</span></h3>
    <p class="muted small">Данные хранятся только в этом телефоне. Сохраняйте копию каждый вечер; «Загрузить» объединяет копию с текущими данными (по каждой позиции — более поздняя правка).</p>
    ${inFrame ? `<p class="small">Здесь (в claude.ai) файл не сохранить: копия копируется текстом — вставьте её в «Заметки» (новая заметка) или пришлите себе в Telegram «Избранное» как файл .txt.</p>` : ''}
    <div class="col"><button type="button" class="primary" id="mSave">${inFrame ? '💾 Скопировать копию (для «Заметок»)' : 'Сохранить копию (файл)'}</button>
      ${inFrame ? '' : '<label class="filebtn">Загрузить копию (файл)<input type="file" id="mLoad" accept=".json,application/json"></label>'}
      <button type="button" id="mPaste">Восстановить из текста копии</button></div>
    <h3>Курс и партия</h3>
    <div class="grid2"><label>¥ за $1<input class="f" id="mRate" inputmode="decimal" value="${esc(nv(trip.rate))}"></label>
      <label>Бортов<input class="f" data-pp="board" inputmode="numeric" value="${p.board}"></label>
      <label>НСУ<input class="f" data-pp="nsu" inputmode="numeric" value="${p.nsu}"></label>
      <label>Катапульт<input class="f" data-pp="launcher" inputmode="numeric" value="${p.launcher}"></label></div>
    <h3>База комплектующих</h3><div class="col"><button type="button" id="mDb">Добавлено через DeepSeek (${(trip.baseAdd || []).length})</button><button type="button" id="mPh">📷 Фото комплектующих (DeepSeek)</button></div>
    <h3>Ещё</h3>
    <div class="col"><a class="btn" href="eng.html">Инженеру: база, масса, ЛТХ, чертёж →</a>
      <button type="button" class="danger" id="mReset">Очистить данные поездки</button></div>
    <div class="row2"><button type="button" id="mClose">Закрыть</button></div>`);
  $('#mClose').onclick = () => $('#dlg').close();
  $('#mDb').onclick = () => dbList();
  $('#mPh').onclick = () => phDialog();
  $('#mText').onclick = () => shareText(T.report(cat, trip, today()), 'UAV — закупка');
  $('#mCsv').onclick = async () => { if (!await shareFile(`uchur-zakupka-${stamp()}.csv`, T.csv(cat, trip), 'text/csv')) shareText(T.csv(cat, trip), 'CSV'); };
  $('#mSave').onclick = async () => {
    const txt = JSON.stringify(trip);
    if (await shareFile(`uchur-trip-${stamp()}.json`, txt, 'application/json')) { trip.backup = Date.now(); save(); toast('Копия сохранена'); return; }
    try {
      await navigator.clipboard.writeText(txt); trip.backup = Date.now(); save();
      dlg(`<h2>Копия скопирована ✓</h2><p>Теперь откройте «Заметки» → новая заметка → нажмите в заметке → «Вставить». Назовите её «UAV копия ${esc(new Date().toLocaleDateString('ru-RU'))}».</p>
        <p class="muted small">Размер: ${Math.round(txt.length / 1024)} КБ. Восстановить: Меню → «Восстановить из текста копии» → вставить текст из заметки.</p>
        <div class="row2"><button type="button" class="primary" onclick="this.closest('dialog').close()">Понятно</button></div>`);
    } catch (e) {   // буфер недоступен — выделить текст, пусть скопируют сами
      dlg(`<h2>Резервная копия</h2><p class="small">Нажмите в поле → «Выбрать всё» → «Скопировать», затем вставьте в «Заметки».</p><textarea class="f" id="bkT" rows="8" readonly>${esc(txt)}</textarea>
        <div class="row2"><button type="button" onclick="this.closest('dialog').close()">Закрыть</button></div>`);
      const a = $('#bkT'); a.focus(); a.select();
    }
  };
  $('#mPaste').onclick = () => {
    dlg(`<h2>Восстановить из копии</h2><p class="small">Откройте заметку с копией → «Выбрать всё» → «Скопировать» → вернитесь → нажмите в поле → «Вставить». Копия объединится с текущими данными (по каждой позиции — более поздняя запись).</p>
      <textarea class="f" id="rsT" rows="6" placeholder="Сюда — текст копии"></textarea>
      <div class="row2"><button type="button" id="rsX">Отмена</button><button type="button" class="primary" id="rsGo">Восстановить</button></div>`);
    $('#rsX').onclick = () => $('#dlg').close();
    $('#rsGo').onclick = () => {
      try {
        const t = $('#rsT').value, other = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); if (!other || !other.pos) throw 0;
        ls.set(LS_BAK, trip); trip = T.merge(trip, other); save(); renderAll(); $('#dlg').close(); toast('Копия восстановлена и объединена');
      } catch (err) { toast('Это не текст копии UAV — скопируйте заметку целиком'); }
    };
  };
  if ($('#mLoad')) $('#mLoad').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const other = JSON.parse(await f.text()); if (!other || !other.pos) throw 0;
      trip = T.merge(trip, other); save(); renderAll(); $('#dlg').close(); toast('Копия загружена и объединена');
    } catch (err) { toast('Это не файл копии UAV'); }
  };
  $('#mRate').onchange = e => { const v = num(e.target.value); if (v > 0) { trip.rate = v; save(); renderAll(); } };
  $('#dlgBody').querySelectorAll('[data-pp]').forEach(el => { el.onchange = () => { const v = parseInt(el.value, 10); if (v >= 0) { trip.params[el.dataset.pp] = v; save(); renderAll(); } }; });
  $('#mReset').onclick = e => {
    const b = e.target;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно очистить? Сначала сохраните копию'; return; }
    const old = trip; ls.set(LS_BAK, old); trip = T.newTrip(cat); save(); renderAll(); $('#dlg').close();
    toast('Данные очищены', () => { trip = old; save(); renderAll(); });
  };
}

// ---- события ----
$('#list').addEventListener('click', e => {
  const h = e.target.closest('.qhb');
  if (h) { openCard(h.dataset.n);
    setTimeout(() => { const el = document.querySelector(`#cardBody [data-v1="${h.dataset.id}"]`), bl = el && (el.closest('.bl') || el.closest('.v1i'));
      if (bl) { bl.scrollIntoView({block: 'center'}); bl.classList.add('flash'); setTimeout(() => bl.classList.remove('flash'), 1600); }
      else toast('Строка не в закупке — её можно выбрать в «1 · Выбор»'); }, 120); return; }
  const r = e.target.closest('.row'); if (r) openCard(r.dataset.n); });
$('#chips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; ui.f = b.dataset.f; ls.set(LS_UI, ui); renderAll(); });
function pickGroup(g) {
  ui.g = g; ls.set(LS_UI, ui); renderAll();
  if (g !== 'all') { const l = $('#list'), top = l.getBoundingClientRect().top; if (top > innerHeight * 0.6 || top < 0) window.scrollTo({top: scrollY + top - 120, behavior: 'smooth'}); }
}
$('#groups').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) pickGroup(ui.g === b.dataset.g ? 'all' : b.dataset.g); });
$('.plane').addEventListener('click', e => {
  const v = e.target.closest('[data-vw]'); if (v) { ui.vw = v.dataset.vw; ls.set(LS_UI, ui); return renderPlane(); }
  const z = e.target.closest('#pSvg [data-z]'); if (!z) return;
  const g = GROUPS.find(x => x.zones.includes(z.dataset.z)); if (g) pickGroup(g.id);
});
// наведение (ПК): подсветка узла группы / позиции на чертеже
document.addEventListener('mouseover', e => {
  const t = e.target.closest('#groups [data-zs], #list [data-zs], #pSvg [data-z]');
  renderPlane(t ? (t.dataset.zs ? t.dataset.zs.split(' ') : [t.dataset.z]) : []);
});
$('#q').addEventListener('input', e => { ui.q = e.target.value.trim().toLowerCase(); renderList(); });
$('#bMenu').onclick = menu;
$('#q').value = ui.q || '';
$('#planeD').open = !!ui.plane;
// фото — заранее в офлайн-кэш (в поездке может не быть интернета)
setTimeout(() => { if (v1 && navigator.onLine) [...new Set(v1.items.map(x => x.photo).filter(Boolean))].forEach(f => fetch('photos/' + f).catch(() => {})); }, 4000);
$('#planeD').addEventListener('toggle', () => { ui.plane = $('#planeD').open; ls.set(LS_UI, ui); });

load().catch(e => { $('#list').innerHTML = '<p class="muted pad">Не удалось загрузить каталог.</p>'; console.error(e); });
}
