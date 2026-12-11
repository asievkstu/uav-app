// Масса и ЛТХ борта: сводка масс (ТЗ, план v1, оценки) и упрощённая модель полёта по docs/review/engine.md.
// Атмосфера — МСА; мощность ДВС на высоте — формула Гагга–Феррара; поляра — Cx = Cx0 + Cy²/(π·λ·e).
(function (root) {
  const G = 9.80665, RHO0 = 1.225;
  const rho = h => RHO0 * Math.pow(1 - 2.25577e-5 * h, 4.2559);
  const sigma = h => rho(h) / RHO0;
  const pAvail = (p0kw, h) => { const s = sigma(h); return Math.max(0, p0kw * 1000 * (s - (1 - s) / 7.55)); };   // Вт на валу
  const r = (x, d) => { const k = Math.pow(10, d == null ? 2 : d); return Math.round(x * k) / k; };

  function drag(a, m, V, h) {   // Н
    const q = 0.5 * rho(h) * V * V, W = m * G;
    return q * a.S * a.cx0 + (W * W) / (q * a.S * Math.PI * a.ar * a.oswald);
  }
  const vStall = (a, m, h) => Math.sqrt(2 * m * G / (rho(h) * a.S * a.clmax));

  // Наибольшая скороподъёмность на высоте h (по скорости от 1,2·Vсв до 50 м/с).
  function climb(a, m, h) {
    const P = pAvail(a.p0kw, h) * a.eta, v0 = 1.2 * vStall(a, m, h);
    let best = {vy: -Infinity, V: v0};
    for (let V = v0; V <= Math.max(v0, 50); V += 0.25) {
      const vy = (P - drag(a, m, V, h) * V) / (m * G);
      if (vy > best.vy) best = {vy, V};
    }
    return best;
  }

  // Практический потолок: высота, где наибольшая скороподъёмность падает до 0,5 м/с.
  function ceiling(a, m) {
    if (climb(a, m, 0).vy < 0.5) return 0;
    let lo = 0, hi = 12000;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (climb(a, m, mid).vy >= 0.5) lo = mid; else hi = mid; }
    return lo;
  }

  // Продолжительность и дальность на заданной приборной скорости и высоте; масса убывает по мере выработки топлива.
  function endurance(a, m0, fuelKg, h, iasKmh) {
    const V = iasKmh / 3.6 / Math.sqrt(sigma(h)), usable = fuelKg * (1 - a.reserve), dt = 60;
    let m = m0, burnt = 0, t = 0, short = false, first = null;
    while (burnt < usable && t < 48 * 3600) {
      const Paero = drag(a, m, V, h) * V / a.eta, Pel = a.elecW / a.etaGen, Pshaft = Paero + Pel;
      if (Pshaft > pAvail(a.p0kw, h)) short = true;
      const flow = a.bsfc * Pshaft / 1000 / 3600 / 1000;   // кг/с: г/(кВт·ч) × кВт
      if (!first) first = {Paero, Pel, Pshaft, flowLh: flow * 3600 / a.density, D: drag(a, m, V, h)};
      const dm = Math.min(flow * dt, usable - burnt);
      burnt += dm; m -= dm; t += dm / flow;
    }
    return {hours: t / 3600, km: V * t / 1000, tas: V * 3.6, short, start: first};
  }

  function aero(def, af) {
    const v = k => { const x = Number(af[k]); return af[k] === '' || af[k] == null || isNaN(x) ? def[k] : x; };
    const S = v('wing_area'), span = v('span');
    const type = af.engine_type === '4T' ? '4T' : (af.engine_type === '2T' ? '2T' : def.engine_type), t = type.toLowerCase();
    const cc = v('engine_cc'), p0kw = cc * v('kw_per_cc_' + t);   // мощность у земли из рабочего объёма
    return {S, span, length: v('length'), height: v('height'), ar: span * span / S, cc, type, p0kw,
      cx0: v('cx0'), oswald: v('oswald'), clmax: v('clmax'), eta: v('eta_prop'), bsfc: v('bsfc_' + t),
      elecW: v('elec_w'), etaGen: v('eta_gen'), density: v('fuel_density'), reserve: v('fuel_reserve'),
      fuelL: v('fuel_l'), ias: v('cruise_ias_kmh'), alt: v('cruise_alt'), site: v('site_alt')};
  }

  // data — airframe.json; cfg.airframe = {mass: {id: кг}, on: {id: bool}, <поля defaults>}
  function compute(data, cfg) {
    const af = (cfg && cfg.airframe) || {}, mass = af.mass || {}, on = af.on || {};
    const a = aero(data.defaults, af);
    const extra = (cfg && cfg.custom || []).filter(c => Number(c.mass_kg) > 0 && !(cfg.exclude || []).includes(c.id))
      .map(c => ({id: 'c-' + c.id, zone: c.zone || 'fuselage', pos: c.id, name: c.name, kg: Number(c.mass_kg), kind: 'user', src: 'добавлено вручную', fixed: true}));
    const items = data.items.concat(extra).map(it => {
      const user = mass[it.id], set = user !== undefined && user !== null && user !== '' && !isNaN(Number(user));
      const inc = it.opt ? !!on[it.id] : on[it.id] !== false;
      const vm = (cfg && cfg.varMass || {})[it.pos], doc = vm != null ? vm : it.kg;   // масса выбранного варианта (поле «кг» в базе)
      return Object.assign({}, it, {kgDoc: doc, kg: set ? Number(user) : doc, edited: set, included: inc, variant: vm != null});
    });
    const inc = items.filter(i => i.included);
    const sum = f => r(inc.filter(f).reduce((s, i) => s + i.kg, 0), 3);
    const empty = sum(() => true), payload = sum(i => i.payload), est = sum(i => i.kind === 'est' && !i.edited);
    const fuelKg = r(a.fuelL * a.density, 3), calc = r(empty + fuelKg, 3);
    const tk = Number(af.takeoff_kg), manual = af.takeoff_kg !== '' && af.takeoff_kg != null && !isNaN(tk) && tk > 0;
    const takeoff = manual ? tk : calc;   // взлётная масса: введённая вручную или расчёт по узлам
    const tzMax = data.tz.mtow_tz[1], overTz = r(takeoff - tzMax, 3), overKb = r(takeoff - data.tz.mtow, 3);
    const zones = data.zones.map(z => ({id: z.id, name: z.name, kg: sum(i => i.zone === z.id) + (z.id === 'fuel' ? fuelKg : 0)}));

    const cl = climb(a, takeoff, a.site), ceil = ceiling(a, takeoff), end = endurance(a, takeoff, fuelKg, a.alt, a.ias);
    const vs = vStall(a, takeoff, a.site) * 3.6, tz = data.tz;
    const W = [];
    if (overTz > 0) W.push({lvl: 'err', t: `Перевес по ТЗ: +${r(overTz, 2)} кг — взлётная масса ${r(takeoff, 2)} кг при ТЗ-З до ${tz.mtow_tz.join('–')} кг`});
    else if (overKb > 0) W.push({lvl: 'warn', t: `Взлётная масса ${r(takeoff, 2)} кг — в пределах ТЗ (до ${tzMax} кг), но выше предела КБ ${tz.mtow} кг на ${r(overKb, 2)} кг`});
    else if (overKb > -1) W.push({lvl: 'warn', t: `До предела ${tz.mtow} кг остаётся меньше 1 кг`});
    if (manual && Math.abs(takeoff - calc) > 0.005) W.push({lvl: 'info', t: `Взлётная масса задана вручную: ${r(takeoff, 2)} кг; расчёт по узлам — ${r(calc, 2)} кг (${takeoff > calc ? '+' : '−'}${r(Math.abs(takeoff - calc), 2)} кг)`});
    if (end.hours < tz.endurance_min) W.push({lvl: 'err', t: `Продолжительность ${r(end.hours, 1)} ч меньше ${tz.endurance_min} ч по ТЗ`});
    if (ceil < tz.ceiling_min) W.push({lvl: 'err', t: `Практический потолок ${Math.round(ceil)} м ниже ${tz.ceiling_min} м по ТЗ`});
    if (end.short) W.push({lvl: 'err', t: `На ${a.alt} м мощности ДВС не хватает для полёта на ${a.ias} км/ч с отбором на генератор`});
    if (cl.vy < 2) W.push({lvl: 'warn', t: `Скороподъёмность на площадке ${a.site} м — ${r(cl.vy, 1)} м/с: мало для ухода от рельефа после катапульты`});
    if (a.cc < tz.engine_cc[0] || a.cc > tz.engine_cc[1]) W.push({lvl: a.cc > tz.engine_cc[1] ? 'err' : 'warn', t: `Рабочий объём ${a.cc} см³ вне диапазона ТЗ 13: ${tz.engine_cc[0]}–55 см³, не более ${tz.engine_cc[1]} см³`});
    if (pAvail(a.p0kw, 5000) / 1000 < tz.p5000_min) W.push({lvl: 'err', t: `Мощность на 5000 м ${r(pAvail(a.p0kw, 5000) / 1000, 2)} кВт меньше ${tz.p5000_min} кВт по ТЗ 13`});
    if (a.span > tz.span_max + 1e-9) W.push({lvl: 'err', t: `Размах ${a.span} м больше ${tz.span_max} м по ТЗ`});
    if (a.length > tz.length_max + 1e-9) W.push({lvl: 'err', t: `Длина ${a.length} м больше ${tz.length_max} м по ТЗ`});
    if (a.height > tz.height_max + 1e-9) W.push({lvl: 'err', t: `Высота ${a.height} м больше ${tz.height_max} м по ТЗ`});
    if (payload < tz.payload_min) W.push({lvl: 'info', t: `Полезная нагрузка по определению ТЗ (ОЭС, навигация, связь) — ${r(payload, 2)} кг; ТЗ требует не менее 5–6 кг`});
    if (est > 0) W.push({lvl: 'info', t: `${r(est, 2)} кг — оценки без документа (строки «оценка — уточнить»)`});
    return {a, items, zones, empty, payload, est, fuelKg, takeoff, calc, manual, overTz, overKb, tzMax, mtow: tz.mtow,
      wingLoad: takeoff / a.S, vStallKmh: vs, climb: cl, ceiling: ceil, endurance: end,
      pSite: pAvail(a.p0kw, a.site) / 1000, pCruise: pAvail(a.p0kw, a.alt) / 1000, warnings: W};
  }

  const api = {compute, rho, sigma, pAvail, drag, climb, ceiling, endurance, vStall};
  if (typeof module !== 'undefined') module.exports = api; else root.PERF = api;
})(this);
