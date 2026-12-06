/* ============================================================
 * evaluacion.js — MicroEncap Mango v1.1
 * Evaluación de usabilidad del software · ISO/IEC 25010:2011
 * 24 ítems · Escala Likert de 5 puntos
 *
 * Para modificar el cuestionario edite solo el arreglo SECCIONES:
 *   - inv: true  -> ítem de puntuación invertida (se califica 6 − respuesta)
 * ============================================================ */
'use strict';

const Evaluacion = (() => {
  const VERSION_SW = '1.1';
  const STORAGE_KEY = 'microencap_evaluacion_v1';

  const ESCALA = [
    [1, 'Estoy totalmente en desacuerdo'],
    [2, 'No estoy de acuerdo'],
    [3, 'Neutral'],
    [4, 'De acuerdo'],
    [5, 'Estoy totalmente de acuerdo']
  ];

  const SECCIONES = [
    {
      id: 'reconocibilidad', titulo: 'Adecuación reconocibilidad', items: [
        { q: 'Q1', t: 'Comprensión del propósito del simulador' },
        { q: 'Q2', t: 'Identificación de las funciones principales (simular, ajustar parámetros, exportar el informe)' }
      ]
    },
    {
      id: 'aprendizaje', titulo: 'Aprendizaje', items: [
        { q: 'Q3', t: 'Claridad del flujo de trabajo inicial', inv: true },
        { q: 'Q4', t: 'Facilidad para configurar los parámetros de operación, las condiciones iniciales y las opciones del modelo' },
        { q: 'Q5', t: 'Aprender sin ayuda externa' },
        { q: 'Q6', t: 'Comprensión de los resultados y gráficas con la información de la pestaña «Acerca del modelo»' }
      ]
    },
    {
      id: 'operabilidad', titulo: 'Operabilidad', items: [
        { q: 'Q7', t: 'Facilidad para ejecutar una simulación y obtener resultados' },
        { q: 'Q8', t: 'Navegación entre las pestañas de resultados' },
        { q: 'Q9', t: 'Lectura de valores en las gráficas al pasar el cursor' },
        { q: 'Q10', t: 'Configuración y ejecución del barrido de condiciones (mapas de operación)' },
        { q: 'Q11', t: 'Exportación de resultados (reporte .txt, datos .csv, impresión)' },
        { q: 'Q12', t: 'Tiempo de respuesta del simulador' }
      ]
    },
    {
      id: 'errores', titulo: 'Protección frente a errores de usuario', items: [
        { q: 'Q13', t: 'Los mensajes ayudan a detectar valores de entrada inválidos' },
        { q: 'Q14', t: 'El aviso de la suma de la formulación evita errores en la receta' },
        { q: 'Q15', t: 'Las advertencias del modelo (p. ej., humedad objetivo no alcanzada) son claras' },
        { q: 'Q16', t: 'Es fácil recuperar la configuración inicial (botón Restablecer)' }
      ]
    },
    {
      id: 'estetica', titulo: 'Estética de la interfaz de usuario', items: [
        { q: 'Q17', t: 'La interfaz es visualmente agradable' },
        { q: 'Q18', t: 'Los colores y la tipografía facilitan la lectura' },
        { q: 'Q19', t: 'Las gráficas son claras y están bien rotuladas' },
        { q: 'Q20', t: 'La distribución de la pantalla es ordenada y coherente' }
      ]
    },
    {
      id: 'accesibilidad', titulo: 'Accesibilidad', items: [
        { q: 'Q21', t: 'El texto y los controles tienen un tamaño adecuado' },
        { q: 'Q22', t: 'El contraste entre el texto y el fondo es suficiente' },
        { q: 'Q23', t: 'Se puede usar en diferentes tamaños de pantalla' },
        { q: 'Q24', t: 'Las unidades y la terminología técnica son comprensibles' }
      ]
    }
  ];

  const ITEMS = SECCIONES.flatMap((s) => s.items.map((it) => ({ ...it, sec: s.id })));
  const N = ITEMS.length;

  const NIVELES = [
    [1.80, 'Muy baja', '#b23a48'],
    [2.60, 'Baja', '#d0682a'],
    [3.40, 'Aceptable', '#b7891f'],
    [4.20, 'Alta', '#3a9a6a'],
    [5.01, 'Muy alta', '#2a7f62']
  ];
  const nivel = (m) => NIVELES.find(([lim]) => m <= lim);

  let state = { resp: {}, comentarios: '' };
  let root = null;

  /* ---------- almacenamiento del borrador ---------- */
  function guardar() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ }
  }
  function cargar() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (s && s.resp) state = { resp: s.resp, comentarios: s.comentarios || '' };
    } catch (e) { /* ignorar */ }
  }
  function borrar() { try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignorar */ } }

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- construcción del modal ---------- */
  function build() {
    root = document.createElement('div');
    root.id = 'evalModal';
    root.className = 'ev-overlay';
    root.hidden = true;
    root.innerHTML = `
      <div class="ev-panel" role="dialog" aria-modal="true" aria-labelledby="evTitle">
        <button class="ev-close" type="button" aria-label="Cerrar">✕</button>
        <div id="evForm"></div>
        <div id="evResult" hidden></div>
      </div>`;
    document.body.appendChild(root);
    root.querySelector('.ev-close').addEventListener('click', close);
    root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !root.hidden && !document.body.classList.contains('id-open')) close();
    });
  }

  function renderForm() {
    const f = root.querySelector('#evForm');
    f.innerHTML = `
      <header class="ev-head modal-head">
        <h2 id="evTitle">Informe de simulación · Evaluación de usabilidad</h2>
        <p class="ev-sub">ISO/IEC 25010:2011 · ${N} ítems · Escala Likert de 5 puntos</p>
      </header>

      <div class="ev-id" id="evId"></div>

      <div class="ev-escala">${ESCALA.map(([n, t]) => `<span><b>${n}</b> ${t}</span>`).join('')}</div>

      ${SECCIONES.map((s) => `
        <section class="ev-sec">
          <h3>${s.titulo}</h3>
          ${s.items.map((it) => `
            <div class="ev-item" data-q="${it.q}">
              <span class="ev-q">${it.q}</span>
              <span class="ev-t">${it.t}${it.inv ? ' <em class="ev-inv">(invertido)</em>' : ''}</span>
              <span class="ev-likert" role="radiogroup" aria-label="${it.q}">
                ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="ev-opt${state.resp[it.q] === n ? ' sel' : ''}" data-v="${n}" role="radio" aria-checked="${state.resp[it.q] === n}" title="${ESCALA[n - 1][1]}">${n}</button>`).join('')}
              </span>
            </div>`).join('')}
        </section>`).join('')}

      <section class="ev-sec">
        <h3>Comentarios y sugerencias (opcional)</h3>
        <textarea id="evComent" rows="3" maxlength="1500" placeholder="¿Qué mejoraría del simulador?">${esc(state.comentarios)}</textarea>
      </section>

      <footer class="ev-foot">
        <div class="ev-prog"><div class="ev-prog-bar" id="evBar"></div></div>
        <span class="ev-count" id="evCount"></span>
        <span class="ev-msg" id="evMsg"></span>
        <button type="button" class="ev-btn ghost" id="evLimpiar">Limpiar</button>
        <button type="button" class="ev-btn primary" id="evEnviar">Enviar evaluación</button>
      </footer>`;

    f.querySelectorAll('.ev-item').forEach((row) => {
      row.addEventListener('click', (e) => {
        const b = e.target.closest('.ev-opt'); if (!b) return;
        const q = row.dataset.q, v = +b.dataset.v;
        state.resp[q] = v;
        row.classList.remove('missing');
        row.querySelectorAll('.ev-opt').forEach((o) => {
          const on = +o.dataset.v === v;
          o.classList.toggle('sel', on); o.setAttribute('aria-checked', on);
        });
        guardar(); progreso();
      });
    });
    const bindTxt = (id, fn) => f.querySelector(id).addEventListener('input', (e) => { fn(e.target.value); e.target.classList.remove('missing'); guardar(); });
    pintarId();
    bindTxt('#evComent', (v) => { state.comentarios = v; });
    f.querySelector('#evEnviar').addEventListener('click', enviar);
    f.querySelector('#evLimpiar').addEventListener('click', () => {
      if (!confirm('¿Borrar todas las respuestas de esta evaluación?')) return;
      state = { resp: {}, comentarios: '' };
      borrar(); renderForm();
    });
    progreso();
  }

  function pintarId() {
    const box = root && root.querySelector('#evId'); if (!box) return;
    const d = Identificacion.get();
    if (d) {
      box.className = 'ev-id';
      box.innerHTML = `<div class="ev-id-info"><b>${esc(d.nombre)}</b>
        <span>${esc(d.curso)} · ${esc(d.programa)} · Grupo ${esc(d.grupo)} · ${esc(d.termino)}</span></div>
        <button type="button" class="ev-btn ghost small" id="evCambiar">Cambiar datos</button>`;
    } else {
      box.className = 'ev-id missing';
      box.innerHTML = `<div class="ev-id-info"><b>Estudiante sin identificar</b>
        <span>Debe identificarse antes de enviar la evaluación.</span></div>
        <button type="button" class="ev-btn primary small" id="evCambiar">Identificarse</button>`;
    }
    box.querySelector('#evCambiar').addEventListener('click', () => Identificacion.open());
  }

  function progreso() {
    const n = ITEMS.filter((it) => state.resp[it.q]).length;
    root.querySelector('#evBar').style.width = `${100 * n / N}%`;
    root.querySelector('#evCount').textContent = `${n} / ${N} respondidas`;
    root.querySelector('#evMsg').textContent = '';
  }

  /* ---------- cálculo ---------- */
  // Cálculo puro (sin interfaz): recibe { Q1: 1..5, ..., Q24: 1..5 }
  function puntuar(resp) {
    const aj = {};
    ITEMS.forEach((it) => { const r = resp[it.q]; aj[it.q] = it.inv ? 6 - r : r; });
    const secs = SECCIONES.map((s) => {
      const vals = s.items.map((it) => aj[it.q]);
      const m = vals.reduce((a, b) => a + b, 0) / vals.length;
      return { id: s.id, titulo: s.titulo, n: vals.length, media: m, pct: (m - 1) / 4 * 100 };
    });
    const all = ITEMS.map((it) => aj[it.q]);
    const media = all.reduce((a, b) => a + b, 0) / all.length;
    const sd = Math.sqrt(all.reduce((a, b) => a + (b - media) ** 2, 0) / Math.max(all.length - 1, 1));
    return { aj, secs, media, sd, pct: (media - 1) / 4 * 100, nivel: nivel(media)[1], fecha: new Date() };
  }
  const calcular = () => puntuar(state.resp);

  function enviar() {
    const f = root.querySelector('#evForm');
    const faltan = ITEMS.filter((it) => !state.resp[it.q]);
    const ok = !!Identificacion.get();
    if (!ok) f.querySelector('#evId').classList.add('missing');
    faltan.forEach((it) => f.querySelector(`.ev-item[data-q="${it.q}"]`).classList.add('missing'));
    if (!ok || faltan.length) {
      const partes = [];
      if (!ok) partes.push('la identificación del estudiante');
      if (faltan.length) partes.push(`${faltan.length} ítem(s): ${faltan.map((i) => i.q).join(', ')}`);
      root.querySelector('#evMsg').textContent = `Falta completar ${partes.join(' y ')}.`;
      const first = !ok ? f.querySelector('#evId') : f.querySelector('.ev-item.missing');
      first && first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (!ok) Identificacion.open(() => { if (!faltan.length) enviar(); });
      return;
    }
    renderResult(calcular());
  }

  /* ---------- resultados ---------- */
  function renderResult(r) {
    const box = root.querySelector('#evResult');
    const d = Identificacion.get();
    const [, nom, col] = nivel(r.media);
    const fechaTxt = r.fecha.toLocaleString('es-CO');
    box.innerHTML = `
      <header class="ev-head modal-head">
        <h2>Informe de simulación · Evaluación de usabilidad</h2>
        <p class="ev-sub">ISO/IEC 25010:2011 · MicroEncap Mango v${VERSION_SW} · ${esc(fechaTxt)}</p>
      </header>
      <div class="ev-who">
        <div class="wide"><span>Estudiante</span><b>${esc(d.nombre)}</b></div>
        <div><span>Programa</span><b>${esc(d.programa)}</b></div>
        <div><span>Curso</span><b>${esc(d.curso)}</b></div>
        <div><span>Grupo</span><b>${esc(d.grupo)}</b></div>
        <div><span>Término</span><b>${esc(d.termino)}</b></div>
      </div>

      <div class="ev-score">
        <div class="ev-gauge" style="--p:${r.pct.toFixed(1)};--c:${col}">
          <div><b>${r.media.toFixed(2)}</b><span>de 5</span></div>
        </div>
        <div class="ev-score-txt">
          <p class="ev-level" style="color:${col}">Usabilidad ${nom.toLowerCase()}</p>
          <p>Índice de usabilidad: <b>${r.pct.toFixed(1)} %</b> · desviación estándar ${r.sd.toFixed(2)}</p>
          <p class="ev-note">Índice = (media − 1) / 4 × 100. Los ítems invertidos se califican como 6 − respuesta.</p>
        </div>
      </div>

      <section class="ev-sec">
        <h3>Resultado por subcaracterística</h3>
        ${r.secs.map((s) => {
          const [, n2, c2] = nivel(s.media);
          return `<div class="ev-bar-row">
            <span class="ev-bar-lbl">${s.titulo} <small>(${s.n} ítems)</small></span>
            <span class="ev-bar"><i style="width:${s.pct.toFixed(1)}%;background:${c2}"></i></span>
            <span class="ev-bar-val">${s.media.toFixed(2)} <small style="color:${c2}">${n2}</small></span>
          </div>`;
        }).join('')}
      </section>

      <section class="ev-sec">
        <h3>Respuestas</h3>
        <div class="ev-grid">
          ${ITEMS.map((it) => `<div class="ev-cell${it.inv ? ' inv' : ''}" title="${esc(it.t)}"><span>${it.q}</span><b>${state.resp[it.q]}</b>${it.inv ? `<small>aj. ${r.aj[it.q]}</small>` : ''}</div>`).join('')}
        </div>
      </section>

      ${state.comentarios.trim() ? `<section class="ev-sec"><h3>Comentarios</h3><p class="ev-coment">${esc(state.comentarios)}</p></section>` : ''}

      <footer class="ev-foot">
        <span class="ev-msg ok">La evaluación no se envía por internet: descargue el archivo y entréguelo a su docente.</span>
        <button type="button" class="ev-btn ghost" id="evEditar">Editar respuestas</button>
        <button type="button" class="ev-btn ghost" id="evPrint">Imprimir / PDF</button>
        <button type="button" class="ev-btn primary" id="evCsv">Descargar .csv</button>
      </footer>`;
    root.querySelector('#evForm').hidden = true;
    box.hidden = false;
    root.querySelector('.ev-panel').scrollTop = 0;
    box.querySelector('#evEditar').addEventListener('click', () => { box.hidden = true; root.querySelector('#evForm').hidden = false; });
    box.querySelector('#evCsv').addEventListener('click', () => descargarCsv(r));
    box.querySelector('#evPrint').addEventListener('click', () => {
      document.body.classList.add('ev-printing');
      window.print();
      setTimeout(() => document.body.classList.remove('ev-printing'), 500);
    });
  }

  function descargarCsv(r) {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const d = Identificacion.get();
    const head = ['fecha', 'software', 'nombre', 'curso', 'programa', 'grupo', 'termino',
      ...ITEMS.map((it) => it.q + (it.inv ? '_inv' : '')),
      ...r.secs.map((s) => 'media_' + s.id), 'media_global', 'desv_estandar', 'indice_pct', 'nivel', 'comentarios'];
    const row = [r.fecha.toISOString(), 'MicroEncap Mango v' + VERSION_SW, d.nombre, d.curso, d.programa, d.grupo, d.termino,
      ...ITEMS.map((it) => state.resp[it.q]),
      ...[...r.secs.map((s) => s.media.toFixed(3)), r.media.toFixed(3), r.sd.toFixed(3), r.pct.toFixed(1)].map((v) => v.replace('.', ',')),
      nivel(r.media)[1], state.comentarios.replace(/\r?\n/g, ' ')];
    const csv = head.join(';') + '\n' + row.map(q).join(';');
    const safe = `${d.nombre}_G${d.grupo}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `evaluacion_usabilidad_${safe}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- abrir / cerrar ---------- */
  function open() {
    if (!root) build();
    cargar();
    renderForm();
    root.querySelector('#evResult').hidden = true;
    root.querySelector('#evForm').hidden = false;
    root.hidden = false;
    document.body.classList.add('ev-open');
    root.querySelector('.ev-panel').scrollTop = 0;
  }
  function close() {
    root.hidden = true;
    document.body.classList.remove('ev-open');
  }

  if (typeof Identificacion !== 'undefined') Identificacion.onChange(() => pintarId());
  return { open, close, puntuar, SECCIONES, ITEMS };
})();

document.addEventListener('DOMContentLoaded', () => {
  const b = document.getElementById('btnEval');
  if (b) b.addEventListener('click', Evaluacion.open);
});
