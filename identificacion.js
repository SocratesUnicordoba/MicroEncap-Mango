/* ============================================================
 * identificacion.js — MicroEncap Mango v1.1
 * Ventana modal (movible) para que el estudiante se identifique.
 * Los datos se guardan en el navegador y se usan en la evaluación
 * de usabilidad, el reporte y las exportaciones.
 * ============================================================ */
'use strict';

const Identificacion = (() => {
  const STORAGE_KEY = 'microencap_estudiante_v1';

  // Programas de pregrado de la Universidad de Córdoba, agrupados por facultad.
  // Fuente: Boletín Estadístico 2025 (Tabla 2, programas ofertados en 2025) y
  // registro calificado de Medicina (2026). Edite esta lista si cambia la oferta.
  const FACULTADES = {
    'Facultad de Ingenierías': [
      'Ingeniería de Alimentos',
      'Ingeniería Ambiental',
      'Ingeniería Industrial',
      'Ingeniería Mecánica',
      'Ingeniería de Sistemas'
    ],
    'Facultad de Ciencias Básicas': [
      'Biología',
      'Estadística',
      'Física',
      'Geografía',
      'Matemáticas',
      'Química'
    ],
    'Facultad de Ciencias Agrícolas': [
      'Ingeniería Agronómica'
    ],
    'Facultad de Medicina Veterinaria y Zootecnia': [
      'Medicina Veterinaria y Zootecnia',
      'Acuicultura'
    ],
    'Facultad de Ciencias de la Salud': [
      'Bacteriología',
      'Enfermería',
      'Medicina',
      'Administración en Salud',
      'Tecnología en Regencia de Farmacia'
    ],
    'Facultad de Educación y Ciencias Humanas': [
      'Licenciatura en Ciencias Naturales y Educación Ambiental',
      'Licenciatura en Ciencias Sociales',
      'Licenciatura en Educación Artística',
      'Licenciatura en Educación Física, Recreación y Deporte',
      'Licenciatura en Educación Infantil',
      'Licenciatura en Informática',
      'Licenciatura en Lenguas Extranjeras con Énfasis en Inglés',
      'Licenciatura en Literatura y Lengua Castellana'
    ],
    'Facultad de Ciencias Económicas, Jurídicas y Administrativas': [
      'Administración en Finanzas y Negocios Internacionales',
      'Derecho'
    ]
  };
  const PROGRAMAS = [...Object.values(FACULTADES).flat(), 'Otro'];

  let datos = null;       // identificación actual (null = sin identificar)
  let root = null;
  let onDone = null;      // callback tras "Ingresar"
  const listeners = [];

  // Término académico: enero–junio = 1, julio–diciembre = 2
  function terminoActual(d = new Date()) {
    return `${d.getFullYear()}-${d.getMonth() < 6 ? 1 : 2}`;
  }

  function cargar() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { return null; }
  }
  function guardar(d) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); } catch (e) { /* sin almacenamiento */ }
  }

  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function build() {
    root = document.createElement('div');
    root.id = 'idModal';
    root.className = 'id-overlay';
    root.hidden = true;
    root.innerHTML = `
      <form class="id-panel" role="dialog" aria-modal="true" aria-labelledby="idTitle" novalidate autocomplete="off">
        <header class="id-head modal-head" title="Arrastre para mover la ventana">
          <h2 id="idTitle">Identificación del estudiante</h2>
          <p>MicroEncap Mango v1.1 · Simulador de secado por atomización</p>
        </header>

        <label class="id-field"><span>Nombre del estudiante</span>
          <input id="idNombre" type="text" maxlength="80" required></label>

        <label class="id-field"><span>Nombre del curso</span>
          <input id="idCurso" type="text" maxlength="80" required></label>

        <label class="id-field"><span>Programa de grado</span>
          <select id="idPrograma" required>
            <option value="">Seleccione…</option>
            ${Object.entries(FACULTADES).map(([fac, progs]) =>
              `<optgroup label="${esc(fac)}">${progs.map((p) => `<option>${esc(p)}</option>`).join('')}</optgroup>`).join('')}
            <option>Otro</option>
          </select></label>

        <div class="id-row">
          <label class="id-field"><span>Grupo</span>
            <input id="idGrupo" type="text" maxlength="20" required></label>
          <label class="id-field"><span>Término</span>
            <input id="idTermino" type="text" readonly tabindex="-1" class="ro"></label>
        </div>
        <p class="id-note">El término se calcula a partir de la fecha de hoy.</p>
        <p class="id-err" id="idErr" role="alert"></p>

        <footer class="id-foot">
          <button type="button" class="id-btn ghost" id="idCancel">Cancelar</button>
          <button type="submit" class="id-btn primary">Ingresar</button>
        </footer>
      </form>`;
    document.body.appendChild(root);

    const form = root.querySelector('form');
    form.addEventListener('submit', (e) => { e.preventDefault(); ingresar(); });
    root.querySelector('#idCancel').addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) close(); });
    form.querySelectorAll('input, select').forEach((el) =>
      el.addEventListener('input', () => { el.classList.remove('missing'); root.querySelector('#idErr').textContent = ''; }));

    hacerMovible(form, root.querySelector('.id-head'));
  }

  // Ventana movible: se arrastra desde el encabezado
  function hacerMovible(panel, handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, drag = false;
    handle.addEventListener('pointerdown', (e) => {
      drag = true; sx = e.clientX; sy = e.clientY;
      const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(panel.style.transform || '');
      ox = m ? +m[1] : 0; oy = m ? +m[2] : 0;
      handle.setPointerCapture(e.pointerId);
      panel.classList.add('dragging');
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = panel.getBoundingClientRect();
      let dx = ox + e.clientX - sx, dy = oy + e.clientY - sy;
      // mantener la ventana dentro de la pantalla
      const maxX = (window.innerWidth - r.width) / 2, maxY = (window.innerHeight - r.height) / 2;
      dx = Math.max(-maxX, Math.min(maxX, dx)); dy = Math.max(-maxY, Math.min(maxY, dy));
      panel.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    const end = () => { drag = false; panel.classList.remove('dragging'); };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function ingresar() {
    const v = (id) => root.querySelector(id).value.trim();
    const d = {
      nombre: v('#idNombre').replace(/\s+/g, ' '),
      curso: v('#idCurso'),
      programa: v('#idPrograma'),
      grupo: v('#idGrupo'),
      termino: terminoActual(),
      fecha: new Date().toISOString()
    };
    const faltan = [['#idNombre', d.nombre], ['#idCurso', d.curso], ['#idPrograma', d.programa], ['#idGrupo', d.grupo]]
      .filter(([, val]) => !val).map(([id]) => id);
    if (faltan.length) {
      faltan.forEach((id) => root.querySelector(id).classList.add('missing'));
      root.querySelector('#idErr').textContent = 'Complete todos los campos para ingresar.';
      root.querySelector(faltan[0]).focus();
      return;
    }
    datos = d;
    guardar(d);
    close();
    listeners.forEach((fn) => fn(datos));
    if (onDone) { const f = onDone; onDone = null; f(datos); }
  }

  function open(callback) {
    if (!root) build();
    onDone = callback || null;
    const prev = datos || cargar() || {};
    root.querySelector('#idNombre').value = prev.nombre || '';
    root.querySelector('#idCurso').value = prev.curso || '';
    root.querySelector('#idPrograma').value = PROGRAMAS.includes(prev.programa) ? prev.programa : '';
    root.querySelector('#idGrupo').value = prev.grupo || '';
    root.querySelector('#idTermino').value = terminoActual();
    root.querySelector('#idErr').textContent = '';
    root.querySelectorAll('.missing').forEach((el) => el.classList.remove('missing'));
    root.querySelector('form').style.transform = '';
    root.hidden = false;
    document.body.classList.add('id-open');
    setTimeout(() => root.querySelector('#idNombre').focus(), 30);
  }

  function close() {
    if (!root) return;
    root.hidden = true;
    onDone = null;
    document.body.classList.remove('id-open');
  }

  return {
    open, close,
    get: () => datos,
    onChange: (fn) => listeners.push(fn),
    terminoActual
  };
})();

/* ---------- chip del estudiante en la barra superior ---------- */
document.addEventListener('DOMContentLoaded', () => {
  const chip = document.getElementById('btnStudent');
  const pintar = (d) => {
    if (!chip) return;
    if (d) {
      chip.classList.remove('anon');
      chip.innerHTML = `<span class="st-ico">👤</span><span class="st-txt"><b></b><small></small></span>`;
      chip.querySelector('b').textContent = d.nombre;
      chip.querySelector('small').textContent = `${d.curso} · Grupo ${d.grupo} · ${d.termino}`;
      chip.title = 'Cambiar identificación';
    } else {
      chip.classList.add('anon');
      chip.innerHTML = '<span class="st-ico">👤</span><span class="st-txt"><b>Identificarse</b></span>';
      chip.title = 'Identificación del estudiante';
    }
  };
  pintar(null);
  Identificacion.onChange(pintar);
  if (chip) chip.addEventListener('click', () => Identificacion.open());
  // Se pide la identificación al abrir el simulador (con los datos de la última vez)
  Identificacion.open();
});
