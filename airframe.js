// Борт: три проекции, геометрия и массовый баланс (левая колонка), массы по узлам и ЛТХ (правая колонка, раздел «Масса и ЛТХ»).
// Состояние — cfg.airframe (сохраняется вместе с конфигурацией партии). Расчёт — perf.js.
(function (root) {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const f = (x, d = 1) => Number(x).toLocaleString('ru-RU', {minimumFractionDigits: d, maximumFractionDigits: d});
  const kg = x => f(x, 2);
  const num = s => { const v = String(s).replace(',', '.').trim(); return v === '' || isNaN(Number(v)) ? null : Number(v); };
  let data = null, cat = null, cfg = null, onChange = null, res = null, hover = null, pin = null, secHL = [];

  // Поля левой колонки (геометрия, топливо, режим полёта, ДВС) и допущения (правая колонка).
  const GEO = [['span', 'Размах крыла', 'м'], ['length', 'Длина фюзеляжа', 'м'], ['height', 'Высота', 'м'], ['wing_area', 'Площадь крыла', 'м²']];
  const FLY = [['fuel_l', 'Топливо', 'л'], ['cruise_ias_kmh', 'Крейсерская скорость', 'км/ч'], ['cruise_alt', 'Высота полёта (абс.)', 'м'], ['engine_cc', 'ДВС, рабочий объём', 'см³']];
  const ASM = [['site_alt', 'Высота площадки, м'], ['elec_w', 'Отбор на генератор, Вт'], ['kw_per_cc_2t', 'Удельная мощность 2-такт., кВт/см³'],
    ['kw_per_cc_4t', 'Удельная мощность 4-такт., кВт/см³'], ['bsfc_2t', 'Удельный расход 2-такт., г/(кВт·ч)'], ['bsfc_4t', 'Удельный расход 4-такт., г/(кВт·ч)'],
    ['eta_prop', 'КПД винта'], ['cx0', 'Cx0'], ['oswald', 'Коэф. Освальда e'], ['clmax', 'Cy max'], ['eta_gen', 'КПД генератора'],
    ['fuel_density', 'Плотность топлива, кг/л'], ['fuel_reserve', 'Резерв топлива, доля'], ['tail_span', 'Размах ГО, м']];

  const af = () => (cfg.airframe = cfg.airframe || {});
  const val = k => { const v = af()[k]; return v == null || v === '' ? '' : String(v).replace('.', ','); };
  const ph = k => String(data.defaults[k]).replace('.', ',');
  function propDia() {
    const pos = cat.positions.find(p => p.choice && p.choice.id === 'prop');
    const s = (cfg.choices || {}).prop || (pos && pos.choice.default) || '22×10';
    return {label: s, mm: (parseFloat(s) || 22) * 25.4};
  }
  function zonesOfPos(n) {
    const z = new Set(), k = parseInt(n, 10);
    data.items.forEach(i => { const m = String(i.pos).split(/[–-]/).map(x => parseInt(x, 10)); if (m[0] && k >= m[0] && k <= (m[1] || m[0])) z.add(i.zone); });
    ((data.pos_zones || {})[n] || []).forEach(x => z.add(x));
    return [...z];
  }
  const zonesOfSection = id => (data.section_zones || {})[id] || [];

  function init(d, c, config, cb) {
    data = d; cat = c; cfg = config; onChange = cb;
    document.addEventListener('input', onInput);
    document.addEventListener('change', e => { if (e.target.dataset.on !== undefined || e.target.dataset.sel !== undefined) onInput(e); });
    document.addEventListener('click', onClick);
    document.addEventListener('mouseover', e => { const z = zonesAt(e.target); const k = z ? z.join(' ') : null; if (k !== (hover && hover.join(' '))) { hover = z; paint(); } });
    refresh();
  }
  function setCfg(config) { cfg = config; refresh(true); }
  function setSection(zs) { secHL = zs || []; pin = null; paint(); }

  function onInput(e) {
    const t = e.target, a = af();
    if (t.dataset.m !== undefined) { a.mass = a.mass || {}; const v = num(t.value); if (v === null) delete a.mass[t.dataset.m]; else a.mass[t.dataset.m] = v; }
    else if (t.dataset.g !== undefined) { const v = num(t.value); if (v === null) delete a[t.dataset.g]; else a[t.dataset.g] = v; }
    else if (t.dataset.on !== undefined) { if (e.type !== 'change') return; a.on = a.on || {}; a.on[t.dataset.on] = t.checked; }
    else if (t.dataset.sel !== undefined) { if (e.type !== 'change') return; a[t.dataset.sel] = t.value; }
    else return;
    onChange();
  }
  function zonesAt(t) {
    const n = t.closest && t.closest('[data-z],[data-zs]');
    if (!n) return null;
    return n.dataset.z ? [n.dataset.z] : n.dataset.zs.split(' ').filter(Boolean);
  }
  function onClick(e) {
    if (e.target.id === 'afReset') { delete af().mass; onChange(); const b = document.getElementById('rBody'); if (b && b.dataset.mass) buildMass(b); return; }
    if (!e.target.closest('#afV')) return;
    const z = zonesAt(e.target); if (!z) return;
    pin = pin && pin.join() === z.join() ? null : z; paint();
  }
  function paint() {
    const act = new Set(pin || secHL || []), hov = new Set(hover || []);
    document.querySelectorAll('#afV [data-z]').forEach(n => {
      n.classList.toggle('is-active', act.has(n.dataset.z));
      n.classList.toggle('is-hover', hov.has(n.dataset.z) && !act.has(n.dataset.z));
    });
    const any = hov.size ? hov : act;
    document.querySelectorAll('#rBody tr[data-z], #afBal [data-z]').forEach(n => n.classList.toggle('hl', any.has(n.dataset.z)));
  }


  // ---- перерасчёт; левая колонка — проекции перерисовываются, поля ввода не пересоздаются ----
  function refresh(rebuild) {
    if (!data) return;
    res = PERF.compute(data, cfg);
    document.getElementById('afV').innerHTML = views(res.a, propDia());
    const bal = document.getElementById('afBal');
    if (rebuild || !bal.dataset.built) buildBalance(bal);
    updateBalance();
    const b = document.getElementById('rBody');
    if (b && b.dataset.mass) { if (rebuild) buildMass(b); else updateMass(); }
    paint();
  }
  const result = () => res;

  function buildBalance(el) {
    el.dataset.built = '1';
    const fld = ([k, l, u]) => `<label class="tile in"><span class="tl">${esc(l)}</span>
      <span class="tv"><input inputmode="decimal" data-g="${k}" value="${esc(val(k))}" placeholder="${esc(ph(k))}" aria-label="${esc(l)}, ${u}"><i>${u}</i></span>
      <small class="muted" data-sub="${k}"></small></label>`;
    const typ = af().engine_type || data.defaults.engine_type;
    el.innerHTML = `<div class="bh"><div class="bt">Геометрия, топливо и режим полёта <span class="badge">предел ${f(data.tz.mtow, 0)} кг · ТЗ ${data.tz.mtow_tz.join('–')} кг</span></div>
        <div id="balPill" class="spill"></div></div>
      <div class="tiles4">${GEO.map(fld).join('')}</div>
      <div class="tiles4">${FLY.map(fld).join('')}</div>
      <div class="tiles4">${fld(['takeoff_kg', 'Взлётная масса', 'кг'])}
        <div class="tile out" id="tOverTz"></div><div class="tile out" id="tOverKb"></div><div class="tile out" id="tCalc"></div></div>
      <div class="erow"><span class="muted">Двигатель:</span>
        <label class="rad"><input type="radio" name="etype" data-sel="engine_type" value="2T"${typ === '2T' ? ' checked' : ''}> 2-тактный</label>
        <label class="rad"><input type="radio" name="etype" data-sel="engine_type" value="4T"${typ === '4T' ? ' checked' : ''}> 4-тактный</label>
        <span class="muted" id="balEng"></span></div>
      <div class="tiles3" id="balParts"></div>
      <div class="lbar"><div class="lh"><span>Загрузка относительно предела ${f(data.tz.mtow, 0)} кг (ТЗ ${data.tz.mtow_tz.join('–')} кг)</span><span id="balMargin"></span></div>
        <div class="track" id="balBar"></div>
        <div class="legend"><span><i class="c-empty"></i>Пустой</span><span><i class="c-pay"></i>Целевая нагрузка</span><span><i class="c-fuel"></i>Топливо</span><span><i class="c-lim"></i>Предел КБ ${f(data.tz.mtow, 0)}</span><span><i class="c-lim tz"></i>ТЗ ${data.tz.mtow_tz[1]} кг</span></div></div>
      <ul class="afw" id="balW"></ul>`;
  }
  function updateBalance() {
    const r = res, a = r.a, m = r.mtow, over = r.takeoff - m;
    const sub = {span: `S ${f(a.S, 2)} м² · λ ${f(a.ar)}`, length: `ТЗ ≤ ${f(data.tz.length_max * 1000, 0)} мм`,
      height: `винт Ø ${f(propDia().mm, 0)} мм`, wing_area: `нагрузка ${f(r.wingLoad)} кг/м²`,
      fuel_l: `${kg(r.fuelKg)} кг, расход ${f(r.endurance.start.flowLh, 2)} л/ч`, cruise_ias_kmh: `истинная ${f(r.endurance.tas, 0)} км/ч`,
      cruise_alt: `ρ/ρ₀ ${f(PERF.sigma(a.alt), 2)}`, engine_cc: `${f(a.p0kw, 2)} кВт у земли · ${f(r.pCruise, 2)} кВт на ${f(a.alt, 0)} м`};
    Object.entries(sub).forEach(([k, t]) => { const n = document.querySelector(`[data-sub="${k}"]`); if (n) n.textContent = t; });
    ['span', 'length', 'height'].forEach(k => { const n = document.querySelector(`#afBal [data-g="${k}"]`);
      if (n) n.closest('.tile').classList.toggle('bad', a[k] > data.tz[k + '_max'] + 1e-9); });
    const p5 = PERF.pAvail(a.p0kw, 5000) / 1000;
    const ccN = document.querySelector('#afBal [data-g="engine_cc"]');
    if (ccN) ccN.closest('.tile').classList.toggle('bad', a.cc > data.tz.engine_cc[1] || p5 < data.tz.p5000_min);
    document.getElementById('balEng').textContent = `удельный расход ${f(a.bsfc, 0)} г/(кВт·ч) · на 5000 м ${f(p5, 2)} кВт (ТЗ ≥ ${f(data.tz.p5000_min)})`;
    const tIn = document.querySelector('#afBal [data-g="takeoff_kg"]');
    if (tIn) { tIn.placeholder = f(r.calc, 2); tIn.closest('.tile').classList.toggle('bad', r.overTz > 0); }
    const sm = document.querySelector('[data-sub="takeoff_kg"]'); if (sm) sm.textContent = r.manual ? 'задана вручную · очистить — расчёт' : 'расчёт по узлам · можно ввести своё';
    const out = (id, l, v, s, cls) => { document.getElementById(id).className = 'tile out ' + (cls || ''); document.getElementById(id).innerHTML = `<span class="tl">${l}</span><b>${v}</b><small class="muted">${s}</small>`; };
    out('tOverTz', `Перевес по ТЗ (до ${r.tzMax} кг)`, r.overTz > 0 ? `+${kg(r.overTz)} кг` : 'нет', r.overTz > 0 ? `${kg(r.takeoff)} − ${r.tzMax} кг` : `запас ${kg(-r.overTz)} кг`, r.overTz > 0 ? 'bad' : 'good');
    out('tOverKb', `Предел КБ ${f(m, 0)} кг`, r.overKb > 0 ? `+${kg(r.overKb)} кг` : 'в пределах', r.overKb > 0 ? `${kg(r.takeoff)} − ${f(m, 0)} кг` : `запас ${kg(-r.overKb)} кг`, r.overKb > 0 ? 'warnb' : 'good');
    out('tCalc', 'Расчёт по узлам', `${kg(r.calc)} кг`, `пустой ${kg(r.empty)} + топливо ${kg(r.fuelKg)}`);
    const pill = document.getElementById('balPill');
    pill.className = 'spill ' + (r.overTz > 0 ? 'err' : over > -1 ? 'warn' : 'ok');
    pill.textContent = r.overTz > 0 ? `Перевес по ТЗ +${kg(r.overTz)} кг` : over > 0 ? `В ТЗ, выше предела КБ на ${kg(over)} кг` : `В пределах ${f(m, 0)} кг`;
    const bare = r.empty - r.payload;
    document.getElementById('balParts').innerHTML =
      `<div class="kv" data-z="fuselage"><span>Пустой вес (без ЦН)</span><b>${kg(bare)} кг</b></div>` +
      `<div class="kv" data-z="payload"><span>ЦН: ОЭС, навигация, связь</span><b>${kg(r.payload)} кг</b></div>` +
      `<div class="kv" data-z="fuel"><span>Топливо ${f(a.fuelL)} л</span><b>${kg(r.fuelKg)} кг</b></div>` +
      `<div class="kv tot"><span>Взлётная масса (ТЗ ${data.tz.mtow_tz.join('–')} кг)</span><b class="${over > 0 ? 'neg' : ''}">${kg(r.takeoff)} кг${r.manual ? ' (введено)' : ''}</b></div>` +
      `<div class="kv"><span>Продолжительность</span><b class="${r.endurance.hours < data.tz.endurance_min ? 'neg' : ''}">${f(r.endurance.hours)} ч</b></div>` +
      `<div class="kv"><span>Потолок · Vy на ${f(a.site, 0)} м</span><b>${r.ceiling > 8000 ? '> 8 000' : f(Math.round(r.ceiling / 50) * 50, 0)} м · ${f(r.climb.vy)} м/с</b></div>`;
    const k = r.takeoff / r.calc;   // при ручной массе доли пустого / ЦН / топлива сохраняются, сумма = введённой массе
    const scale = Math.max(r.takeoff, r.tzMax) * 1.02, pc = x => (x / scale * 100).toFixed(2) + '%', pk = x => pc(x * k);
    document.getElementById('balBar').innerHTML = `<i class="c-empty" style="width:${pk(bare)}"></i><i class="c-pay" style="width:${pk(r.payload)}"></i>` +
      `<i class="c-fuel" style="width:${pk(r.fuelKg)}"></i><b class="lim" style="left:${pc(m)}" title="предел КБ ${f(m, 0)} кг"></b><b class="lim tz" style="left:${pc(r.tzMax)}" title="ТЗ до ${r.tzMax} кг"></b>`;
    const mg = document.getElementById('balMargin');
    mg.className = over > 0 ? 'neg' : 'pos';
    mg.textContent = r.overTz > 0 ? `Перевес по ТЗ: +${kg(r.overTz)} кг (выше ${r.tzMax} кг)` : over > 0 ? `Перегруз: +${kg(over)} кг (${f(r.takeoff / m * 100, 0)} % предела)` : `Запас: ${kg(-over)} кг (${f(r.takeoff / m * 100, 0)} % предела)`;
    const pd = propDia(), W = r.warnings.filter(w => w.lvl !== 'info');
    if (pd.mm > a.height * 1000) W.push({lvl: 'info', t: `Винт ${pd.label}″ (Ø ${f(pd.mm, 0)} мм) больше высоты ${f(a.height * 1000, 0)} мм — уточнить, входит ли винт в габарит`});
    document.getElementById('balW').innerHTML = W.map(w => `<li class="${w.lvl}">${esc(w.t)}</li>`).join('');
  }

  // ---- правая колонка: раздел «Масса и ЛТХ» ----
  function buildMass(el) {
    el.dataset.mass = '1';
    const ms = af().mass || {}, on = af().on || {};
    const rows = data.zones.map(z => {
      const its = res.items.filter(i => i.zone === z.id);
      if (!its.length && z.id !== 'fuel') return '';
      return `<tr class="g" data-z="${z.id}"><td colspan="3">${esc(z.name)}</td><td class="r" data-zt="${z.id}"></td></tr>` +
        its.map(i => `<tr data-z="${z.id}" data-it="${i.id}">
          <td data-l="Поз.">${esc(i.pos || '—')}</td>
          <td data-l="Узел">${i.opt ? `<label class="sw sm"><input type="checkbox" data-on="${i.id}"${on[i.id] ? ' checked' : ''}> ${esc(i.name)}</label>` : esc(i.name)}
            <div class="muted src">${esc(i.src)}</div></td>
          <td data-l="Источник"><span class="kd k-${i.kind}">${esc(data.kinds[i.kind])}</span></td>
          <td class="r" data-l="Масса, кг">${i.kind === 'user' ? `<b>${f(i.kg, 3)}</b>` : `<input inputmode="decimal" data-m="${i.id}" value="${ms[i.id] == null ? '' : esc(String(ms[i.id]).replace('.', ','))}" placeholder="${f(i.kgDoc, 3)}" aria-label="Масса, кг: ${esc(i.name)}">`}</td></tr>`).join('') +
        (z.id === 'fuel' ? `<tr data-z="fuel"><td>14</td><td>Топливо (объём — в левой колонке)</td><td><span class="kd k-calc">расчёт</span></td><td class="r" id="afFuel"></td></tr>` : '');
    }).join('');
    el.innerHTML = `<div class="kpis" id="afK"></div><ul class="afw" id="afW"></ul>
      <h3>Массы по узлам (на один борт)</h3>
      <p class="muted small">По умолчанию — масса из документа (серым в поле). Введите паспортную или фактическую массу — расчёт пересчитается. <button type="button" id="afReset">Вернуть массы документов</button></p>
      <table class="stack aft"><thead><tr><th>Поз.</th><th>Узел</th><th>Источник</th><th class="r">Масса, кг</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Допущения расчёта</h3>
      <div class="flds">${ASM.map(([k, l]) => `<label class="fld"><span>${esc(l)}</span><input inputmode="decimal" data-g="${k}" value="${esc(val(k))}" placeholder="${esc(ph(k))}">
        <small class="muted">${esc(data.sources[k] || '')}</small></label>`).join('')}</div>
      <p class="muted small">Атмосфера МСА; мощность у земли = рабочий объём × удельная мощность, на высоте — формула Гагга–Феррара; поляра Cx = Cx0 + Cy²/(π·λ·e), λ = размах²/площадь.
      Скороподъёмность — наибольшая по скорости; практический потолок — где она падает до 0,5 м/с. Продолжительность — на заданной крейсерской (приборной) скорости и высоте,
      масса убывает по мере выработки топлива; к аэродинамической мощности добавлен отбор на генератор. Контрольный пример — docs/review/engine.md.</p>`;
    updateMass();
  }
  function updateMass() {
    const r = res, t = data.tz, e = r.endurance, k = document.getElementById('afK');
    if (!k) return;
    const st = (ok, warn) => ok ? 'ok' : warn ? 'warn' : 'err';
    const kpi = (v, l, s, sub) => `<div class="kpi ${s}"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    k.innerHTML =
      kpi(`${kg(r.takeoff)} кг`, 'взлётная масса', st(r.takeoff <= t.mtow - 1, r.takeoff <= t.mtow), `предел ${t.mtow} кг · ТЗ ${t.mtow_tz.join('–')} кг`) +
      kpi(`${kg(r.empty)} кг`, 'пустой борт', 'n', `оценки ${kg(r.est)} кг`) +
      kpi(`${kg(r.payload)} кг`, 'ОЭС + навигация + связь', st(r.payload >= t.payload_min, true), 'ТЗ ≥ 5–6 кг') +
      kpi(`${f(e.hours)} ч`, `продолжительность на ${f(r.a.ias, 0)} км/ч`, st(e.hours >= t.endurance_min && !e.short), `ТЗ ≥ ${t.endurance_min} ч · ${f(e.km, 0)} км`) +
      kpi(`${r.ceiling > 8000 ? '&gt; 8 000' : f(Math.round(r.ceiling / 50) * 50, 0)} м`, 'практический потолок', st(r.ceiling >= t.ceiling_min), `ТЗ ≥ ${f(t.ceiling_min, 0)} м`) +
      kpi(`${f(r.climb.vy)} м/с`, `скороподъёмность на ${f(r.a.site, 0)} м`, st(r.climb.vy >= 2, r.climb.vy > 0.5), `мощность ${f(r.pSite, 2)} кВт`) +
      kpi(`${f(r.vStallKmh, 0)} км/ч`, `сваливание на ${f(r.a.site, 0)} м (TAS)`, 'n', `нагрузка ${f(r.wingLoad)} кг/м²`) +
      kpi(`${f(e.start.flowLh, 2)} л/ч`, 'расход в начале полёта', 'n', `вал ${f(e.start.Pshaft / 1000, 2)} кВт, генератор ${f(e.start.Pel / 1000, 2)}`) +
      kpi(`${f(r.a.cc, 0)} см³`, `ДВС ${r.a.type === '4T' ? '4' : '2'}-тактный`, 'n', `${f(r.a.p0kw, 2)} кВт у земли`);
    document.getElementById('afW').innerHTML = r.warnings.map(w => `<li class="${w.lvl}">${esc(w.t)}</li>`).join('');
    const fu = document.getElementById('afFuel'); if (fu) fu.textContent = kg(r.fuelKg);
    r.zones.forEach(z => { const c = document.querySelector(`[data-zt="${z.id}"]`); if (c) c.textContent = kg(z.kg) + ' кг'; });
    const inc = Object.fromEntries(r.items.map(i => [i.id, i.included]));
    document.querySelectorAll('#rBody tr[data-it]').forEach(tr => tr.classList.toggle('off', !inc[tr.dataset.it]));
  }

  // ---- чертёж: три проекции из макета (drawing.js); подписи размеров — из полей геометрии ----
  function views(a, pd) {
    const m = x => f(x, 2) + ' м', tail = Number(af().tail_span) || data.defaults.tail_span;
    const card = (title, meta, svg) => `<figure><figcaption><span>${title}</span><span class="meta">${meta}</span></figcaption>${svg}</figure>`;
    const html = card('Вид сбоку', `Длина фюзеляжа: <b>${m(a.length)}</b> • Высота: <b>${m(a.height)}</b>`, DRAWING.side) +
      card('Вид сверху', `Размах крыла: <b>${m(a.span)}</b> • Размах ГО: <b>${m(tail)}</b>`, DRAWING.top) +
      card('Вид спереди', `Размах: <b>${m(a.span)}</b> • Диаметр винта: <b>${esc(pd.label)}″ (${m(pd.mm / 1000)})</b>`, DRAWING.front) +
      (DRAWING.ground ? card('Наземная часть и КБ', 'НСУ, катапульта, мачта антенн, кейсы, заправка · оснащение КБ', DRAWING.ground) : '');
    const t = document.createElement('div'); t.innerHTML = html;
    const set = (id, v) => { const n = t.querySelector('#' + id); if (n) n.textContent = v; };
    set('svgDimLength', `L = ${m(a.length)}`); set('svgDimHeight', `H = ${m(a.height)}`);
    set('svgDimSpan', `B = ${m(a.span)}`); set('svgDimTopLength', `L = ${m(a.length)}`);
    set('svgDimFrontSpan', `B = ${m(a.span)} (S = ${f(a.S, 2)} м²)`);
    return t.innerHTML;
  }

  root.AF = {init, setCfg, refresh, result, buildMass, setSection, zonesOfPos, zonesOfSection};
})(this);
