/* ============================================================
 * render.js — MicroEncap Mango v1.1
 * Pestaña «Simulación visual»: reconstrucción de cómo se vería el
 * proceso real (cámara de secado, gota al microscopio y polvo al SEM),
 * conducida por el último resultado de Model.runSingleCase.
 * Las formas y colores son ilustrativos; los números son del modelo.
 * ============================================================ */
'use strict';

const Render = (() => {
const K0 = 273.15, $ = (s) => document.getElementById('rd' + s);
const nf = (v, d) => v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, f) => a + (b - a) * f;
const mix = (c1, c2, f) => c1.map((v, i) => Math.round(lerp(v, c2[i], f)));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const PLANT = { toronjil: [118, 150, 64], hierbabuena: [80, 138, 66], curcuma: [232, 160, 18] };
const CREAM = [246, 230, 186], MANGO = [247, 148, 24], JUICE_DEEP = [214, 104, 10];

/* ---------------- estado del modelo ---------------- */
let S = null; // { res, p, pw, tau, phases, colors }
let plant = 'toronjil';
function update(r, plantName) {
  if (!r) return;
  if (plantName) plant = plantName;
  const res = r.res, p = r.p, n = res.t.length;
  const tau = res.t[n - 1];
  const tX = (xv) => { for (let i = 1; i < n; i++) if (res.X[i] <= xv) { const f = (res.X[i - 1] - xv) / (res.X[i - 1] - res.X[i]); return lerp(res.t[i - 1], res.t[i], f); } return tau; };
  const tcr = tX(p.X_cr);
  const TpC = Model.clone(res.Tp).slice(0, Math.max(1, res.t.findIndex((t) => t >= tcr)));
  const TpPl = Math.max(...TpC);
  let t1 = tcr; for (let i = 0; i < n; i++) if (res.Tp[i] >= TpPl - 1.5) { t1 = Math.min(res.t[i], tcr); break; }
  const t3 = tX(p.X_cr - 0.35 * (p.X_cr - p.X_target));
  const phases = [
    { a: 0, b: t1, name: 'Calentamiento', c: '#f7c27a', txt: 'La gota sale del atomizador a 25 °C y se calienta muy rápido hasta la temperatura de bulbo húmedo. Todavía es un líquido brillante y translúcido.' },
    { a: t1, b: tcr, name: 'Evaporación a velocidad constante', c: '#ffa41b', txt: 'La superficie sigue mojada: toda la energía del aire se va en evaporar agua, la temperatura se estabiliza y la gota se encoge.' },
    { a: tcr, b: t3, name: 'Formación de la pared', c: '#f1dfb4', txt: 'Por debajo de la humedad crítica, la maltodextrina se concentra en la superficie y forma una costra. El diámetro se congela y la gota pierde el brillo.' },
    { a: t3, b: tau, name: 'Secado bajo la costra', c: '#d9c28d', txt: 'El agua tiene que difundir a través de la pared. La partícula se calienta, la costra se arruga y se abolla, y el interior puede quedar hueco.' }
  ];
  let dmMax = 0; for (const v of res.dmdt) dmMax = Math.max(dmMax, Math.abs(v));
  const c = p.comp, jf = (c.x_sugar + c.x_mango + c.x_ascorbic + c.x_citric + c.x_pectin);
  S = { res, p, op: r.op || {}, pw: r.powder, tau, phases, dmMax, jf, pf: c.x_plant, X0: res.X[0] };
  // Energía y agua de la gota, con las mismas ecuaciones del modelo (drying_model):
  // Q = h·A·(Ta − Tp), h = Nu·k/D (k del aire a temperatura de película), evaporación = ṁ·λ
  const Qin = [], Qev = [];
  for (let i = 0; i < n; i++) {
    const Tf = (res.Ta_local[i] + res.Tp[i]) / 2, k = p.k_air_ref * Math.pow(Tf / p.T_ref, 0.8), D = res.D[i];
    const q = res.Nu[i] * k / D * Math.PI * D * D * (res.Ta_local[i] - res.Tp[i]);
    Qin.push(q); Qev.push(Math.abs(res.dmdt[i]) * p.lambda_v);
  }
  S.Qin = Qin; S.Qev = Qev; S.Qmax = Math.max(...Qin); S.mw0 = res.m_w[0];
  S.Qtot = 0; S.Qevtot = 0;
  for (let i = 1; i < n; i++) { const dt = res.t[i] - res.t[i - 1]; S.Qtot += dt * (Qin[i] + Qin[i - 1]) / 2; S.Qevtot += dt * (Qev[i] + Qev[i - 1]) / 2; }
  setColors();
  drawPhases(); writeResults(); writeYield(); buildSEM();
  prog = reduce ? 1 : 0; hold = 0; collected = 0; wallDep = 0;
  if (active) setPlay(!reduce);
}
function setColors() {
  if (!S) return;
  const pl = PLANT[plant];
  S.powder = mix(mix(CREAM, MANGO, clamp(S.jf * 1.5, 0, 0.6)), pl, clamp(S.pf * 1.1, 0, 0.5));
  S.liquid = mix(MANGO, pl, clamp(S.pf * 0.5, 0, 0.3));
  S.plantC = pl;
}
function at(tt) {
  const r = S.res, T = r.t; let lo = 0, hi = T.length - 1;
  if (tt >= T[hi]) lo = hi - 1; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= tt) lo = m; else hi = m; }
  const f = clamp((tt - T[lo]) / ((T[lo + 1] - T[lo]) || 1), 0, 1), L = (k) => lerp(r[k][lo], r[k][lo + 1], f);
  const LS = (a) => lerp(a[lo], a[lo + 1], f);
  return { t: tt, Tp: L('Tp') - K0, X: L('X'), D: L('D') * 1e6, aw: L('aw'), Ta: L('Ta_local') - K0, dm: Math.abs(L('dmdt')) / S.dmMax,
    ev: Math.abs(L('dmdt')), Q: LS(S.Qin), Qev: LS(S.Qev), water: L('m_w') / S.mw0, Re: L('Re') };
}
function crust(X) { const p = S.p; return smooth((p.X_cr - X) / (p.X_cr - p.X_target)); }
function skin(X) { const p = S.p; return 0.18 * clamp((S.X0 - X) / (S.X0 - p.X_cr), 0, 1); }
function stageColor(X) { const k = Math.max(crust(X), skin(X) * 0.6); return mix(S.liquid, S.powder, k); }

function drawPhases() {
  $('phases').innerHTML = S.phases.map((ph) => `<div style="flex:${(ph.b - ph.a) / S.tau};background:${ph.c}" title="${ph.name}">${ph.name}</div>`).join('');
}
function writeResults() {
  const pw = S.pw;
  $('res').innerHTML = [
    ['<span class="sw" style="background:' + rgba(S.powder, 1) + '"></span>Color del polvo', ''],
    ['Sale a los', nf(S.tau, 3) + ' s'],
    ['Velocidad gota–aire', nf(S.p.v_air, 1) + ' m/s'],
    ['Calor recibido por gota', nf(S.Qtot * 1e3, 3) + ' mJ'],
    ['Usado en evaporar agua', nf(100 * S.Qevtot / S.Qtot, 0) + ' %'],
    ['Humedad final', nf(100 * pw.hum_res, 1) + ' %'],
    ['aw final', nf(pw.aw_fin, 3)],
    ['Tg al salir', nf(pw.Tg_fin - K0, 0) + ' °C'],
    ['Retención de vitamina C', nf(100 * pw.ret_AA, 1) + ' %'],
    ['Relación pared:núcleo', nf(pw.ratio, 2) + ' : 1'],
    ['Polvo colectado', nf(1000 * pw.m_polvo_final, 1) + ' g/h']
  ].map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('');
}

/* ---------------- rendimiento teórico del lote ----------------
 * Escala a la cantidad que escribe el usuario el balance de materia
 * de Model (powderProps): por cada kg de mezcla entran xs kg de sólidos;
 * una fracción loss_wall se queda en la pared, (1 − eta_ciclón) del resto
 * escapa con el aire y lo recogido sale con humedad X_fin (b.s.).
 * Las corrientes perdidas salen con la misma humedad X_fin, así que
 * agua evaporada + pared + escape + polvo = mezcla (cierre exacto). */
let Y = null;
const fmtM = (kg) => {
  if (!isFinite(kg)) return '–';
  const a = Math.abs(kg);
  if (a >= 1000) return nf(kg / 1000, 2) + ' t';
  if (a >= 1) return nf(kg, a >= 100 ? 1 : 2) + ' kg';
  return nf(kg * 1000, a * 1000 >= 100 ? 0 : 1) + ' g';
};
function writeYield() {
  if (!S) return;
  const pw = S.pw, p = S.p, c = p.comp, F = pw.mdot_feed;
  const qv = parseFloat(String($('qty').value).replace(',', '.')), unit = $('unit').value;
  const ok = isFinite(qv) && qv > 0;
  const kg = !ok ? NaN : unit === 'g' ? qv / 1000 : unit === 'L' ? qv * p.rho_feed / 1000 : qv;
  // fracciones por kg de mezcla
  const X = pw.X_fin, xs = c.xs;
  const fWall = pw.m_loss_wall / F * (1 + X), fEsc = pw.m_escape_cyclone / F * (1 + X);
  const fDry = pw.m_dry_collected / F, fHum = pw.m_agua_polvo / F, fPolvo = pw.m_polvo_final / F;
  const fEvap = pw.m_agua_evap / F;
  Y = { in: kg, out: kg * fPolvo, sol: kg * xs, jugo: kg * c.w_juice, md: kg * c.w_md, pct: 100 * pw.yield_solids };
  $('yIn').textContent = fmtM(kg);
  $('yInS').textContent = ok ? `${fmtM(kg * xs)} de sólidos · ${fmtM(kg * c.w_agua)} de agua` : 'Escriba una cantidad mayor que cero';
  $('yOut').textContent = fmtM(kg * fPolvo);
  $('yOutS').textContent = ok ? `${fmtM(kg * fDry)} de sólidos secos · humedad ${nf(100 * pw.hum_res, 1)} %` : '';
  $('yPct').textContent = nf(100 * pw.yield_solids, 1) + ' %';
  $('yPctF').textContent = nf(100 * fPolvo, 1) + ' %';
  const segs = [
    ['Agua evaporada', fEvap, '#7fb2e5'],
    ['Pegado en la pared de la cámara', fWall, '#c0703a'],
    ['Escapa del ciclón con el aire', fEsc, '#9a9188'],
    ['Polvo recogido', fPolvo, rgba(S.powder, 1)]
  ];
  $('ybar').innerHTML = segs.map(([n, f, col]) => `<div style="flex-grow:${f};background:${col}" title="${n}: ${nf(100 * f, 1)} %"><span>${100 * f >= 6 ? nf(100 * f, 1) + ' %' : ''}</span></div>`).join('');
  $('ybar').setAttribute('aria-label', 'Reparto de la mezcla: ' + segs.map(([n, f]) => `${n} ${nf(100 * f, 1)} %`).join(', '));
  const row = (n, f, col, strong) => `<tr${strong ? ' class="rd-ytot"' : ''}><td>${col ? `<i style="background:${col}"></i>` : ''}${n}</td><td class="num">${fmtM(kg * f)}</td><td class="num">${nf(100 * f, 1)} %</td></tr>`;
  $('yOutT').innerHTML = '<thead><tr><th>Corriente</th><th class="num">Masa</th><th class="num">% de la mezcla</th></tr></thead><tbody>'
    + segs.map(([n, f, col]) => row(n, f, col)).join('')
    + row('&nbsp;&nbsp;de ello, sólidos secos', fDry) + row('&nbsp;&nbsp;de ello, humedad residual', fHum)
    + row('Total', fEvap + fWall + fEsc + fPolvo, null, true) + '</tbody>';
  const ing = [['Jugo de mango', c.w_juice], ['Maltodextrina', c.w_md], ['Material vegetal (' + (plant === 'curcuma' ? 'cúrcuma' : plant) + ')', c.w_plant],
    ['Proteína de suero', c.w_pv], ['Aceite esencial', c.w_eo], ['Agua añadida', p.w_agua_form]].filter(([, w]) => w > 1e-6);
  $('yInT').innerHTML = '<thead><tr><th>Ingrediente</th><th class="num">Masa</th><th class="num">%</th></tr></thead><tbody>'
    + ing.map(([n, w]) => row(n, w)).join('') + row('Total', ing.reduce((a, [, w]) => a + w, 0), null, true) + '</tbody>';
  const hrs = kg / F;
  const ideal = xs * (1 + X);
  $('yNote').textContent = (ok ? `Con el caudal de alimentación del panel (${nf(pw.mdot_feed, 2)} kg/h) el lote tarda unas ${hrs >= 1 ? nf(hrs, 1) + ' h' : nf(hrs * 60, 0) + ' min'} en secarse. ` : '')
    + `Sin pérdidas se obtendría como máximo ${nf(100 * ideal, 1)} % de la mezcla en polvo. Rendimiento sobre sólidos = eficiencia del ciclón (${nf(100 * S.op.eta_cyclone, 0)} %) × (1 − pérdida en pared ${nf(100 * pw.loss_wall, 1)} %); `
    + `la pérdida en pared parte de una base fija y crece cuando la partícula pasa por la zona pegajosa con Tp − Tg por encima de ${nf(S.op.sticky_threshold, 0)} °C (en esta simulación, ${nf(pw.sticky_margin_chamber, 0)} °C). Es un valor teórico: en el equipo real puede ser menor por pérdidas que el modelo no incluye (arranque, purga, polvo en ductos).`;
}

/* ---------------- lienzos ---------------- */
function setup(id) {
  const cv = $(id), ctx = cv.getContext('2d');
  return { cv, ctx, W: 0, H: 0, dirty: true };
}
// Ajusta el lienzo a su tamaño en pantalla (se comprueba en cada cuadro)
function fit(o) {
  const w = o.cv.clientWidth, h = o.cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (w === o.W && h === o.H && o.d === d) return;
  o.W = w; o.H = h; o.d = d; o.cv.width = Math.round(w * d); o.cv.height = Math.round(h * d);
  o.ctx.setTransform(d, 0, 0, d, 0, 0); o.dirty = true;
}
const A = setup('cA'), B = setup('cB'), C = setup('cC');
const FONT = (s, w) => `${w || 500} ${s}px "Segoe UI", system-ui, sans-serif`;
function label(ctx, txt, x, y, align, color) {
  ctx.font = FONT(13); ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(11,9,7,.85)'; ctx.strokeText(txt, x, y);
  ctx.fillStyle = color || '#f6ead8'; ctx.fillText(txt, x, y);
}

// Rótulo de datos dentro de una vasija: placa translúcida con título y valores
function badge(ctx, lines, x, y, small) {
  const fs = small ? [10, 12.5, 10] : [11, 15, 11];
  const fonts = lines.map((l, i) => (i === 1 ? '700 ' : '600 ') + fs[Math.min(i, 2)] + 'px "Segoe UI", system-ui, sans-serif');
  let w = 0; lines.forEach((l, i) => { ctx.font = fonts[i]; w = Math.max(w, ctx.measureText(l).width); });
  const lh = lines.map((l, i) => fs[Math.min(i, 2)] + 4), h = lh.reduce((a, b) => a + b, 0) + 8, bw = w + 14;
  ctx.save();
  rrect(ctx, x - bw / 2, y - h / 2, bw, h, 6); ctx.fillStyle = 'rgba(14,10,6,.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,107,.85)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let yy = y - h / 2 + 4;
  lines.forEach((l, i) => { ctx.font = fonts[i]; ctx.fillStyle = i === 0 ? '#ffd36b' : i === 1 ? '#fff7e6' : '#e6d6bd'; ctx.fillText(l, x, yy + lh[i] / 2); yy += lh[i]; });
  ctx.restore();
}

/* ===== Vista A: línea de proceso completa (escena virtual 1200 × 520) ===== */
const VW = 1200, VH = 520;
const parts = []; let collected = 0, wallDep = 0, spawnAcc = 0;
// Geometría de la cámara en coordenadas de la escena
const g = { cx: 600, R: 86, top: 128, disc: 150, cylB: 330, coneB: 432, rOut: 12 };
const WIN = { x: 527, y: 152, w: 146, h: 170 };
const RED = [226, 52, 40], BLUE = [40, 120, 220], YEL = [246, 196, 30];
function chamberR(y) { return y < g.cylB ? g.R : lerp(g.R, g.rOut, clamp((y - g.cylB) / (g.coneB - g.cylB), 0, 1)); }
function spawn(n) {
  for (let i = 0; i < n; i++) parts.push({ age: 0, life: 3.2 + Math.random() * 1.6, phi: Math.random() * 6.283, sw: (Math.random() - 0.5) * 3, rmax: 0.5 + Math.random() * 0.45 });
}
function partPos(q) {
  if (q.age >= q.life) return null;
  const u = q.age / q.life, y = lerp(g.disc, g.coneB, Math.pow(u, 1.35));
  const rho = u < 0.06 ? q.rmax * g.R * Math.sqrt(u / 0.06) : Math.min(q.rmax * g.R, chamberR(y) * 0.92);
  const phi = q.phi + u * q.sw;
  return { x: g.cx + rho * Math.cos(phi), y: y + rho * Math.sin(phi) * 0.16, z: Math.sin(phi), u };
}
// Acero inoxidable: degradado horizontal con dos brillos
function steelH(ctx, x0, x1, dark) {
  const gr = ctx.createLinearGradient(x0, 0, x1, 0), k = dark ? 0.8 : 1, c = (v) => `rgb(${v * k | 0},${v * k | 0},${(v + 6) * k | 0})`;
  gr.addColorStop(0, c(92)); gr.addColorStop(0.18, c(214)); gr.addColorStop(0.32, c(246)); gr.addColorStop(0.5, c(168));
  gr.addColorStop(0.72, c(205)); gr.addColorStop(0.9, c(120)); gr.addColorStop(1, c(78)); return gr;
}
function steelV(ctx, y0, y1) { const gr = ctx.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#6d6d70'); gr.addColorStop(0.35, '#eeeef0'); gr.addColorStop(0.6, '#a9a9ad'); gr.addColorStop(1, '#5c5c60'); return gr; }
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// Tubería con flujo animado (raya de color que avanza)
function pipe(ctx, pts, col, t, w) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const path = () => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); };
  path(); ctx.strokeStyle = '#55565a'; ctx.lineWidth = (w || 14) + 2; ctx.stroke();
  path(); ctx.strokeStyle = '#c9cacd'; ctx.lineWidth = w || 14; ctx.stroke();
  path(); ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = (w || 14) * 0.5; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 38; ctx.stroke(); ctx.setLineDash([]);
  const [xa, ya] = pts[pts.length - 2], [xb, yb] = pts[pts.length - 1], an = Math.atan2(yb - ya, xb - xa);
  ctx.save(); ctx.translate(xb, yb); ctx.rotate(an); ctx.fillStyle = rgba(col, 1); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-8, -8); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}
function bigArrow(ctx, x, y, dir, col, t, len) { // flecha gruesa que pulsa (aire caliente / húmedo)
  const o = (t * 0.8 % 1) * 8;
  ctx.save(); ctx.translate(x, y + dir * o); ctx.fillStyle = rgba(col, 0.95); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-7, dir * len); ctx.lineTo(-15, dir * len); ctx.lineTo(0, dir * (len + 18)); ctx.lineTo(15, dir * len); ctx.lineTo(7, dir * len); ctx.lineTo(7, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}
function glassBox(ctx, x, y, w, h) { const gr = ctx.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(210,230,240,.35)'); gr.addColorStop(0.2, 'rgba(210,230,240,.08)'); gr.addColorStop(0.8, 'rgba(210,230,240,.06)'); gr.addColorStop(1, 'rgba(210,230,240,.3)'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(230,240,248,.75)'; ctx.lineWidth = 1.4; ctx.strokeRect(x, y, w, h); }
function powderFill(ctx, x, y, w, h, col) {
  if (h <= 0) return;
  ctx.fillStyle = rgba(col, 1); ctx.fillRect(x, y, w, h);
  const gr = ctx.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(0.35, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = rgba(mix(col, [255, 255, 255], 0.25), 1); ctx.beginPath(); ctx.ellipse(x + w / 2, y, w / 2, 3, 0, 0, 6.3); ctx.fill();
}
// Partículas de la lupa (precalculadas)
const LUPA = (() => { const r = rng(23), L = []; for (let k = 0; k < 400 && L.length < 13; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.95, rr = 0.2 + r() * 0.16, x = Math.cos(a) * d, y = Math.sin(a) * d; if (L.some((q) => Math.hypot(q.x - x, q.y - y) < (q.r + rr) * 0.85)) continue; L.push({ x, y, r: rr, h: Array.from({ length: 5 }, () => ({ k: 5 + (r() * 10 | 0), a: r(), ph: r() * 6 })) }); } L.sort((a, b) => a.r - b.r); L[L.length - 1].cut = true; L[L.length - 1].x = 0.05; L[L.length - 1].y = 0.12; return L; })();
function blobPath(ctx, x, y, R, h, amp) { ctx.beginPath(); for (let i = 0; i <= 60; i++) { const th = i / 60 * 6.283; let w = 0; for (const q of h) w += q.a * Math.sin(q.k * th + q.ph); const rr = R * (1 - amp * (1 + w / 2.5)); i ? ctx.lineTo(x + rr * Math.cos(th), y + rr * Math.sin(th)) : ctx.moveTo(x + rr * Math.cos(th), y + rr * Math.sin(th)); } ctx.closePath(); }
function lupa(ctx, cx, cy, R, t) {
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.3); ctx.clip();
  let gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); gr.addColorStop(0, rgba(mix(S.powder, [120, 80, 20], 0.35), 1)); gr.addColorStop(1, rgba(mix(S.powder, [60, 40, 10], 0.6), 1)); ctx.fillStyle = gr; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  for (const q of LUPA) {
    const x = cx + q.x * R + Math.sin(t * 0.4 + q.r * 20) * 1.5, y = cy + q.y * R, r = q.r * R;
    gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r); gr.addColorStop(0, rgba(mix(S.powder, [255, 250, 225], 0.55), 1)); gr.addColorStop(0.65, rgba(S.powder, 1)); gr.addColorStop(1, rgba(mix(S.powder, [110, 70, 15], 0.6), 1));
    blobPath(ctx, x, y, r, q.h, 0.05); ctx.fillStyle = gr; ctx.fill();
    // textura granulosa de la matriz de maltodextrina
    ctx.fillStyle = 'rgba(255,250,230,.35)'; for (let i = 0; i < 14; i++) { const a = i * 2.4 + q.r * 9, d = (i % 5) / 5 * r * 0.8; ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4, 1.4); }
    if (q.cut) {
      const cr = r * 0.62; ctx.fillStyle = rgba(mix(S.powder, [255, 255, 240], 0.3), 1); ctx.beginPath(); ctx.arc(x + r * 0.05, y, r * 0.78, 0, 6.3); ctx.fill();
      gr = ctx.createRadialGradient(x, y - cr * 0.2, 0, x + r * 0.05, y, cr); gr.addColorStop(0, 'rgb(255,190,60)'); gr.addColorStop(1, 'rgb(232,120,10)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x + r * 0.05, y, cr, 0, 6.3); ctx.fill();
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 0.3, d = cr * (i % 2 ? 0.5 : 0.25), bx = x + r * 0.05 + Math.cos(a) * d, by = y + Math.sin(a) * d, br = cr * (0.13 + (i % 3) * 0.04); gr = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 0, bx, by, br); gr.addColorStop(0, 'rgba(255,235,170,.95)'); gr.addColorStop(1, 'rgba(240,140,20,.9)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.3); ctx.fill(); }
    }
  }
  ctx.restore();
  ctx.strokeStyle = '#ffa41b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.3); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R - 4, 3.6, 4.6); ctx.stroke();
}

function drawA(dt, now, cur) {
  const ctx = A.ctx, W = A.W, H = A.H;
  const s = Math.min(W / VW, H / VH), ox = (W - VW * s) / 2, oy = (H - VH * s) / 2;
  const P2 = (x, y) => [ox + x * s, oy + y * s];
  // fondo: nave de planta piloto
  let gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a241d'); gr.addColorStop(0.86, '#1a1612'); gr.addColorStop(0.86, '#24201b'); gr.addColorStop(1, '#100d0a');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(s, s);
  gr = ctx.createRadialGradient(600, 230, 20, 600, 230, 640); gr.addColorStop(0, 'rgba(255,175,80,.13)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(-ox / s, -oy / s, W / s, H / s);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(600, 470, 560, 10, 0, 0, 6.3); ctx.fill();
  if (dt > 0) { spawnAcc += dt * 140; const k = spawnAcc | 0; spawnAcc -= k; spawn(k); for (const q of parts) q.age += dt; }
  const fill = (collected % 6000) / 6000; // el colector y el frasco se llenan y se vacían en ciclo

  /* --- materias primas --- */
  // vaso de jugo
  ctx.fillStyle = rgba(S.liquid, 1); ctx.beginPath(); ctx.moveTo(38, 270); ctx.lineTo(104, 270); ctx.lineTo(98, 395); ctx.lineTo(44, 395); ctx.closePath(); ctx.fill();
  gr = ctx.createLinearGradient(36, 0, 106, 0); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(0.3, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); ctx.fillStyle = gr; ctx.fill();
  ctx.strokeStyle = 'rgba(235,245,250,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(34, 245); ctx.lineTo(44, 398); ctx.lineTo(98, 398); ctx.lineTo(108, 245); ctx.stroke();
  // mango
  gr = ctx.createRadialGradient(118, 400, 4, 128, 410, 34); gr.addColorStop(0, '#ffd23a'); gr.addColorStop(0.6, '#f59a1b'); gr.addColorStop(1, '#c8401e'); ctx.fillStyle = gr;
  ctx.beginPath(); ctx.ellipse(132, 418, 34, 26, -0.4, 0, 6.3); ctx.fill();
  ctx.fillStyle = '#4f9a3a'; ctx.beginPath(); ctx.ellipse(150, 390, 16, 6, -0.6, 0, 6.3); ctx.fill();
  // tazón de maltodextrina
  ctx.fillStyle = '#f7f6f2'; ctx.beginPath(); ctx.ellipse(200, 92, 34, 16, 0, 3.14, 6.28); ctx.fill();
  ctx.fillStyle = 'rgba(220,235,245,.55)'; ctx.beginPath(); ctx.moveTo(158, 96); ctx.quadraticCurveTo(200, 150, 242, 96); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(240,248,252,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
  // polvo blanco que cae al tanque
  ctx.fillStyle = 'rgba(250,250,245,.85)'; for (let i = 0; i < 16; i++) { const f = ((now * 0.6 + i / 16) % 1), x = 228 + f * 22 + Math.sin(i * 7) * 3, y = 125 + f * 60; ctx.fillRect(x, y, 2, 2); }

  /* --- tanque de mezcla --- */
  const T = { x: 210, y: 205, w: 120, h: 180, cx: 270 };
  ctx.strokeStyle = '#77787c'; ctx.lineWidth = 6; [222, 318].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 390); ctx.lineTo(x, 466); ctx.stroke(); });
  ctx.fillStyle = steelH(ctx, T.x, T.x + T.w); ctx.fillRect(T.x, T.y, T.w, T.h);
  ctx.beginPath(); ctx.ellipse(T.cx, T.y + T.h, T.w / 2, 18, 0, 0, 3.14); ctx.fill();
  ctx.fillStyle = steelH(ctx, T.x, T.x + T.w, true); ctx.beginPath(); ctx.ellipse(T.cx, T.y, T.w / 2, 18, 0, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; [T.y + 30, T.y + T.h - 20].forEach((y) => { ctx.beginPath(); ctx.moveTo(T.x, y); ctx.lineTo(T.x + T.w, y); ctx.stroke(); });
  // ventana con la mezcla girando
  ctx.save(); rrect(ctx, T.x + 16, T.y + 40, T.w - 32, 118, 10); ctx.clip();
  ctx.fillStyle = '#1b1510'; ctx.fillRect(T.x, T.y, T.w, T.h);
  const lv = T.y + 70 + Math.sin(now * 3) * 2;
  gr = ctx.createLinearGradient(0, lv, 0, T.y + 160); gr.addColorStop(0, rgba(mix(S.liquid, [255, 230, 150], 0.35), 1)); gr.addColorStop(1, rgba(mix(S.liquid, JUICE_DEEP, 0.4), 1)); ctx.fillStyle = gr; ctx.fillRect(T.x, lv, T.w, 120);
  ctx.strokeStyle = 'rgba(255,230,170,.5)'; ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(T.cx, lv + 30 + i * 22, 30 + i * 6, 6, 0, now * 4 + i, now * 4 + i + 2.2); ctx.stroke(); }
  ctx.fillStyle = '#9a9b9f'; ctx.fillRect(T.cx - 2, T.y + 20, 4, 115);
  const bl = Math.cos(now * 6) * 26; ctx.fillStyle = '#c4c5c9'; ctx.fillRect(T.cx - Math.abs(bl), T.y + 128, 2 * Math.abs(bl), 6);
  glassBox(ctx, T.x + 16, T.y + 40, T.w - 32, 118); ctx.restore();
  // motor del agitador
  ctx.fillStyle = steelH(ctx, T.cx - 5, T.cx + 5); ctx.fillRect(T.cx - 4, T.y - 40, 8, 40);
  gr = ctx.createLinearGradient(T.cx - 20, 0, T.cx + 20, 0); gr.addColorStop(0, '#173f86'); gr.addColorStop(0.35, '#4f86e0'); gr.addColorStop(1, '#122f66'); ctx.fillStyle = gr; rrect(ctx, T.cx - 20, T.y - 95, 40, 58, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(T.cx - 20, T.y - 88 + i * 8); ctx.lineTo(T.cx + 20, T.y - 88 + i * 8); ctx.stroke(); }

  /* --- tuberías de líquido y bomba --- */
  pipe(ctx, [[104, 330], [T.x - 4, 330]], S.liquid, now);
  pipe(ctx, [[T.x + T.w, 372], [372, 372], [372, 424], [384, 424]], S.liquid, now);
  pipe(ctx, [[432, 424], [452, 424], [452, 92], [596, 92], [596, 118]], S.liquid, now);
  // bomba
  gr = ctx.createLinearGradient(0, 400, 0, 450); gr.addColorStop(0, '#4f86e0'); gr.addColorStop(0.5, '#1d4ea3'); gr.addColorStop(1, '#10285a'); ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(408, 424, 24, 0, 6.3); ctx.fill(); rrect(ctx, 380, 444, 56, 18, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(408, 424, 12, now * 8, now * 8 + 1.6); ctx.stroke(); ctx.beginPath(); ctx.arc(408, 424, 12, now * 8 + 3.14, now * 8 + 4.7); ctx.stroke();

  /* --- secador por atomización --- */
  // plataforma y barandas amarillas
  ctx.strokeStyle = '#e8b81c'; ctx.lineWidth = 3;
  [[470, 512], [688, 745]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(a, 178); ctx.lineTo(b, 178); ctx.moveTo(a, 198); ctx.lineTo(b, 198); for (let x = a; x <= b; x += 14) { ctx.moveTo(x, 178); ctx.lineTo(x, 214); } ctx.stroke(); });
  ctx.fillStyle = '#6b6b6f'; ctx.fillRect(468, 212, 46, 5); ctx.fillRect(686, 212, 62, 5);
  ctx.strokeStyle = '#6b6b6f'; ctx.lineWidth = 5; [478, 742].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 217); ctx.lineTo(x, 468); ctx.stroke(); });
  // patas de la cámara
  ctx.strokeStyle = '#808185'; ctx.lineWidth = 7; [528, 672, 552, 648].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 330); ctx.lineTo(x, 468); ctx.stroke(); });
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(528, 420); ctx.lineTo(672, 420); ctx.stroke();
  // salida de polvo hacia el ciclón (va detrás de las patas en la escena)
  pipe(ctx, [[600, 440], [600, 452], [776, 452], [776, 236], [806, 236]], YEL, now);
  // cuerpo
  const cw = 100;
  ctx.fillStyle = steelH(ctx, g.cx - cw, g.cx + cw); ctx.fillRect(g.cx - cw, g.top, 2 * cw, g.cylB - g.top);
  ctx.beginPath(); ctx.moveTo(g.cx - cw, g.cylB); ctx.lineTo(g.cx - 16, g.coneB + 4); ctx.lineTo(g.cx + 16, g.coneB + 4); ctx.lineTo(g.cx + cw, g.cylB); ctx.closePath(); ctx.fill();
  ctx.fillStyle = steelH(ctx, g.cx - cw, g.cx + cw, true); ctx.beginPath(); ctx.ellipse(g.cx, g.top, cw, 20, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = steelH(ctx, g.cx - 18, g.cx + 18); ctx.fillRect(g.cx - 16, g.coneB, 32, 10);
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 1.2; [g.top + 14, g.cylB - 4].forEach((y) => { ctx.beginPath(); ctx.moveTo(g.cx - cw, y); ctx.lineTo(g.cx + cw, y); ctx.stroke(); });
  // ventana: el interior de la cámara
  ctx.save(); rrect(ctx, WIN.x, WIN.y, WIN.w, WIN.h, 14); ctx.clip();
  gr = ctx.createLinearGradient(0, WIN.y, 0, WIN.y + WIN.h); gr.addColorStop(0, '#2b2117'); gr.addColorStop(1, '#130e09'); ctx.fillStyle = gr; ctx.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
  const hot = clamp((S.p.T_air - K0) / 200, 0, 1);
  for (let i = 0; i < 6; i++) { const x0 = WIN.x + 14 + i * 24; ctx.beginPath(); for (let y = WIN.y; y < WIN.y + WIN.h; y += 6) { const x = x0 + Math.sin(y * 0.06 + now * 2.2 + i) * 4; y === WIN.y ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.strokeStyle = `rgba(255,${150 - 40 * hot},70,${0.07 + 0.06 * hot})`; ctx.lineWidth = 2; ctx.stroke(); }
  gr = ctx.createRadialGradient(g.cx, g.disc + 6, 2, g.cx, g.disc + 6, g.R); gr.addColorStop(0, rgba(S.liquid, 0.45)); gr.addColorStop(0.6, rgba(S.liquid, 0.12)); gr.addColorStop(1, rgba(S.liquid, 0));
  ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(g.cx, g.disc + 10, g.R, g.R * 0.34, 0, 0, 6.3); ctx.fill();
  const lit = [];
  for (let i = parts.length - 1; i >= 0; i--) { const P = partPos(parts[i]); if (!P) { parts.splice(i, 1); collected++; continue; } lit.push(P); }
  lit.sort((a, b) => a.z - b.z);
  const nX = S.res.X.length - 1;
  for (const P of lit) {
    const X = S.res.X[Math.min(nX, Math.round(P.u * nX))], k = Math.max(crust(X), skin(X) * 0.6), col = mix(S.liquid, S.powder, k);
    const a = 0.35 + 0.45 * (P.z + 1) / 2, sz = (1 - 0.3 * k) * (0.9 + 1.1 * (P.z + 1) / 2);
    ctx.fillStyle = rgba(col, a); ctx.beginPath(); ctx.arc(P.x, P.y, sz, 0, 6.3); ctx.fill();
  }
  // atomizador rotatorio
  ctx.fillStyle = '#3a3835'; ctx.fillRect(g.cx - 3, WIN.y - 4, 6, g.disc - WIN.y + 4);
  ctx.fillStyle = steelH(ctx, g.cx - 15, g.cx + 15); ctx.beginPath(); ctx.ellipse(g.cx, g.disc, 15, 4, 0, 0, 6.3); ctx.fill();
  const rot = now * 40; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(g.cx, g.disc, 15, 4, 0, rot % 6.28, rot % 6.28 + 0.8); ctx.stroke();
  // gota seguida
  const u = clamp(cur.t / S.tau, 0, 0.999), TP = partPos({ age: u * 4, life: 4, phi: 5.4, sw: 0.5, rmax: 0.72 }) || { x: g.cx, y: g.cylB };
  ctx.strokeStyle = '#ffa41b'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(TP.x, TP.y, 9, 0, 6.3); ctx.stroke();
  ctx.fillStyle = rgba(stageColor(cur.X), 1); ctx.beginPath(); ctx.arc(TP.x, TP.y, 3.5, 0, 6.3); ctx.fill();
  ctx.restore();
  rrect(ctx, WIN.x, WIN.y, WIN.w, WIN.h, 14); ctx.strokeStyle = '#4c4c50'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(WIN.x + 14, WIN.y + 8, 8, WIN.h - 16);
  // panel de control
  gr = ctx.createLinearGradient(700, 0, 742, 0); gr.addColorStop(0, '#c9cacd'); gr.addColorStop(1, '#8d8e92'); ctx.fillStyle = gr; rrect(ctx, 702, 290, 40, 74, 4); ctx.fill();
  ctx.fillStyle = '#2d6db8'; ctx.fillRect(708, 297, 28, 18); ctx.fillStyle = 'rgba(180,230,255,.8)'; ctx.font = '8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(nf(S.p.T_air - K0, 0) + '°', 722, 309);
  [[712, 326, '#3fbf4f'], [722, 326, '#e3b21c'], [732, 326, '#d8402f'], [712, 340, '#3fbf4f'], [722, 340, '#d8402f'], [732, 340, '#3fbf4f']].forEach(([x, y, c], i) => { ctx.fillStyle = c; ctx.globalAlpha = i === ((now * 2) | 0) % 6 ? 1 : 0.65; ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.3); ctx.fill(); }); ctx.globalAlpha = 1;
  // aire caliente
  pipe(ctx, [[760, 40], [652, 40], [652, 112]], RED, now, 16);
  bigArrow(ctx, 652, 54, 1, RED, now, 26);

  /* --- ciclón y colector --- */
  const C2 = { cx: 846, top: 210, cylB: 268, coneB: 336, r: 38 };
  ctx.strokeStyle = '#7b7c80'; ctx.lineWidth = 5; [814, 878].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 270); ctx.lineTo(x, 468); ctx.stroke(); });
  ctx.fillStyle = steelH(ctx, C2.cx - C2.r, C2.cx + C2.r); ctx.fillRect(C2.cx - C2.r, C2.top, 2 * C2.r, C2.cylB - C2.top);
  ctx.beginPath(); ctx.moveTo(C2.cx - C2.r, C2.cylB); ctx.lineTo(C2.cx - 8, C2.coneB); ctx.lineTo(C2.cx + 8, C2.coneB); ctx.lineTo(C2.cx + C2.r, C2.cylB); ctx.closePath(); ctx.fill();
  ctx.fillStyle = steelH(ctx, C2.cx - C2.r, C2.cx + C2.r, true); ctx.beginPath(); ctx.ellipse(C2.cx, C2.top, C2.r, 8, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = steelH(ctx, C2.cx - 12, C2.cx + 12); ctx.fillRect(C2.cx - 11, 120, 22, C2.top - 120);
  // remolino sugerido en el cuerpo del ciclón
  ctx.strokeStyle = 'rgba(80,80,85,.35)'; ctx.lineWidth = 1.2; for (let i = 0; i < 4; i++) { const y = C2.top + 18 + i * 22, w = i < 2 ? C2.r - 4 : C2.r * (1 - (i - 1) * 0.35); ctx.beginPath(); ctx.ellipse(C2.cx, y, w, 4, 0, (now * 3 + i) % 6.28, (now * 3 + i) % 6.28 + 2.4); ctx.stroke(); }
  // colector de vidrio
  const CB = { x: 818, y: 350, w: 56, h: 74 };
  ctx.fillStyle = steelH(ctx, CB.x - 4, CB.x + CB.w + 4); ctx.fillRect(CB.x - 5, CB.y - 8, CB.w + 10, 8); ctx.fillRect(CB.x - 5, CB.y + CB.h, CB.w + 10, 8);
  const ch = CB.h * (0.15 + 0.6 * fill); powderFill(ctx, CB.x + 2, CB.y + CB.h - ch, CB.w - 4, ch, S.powder);
  ctx.fillStyle = rgba(S.powder, 0.85); for (let i = 0; i < 18; i++) { const f = (now * 1.4 + i / 18) % 1; ctx.fillRect(C2.cx - 2 + Math.sin(i * 5) * 3, CB.y + f * (CB.h - ch), 1.6, 1.6); }
  glassBox(ctx, CB.x, CB.y, CB.w, CB.h);
  // aire húmedo
  bigArrow(ctx, C2.cx, 112, -1, BLUE, now, 26);
  // vapor que se va
  for (let i = 0; i < 5; i++) { const f = (now * 0.5 + i / 5) % 1; ctx.fillStyle = `rgba(200,220,240,${0.25 * (1 - f)})`; ctx.beginPath(); ctx.arc(C2.cx + Math.sin(i * 3 + now) * 10, 60 - f * 40, 6 + f * 10, 0, 6.3); ctx.fill(); }

  /* --- frasco de producto y lupa --- */
  pipe(ctx, [[CB.x + CB.w + 6, 400], [976, 400]], YEL, now);
  const J = { x: 984, y: 326, w: 96, h: 124 };
  const jh = J.h * (0.3 + 0.55 * fill); powderFill(ctx, J.x + 3, J.y + J.h - jh, J.w - 6, jh, S.powder);
  ctx.fillStyle = 'rgba(255,240,200,.25)'; for (let i = 0; i < 40; i++) ctx.fillRect(J.x + 6 + (i * 37 % (J.w - 12)), J.y + J.h - jh + 6 + (i * 53 % Math.max(4, jh - 10)), 1.5, 1.5);
  glassBox(ctx, J.x, J.y, J.w, J.h);
  ctx.fillStyle = steelV(ctx, J.y - 16, J.y); rrect(ctx, J.x - 4, J.y - 16, J.w + 8, 16, 3); ctx.fill();
  // cono de la lupa
  const LX = 1032, LY = 168, LR = 104, sx = J.x + J.w - 14, sy = J.y + J.h - jh + 12;
  ctx.fillStyle = 'rgba(255,170,40,.16)'; ctx.beginPath(); ctx.moveTo(sx - 4, sy); ctx.lineTo(LX - LR * 0.62, LY + LR * 0.78); ctx.lineTo(LX + LR * 0.62, LY + LR * 0.78); ctx.lineTo(sx + 4, sy); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffa41b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, 6.3); ctx.stroke();
  lupa(ctx, LX, LY, LR, now);
  ctx.restore();

  /* --- rótulos (tamaño fijo en pantalla) --- */
  const tight = s < 0.8, small = s < 0.62, Ls = (t, x, y, al, c) => { const [X, Y] = P2(x, y); label(ctx, t, X, Y, al, c); };
  Ls(small ? 'Jugo' : 'Jugo de mango', 71, 230, 'center');
  if (!(Y && isFinite(Y.out))) Ls('Maltodextrina', 200, 58, 'center');
  Ls(tight ? 'Mezcla' : 'Mezcla y homogeneización', 270, 494, 'center');
  Ls(tight ? 'Bomba' : 'Bomba de alimentación', 408, 512, 'center');
  Ls(small ? `Aire ${nf(S.p.T_air - K0, 0)} °C` : `Aire caliente ${nf(S.p.T_air - K0, 0)} °C`, 768, small ? 62 : 40, 'left', '#ff9a8a');
  Ls(small ? '22 000 rpm' : tight ? 'Atomizador · 22 000 rpm' : 'Atomizador rotatorio · 22 000 rpm', 600, 494, 'center');
  Ls(tight ? 'Ciclón' : 'Separador ciclónico', 846, 494, 'center');
  Ls(small ? 'Aire húmedo' : 'Aire húmedo (vapor de agua)', 846, 12, 'center', '#9cc8ff');
  Ls(tight ? 'Polvo' : 'Polvo microencapsulado', 1032, 494, 'center');
  if (Y && isFinite(Y.out)) {
    const Bd = (lines, x, y) => { const [X, Yy] = P2(x, y); badge(ctx, lines, X, Yy, small); };
    Bd(['Jugo', fmtM(Y.jugo)], 71, 335);
    Bd(['Maltodextrina', fmtM(Y.md)], 200, 124);
    Bd(small ? ['Entra', fmtM(Y.in)] : ['Entra · mezcla', fmtM(Y.in), fmtM(Y.sol) + ' sólidos'], 270, 300);
    Bd(small ? ['Sale', fmtM(Y.out), nf(Y.pct, 1) + ' %'] : ['Sale · polvo', fmtM(Y.out), 'Rendimiento ' + nf(Y.pct, 1) + ' %'], 1032, 392);
  }
  if (!small) Ls('Gota seguida', TP.x + 14, TP.y, 'left', '#ffc46b');
  if (!small) Ls('Partícula: matriz de maltodextrina', LX, LY + LR + 14, 'center');
}

/* ===== Vista B: la gota ===== */
let G = null; // geometría aleatoria de la gota
function buildDrop() {
  const r = rng(7);
  G = {
    harm: Array.from({ length: 9 }, (_, i) => ({ k: 4 + i * 1.6 | 0, a: 0.3 + r() * 0.7, ph: r() * 6.28 })),
    dents: Array.from({ length: 6 }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 0.72; return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.12 + r() * 0.15, on: 0.2 + r() * 0.6 }; }),
    creases: Array.from({ length: 30 }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 0.85; return { x: Math.cos(a) * d, y: Math.sin(a) * d, ang: r() * 6.28, len: 0.12 + r() * 0.3, cv: (r() - 0.5) * 0.6, on: r() }; }),
    bits: Array.from({ length: 26 }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 0.82; const v = Array.from({ length: 6 }, () => 0.6 + r() * 0.6); return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.025 + r() * 0.035, v, rot: r() * 6, ph: r() * 6 }; }),
    fib: Array.from({ length: 8 }, () => ({ x: (r() - 0.5) * 1.2, y: (r() - 0.5) * 1.2, a: r() * 6.28, l: 0.15 + r() * 0.2 })),
    vit: Array.from({ length: 40 }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 0.6; return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }),
    streaks: Array.from({ length: 40 }, () => ({ x: r(), y: r(), l: 20 + r() * 50, v: 0.4 + r() })),
    bokeh: Array.from({ length: 7 }, () => ({ x: r(), y: r(), s: 8 + r() * 26, v: 0.02 + r() * 0.05 }))
  };
}
function dropPath(ctx, cx, cy, R, s) {
  ctx.beginPath(); const amp = 0.035 * Math.pow(s, 1.3);
  for (let i = 0; i <= 160; i++) {
    const th = i / 160 * 6.2832; let w = 0;
    for (const h of G.harm) w += h.a * Math.sin(h.k * th + h.ph);
    const rr = R * (1 - amp * (1 + w / 3));
    const x = cx + rr * Math.cos(th), y = cy + rr * Math.sin(th);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
let cutOn = false;
function drawB(now, cur) {
  const ctx = B.ctx, W = B.W, H = B.H, p = S.p;
  const s = crust(cur.X), sk = skin(cur.X), wet = 1 - s;
  // fondo: ocular
  let gr = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.7);
  const hot = clamp((cur.Ta - 60) / 140, 0, 1);
  gr.addColorStop(0, `rgb(${34 + 14 * hot},${26 + 4 * hot},${18})`); gr.addColorStop(1, '#060504'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  // aire que pasa (la gota cae, el aire sube relativo a ella)
  ctx.lineWidth = 1;
  for (const st of G.streaks) {
    const y = ((st.y - now * 0.25 * st.v * clamp(p.v_air, 0.3, 4)) % 1 + 1) % 1 * (H + 80) - 40;
    ctx.strokeStyle = `rgba(255,${190 - 60 * hot},120,${0.04 + 0.06 * hot})`; ctx.beginPath(); ctx.moveTo(st.x * W, y); ctx.lineTo(st.x * W, y + st.l); ctx.stroke();
  }
  // otras gotas desenfocadas
  for (const b of G.bokeh) {
    const x = b.x * W, y = ((b.y - now * b.v) % 1 + 1) % 1 * (H + 60) - 30;
    gr = ctx.createRadialGradient(x, y, 0, x, y, b.s); gr.addColorStop(0, rgba(stageColor(cur.X), 0.18)); gr.addColorStop(1, rgba(stageColor(cur.X), 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, b.s, 0, 6.3); ctx.fill();
  }
  const cx = W * 0.45, cy = H * 0.45, base = Math.min(H * 0.27, W * 0.25) * (p.D0 * 1e6 / 80) ** 0.35;
  const R = base * cur.D / (p.D0 * 1e6), pxum = 2 * base / (p.D0 * 1e6);
  // halo de vapor
  const ev = cur.dm;
  gr = ctx.createRadialGradient(cx, cy, R * 0.95, cx, cy, R * 1.6); gr.addColorStop(0, `rgba(190,215,255,${0.28 * ev})`); gr.addColorStop(1, 'rgba(190,215,255,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R * 1.6, 0, 6.3); ctx.fill();
  // sombra suave
  gr = ctx.createRadialGradient(cx + R * 0.15, cy + R * 0.2, R * 0.8, cx + R * 0.15, cy + R * 0.2, R * 1.25); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx + R * 0.15, cy + R * 0.2, R * 1.25, 0, 6.3); ctx.fill();

  ctx.save(); dropPath(ctx, cx, cy, R, s); ctx.clip();
  // líquido translúcido
  const liq = mix(S.liquid, S.powder, sk * 0.6);
  gr = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.05, cx, cy, R * 1.05);
  gr.addColorStop(0, rgba(mix(liq, [255, 240, 200], 0.55), 1)); gr.addColorStop(0.55, rgba(liq, 1)); gr.addColorStop(1, rgba(mix(liq, JUICE_DEEP, 0.7), 1));
  ctx.fillStyle = gr; ctx.fillRect(cx - R * 1.1, cy - R * 1.1, R * 2.2, R * 2.2);
  // luz que atraviesa la gota (cáustica)
  gr = ctx.createRadialGradient(cx + R * 0.35, cy + R * 0.4, 0, cx + R * 0.35, cy + R * 0.4, R * 0.6); gr.addColorStop(0, `rgba(255,220,140,${0.55 * wet})`); gr.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = gr; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  // partículas vegetales y fibras en suspensión
  const vis = 0.15 + 0.8 * wet;
  for (const f of G.fib) { const x = cx + (f.x + 0.03 * Math.sin(now + f.a)) * R, y = cy + f.y * R; ctx.strokeStyle = rgba(JUICE_DEEP, 0.4 * vis); ctx.lineWidth = Math.max(1, R * 0.012); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(f.a) * R * f.l, y + Math.sin(f.a + 1) * R * f.l * 0.5, x + Math.cos(f.a + 0.4) * R * f.l * 1.6, y + Math.sin(f.a) * R * f.l); ctx.stroke(); }
  for (const b of G.bits) bit(ctx, cx + (b.x + 0.02 * Math.sin(now * 0.8 + b.ph) * wet) * R, cy + (b.y + 0.02 * Math.cos(now * 0.7 + b.ph) * wet) * R, b, R, vis);
  // costra mate de maltodextrina
  if (s > 0.001) {
    gr = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R * 1.02);
    gr.addColorStop(0, rgba(mix(S.powder, [255, 252, 240], 0.5), 1)); gr.addColorStop(0.6, rgba(S.powder, 1)); gr.addColorStop(1, rgba(mix(S.powder, [90, 70, 40], 0.55), 1));
    ctx.globalAlpha = clamp(s * 1.25, 0, 0.97); ctx.fillStyle = gr; ctx.fillRect(cx - R * 1.1, cy - R * 1.1, R * 2.2, R * 2.2); ctx.globalAlpha = 1;
    // hoyuelos
    for (const d of G.dents) {
      const k = smooth((s - d.on) / 0.3); if (k <= 0) continue;
      const x = cx + d.x * R, y = cy + d.y * R, rr = Math.hypot(d.x, d.y), ang = Math.atan2(d.y, d.x), fs = Math.sqrt(Math.max(0.05, 1 - rr * rr));
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(fs, 1);
      const ds = d.s * R * k;
      gr = ctx.createRadialGradient(-ds * 0.35, -ds * 0.35, 0, 0, 0, ds); gr.addColorStop(0, `rgba(70,50,25,${0.45 * k})`); gr.addColorStop(0.7, `rgba(70,50,25,${0.12 * k})`); gr.addColorStop(1, 'rgba(70,50,25,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, ds, 0, 6.3); ctx.fill();
      ctx.strokeStyle = `rgba(255,250,235,${0.45 * k})`; ctx.lineWidth = Math.max(1, ds * 0.08); ctx.beginPath(); ctx.arc(0, 0, ds * 0.85, 0.2, 1.9); ctx.stroke();
      ctx.restore();
    }
    // pliegues
    for (const c of G.creases) {
      const k = smooth((s - 0.15 - c.on * 0.6) / 0.25); if (k <= 0) continue;
      const x = cx + c.x * R, y = cy + c.y * R, L = c.len * R, ex = x + Math.cos(c.ang) * L, ey = y + Math.sin(c.ang) * L, mx = (x + ex) / 2 - Math.sin(c.ang) * L * c.cv, my = (y + ey) / 2 + Math.cos(c.ang) * L * c.cv;
      ctx.lineWidth = Math.max(1, R * 0.012); ctx.strokeStyle = `rgba(80,55,25,${0.4 * k})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.strokeStyle = `rgba(255,248,230,${0.3 * k})`; ctx.beginPath(); ctx.moveTo(x - 1.5, y - 1.5); ctx.quadraticCurveTo(mx - 1.5, my - 1.5, ex - 1.5, ey - 1.5); ctx.stroke();
    }
  }
  // borde
  gr = ctx.createRadialGradient(cx, cy, R * 0.75, cx, cy, R); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(40,20,5,${0.45 - 0.2 * s})`); ctx.fillStyle = gr; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  // corte transversal
  if (cutOn) drawCut(ctx, cx, cy, R, s, wet, now);
  ctx.restore();
  // brillo especular (solo mientras está mojada)
  const sp = 0.1 + 0.85 * wet;
  ctx.save(); ctx.translate(cx - R * 0.4, cy - R * 0.45); ctx.rotate(-0.7);
  gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.2); gr.addColorStop(0, `rgba(255,255,255,${sp})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.scale(1, 0.55); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R * 0.2, 0, 6.3); ctx.fill(); ctx.restore();
  ctx.fillStyle = `rgba(255,255,255,${0.7 * wet})`; ctx.beginPath(); ctx.arc(cx + R * 0.42, cy + R * 0.52, R * 0.035, 0, 6.3); ctx.fill();
  dropPath(ctx, cx, cy, R, s); ctx.strokeStyle = `rgba(255,235,200,${0.35 * wet + 0.08})`; ctx.lineWidth = 1; ctx.stroke();
  // barra de escala y datos
  const sb = 20, sbx = 16, sby = H - 22;
  ctx.fillStyle = '#f6ead8'; ctx.fillRect(sbx, sby, sb * pxum, 3); label(ctx, '20 µm', sbx, sby - 12);
  drawFlux(ctx, W, H, cx, cy, R, cur, now, s);
  if (cutOn) legendCut(ctx, W, s);
}
function arrowHead(ctx, x, y, an, sz) { ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-sz, -sz * 0.6); ctx.lineTo(-sz, sz * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
// Calor que entra, agua que sale, tamaño, contenido de agua y reparto del calor
function drawFlux(ctx, W, H, cx, cy, R, cur, now, s) {
  const p = S.p, qn = clamp(cur.Q / S.Qmax, 0, 1), en = cur.dm, narrow = W < 460;
  // flechas de calor (rojo → hacia dentro), grosor y brillo según Q
  const NA = 10;
  for (let i = 0; i < NA; i++) {
    const an = i / NA * 6.283 + 0.614, r0 = R * 1.62, r1 = R * 1.1, ph = (now * 0.9 + i * 0.13) % 1;
    const x0 = cx + Math.cos(an) * r0, y0 = cy + Math.sin(an) * r0, x1 = cx + Math.cos(an) * r1, y1 = cy + Math.sin(an) * r1;
    const gr = ctx.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(255,70,40,0)'); gr.addColorStop(1, `rgba(255,${120 - 60 * qn | 0},40,${0.35 + 0.6 * qn})`);
    ctx.strokeStyle = gr; ctx.lineWidth = 1.5 + 4 * qn; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.fillStyle = `rgba(255,${120 - 60 * qn | 0},40,${0.45 + 0.5 * qn})`; arrowHead(ctx, x1, y1, an + Math.PI, 5 + 5 * qn);
    // pulso de energía viajando hacia la gota
    const xp = lerp(x0, x1, ph), yp = lerp(y0, y1, ph); ctx.fillStyle = `rgba(255,190,120,${0.7 * qn * (1 - ph * 0.5)})`; ctx.beginPath(); ctx.arc(xp, yp, 1.5 + 2 * qn, 0, 6.3); ctx.fill();
  }
  // vapor de agua (azul → hacia fuera), cantidad y largo según la evaporación
  const NV = 10;
  for (let i = 0; i < NV; i++) {
    const an = (i + 0.5) / NV * 6.283 + 0.3;
    for (let j = 0; j < 3; j++) {
      const ph = (now * (0.6 + en) + i * 0.37 + j / 3) % 1, d = R * (1.02 + ph * (0.25 + 0.5 * en));
      const wob = Math.sin(ph * 9 + i) * R * 0.04, x = cx + Math.cos(an) * d - Math.sin(an) * wob, y = cy + Math.sin(an) * d + Math.cos(an) * wob;
      ctx.fillStyle = `rgba(150,200,255,${(0.15 + 0.75 * en) * (1 - ph)})`; ctx.beginPath(); ctx.arc(x, y, 1.5 + 3 * en * (1 - ph * 0.5), 0, 6.3); ctx.fill();
    }
  }
  // calibre del diámetro
  const yc = cy + R + 14; // justo debajo de la gota, entre dos flechas de calor
  ctx.strokeStyle = '#f6ead8'; ctx.fillStyle = '#f6ead8'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx - R, yc); ctx.lineTo(cx + R, yc); ctx.moveTo(cx - R, yc - 6); ctx.lineTo(cx - R, yc + 6); ctx.moveTo(cx + R, yc - 6); ctx.lineTo(cx + R, yc + 6); ctx.stroke();
  ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(246,234,216,.35)'; ctx.beginPath(); ctx.moveTo(cx - R, yc); ctx.lineTo(cx - R, cy + R * 0.3); ctx.moveTo(cx + R, yc); ctx.lineTo(cx + R, cy + R * 0.3); ctx.stroke(); ctx.setLineDash([]);
  label(ctx, `Ø ${nf(cur.D, 1)} µm${narrow ? '' : ` (inicial ${nf(p.D0 * 1e6, 0)} µm)`}`, cx, yc + 15, 'center');
  // indicador del agua que queda en la gota
  const gx = W - 30, gy0 = H * 0.2, gh = H * 0.52, wf = clamp(cur.water, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,.08)'; rrect(ctx, gx - 9, gy0, 18, gh, 9); ctx.fill();
  ctx.save(); rrect(ctx, gx - 9, gy0, 18, gh, 9); ctx.clip();
  const gr = ctx.createLinearGradient(0, gy0 + gh * (1 - wf), 0, gy0 + gh); gr.addColorStop(0, '#8fd0ff'); gr.addColorStop(1, '#2878dc'); ctx.fillStyle = gr; ctx.fillRect(gx - 9, gy0 + gh * (1 - wf), 18, gh * wf);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(gx - 9, gy0 + gh * (1 - wf), 18, 1.5); ctx.restore();
  ctx.strokeStyle = 'rgba(246,234,216,.5)'; ctx.lineWidth = 1; rrect(ctx, gx - 9, gy0, 18, gh, 9); ctx.stroke();
  label(ctx, 'Agua', gx, gy0 - 26, 'center', '#9cc8ff');
  label(ctx, `${nf(100 * wf, 0)} %`, gx, gy0 - 10, 'center');
  label(ctx, narrow ? `−${nf(100 * (1 - wf), 0)} %` : `evaporada ${nf(100 * (1 - wf), 0)} %`, gx + 8, gy0 + gh + 14, 'right', '#9cc8ff');
  // datos de velocidad, calor y evaporación (arriba a la derecha)
  const lines = [
    [`Aire ${nf(cur.Ta, 0)} °C · v ${nf(p.v_air, 1)} m/s · Re ${nf(cur.Re, 1)}`, '#f6ead8'],
    [`Calor que entra ${nf(cur.Q * 1e3, 2)} mW`, '#ff9a6a'],
    [`Agua que sale ${nf(cur.ev * 1e9, 2)} µg/s`, '#9cc8ff']
  ];
  lines.forEach(([t, c], i) => label(ctx, narrow ? t.replace('Calor que entra', 'Calor').replace('Agua que sale', 'Vapor') : t, W - 52, 18 + i * 19, 'right', c));
  // reparto del calor en este instante: evaporar agua frente a calentar la gota
  const fe = clamp(cur.Qev / Math.max(cur.Q, 1e-12), 0, 1), bx = W * (narrow ? 0.38 : 0.42), bw = W - 16 - bx, by = H - 24;
  ctx.fillStyle = '#2878dc'; ctx.fillRect(bx, by, bw * fe, 8); ctx.fillStyle = '#e8572c'; ctx.fillRect(bx + bw * fe, by, bw * (1 - fe), 8);
  label(ctx, narrow ? `Evapora ${nf(100 * fe, 0)} % · calienta ${nf(100 * (1 - fe), 0)} %` : `El calor se usa en: evaporar ${nf(100 * fe, 0)} % · calentar la gota ${nf(100 * (1 - fe), 0)} %`, W - 16, by - 11, 'right');
}
function bit(ctx, x, y, b, R, a) {
  const pl = S.plantC; ctx.fillStyle = rgba(mix(pl, [30, 40, 10], 0.25), 0.85 * a); ctx.beginPath();
  for (let i = 0; i < 6; i++) { const th = b.rot + i / 6 * 6.283, rr = b.s * R * b.v[i]; i ? ctx.lineTo(x + rr * Math.cos(th), y + rr * Math.sin(th)) : ctx.moveTo(x + rr * Math.cos(th), y + rr * Math.sin(th)); }
  ctx.closePath(); ctx.fill();
}
function drawCut(ctx, cx, cy, R, s, wet, now) {
  ctx.save(); ctx.beginPath(); ctx.rect(cx, cy - R * 1.2, R * 1.2, R * 2.4); ctx.clip();
  // cara cortada: núcleo
  const core = mix(mix(S.liquid, JUICE_DEEP, 0.15), mix(S.powder, MANGO, 0.25), s);
  ctx.fillStyle = rgba(core, 1); ctx.fillRect(cx, cy - R * 1.1, R * 1.2, R * 2.2);
  gr2(ctx, cx, cy, R);
  for (const b of G.bits) if (b.x > 0) bit(ctx, cx + b.x * R * 0.9, cy + b.y * R * 0.9, b, R, 1);
  // vitamina C y compuestos activos
  const nV = Math.round(G.vit.length * S.pw.ret_AA * (0.4 + 0.6 * s));
  ctx.fillStyle = 'rgba(255,248,200,.85)';
  for (let i = 0; i < nV; i++) { const v = G.vit[i]; if (v.x > 0.02) { ctx.beginPath(); ctx.arc(cx + v.x * R, cy + v.y * R, Math.max(1.2, R * 0.012), 0, 6.3); ctx.fill(); } }
  // pared de maltodextrina
  const th = R * (0.025 + 0.13 * s + 0.03 * skin(S.res.X[0]));
  ctx.strokeStyle = rgba(mix(S.powder, [255, 255, 245], 0.35), 0.95); ctx.lineWidth = th; ctx.beginPath(); ctx.arc(cx, cy, R - th / 2, -1.6, 1.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,90,40,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R - th, -1.6, 1.6); ctx.stroke();
  // vacuola
  const vk = smooth((s - 0.55) / 0.45);
  if (vk > 0) {
    const vr = R * 0.32 * vk, vx = cx + R * 0.05;
    const g = ctx.createRadialGradient(vx - vr * 0.3, cy - vr * 0.3, 0, vx, cy, vr); g.addColorStop(0, '#120c06'); g.addColorStop(0.8, '#2a1d10'); g.addColorStop(1, rgba(mix(core, [255, 255, 255], 0.3), 1));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(vx, cy, vr * 0.8, vr, 0, 0, 6.3); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cx - 0.5, cy - R, 1.2, 2 * R);
  ctx.restore();
}
function gr2(ctx, cx, cy, R) { const g = ctx.createLinearGradient(cx, 0, cx + R, 0); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); ctx.fillStyle = g; ctx.fillRect(cx, cy - R, R, 2 * R); }
function legendCut(ctx, W, s) {
  const items = [[mix(S.powder, [255, 255, 245], 0.35), 'Pared de maltodextrina'], [mix(S.liquid, S.powder, s), s > 0.3 ? 'Núcleo: sólidos de mango' : 'Núcleo: jugo de mango'], [S.plantC, 'Material vegetal'], [[255, 248, 200], 'Vitamina C retenida']];
  if (s > 0.6) items.push([[30, 20, 10], 'Vacuola (hueco)']);
  items.forEach(([c, t], i) => { const y = 18 + i * 22; ctx.fillStyle = rgba(c, 1); ctx.beginPath(); ctx.arc(20, y, 6, 0, 6.3); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.stroke(); label(ctx, t, 32, y); });
}

/* ===== Vista C: SEM ===== */
let semCanvas = null;
function buildSEM() { C.dirty = true; }
function renderSEM() {
  const W = C.W, H = C.H; if (!W || !S) return;
  const d = Math.min(2, window.devicePixelRatio || 1), off = document.createElement('canvas'); off.width = W * d; off.height = H * d;
  const ctx = off.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
  const r = rng(11 + Math.round(S.p.w_md * 1000) + Math.round(S.p.T_air)), Dm = S.res.D[S.res.D.length - 1] * 1e6;
  const barH = 30, fieldUm = Dm * (W < 600 ? 6 : 11), px = W / fieldUm, h = H - barH;
  let g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2c2c2c'); g.addColorStop(1, '#1b1b1b'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
  // partículas: lognormal, sin solapes fuertes; arrugas según margen y maltodextrina
  const wr = clamp(0.5 + (S.p.T_air - K0 - 150) / 80 + (S.p.w_md - 0.15) * 1.5, 0.25, 1);
  const P = [];
  for (let k = 0; k < 900 && P.length < 120; k++) {
    const u1 = r(), u2 = r(), z = Math.sqrt(-2 * Math.log(u1 + 1e-9)) * Math.cos(6.283 * u2);
    const rad = Dm * Math.exp(0.42 * z) * px / 2; if (rad < 2.5) continue;
    const x = r() * W, y = r() * h;
    if (P.some((q) => Math.hypot(q.x - x, q.y - y) < (q.r + rad) * 0.92)) continue;
    P.push({ x, y, r: rad });
  }
  P.sort((a, b) => b.r - a.r);
  for (const q of P) semParticle(ctx, q, r, wr);
  // grano y líneas de barrido
  const img = ctx.getImageData(0, 0, off.width, off.height * h / H), dd = img.data;
  for (let i = 0; i < dd.length; i += 4) { const n = (r() - 0.5) * 34 + ((i / 4 / off.width | 0) % 3 === 0 ? -4 : 0); dd[i] = clamp(dd[i] + n, 0, 255); dd[i + 1] = clamp(dd[i + 1] + n, 0, 255); dd[i + 2] = clamp(dd[i + 2] + n, 0, 255); }
  ctx.putImageData(img, 0, 0);
  // barra de datos
  ctx.fillStyle = '#000'; ctx.fillRect(0, h, W, barH);
  const sbUm = Dm > 60 ? 100 : 50; ctx.fillStyle = '#fff'; ctx.fillRect(W - 16 - sbUm * px, h + 12, sbUm * px, 4);
  ctx.font = FONT(13); ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillText(`${sbUm} µm`, W - 24 - sbUm * px, h + 15);
  ctx.textAlign = 'left';
  // el texto se acorta hasta que no tropieza con la barra de escala
  const room = W - 40 - sbUm * px - ctx.measureText(`${sbUm} µm`).width - 12;
  const info = [`SEM simulado · 10 kV · campo ≈ ${nf(fieldUm, 0)} µm · mediana ${nf(Dm, 0)} µm`, `SEM simulado · mediana ${nf(Dm, 0)} µm`, 'SEM simulado'].find((t) => ctx.measureText(t).width <= room) || '';
  ctx.fillText(info, 12, h + 15);
  semCanvas = off;
  $('semTag').textContent = `Maltodextrina ${nf(S.p.w_md * 100, 1)} % · aire ${nf(S.p.T_air - K0, 0)} °C`;
}
function semParticle(ctx, q, r, wr) {
  const { x, y } = q, R = q.r;
  let g = ctx.createRadialGradient(x + R * 0.25, y + R * 0.3, R * 0.6, x + R * 0.25, y + R * 0.3, R * 1.35); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + R * 0.25, y + R * 0.3, R * 1.35, 0, 6.3); ctx.fill();
  const harm = Array.from({ length: 6 }, () => ({ k: 3 + (r() * 9 | 0), a: r(), ph: r() * 6.3 })), amp = 0.05 * wr * r();
  ctx.save(); ctx.beginPath();
  for (let i = 0; i <= 90; i++) { const th = i / 90 * 6.283; let w = 0; for (const h of harm) w += h.a * Math.sin(h.k * th + h.ph); const rr = R * (1 - amp * (1 + w / 2)); i ? ctx.lineTo(x + rr * Math.cos(th), y + rr * Math.sin(th)) : ctx.moveTo(x + rr * Math.cos(th), y + rr * Math.sin(th)); }
  ctx.closePath(); ctx.clip();
  g = ctx.createRadialGradient(x - R * 0.3, y - R * 0.35, R * 0.05, x, y, R); g.addColorStop(0, '#a9a9a9'); g.addColorStop(0.7, '#6d6d6d'); g.addColorStop(0.9, '#8e8e8e'); g.addColorStop(1, '#e2e2e2');
  ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
  const broken = r() < 0.05 && R > 10;
  const nd = r() < 0.15 ? 0 : 1 + (r() * 4 * wr | 0);
  for (let i = 0; i < nd; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.7, dx = x + Math.cos(a) * d * R, dy = y + Math.sin(a) * d * R, ds = R * (0.15 + r() * 0.3), fs = Math.sqrt(Math.max(0.1, 1 - d * d));
    ctx.save(); ctx.translate(dx, dy); ctx.rotate(a); ctx.scale(fs, 1);
    g = ctx.createRadialGradient(-ds * 0.3, -ds * 0.3, 0, 0, 0, ds); g.addColorStop(0, 'rgba(25,25,25,.7)'); g.addColorStop(0.75, 'rgba(40,40,40,.2)'); g.addColorStop(1, 'rgba(40,40,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, ds, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(235,235,235,.6)'; ctx.lineWidth = Math.max(0.8, ds * 0.07); ctx.beginPath(); ctx.arc(0, 0, ds * 0.9, 0.1, 2.0); ctx.stroke(); ctx.restore();
  }
  const nc = (wr * 8 * r()) | 0;
  for (let i = 0; i < nc; i++) { const a = r() * 6.28, d = r() * 0.8, sx = x + Math.cos(a) * d * R, sy = y + Math.sin(a) * d * R, an = r() * 6.28, L = R * (0.2 + r() * 0.4); ctx.strokeStyle = 'rgba(30,30,30,.55)'; ctx.lineWidth = Math.max(0.7, R * 0.025); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + Math.cos(an + 0.6) * L * 0.6, sy + Math.sin(an + 0.6) * L * 0.6, sx + Math.cos(an) * L, sy + Math.sin(an) * L); ctx.stroke(); ctx.strokeStyle = 'rgba(230,230,230,.4)'; ctx.translate(-1, -1); ctx.stroke(); ctx.translate(1, 1); }
  if (broken) { g = ctx.createRadialGradient(x + R * 0.2, y - R * 0.1, 0, x + R * 0.2, y - R * 0.1, R * 0.55); g.addColorStop(0, '#0d0d0d'); g.addColorStop(0.85, '#262626'); g.addColorStop(1, '#f0f0f0'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + R * 0.2, y - R * 0.1, R * 0.5, R * 0.4, 0.5, 0, 6.3); ctx.fill(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(245,245,245,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R * 0.98, 3.3, 5.2); ctx.stroke();
}

/* ---------------- la línea de proceso cabe en la ventana ----------------
 * La escena es 1200 × 520: su ancho se limita para que los indicadores,
 * el encabezado, la escena completa y la leyenda quepan en el alto visible
 * bajo la barra superior y las pestañas (que son fijas al desplazarse). */
let sceneH = -1, viewH = -1;
function fitScene() {
  const fig = A.cv.parentElement, win = fig.closest('.rd-win');
  const kp = document.querySelector('.rd-kpis'), tb = document.querySelector('.topbar'), tabs = document.getElementById('tabs');
  const W = fig.clientWidth; if (!W) return;
  const stick = (el) => (el && getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0);
  // la mayor de: lo que ocupa lo fijo al desplazarse, o dónde quedan los indicadores al abrir la pestaña
  const kpTop = kp ? kp.getBoundingClientRect().top + scrollY : 0;
  const top = Math.min(Math.max(stick(tb) + stick(tabs), kpTop), innerHeight * 0.45);
  const chrome = win.offsetHeight - fig.offsetHeight;
  const avail = innerHeight - top - (kp ? kp.offsetHeight + 10 : 0) - chrome - 10;
  // el lienzo ocupa todo el ancho; su alto es el disponible, sin pasar de la proporción de la escena
  const h = Math.round(Math.min(W * VH / VW, Math.max(avail, Math.min(260, W * VH / VW))));
  if (Math.abs(h - sceneH) > 1) { sceneH = h; fig.classList.add('rd-fitted'); fig.style.height = h + 'px'; }
  // la gota y el SEM: cada ventana completa (encabezado + lienzo) cabe bajo la barra y las pestañas
  if (innerWidth > 760) {
    const fb = B.cv.parentElement, fc = C.cv.parentElement;
    const hdr = Math.max(fb.closest('.rd-win').offsetHeight - fb.offsetHeight, fc.closest('.rd-win').offsetHeight - fc.offsetHeight);
    const hv = Math.round(Math.max(280, Math.min(480, innerHeight - (stick(tb) + stick(tabs)) - hdr - 24)));
    if (Math.abs(hv - viewH) > 1) { viewH = hv; fb.style.height = fc.style.height = hv + 'px'; }
  } else if (viewH !== -1) { viewH = -1; B.cv.parentElement.style.height = C.cv.parentElement.style.height = ''; }
}

/* ---------------- bucle ---------------- */
let prog = 0, hold = 0, playing = true, last = performance.now(), simT = 0;
const DUR = 14, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduce) { playing = false; prog = 1; }
function hud(cur) {
  $('kT').textContent = nf(Math.max(0, cur.t), 3) + ' s'; $('kTp').textContent = nf(cur.Tp, 0) + ' °C'; $('kX').textContent = nf(cur.X, 2);
  $('kD').textContent = nf(cur.D, 1) + ' µm'; $('kAw').textContent = nf(cur.aw, 2); $('kTa').textContent = nf(cur.Ta, 0) + ' °C';
  $('kQ').textContent = nf(cur.Q * 1e3, 2) + ' mW'; $('kW').textContent = nf(100 * (1 - clamp(cur.water, 0, 1)), 0) + ' %';
  let ph = S.phases.find((q) => cur.t <= q.b) || S.phases[S.phases.length - 1];
  const done = prog >= 1;
  $('phaseTag').textContent = done ? 'Partícula seca' : ph.name;
  const txt = done ? `La partícula alcanzó X = ${nf(S.p.X_target, 2)} y sale de la cámara a los ${nf(S.tau, 3)} s: ya es polvo, con la pared de maltodextrina arrugada.` : ph.txt;
  if ($('now').textContent !== txt) $('now').textContent = txt;
}
function frame(t) {
  // se agenda primero: un error en un cuadro no detiene la animación
  raf = active ? requestAnimationFrame(frame) : 0;
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  const sp = +$('speed').value;
  if (playing && S) {
    if (prog < 1) prog = Math.min(1, prog + dt * sp / DUR); else { hold += dt; if (hold > 3) { hold = 0; prog = 0; } }
    $('scrub').value = Math.round(prog * 1000);
  }
  fitScene(); fit(A); fit(B); fit(C);
  if (S) {
    simT += playing || !reduce ? dt : 0;
    const cur = at(prog * S.tau);
    if (A.W && A.H) drawA(reduce && !playing ? 0 : dt, simT, cur);
    if (B.W && B.H) drawB(simT, cur);
    if (C.dirty && C.W) { C.dirty = false; renderSEM(); }
    if (semCanvas) { C.ctx.clearRect(0, 0, C.W, C.H); C.ctx.drawImage(semCanvas, 0, 0, C.W, C.H); }
    hud(cur);
  }
}

/* ---------------- controles ---------------- */
const setPlay = (v) => { playing = v; $('play').textContent = v ? 'Pausar' : 'Reproducir'; };
$('play').addEventListener('click', () => { if (!playing && prog >= 1) prog = 0; setPlay(!playing); });
$('scrub').addEventListener('input', (e) => { prog = e.target.value / 1000; hold = 0; });
$('cut').addEventListener('click', (e) => { cutOn = !cutOn; e.target.setAttribute('aria-pressed', cutOn); e.target.textContent = cutOn ? 'Ver la superficie' : 'Ver corte de la partícula'; });
document.addEventListener('keydown', (e) => { if (active && e.key === ' ' && e.target === document.body) { e.preventDefault(); $('play').click(); } });

let active = false, raf = 0;
function setActive(v) {
  active = v;
  if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}
function setPlant(name) { plant = name; setColors(); if (S) { writeResults(); writeYield(); C.dirty = true; } }
$('qty').addEventListener('input', writeYield);
$('unit').addEventListener('change', writeYield);
buildDrop(); setPlay(playing);
return { update, setActive, setPlant };
})();
