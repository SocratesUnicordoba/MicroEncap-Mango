/* ============================================================
 * app.js — Interfaz del simulador MicroEncap Mango v1.1
 * ============================================================ */
'use strict';

(() => {
  const APP_VERSION = '1.1';
  const K0 = Model.K0;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let cfg = Model.defaultConfig();
  let op = Model.defaultOp();
  let plant = 'toronjil';
  let last = null;
  let sweepData = null;

  const PLANTS = {
    toronjil: 'Toronjil (Melissa officinalis)',
    hierbabuena: 'Hierbabuena (Mentha spicata)',
    curcuma: 'Cúrcuma (Curcuma longa)'
  };

  /* ---------- conversores de unidades ---------- */
  const id = { to: (v) => v, from: (v) => v };
  const pct = { to: (v) => v * 100, from: (v) => v / 100 };
  const degC = { to: (v) => v - K0, from: (v) => v + K0 };
  const um = { to: (v) => v * 1e6, from: (v) => v / 1e6 };

  const getPath = (o, p) => p.split('.').reduce((a, k) => a[k], o);
  const setPath = (o, p, v) => {
    const ks = p.split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]];
    a[ks[ks.length - 1]] = v;
  };

  /* ---------- definición del formulario ---------- */
  const GROUPS = [
    {
      title: 'Formulación', ico: '🥭', open: true, fields: [
        { type: 'plant' },
        { t: 'cfg', k: 'w_juice', label: 'Jugo de mango', unit: '%', conv: pct, step: 0.01, form: true },
        { t: 'cfg', k: 'w_md', label: 'Maltodextrina (pared)', unit: '%', conv: pct, step: 0.01, form: true },
        { t: 'cfg', k: 'w_plant', label: 'Material vegetal', unit: '%', conv: pct, step: 0.01, form: true },
        { type: 'sum' },
        { t: 'cfg', k: 'juice.TS', label: 'Sólidos del jugo', unit: '°Brix', conv: pct, step: 0.1, form: true }
      ]
    },
    {
      title: 'Operación del secador', ico: '🔥', open: true, fields: [
        { t: 'cfg', k: 'T_air', label: 'Temperatura de entrada del aire', unit: '°C', conv: degC, step: 1 },
        { t: 'cfg', k: 'T_air_exit', label: 'Temperatura de salida del aire', unit: '°C', conv: degC, step: 1, tag: 'pend' },
        { t: 'cfg', k: 'tau_hot', label: 'Tiempo en zona caliente', unit: 's', step: 0.1 },
        { t: 'cfg', k: 'tau_cool', label: 'Tiempo de enfriamiento', unit: 's', step: 0.1 },
        { t: 'cfg', k: 'tau_total', label: 'Tiempo máximo de residencia', unit: 's', step: 0.5 },
        { t: 'cfg', k: 'use_two_zones', label: 'Perfil de aire en dos zonas', type: 'bool' },
        { t: 'cfg', k: 'RH', label: 'Humedad relativa del aire de entrada', unit: 'fracción', step: 0.001, tag: 'rev' },
        { t: 'cfg', k: 'v_air', label: 'Velocidad relativa gota–aire', unit: 'm/s', step: 0.1, tag: 'rev' }
      ]
    },
    {
      title: 'Gota y criterio de salida', ico: '💧', open: true, fields: [
        { t: 'cfg', k: 'D0', label: 'Diámetro inicial de gota', unit: 'µm', conv: um, step: 1, tag: 'pend', hint: 'Depende del disco del atomizador.' },
        { t: 'cfg', k: 'atom_rpm', label: 'Velocidad del atomizador (informativa)', unit: 'rpm', step: 500 },
        { t: 'cfg', k: 'Tp0', label: 'Temperatura inicial de la gota', unit: '°C', conv: degC, step: 1 },
        { t: 'cfg', k: 'X_target', label: 'Humedad objetivo a la salida', unit: 'kg/kg b.s.', step: 0.01 }
      ]
    },
    {
      title: 'Planta y almacenamiento', ico: '🏭', open: false, fields: [
        { t: 'op', k: 'mdot_feed_Lh', label: 'Caudal de alimentación', unit: 'L/h', step: 0.1, tag: 'pend' },
        { t: 'op', k: 'eta_cyclone', label: 'Eficiencia del ciclón', unit: '%', conv: pct, step: 1 },
        { t: 'op', k: 'loss_wall_base', label: 'Pérdida base en pared', unit: '%', conv: pct, step: 0.5 },
        { t: 'op', k: 'k_stick', label: 'Coef. de pérdida por pegajosidad', unit: '1/°C', step: 0.0005 },
        { t: 'op', k: 'sticky_threshold', label: 'Umbral de pegajosidad (Tp − Tg)', unit: '°C', step: 1, tag: 'rev', hint: 'Lo habitual es 10–20 °C.' },
        { t: 'op', k: 'T_storage', label: 'Temperatura de almacenamiento', unit: '°C', step: 1 },
        { t: 'op', k: 'dT_stable', label: 'Margen de estabilidad sobre T almac.', unit: '°C', step: 1 },
        { t: 'op', k: 'aw_storage', label: 'aw de almacenamiento', unit: 'aw', step: 0.01 }
      ]
    },
    {
      title: 'Parámetros avanzados del modelo', ico: '🧪', open: false, fields: [
        { type: 'note', text: 'Secado e isoterma GAB' },
        { t: 'cfg', k: 'X_cr', label: 'Humedad crítica X_cr', unit: 'kg/kg', step: 0.1 },
        { t: 'cfg', k: 'X_eq', label: 'Humedad de equilibrio X_eq', unit: 'kg/kg', step: 0.01 },
        { t: 'cfg', k: 'Xm', label: 'GAB: Xm (monocapa)', unit: 'kg/kg', step: 0.01 },
        { t: 'cfg', k: 'Cg', label: 'GAB: C', unit: '—', step: 0.5 },
        { t: 'cfg', k: 'Kg', label: 'GAB: K', unit: '—', step: 0.01 },
        { t: 'cfg', k: 'D0w', label: 'Difusividad pre-exponencial', unit: 'm²/s', step: 0.001, tag: 'rev' },
        { t: 'cfg', k: 'Ea', label: 'Energía de activación difusión', unit: 'J/mol', step: 1000 },
        { type: 'note', text: 'Transición vítrea' },
        { t: 'cfg', k: 'Tg_md', label: 'Tg maltodextrina', unit: '°C', conv: degC, step: 1, tag: 'rev', hint: 'Depende del DE de la maltodextrina.' },
        { t: 'cfg', k: 'k_gt', label: 'Constante Gordon–Taylor k', unit: '—', step: 0.1 },
        { t: 'cfg', k: 'sticky_X_max', label: 'Ventana de pegajosidad: X máx.', unit: 'kg/kg', step: 0.01 },
        { type: 'note', text: 'Degradación (Arrhenius)' },
        { t: 'cfg', k: 'arrhenius.AA.A0', label: 'Vit. C: A0', unit: '1/s', step: 1000, tag: 'rev' },
        { t: 'cfg', k: 'arrhenius.AA.Ea', label: 'Vit. C: Ea', unit: 'J/mol', step: 1000 },
        { t: 'cfg', k: 'arrhenius.EO.A0', label: 'Aceite esencial: A0', unit: '1/s', step: 1000, tag: 'rev' },
        { t: 'cfg', k: 'arrhenius.EO.Ea', label: 'Aceite esencial: Ea', unit: 'J/mol', step: 1000 },
        { t: 'cfg', k: 'arrhenius.X_mob', label: 'X de movilidad', unit: 'kg/kg', step: 0.01 },
        { type: 'note', text: 'Material vegetal' },
        { t: 'cfg', k: 'rho_plant', label: 'Densidad material vegetal', unit: 'kg/m³', step: 10, tag: 'pend' },
        { t: 'cfg', k: 'cp_plant', label: 'Cp material vegetal', unit: 'J/kg·K', step: 10, tag: 'pend' },
        { type: 'note', text: 'Opciones del modelo' },
        { t: 'cfg', k: 'use_film_props', label: 'Propiedades del aire a T de película', type: 'bool' },
        { t: 'cfg', k: 'use_activity', label: 'Actividad de agua superficial (GAB)', type: 'bool' },
        { t: 'cfg', k: 'use_internal_diff', label: 'Resistencia interna a la difusión', type: 'bool' },
        { t: 'cfg', k: 'use_blowing', label: 'Corrección por blowing (Spalding)', type: 'bool' },
        { t: 'cfg', k: 'freeze_diameter', label: 'Congelar diámetro bajo X_cr', type: 'bool' },
        { t: 'cfg', k: 'use_exit_event', label: 'Detener al alcanzar X objetivo', type: 'bool' }
      ]
    }
  ];

  const TAGS = { pend: '<span class="tag pend">PENDIENTE</span>', rev: '<span class="tag rev">REVISAR</span>' };

  function decimalsOf(step) {
    const s = String(step);
    return s.includes('.') ? s.split('.')[1].length : 0;
  }
  function uiValue(f, v) {
    const u = (f.conv || id).to(v);
    const d = Math.max(decimalsOf(f.step), 0) + 2;
    return +u.toFixed(Math.min(d, 8));
  }

  /* ---------- construir formulario ---------- */
  function buildForm() {
    const form = $('#paramForm');
    form.innerHTML = '';
    GROUPS.forEach((g) => {
      const det = document.createElement('details');
      det.className = 'group'; det.open = g.open;
      det.innerHTML = `<summary><span class="ico">${g.ico}</span>${g.title}</summary><div class="fields"></div>`;
      const box = det.querySelector('.fields');
      g.fields.forEach((f) => {
        let el;
        if (f.type === 'plant') {
          el = document.createElement('label'); el.className = 'field';
          el.innerHTML = `<span class="lbl">Material vegetal del ensayo</span>
            <span class="inp"><select id="plantSel">${Object.entries(PLANTS).map(([k, v]) =>
              `<option value="${k}">${v}</option>`).join('')}</select></span>`;
        } else if (f.type === 'sum') {
          el = document.createElement('div'); el.className = 'sumbox'; el.id = 'sumBox';
        } else if (f.type === 'note') {
          el = document.createElement('p'); el.className = 'note'; el.innerHTML = `<b>${f.text}</b>`;
        } else if (f.type === 'bool') {
          el = document.createElement('label'); el.className = 'toggle';
          el.innerHTML = `<input type="checkbox" data-t="${f.t}" data-k="${f.k}"> ${f.label}`;
        } else {
          el = document.createElement('label'); el.className = 'field';
          el.innerHTML = `<span class="lbl">${f.label} ${f.tag ? TAGS[f.tag] : ''}</span>
            <span class="inp"><input type="number" step="${f.step}" data-t="${f.t}" data-k="${f.k}" ${f.form ? 'data-form="1"' : ''}>
            <span class="unit">${f.unit}</span></span>${f.hint ? `<span class="hint">${f.hint}</span>` : ''}`;
        }
        if (f.k) el.dataset.key = f.k;
        box.appendChild(el);
      });
      form.appendChild(det);
    });
    $('#plantSel').addEventListener('change', (e) => { plant = e.target.value; if (typeof Render !== 'undefined') Render.setPlant(plant); });
    $$('input[data-form]').forEach((i) => i.addEventListener('input', updateSum));
    form.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  }

  function fieldDef(t, k) {
    for (const g of GROUPS) for (const f of g.fields) if (f.t === t && f.k === k) return f;
    return null;
  }

  function fillForm() {
    $$('#paramForm input[data-k]').forEach((inp) => {
      const t = inp.dataset.t, k = inp.dataset.k;
      const obj = t === 'op' ? op : cfg;
      const v = getPath(obj, k);
      if (inp.type === 'checkbox') inp.checked = !!v;
      else inp.value = uiValue(fieldDef(t, k), v);
    });
    $('#plantSel').value = plant;
    updateSum();
  }

  function updateSum() {
    const val = (k) => parseFloat($(`input[data-k="${k}"]`).value) || 0;
    const s = val('w_juice') + val('w_md') + val('w_plant');
    const water = 100 - s;
    const box = $('#sumBox');
    if (water < -1e-4) {
      box.className = 'sumbox err';
      box.innerHTML = `Suma = ${s.toFixed(2)} % · excede 100 % en ${(-water).toFixed(2)} %`;
    } else {
      box.className = 'sumbox';
      box.innerHTML = `Suma = ${s.toFixed(2)} % · agua añadida = ${water.toFixed(2)} %`;
    }
  }

  function readForm() {
    let ok = true;
    const newCfg = Model.clone(cfg), newOp = Model.clone(op);
    $$('#paramForm input[data-k]').forEach((inp) => {
      const t = inp.dataset.t, k = inp.dataset.k;
      const obj = t === 'op' ? newOp : newCfg;
      const wrap = inp.closest('.field');
      if (inp.type === 'checkbox') { setPath(obj, k, inp.checked); return; }
      const v = parseFloat(inp.value);
      if (!isFinite(v)) { ok = false; wrap && wrap.classList.add('invalid'); return; }
      wrap && wrap.classList.remove('invalid');
      setPath(obj, k, (fieldDef(t, k).conv || id).from(v));
    });
    // validaciones físicas mínimas
    const positive = [['cfg', 'D0'], ['cfg', 'tau_total'], ['cfg', 'tau_cool'], ['cfg', 'X_target'], ['cfg', 'juice.TS'], ['op', 'mdot_feed_Lh']];
    positive.forEach(([t, k]) => {
      const v = getPath(t === 'op' ? newOp : newCfg, k);
      if (!(v > 0)) { ok = false; const i = $(`input[data-k="${k}"]`); i && i.closest('.field').classList.add('invalid'); }
    });
    newCfg.sticky_X_min = newCfg.X_eq;
    if (!ok) return null;
    return { cfg: newCfg, op: newOp };
  }

  /* ---------- simulación ---------- */
  function run() {
    const r = readForm();
    if (!r) {
      showAlerts([], ['Revise los campos marcados en rojo: deben ser números válidos (y positivos donde aplique).']);
      toast('⛔ Hay campos con valores no válidos (marcados en rojo).', 'err');
      switchTab('resumen'); return;
    }
    cfg = r.cfg; op = r.op;
    $('#caseBar').textContent = 'Simulando…';
    const btns = [$('#btnRun'), $('#btnRun2')];
    btns.forEach((b) => { b.disabled = true; b.textContent = '⏳ Simulando…'; });
    setTimeout(() => {
      try {
        last = Model.runSingleCase(cfg, op);
        renderAll();
        if (typeof Render !== 'undefined') Render.update(last, plant);
        toast(`✓ Simulación completada · ${PLANTS[plant].split(' (')[0]} · T aire ${f1(C(cfg.T_air), 0)} °C · ${f1(last.elapsed, 0)} ms`, 'ok');
      } catch (e) {
        last = null;
        showAlerts([], [e.message]);
        $('#caseBar').textContent = 'No se pudo ejecutar la simulación.';
        toast('⛔ No se pudo ejecutar la simulación: ' + e.message, 'err');
      }
      btns.forEach((b) => { b.disabled = false; b.textContent = '▶ Simular'; });
      if (window.innerWidth <= 860) $('#sidebar').classList.remove('open');
    }, 15);
  }

  // Aviso breve en pantalla para confirmar que la simulación se ejecutó
  function toast(msg, kind) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.className = `toast ${kind || ''}`;
    t.textContent = msg;
    void t.offsetWidth; // reiniciar animación
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function showAlerts(warns, errs) {
    $('#alerts').innerHTML =
      errs.map((m) => `<div class="alert err">⛔ <span>${m}</span></div>`).join('') +
      warns.map((m) => `<div class="alert warn">⚠️ <span>${m}</span></div>`).join('');
  }

  const f1 = (v, d = 1) => (isFinite(v) ? v.toFixed(d) : '—');
  const C = (vK) => vK - K0;

  function renderAll() {
    const r = last, p = r.p, pw = r.powder, res = r.res;
    const TpMax = Math.max(...res.Tp);

    $('#caseBar').innerHTML = `<b>${PLANTS[plant]}</b> · Jugo ${f1(100 * p.w_juice, 2)} % · MD ${f1(100 * p.w_md, 2)} % · Vegetal ${f1(100 * p.w_plant, 2)} % · T aire ${f1(C(p.T_air), 0)} °C · D0 ${f1(p.D0 * 1e6, 0)} µm <span class="muted">· resuelto en ${f1(r.elapsed, 1)} ms (${res.t.length} puntos)</span>`;
    showAlerts(r.warnings, []);

    const kpis = [
      { l: 'Polvo colectado', v: f1(1000 * pw.m_polvo_final), u: 'g/h', s: `Rendimiento sobre sólidos: ${f1(100 * pw.yield_solids)} %` },
      { l: 'Humedad final', v: f1(100 * pw.hum_res, 2), u: '% b.h.', s: `X = ${f1(pw.X_fin, 3)} kg/kg b.s.` },
      { l: 'Actividad de agua', v: f1(pw.aw_fin, 3), u: 'aw', s: 'en la superficie, a la salida' },
      { l: 'Tiempo de residencia', v: f1(pw.tau_exit, 2), u: 's', s: pw.event_hit ? 'alcanzó la humedad objetivo' : 'no alcanzó la humedad objetivo', cls: pw.event_hit ? 'ok' : 'bad' },
      { l: 'Tg a la salida', v: f1(C(pw.Tg_fin)), u: '°C', s: `Tg seca: ${f1(C(pw.Tg_dry))} °C`, cls: pw.stable_storage ? 'ok' : 'bad' },
      { l: 'Margen Tp − Tg', v: f1(pw.sticky_margin_chamber), u: '°C', s: `umbral ${op.sticky_threshold} °C · pérdida en pared ${f1(100 * pw.loss_wall)} %`, cls: pw.sticky_chamber ? 'bad' : 'ok' },
      { l: 'Temperatura máx. partícula', v: f1(C(TpMax)), u: '°C', s: `a la salida: ${f1(C(pw.Tp_fin))} °C` },
      { l: 'Retención vitamina C', v: f1(100 * pw.ret_AA), u: '%', s: `aceite esencial: ${f1(100 * pw.ret_EO)} %` }
    ];
    $('#kpis').innerHTML = kpis.map((k) => `<div class="kpi ${k.cls || ''}"><div class="k-label">${k.l}</div>
      <div class="k-val">${k.v}<small>${k.u}</small></div><div class="k-sub">${k.s}</div></div>`).join('');

    const badges = [
      [pw.event_hit, pw.event_hit ? 'Humedad objetivo alcanzada' : 'Humedad objetivo NO alcanzada'],
      [!pw.sticky_chamber, pw.sticky_chamber ? 'Riesgo de pegajosidad en cámara' : 'Sin pegajosidad en cámara'],
      [pw.stable_storage, pw.stable_storage ? 'Estable con X de salida' : 'Colapso con X de salida (criterio original)'],
      [pw.stable_storage_aw, pw.stable_storage_aw ? `Estable a aw ${op.aw_storage} de almacenamiento` : `Tg insuficiente a aw ${op.aw_storage}`]
    ];
    $('#badges').innerHTML = badges.map(([ok, t]) => `<span class="badge ${ok ? 'ok' : 'bad'}"><span class="dot"></span>${t}</span>`).join('');

    const c = p.comp;
    $('#tblForm').innerHTML = `
      <tr><th>Componente</th><th class="num">% en alimentación</th><th class="num">% de los sólidos</th></tr>
      <tr><td>Jugo de mango (${f1(100 * p.juice.TS, 1)} °Brix)</td><td class="num">${f1(100 * c.w_juice, 2)}</td><td class="num">${f1(100 * (c.w_juice * p.juice.TS) / c.xs, 1)}</td></tr>
      <tr><td>Maltodextrina</td><td class="num">${f1(100 * c.w_md, 2)}</td><td class="num">${f1(100 * c.x_md, 1)}</td></tr>
      <tr><td>${PLANTS[plant]}</td><td class="num">${f1(100 * c.w_plant, 2)}</td><td class="num">${f1(100 * c.x_plant, 1)}</td></tr>
      <tr><td>Agua añadida</td><td class="num">${f1(100 * p.w_agua_form, 2)}</td><td class="num">—</td></tr>
      <tr class="total"><td>Sólidos totales (xs)</td><td class="num">${f1(100 * c.xs, 2)}</td><td class="num">100.0</td></tr>
      <tr><td>Humedad inicial X0 (b.s.)</td><td class="num" colspan="2">${f1(p.X0_db, 3)} kg/kg</td></tr>
      <tr><td>Densidad de la alimentación</td><td class="num" colspan="2">${f1(p.rho_feed, 0)} kg/m³</td></tr>
      <tr><td>Relación pared : núcleo</td><td class="num" colspan="2">${f1(pw.ratio, 2)} : 1</td></tr>`;

    const balRows = balanceRows(pw);
    $('#tblBalanceMini').innerHTML = `<tr><th>Corriente</th><th class="num">g/h</th></tr>` +
      balRows.map((b) => `<tr class="${b.total ? 'total' : ''}"><td>${b.l}</td><td class="num">${f1(b.v)}</td></tr>`).join('') +
      `<tr><td>Rendimiento sobre alimentación</td><td class="num">${f1(100 * pw.yield_feed)} %</td></tr>`;
    $('#tblBalance').innerHTML = `<tr><th>Corriente</th><th class="num">g/h</th><th class="num">% sólidos alim.</th></tr>` +
      balRows.map((b) => `<tr class="${b.total ? 'total' : ''}"><td>${b.l}</td><td class="num">${f1(b.v)}</td><td class="num">${b.ps != null ? f1(b.ps) : ''}</td></tr>`).join('') +
      `<tr><td>Eficiencia de encapsulación (EE)</td><td class="num" colspan="2">${f1(100 * pw.EE)} %${pw.EE_sat ? ' (tope)' : ''}</td></tr>
       <tr><td>Vitamina C encapsulada</td><td class="num" colspan="2">${f1(1000 * pw.m_AA_enc, 4)} g/h</td></tr>`;

    $('#report').textContent = reportHeader() + Model.reportText(r);

    drawCharts();
  }

  function reportHeader() {
    const d = typeof Identificacion !== 'undefined' && Identificacion.get();
    let h = `MicroEncap Mango v${APP_VERSION} · ${PLANTS[plant]} · ${new Date().toLocaleString('es-CO')}\n`;
    if (d) h += `Estudiante: ${d.nombre} · ${d.programa} · ${d.curso} · Grupo ${d.grupo} · Término ${d.termino}\n`;
    return h;
  }

  function balanceRows(pw) {
    const S = 1000 * pw.m_solids_fed;
    return [
      { l: 'Alimentación', v: 1000 * pw.mdot_feed },
      { l: 'Sólidos alimentados', v: S, ps: 100 },
      { l: 'Agua evaporada', v: 1000 * pw.m_agua_evap },
      { l: `Pérdida en pared (${f1(100 * pw.loss_wall)} %)`, v: 1000 * pw.m_loss_wall, ps: 100 * pw.m_loss_wall * 1000 / S },
      { l: 'Escape por el ciclón', v: 1000 * pw.m_escape_cyclone, ps: 100 * pw.m_escape_cyclone * 1000 / S },
      { l: 'Sólidos en el polvo', v: 1000 * pw.m_dry_collected, ps: 100 * pw.m_dry_collected * 1000 / S },
      { l: `Agua en el polvo (${f1(100 * pw.hum_res)} %)`, v: 1000 * pw.m_agua_polvo },
      { l: 'POLVO COLECTADO', v: 1000 * pw.m_polvo_final, total: true }
    ];
  }

  /* ---------- gráficas del caso base ---------- */
  function drawCharts() {
    const r = last, p = r.p, res = r.res, pw = r.powder;
    const t = res.t, t0 = t[0], t1 = t[t.length - 1];
    const CL = Charts.COLORS;

    Charts.line('cX', {
      title: 'Humedad de la partícula', xlabel: 't (s)', ylabel: 'X (kg/kg b.s.)',
      series: [
        { x: t, y: res.X, label: 'X' },
        { x: [t0, t1], y: [p.X_target, p.X_target], label: 'X objetivo', color: CL[1], dash: [6, 4], width: 1.5, noHover: true },
        { x: [t0, t1], y: [p.X_cr, p.X_cr], label: 'X crítica', color: CL[3], dash: [6, 4], width: 1.5, noHover: true }
      ]
    });
    Charts.line('cT', {
      title: 'Temperaturas', xlabel: 't (s)', ylabel: 'T (°C)', legendPos: 'br',
      series: [
        { x: t, y: res.Ta_local.map(C), label: 'Aire', color: '#555', dash: [6, 4], width: 1.5 },
        { x: t, y: res.Tp.map(C), label: 'Gota', color: CL[2] }
      ]
    });
    Charts.line('cD', { title: 'Diámetro de la gota', xlabel: 't (s)', ylabel: 'D (µm)', series: [{ x: t, y: res.D.map((d) => d * 1e6), label: 'D', color: CL[1] }] });
    Charts.line('cAw', { title: 'Actividad de agua superficial', xlabel: 't (s)', ylabel: 'aw', ylim: [0, 1.05], series: [{ x: t, y: res.aw, label: 'aw', color: CL[4] }] });

    Charts.line('cRate', { title: 'Velocidad de secado', xlabel: 'X (kg/kg b.s.)', ylabel: '−dX/dt (1/s)', series: [{ x: res.X, y: res.dXdt.map((v) => -v), label: '−dX/dt' }] });
    Charts.line('cEvap', { title: 'Tasa de evaporación', xlabel: 't (s)', ylabel: '−dm/dt (µg/s)', series: [{ x: t, y: res.dmdt.map((v) => -v * 1e9), label: '−dm/dt', color: CL[2] }] });
    Charts.line('cdT', { title: 'Velocidad de calentamiento', xlabel: 't (s)', ylabel: 'dT/dt (K/s)', series: [{ x: t, y: res.dTdt, label: 'dT/dt', color: CL[3] }] });

    const Xg = Array.from({ length: 300 }, (_, i) => 0.01 + i * (3 - 0.01) / 299);
    Charts.line('cIso', {
      title: 'Isoterma GAB (aw = 1 para X ≳ 0,46)', xlabel: 'X (kg/kg b.s.)', ylabel: 'aw', ylim: [0, 1.05], legendPos: 'br',
      series: [
        { x: Xg, y: Xg.map((x) => Model.computeAw(x, p)), label: 'GAB', color: CL[2] },
        { x: res.X, y: res.aw, label: 'Simulación', color: CL[3], markers: 'circle', size: 3, hollow: true }
      ]
    });
    const Xgt = Array.from({ length: 300 }, (_, i) => 0.001 + i * 0.5 / 299);
    const Ts = op.T_storage, Ts2 = op.T_storage + op.dT_stable;
    Charts.line('cGT', {
      title: `Gordon–Taylor (k = ${p.k_gt}, Tg seca = ${f1(C(p.Tg_dry))} °C)`, xlabel: 'X (kg/kg b.s.)', ylabel: 'Tg (°C)', xlim: [0, 0.5],
      series: [
        { x: Xgt, y: Xgt.map((x) => C(Model.tgGT(p.Tg_dry, x, p.k_gt))), label: 'Gordon–Taylor', color: CL[2] },
        { x: [0, 0.5], y: [Ts, Ts], label: `T almac. = ${Ts} °C`, color: '#333', dash: [2, 3], width: 1.3, noHover: true },
        { x: [0, 0.5], y: [Ts2, Ts2], label: `T almac. + ${op.dT_stable} °C`, color: CL[3], dash: [2, 3], width: 1.3, noHover: true },
        { x: [p.X_target], y: [C(Model.tgGT(p.Tg_dry, p.X_target, p.k_gt))], label: 'Punto de salida', color: CL[1], markers: 'circle', size: 7 },
        { x: [pw.X_alm], y: [C(pw.Tg_alm)], label: `Equilibrio a aw = ${op.aw_storage}`, color: CL[4], markers: 'square', size: 6 }
      ]
    });

    const br = balanceRows(pw).filter((b) => b.l !== 'Sólidos alimentados');
    Charts.barh('cBal', {
      title: `Balance de materia (pérdida en pared = ${f1(100 * pw.loss_wall)} %)`, xlabel: 'g/h', unit: 'g/h',
      labels: br.map((b) => b.l.replace(/ \(.*\)/, '')), values: br.map((b) => b.v),
      colors: ['#3a6ea5', '#7fa7d1', '#b23a48', '#d98a94', '#2a7f62', '#7fbfa6', '#e07a1f'],
      bold: br.map((b) => !!b.total)
    });

    Charts.line('cRe', { title: 'Número de Reynolds', xlabel: 't (s)', ylabel: 'Re', series: [{ x: t, y: res.Re, label: 'Re', color: CL[2] }] });
    Charts.line('cShNu', {
      title: 'Sherwood y Nusselt', xlabel: 't (s)', ylabel: 'Sh, Nu',
      series: [{ x: t, y: res.Sh, label: 'Sh', color: CL[1] }, { x: t, y: res.Nu, label: 'Nu', color: CL[0], dash: [6, 3] }]
    });
    const ta = Array.from({ length: 400 }, (_, i) => i * p.tau_total / 399);
    Charts.line('cAir', {
      title: 'Perfil de temperatura del aire', xlabel: 't (s)', ylabel: 'T aire (°C)', legend: true,
      series: [
        { x: ta, y: ta.map((x) => C(Model.airTemperature(x, p))), label: 'T aire', color: CL[3] },
        { x: [pw.tau_exit, pw.tau_exit], y: [C(Math.min(p.T_air, p.T_air_exit)), C(Math.max(p.T_air, p.T_air_exit))], label: 'Salida de la partícula', color: CL[1], dash: [4, 4], width: 1.5, noHover: true }
      ]
    });

    Charts.line('cRet', {
      title: 'Retención de activos', xlabel: 't (s)', ylabel: 'Retención (%)', ylim: [0, 105], legendPos: 'bl',
      series: [{ x: t, y: res.Ret_EO.map((v) => 100 * v), label: 'Aceite esencial', color: CL[2] },
               { x: t, y: res.Ret_AA.map((v) => 100 * v), label: 'Vitamina C', color: CL[3] }]
    });
    Charts.line('cThermal', {
      title: 'Perfil térmico', xlabel: 't (s)', ylabel: 'T (°C)', legendPos: 'br',
      series: [{ x: t, y: res.Tp.map(C), label: 'Tp', color: '#222' },
               { x: t, y: res.Ta_local.map(C), label: 'T aire', color: CL[3], dash: [6, 4], width: 1.5 }]
    });
  }

  /* ---------- barrido ---------- */
  function runSweep() {
    const r = readForm();
    if (!r) { alert('Revise los campos marcados en rojo en el panel de parámetros.'); return; }
    cfg = r.cfg; op = r.op;
    const a = parseFloat($('#swMin').value) / 100, b = parseFloat($('#swMax').value) / 100;
    const n = Math.round(parseFloat($('#swN').value));
    const Ts = $('#swT').value.split(/[,;\s]+/).map(parseFloat).filter(isFinite);
    if (!(a > 0 && b > a && n >= 2 && n <= 25 && Ts.length)) {
      alert('Rango del barrido no válido: la maltodextrina mínima debe ser menor que la máxima, entre 2 y 25 niveles y al menos una temperatura.');
      return;
    }
    if (b + cfg.w_plant + cfg.w_pv + cfg.w_eo >= 1) { alert('Con esa maltodextrina máxima no queda espacio para el jugo.'); return; }
    const wv = Array.from({ length: n }, (_, j) => a + j * (b - a) / (n - 1));
    const N = wv.length * Ts.length;
    const grid = Ts.map(() => new Array(wv.length));
    const btn = $('#btnSweep'); btn.disabled = true;
    $('#swProg').hidden = false;
    let c = 0;
    const jobs = [];
    Ts.forEach((T, i) => wv.forEach((w, j) => jobs.push([i, j, w, T])));

    const step = () => {
      const tEnd = performance.now() + 30;
      try {
        while (c < N && performance.now() < tEnd) {
          const [i, j, w, T] = jobs[c];
          grid[i][j] = Model.sweepPoint(cfg, op, w, T);
          c++;
        }
      } catch (e) {
        btn.disabled = false; $('#swProg').hidden = true;
        alert('Error en el barrido: ' + e.message); return;
      }
      $('#swBar').style.width = `${100 * c / N}%`;
      $('#swTxt').textContent = `${c} / ${N} simulaciones`;
      if (c < N) setTimeout(step, 0);
      else {
        btn.disabled = false;
        sweepData = { wv, Ts, grid, threshold: op.sticky_threshold };
        renderSweep();
        $('#btnSweepCsv').disabled = false;
        setTimeout(() => { $('#swProg').hidden = true; }, 900);
      }
    };
    step();
  }

  function renderSweep() {
    const { wv, Ts, grid, threshold } = sweepData;
    $('#sweepOut').hidden = false; $('#sweepEmpty').hidden = true;
    const xs = wv.map((w) => 100 * w);
    const Z = (key) => grid.map((row) => row.map((d) => d[key]));
    const base = { x: xs, y: Ts, xlabel: 'Maltodextrina (%)', ylabel: 'T aire (°C)', xfmt: (v) => v.toFixed(1) };
    const extra = (j, i) => { const d = grid[j][i]; return d.Hit ? [] : ['* no alcanzó X objetivo']; };

    const zone = grid.map((row) => row.map((d) => (d.StickyM <= threshold ? 1 : 0) + d.Stable));
    Charts.heatmap('hZone', {
      ...base, title: 'Zona segura de procesamiento', z: zone,
      discrete: { colors: ['#d94d4d', '#f2b34d', '#4dbf59'], labels: ['0 · inestable', '1 · parcial', '2 · óptimo'], short: ['0', '1', '2'] },
      extra: (j, i) => { const d = grid[j][i]; return [`Tp−Tg: ${d.StickyM.toFixed(1)} °C`, `Estable almac.: ${d.Stable ? 'sí' : 'no'}`]; }
    });
    Charts.heatmap('hPowder', { ...base, title: 'Polvo colectado', unit: 'g/h', z: Z('Powder'), digits: 0, extra });
    Charts.heatmap('hYield', { ...base, title: 'Rendimiento sobre sólidos', unit: '%', z: Z('Yield'), digits: 1, extra });
    Charts.heatmap('hTg', { ...base, title: 'Tg a la humedad de salida', unit: '°C', z: Z('Tg_fin'), digits: 1, extra });
    Charts.heatmap('hRetAA', { ...base, title: 'Retención de vitamina C', unit: '%', z: Z('RetAA'), digits: 1, extra });
    Charts.heatmap('hRetEO', { ...base, title: 'Retención de aceite esencial', unit: '%', z: Z('RetEO'), digits: 1, extra });
    Charts.heatmap('hTp', { ...base, title: 'Temperatura máxima de la partícula', unit: '°C', z: Z('Tpmax'), digits: 1, extra });
    Charts.heatmap('hTau', { ...base, title: 'Tiempo de residencia', unit: 's', z: Z('TauExit'), digits: 2, extra });

    let html = `<thead><tr><th class="num">MD %</th><th class="num">T aire °C</th><th class="num">EE %</th><th class="num">Tg salida °C</th>
      <th class="num">Rend. %</th><th class="num">Polvo g/h</th><th class="num">τ sal. s</th><th class="num">Tp máx °C</th>
      <th class="num">Tp−Tg °C</th><th class="num">Ret. EO %</th><th class="num">Ret. vit C %</th><th>Cámara</th><th>Almacén</th></tr></thead><tbody>`;
    let anyMiss = false;
    Ts.forEach((T, i) => wv.forEach((w, j) => {
      const d = grid[i][j];
      if (!d.Hit) anyMiss = true;
      const cam = d.StickyM > threshold ? '<span class="pill bad">PEG</span>' : '<span class="pill ok">OK</span>';
      const alm = d.Stable ? '<span class="pill ok">OK</span>' : '<span class="pill bad">COL</span>';
      html += `<tr><td class="num">${(100 * w).toFixed(1)}</td><td class="num">${T}</td><td class="num">${d.EE.toFixed(0)}</td>
        <td class="num">${d.Tg_fin.toFixed(1)}</td><td class="num">${d.Yield.toFixed(1)}</td><td class="num">${d.Powder.toFixed(0)}</td>
        <td class="num">${d.TauExit.toFixed(2)}${d.Hit ? '' : '*'}</td><td class="num">${d.Tpmax.toFixed(1)}</td><td class="num">${d.StickyM.toFixed(1)}</td>
        <td class="num">${d.RetEO.toFixed(1)}</td><td class="num">${d.RetAA.toFixed(1)}</td><td>${cam}</td><td>${alm}</td></tr>`;
    }));
    $('#tblSweep').innerHTML = html + '</tbody>';
    $('#sweepNote').textContent = (anyMiss ? '(*) La partícula no alcanzó X objetivo dentro del tiempo máximo. ' : '') +
      `PEG = margen Tp − Tg mayor que el umbral (${threshold} °C); COL = Tg(X salida) por debajo de T almacenamiento + margen. Zona segura: 2 = sin pegado y estable, 1 = cumple una condición, 0 = ninguna.`;
  }

  /* ---------- exportaciones ---------- */
  function download(name, text, mime) {
    const blob = new Blob(['﻿' + text], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Coma decimal: el CSV usa punto y coma como separador y Excel en español espera coma
  const dec = (v) => String(v).replace('.', ',');

  function csvDrop() {
    if (!last) return;
    const r = last.res;
    const head = ['t_s', 'X_kgkg_bs', 'Tp_C', 'T_aire_C', 'D_um', 'aw', 'dXdt_1s', 'Re', 'Sh', 'Nu', 'Ret_EO', 'Ret_vitC'];
    const rows = r.t.map((_, i) => [r.t[i], r.X[i], r.Tp[i] - K0, r.Ta_local[i] - K0, r.D[i] * 1e6, r.aw[i], r.dXdt[i], r.Re[i], r.Sh[i], r.Nu[i], r.Ret_EO[i], r.Ret_AA[i]]
      .map((v) => dec(+v.toPrecision(8))).join(';'));
    download('evolucion_gota.csv', head.join(';') + '\n' + rows.join('\n'), 'text/csv;charset=utf-8');
  }

  function csvSweep() {
    if (!sweepData) return;
    const head = ['MD_pct', 'T_aire_C', 'EE_pct', 'Tg_salida_C', 'Rendimiento_pct', 'Polvo_gh', 'tau_salida_s', 'Tp_max_C', 'Tp_menos_Tg_C', 'Ret_EO_pct', 'Ret_vitC_pct', 'Alcanzo_X_objetivo', 'Pegajosidad_camara', 'Estable_almacen'];
    const rows = [];
    sweepData.Ts.forEach((T, i) => sweepData.wv.forEach((w, j) => {
      const d = sweepData.grid[i][j];
      rows.push([(100 * w).toFixed(2), T, d.EE.toFixed(2), d.Tg_fin.toFixed(2), d.Yield.toFixed(2), d.Powder.toFixed(1), d.TauExit.toFixed(3),
        d.Tpmax.toFixed(2), d.StickyM.toFixed(2), d.RetEO.toFixed(2), d.RetAA.toFixed(2)].map(dec).concat([d.Hit ? 'si' : 'no',
        d.StickyM > sweepData.threshold ? 'si' : 'no', d.Stable ? 'si' : 'no']).join(';'));
    }));
    download('barrido_maltodextrina_temperatura.csv', head.join(';') + '\n' + rows.join('\n'), 'text/csv;charset=utf-8');
  }

  /* ---------- pestañas ---------- */
  function switchTab(name) {
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
    Charts.showVisible(); // anima solo lo nuevo de la última simulación
    if (typeof Render !== 'undefined') Render.setActive(name === 'render');
  }

  /* ---------- eventos ---------- */
  function init() {
    // Altura real de la cabecera (cambia con el ancho de la ventana) para las zonas fijas
    const setHdr = () => document.documentElement.style.setProperty('--hdr', `${document.querySelector('.topbar').offsetHeight}px`);
    setHdr();
    window.addEventListener('resize', setHdr);
    buildForm();
    fillForm();
    $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) switchTab(b.dataset.tab); });
    $('#btnRun').addEventListener('click', run);
    $('#btnRun2').addEventListener('click', run);
    $('#btnReset').addEventListener('click', () => {
      cfg = Model.defaultConfig(); op = Model.defaultOp(); plant = 'toronjil';
      $$('.field.invalid').forEach((f) => f.classList.remove('invalid'));
      fillForm(); run();
    });
    $('#btnToggleSidebar').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
    $('#btnCloseSidebar').addEventListener('click', () => $('#sidebar').classList.remove('open'));
    $('#btnSweep').addEventListener('click', runSweep);
    $('#btnSweepCsv').addEventListener('click', csvSweep);
    $('#btnCsv').addEventListener('click', csvDrop);
    $('#btnTxt').addEventListener('click', () => last && download('reporte_secado.txt', $('#report').textContent, 'text/plain;charset=utf-8'));
    $('#btnCopy').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText($('#report').textContent); e.target.textContent = '¡Copiado!'; }
      catch { e.target.textContent = 'No disponible'; }
      setTimeout(() => { e.target.textContent = 'Copiar'; }, 1400);
    });
    $('#btnPrint').addEventListener('click', () => window.print());
    $('#animSpeed').addEventListener('change', (e) => {
      Charts.setDuration(+e.target.value);
      Charts.animateVisible();
    });
    Charts.setDuration(+$('#animSpeed').value);
    run();
  }

  document.addEventListener('DOMContentLoaded', () => {
    init();
    if (typeof Identificacion !== 'undefined') Identificacion.onChange(() => { if (last) $('#report').textContent = reportHeader() + Model.reportText(last); });
  });
})();
