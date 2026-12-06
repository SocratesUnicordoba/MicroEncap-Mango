/* ============================================================
 * charts.js — MicroEncap Mango v1.0 — Gráficas en <canvas> sin librerías externas
 * (líneas, mapas de calor y barras horizontales, con tooltip)
 * ============================================================ */
'use strict';

const Charts = (() => {
  const COLORS = ['#e07a1f', '#2a7f62', '#3a6ea5', '#b23a48', '#7b5ea7', '#6b6b6b'];
  const VIRIDIS = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const FONT = '12px "Segoe UI", system-ui, -apple-system, sans-serif';
  const FONT_B = '600 13px "Segoe UI", system-ui, -apple-system, sans-serif';
  const registry = new Map();

  /* ---------- utilidades ---------- */
  function prep(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return null;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function niceStep(range, n) {
    const raw = range / Math.max(n, 1);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const r = raw / mag;
    return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  }

  function makeTicks(min, max, n) {
    const step = niceStep(max - min || 1, n);
    const start = Math.ceil(min / step - 1e-9) * step;
    const ticks = [];
    for (let v = start; v <= max + step * 1e-9; v += step) ticks.push(+v.toPrecision(12));
    return { ticks, step };
  }

  function tickFmt(v, step) {
    if (Math.abs(v) < step * 1e-6) return '0';
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-3) return v.toExponential(1);
    const d = Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)));
    return v.toFixed(d);
  }

  function valFmt(v) {
    if (!isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1e5 || a < 1e-3) return v.toExponential(3);
    if (a >= 100) return v.toFixed(1);
    if (a >= 1) return v.toFixed(3);
    return v.toPrecision(3);
  }

  function viridis(t) {
    t = Math.min(Math.max(t, 0), 1) * (VIRIDIS.length - 1);
    const i = Math.min(Math.floor(t), VIRIDIS.length - 2), f = t - i;
    return VIRIDIS[i].map((c, k) => Math.round(c + f * (VIRIDIS[i + 1][k] - c)));
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  const lum = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const rgbStr = (rgb) => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function tooltip(ctx, W, H, mx, my, head, lines) {
    ctx.font = FONT;
    const pad = 8, lh = 17;
    let bw = ctx.measureText(head).width;
    lines.forEach((l) => { bw = Math.max(bw, ctx.measureText(l.text).width + (l.col ? 14 : 0)); });
    bw += pad * 2;
    const bh = pad * 2 + lh * (lines.length + 1) - 4;
    let x = mx + 14, y = my + 14;
    if (x + bw > W - 4) x = mx - bw - 14;
    if (y + bh > H - 4) y = H - bh - 4;
    if (y < 4) y = 4;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.15)'; ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(255,255,255,.97)';
    roundRect(ctx, x, y, bw, bh, 6); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#d9d3c7'; roundRect(ctx, x + 0.5, y + 0.5, bw - 1, bh - 1, 6); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#1f2a2e'; ctx.font = FONT_B.replace('13px', '12px');
    ctx.fillText(head, x + pad, y + pad);
    ctx.font = FONT;
    lines.forEach((l, i) => {
      const yy = y + pad + lh * (i + 1);
      let xx = x + pad;
      if (l.col) { ctx.fillStyle = l.col; ctx.fillRect(xx, yy + 3, 9, 9); xx += 14; }
      ctx.fillStyle = '#33403f'; ctx.fillText(l.text, xx, yy);
    });
  }

  function drawTitle(ctx, c, cx) {
    if (!c.title) return;
    ctx.fillStyle = '#1f2a2e'; ctx.font = FONT_B; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(c.title, cx, 10);
    ctx.font = FONT;
  }

  function drawAxisLabels(ctx, c, m, pw, ph, h) {
    ctx.fillStyle = '#33403f'; ctx.font = FONT; ctx.textAlign = 'center';
    if (c.xlabel) { ctx.textBaseline = 'bottom'; ctx.fillText(c.xlabel, m.l + pw / 2, h - 6); }
    if (c.ylabel) {
      ctx.save(); ctx.translate(14, m.t + ph / 2); ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = 'middle'; ctx.fillText(c.ylabel, 0, 0); ctx.restore();
    }
  }

  /* ---------- gráfica de líneas ---------- */
  function drawLine(ch, hover, prog = 1) {
    const s = prep(ch.canvas); if (!s) return;
    const { ctx, w, h } = s, c = ch.cfg;
    const m = { l: 66, r: 18, t: c.title ? 36 : 16, b: 46 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    if (pw < 30 || ph < 30) return;

    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    c.series.forEach((se) => {
      for (let i = 0; i < se.x.length; i++) {
        const x = se.x[i], y = se.y[i];
        if (!isFinite(x) || !isFinite(y)) continue;
        if (c.xlim && (x < c.xlim[0] || x > c.xlim[1])) continue;
        if (x < xmin) xmin = x; if (x > xmax) xmax = x;
        if (y < ymin) ymin = y; if (y > ymax) ymax = y;
      }
    });
    if (!isFinite(xmin)) { xmin = 0; xmax = 1; ymin = 0; ymax = 1; }
    if (c.xlim) { xmin = c.xlim[0]; xmax = c.xlim[1]; }
    if (xmax === xmin) xmax = xmin + 1;
    if (c.ylim) { ymin = c.ylim[0]; ymax = c.ylim[1]; }
    else {
      if (ymax === ymin) { const d = Math.abs(ymin) * 0.1 || 1; ymin -= d; ymax += d; }
      const pad = (ymax - ymin) * 0.06; ymin -= pad; ymax += pad;
    }
    const sx = (v) => m.l + (v - xmin) / (xmax - xmin) * pw;
    const sy = (v) => m.t + ph - (v - ymin) / (ymax - ymin) * ph;

    ctx.font = FONT; ctx.lineWidth = 1;
    const xt = makeTicks(xmin, xmax, Math.max(3, Math.floor(pw / 85)));
    const yt = makeTicks(ymin, ymax, Math.max(3, Math.floor(ph / 48)));
    ctx.strokeStyle = '#eee9e0'; ctx.fillStyle = '#5d6b70';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    xt.ticks.forEach((v) => {
      const X = Math.round(sx(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(X, m.t); ctx.lineTo(X, m.t + ph); ctx.stroke();
      ctx.fillText(tickFmt(v, xt.step), X, m.t + ph + 6);
    });
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    yt.ticks.forEach((v) => {
      const Y = Math.round(sy(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(m.l, Y); ctx.lineTo(m.l + pw, Y); ctx.stroke();
      ctx.fillText(tickFmt(v, yt.step), m.l - 6, Y);
    });
    ctx.strokeStyle = '#c5bdb0'; ctx.strokeRect(m.l + 0.5, m.t + 0.5, pw, ph);
    drawAxisLabels(ctx, c, m, pw, ph, h);
    drawTitle(ctx, c, m.l + pw / 2);

    ctx.save();
    ctx.beginPath(); ctx.rect(m.l, m.t, pw, ph); ctx.clip();
    c.series.forEach((se, k) => {
      const col = se.color || COLORS[k % COLORS.length];
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.lineWidth = se.width || 2; ctx.setLineDash(se.dash || []);
      // avance de la animación: las líneas de referencia se ven completas
      const n = se.x.length;
      const pr = se.noHover ? 1 : prog;
      const last = pr * (n - 1);            // índice (fraccionario) hasta donde se dibuja
      const iEnd = Math.floor(last);
      if (!se.markers || se.line) {
        ctx.beginPath(); let pen = false;
        for (let i = 0; i <= Math.min(iEnd, n - 1); i++) {
          const x = se.x[i], y = se.y[i];
          if (!isFinite(x) || !isFinite(y)) { pen = false; continue; }
          const X = sx(x), Y = sy(y);
          if (!pen) { ctx.moveTo(X, Y); pen = true; } else ctx.lineTo(X, Y);
        }
        const fr = last - iEnd;
        if (pen && fr > 0 && iEnd + 1 < n && isFinite(se.x[iEnd + 1]) && isFinite(se.y[iEnd + 1])) {
          const xa = se.x[iEnd] + fr * (se.x[iEnd + 1] - se.x[iEnd]);
          const ya = se.y[iEnd] + fr * (se.y[iEnd + 1] - se.y[iEnd]);
          ctx.lineTo(sx(xa), sy(ya));
        }
        ctx.stroke();
        // punto guía en la punta mientras se dibuja
        if (pr < 1 && pen && !se.markers) {
          const fx = iEnd + 1 < n ? se.x[iEnd] + fr * (se.x[iEnd + 1] - se.x[iEnd]) : se.x[iEnd];
          const fy = iEnd + 1 < n ? se.y[iEnd] + fr * (se.y[iEnd + 1] - se.y[iEnd]) : se.y[iEnd];
          if (isFinite(fx) && isFinite(fy)) {
            ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(sx(fx), sy(fy), 4, 0, 2 * Math.PI); ctx.fill();
          }
        }
      }
      ctx.setLineDash([]);
      if (se.markers) {
        const r = se.size || 3;
        for (let i = 0; i <= Math.min(iEnd, n - 1); i++) {
          if (!isFinite(se.x[i]) || !isFinite(se.y[i])) continue;
          ctx.beginPath();
          if (se.markers === 'square') ctx.rect(sx(se.x[i]) - r, sy(se.y[i]) - r, 2 * r, 2 * r);
          else ctx.arc(sx(se.x[i]), sy(se.y[i]), r, 0, 2 * Math.PI);
          if (se.hollow) { ctx.lineWidth = 1.2; ctx.stroke(); } else ctx.fill();
        }
      }
    });
    ctx.restore();

    // leyenda
    const named = c.series.filter((se) => se.label);
    if (named.length > 1 || (named.length === 1 && c.legend)) {
      ctx.font = FONT;
      const lw = Math.max(...named.map((se) => ctx.measureText(se.label).width)) + 34;
      const lh = 18, bh = named.length * lh + 8;
      const pos = c.legendPos || 'tr';
      const lx = pos.includes('r') ? m.l + pw - lw - 8 : m.l + 8;
      const ly = pos.includes('t') ? m.t + 8 : m.t + ph - bh - 8;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; roundRect(ctx, lx, ly, lw, bh, 5); ctx.fill();
      ctx.strokeStyle = '#e2dccf'; ctx.stroke();
      named.forEach((se, i) => {
        const k = c.series.indexOf(se);
        const col = se.color || COLORS[k % COLORS.length];
        const yy = ly + 4 + i * lh + lh / 2;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
        if (se.markers && !se.line) { ctx.beginPath(); ctx.arc(lx + 16, yy, 4, 0, 2 * Math.PI); ctx.fill(); }
        else { ctx.setLineDash(se.dash || []); ctx.beginPath(); ctx.moveTo(lx + 6, yy); ctx.lineTo(lx + 26, yy); ctx.stroke(); ctx.setLineDash([]); }
        ctx.fillStyle = '#33403f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(se.label, lx + 30, yy);
      });
    }

    ch.geom = { m, pw, ph, xmin, xmax, sx, sy, w, h };
    if (hover) lineHover(ctx, ch, hover);
  }

  function lineHover(ctx, ch, { mx, my }) {
    const g = ch.geom;
    if (mx < g.m.l || mx > g.m.l + g.pw || my < g.m.t || my > g.m.t + g.ph) return;
    const xv = g.xmin + (mx - g.m.l) / g.pw * (g.xmax - g.xmin);
    ctx.strokeStyle = 'rgba(31,42,46,.35)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(mx + 0.5, g.m.t); ctx.lineTo(mx + 0.5, g.m.t + g.ph); ctx.stroke();
    ctx.setLineDash([]);
    const lines = []; let xShown = null;
    ch.cfg.series.forEach((se, k) => {
      if (se.noHover) return;
      let bi = -1, bd = Infinity;
      for (let i = 0; i < se.x.length; i++) {
        if (!isFinite(se.x[i]) || !isFinite(se.y[i])) continue;
        const d = Math.abs(se.x[i] - xv);
        if (d < bd) { bd = d; bi = i; }
      }
      if (bi < 0) return;
      const col = se.color || COLORS[k % COLORS.length];
      ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(g.sx(se.x[bi]), g.sy(se.y[bi]), 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      lines.push({ col, text: `${se.label || ch.cfg.ylabel || 'y'}: ${valFmt(se.y[bi])}` });
      if (xShown === null) xShown = se.x[bi];
    });
    if (lines.length) tooltip(ctx, g.w, g.h, mx, my, `${ch.cfg.xlabel || 'x'} = ${valFmt(xShown)}`, lines);
  }

  /* ---------- mapa de calor ---------- */
  function drawHeat(ch, hover, prog = 1) {
    const s = prep(ch.canvas); if (!s) return;
    const { ctx, w, h } = s, c = ch.cfg;
    const m = { l: 66, r: c.discrete ? 128 : 84, t: c.title ? 36 : 14, b: 46 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    if (pw < 30 || ph < 30) return;
    const nx = c.x.length, ny = c.y.length, cw = pw / nx, chh = ph / ny;

    let zmin = Infinity, zmax = -Infinity;
    c.z.forEach((row) => row.forEach((v) => { if (isFinite(v)) { zmin = Math.min(zmin, v); zmax = Math.max(zmax, v); } }));
    if (!isFinite(zmin)) { zmin = 0; zmax = 1; }
    if (zmax === zmin) { zmax = zmin + 1e-9; }
    const colorOf = (v) => c.discrete ? hexToRgb(c.discrete.colors[Math.round(v)] || '#cccccc')
                                      : viridis((v - zmin) / (zmax - zmin));
    const digits = c.digits ?? 1;

    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const v = c.z[j][i];
        const X = m.l + i * cw, Y = m.t + ph - (j + 1) * chh;
        const rgb = isFinite(v) ? colorOf(v) : [220, 220, 220];
        // aparición por columnas (y de abajo hacia arriba dentro de cada columna)
        const order = (i + j / ny) / nx;
        const alpha = Math.min(1, Math.max(0, (prog - order * 0.75) / 0.25));
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = rgbStr(rgb);
        ctx.fillRect(X, Y, cw + 0.6, chh + 0.6);
        ctx.globalAlpha = 1;
        if (alpha > 0.8 && cw > 34 && chh > 18) {
          ctx.fillStyle = lum(rgb) > 0.55 ? '#1f2a2e' : '#ffffff';
          ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const txt = c.discrete ? (c.discrete.short ? c.discrete.short[Math.round(v)] : String(v)) : v.toFixed(digits);
          ctx.fillText(txt, X + cw / 2, Y + chh / 2);
        }
      }
    }
    ctx.strokeStyle = '#c5bdb0'; ctx.lineWidth = 1; ctx.strokeRect(m.l + 0.5, m.t + 0.5, pw, ph);

    ctx.fillStyle = '#5d6b70'; ctx.font = FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const xf = c.xfmt || ((v) => v.toFixed(2));
    const every = Math.max(1, Math.ceil(nx / Math.max(1, Math.floor(pw / 46))));
    c.x.forEach((v, i) => { if (i % every === 0) ctx.fillText(xf(v), m.l + (i + 0.5) * cw, m.t + ph + 6); });
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const yf = c.yfmt || ((v) => String(v));
    c.y.forEach((v, j) => ctx.fillText(yf(v), m.l - 6, m.t + ph - (j + 0.5) * chh));
    drawAxisLabels(ctx, c, m, pw, ph, h);
    drawTitle(ctx, c, m.l + pw / 2);

    // barra de color / leyenda discreta
    const bx = m.l + pw + 16;
    if (!c.discrete) {
      const grad = ctx.createLinearGradient(0, m.t + ph, 0, m.t);
      for (let k = 0; k <= 10; k++) grad.addColorStop(k / 10, rgbStr(viridis(k / 10)));
      ctx.fillStyle = grad; ctx.fillRect(bx, m.t, 14, ph);
      ctx.strokeStyle = '#c5bdb0'; ctx.strokeRect(bx + 0.5, m.t + 0.5, 14, ph);
      ctx.fillStyle = '#5d6b70'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const ct = makeTicks(zmin, zmax, 4);
      ct.ticks.forEach((v) => {
        const Y = m.t + ph - (v - zmin) / (zmax - zmin) * ph;
        ctx.fillText(tickFmt(v, ct.step), bx + 20, Y);
      });
      if (c.unit) { ctx.textBaseline = 'bottom'; ctx.fillText(c.unit, bx - 2, m.t - 4); }
    } else {
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      c.discrete.labels.forEach((lab, k) => {
        const Y = m.t + 8 + k * 24;
        ctx.fillStyle = c.discrete.colors[k]; ctx.fillRect(bx, Y - 7, 14, 14);
        ctx.fillStyle = '#33403f'; ctx.fillText(lab, bx + 20, Y);
      });
    }

    ch.geom = { m, pw, ph, cw, chh, w, h };
    if (hover) {
      const { mx, my } = hover;
      if (mx >= m.l && mx <= m.l + pw && my >= m.t && my <= m.t + ph) {
        const i = Math.min(nx - 1, Math.floor((mx - m.l) / cw));
        const j = Math.min(ny - 1, Math.floor((m.t + ph - my) / chh));
        ctx.strokeStyle = '#1f2a2e'; ctx.lineWidth = 2;
        ctx.strokeRect(m.l + i * cw + 1, m.t + ph - (j + 1) * chh + 1, cw - 2, chh - 2);
        const v = c.z[j][i];
        const vtxt = c.discrete ? c.discrete.labels[Math.round(v)] : `${valFmt(v)} ${c.unit || ''}`;
        const extra = c.extra ? c.extra(j, i) : [];
        tooltip(ctx, w, h, mx, my, c.title || 'Valor',
          [{ text: `${c.xlabel}: ${xf(c.x[i])}` }, { text: `${c.ylabel}: ${yf(c.y[j])}` }, { text: vtxt }, ...extra.map((t) => ({ text: t }))]);
      }
    }
  }

  /* ---------- barras horizontales ---------- */
  function drawBar(ch, hover, prog = 1) {
    const s = prep(ch.canvas); if (!s) return;
    const { ctx, w, h } = s, c = ch.cfg;
    ctx.font = FONT;
    const lw = Math.max(...c.labels.map((l) => ctx.measureText(l).width));
    const m = { l: lw + 22, r: 84, t: c.title ? 38 : 14, b: 40 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    if (pw < 30 || ph < 30) return;
    const n = c.values.length, rowH = ph / n;
    const vmax = Math.max(...c.values, 1e-12) * 1.05;
    const sx = (v) => m.l + v / vmax * pw;

    const xt = makeTicks(0, vmax, Math.max(3, Math.floor(pw / 90)));
    ctx.strokeStyle = '#eee9e0'; ctx.fillStyle = '#5d6b70'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    xt.ticks.forEach((v) => {
      const X = Math.round(sx(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(X, m.t); ctx.lineTo(X, m.t + ph); ctx.stroke();
      ctx.fillText(tickFmt(v, xt.step), X, m.t + ph + 6);
    });
    let hi = -1;
    if (hover && hover.my >= m.t && hover.my <= m.t + ph) hi = Math.floor((hover.my - m.t) / rowH);
    c.values.forEach((v, i) => {
      const Y = m.t + i * rowH + rowH * 0.18, bh = rowH * 0.64;
      const col = (c.colors && c.colors[i]) || c.color || '#3a6ea5';
      ctx.fillStyle = col; ctx.globalAlpha = hi === -1 || hi === i ? 1 : 0.55;
      const pb = Math.min(1, Math.max(0, (prog - i * 0.06) / (1 - (n - 1) * 0.06 || 1)));
      const eb = 1 - Math.pow(1 - pb, 3);
      roundRect(ctx, m.l, Y, Math.max((sx(v) - m.l) * eb, 1), bh, 3); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#33403f'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = c.bold && c.bold[i] ? FONT_B.replace('13px', '12px') : FONT;
      ctx.fillText(c.labels[i], m.l - 8, Y + bh / 2);
      ctx.textAlign = 'left'; ctx.font = FONT;
      ctx.fillText(`${(v * eb).toFixed(c.digits ?? 1)} ${c.unit || ''}`, m.l + (sx(v) - m.l) * eb + 6, Y + bh / 2);
    });
    ctx.strokeStyle = '#c5bdb0'; ctx.beginPath(); ctx.moveTo(m.l + 0.5, m.t); ctx.lineTo(m.l + 0.5, m.t + ph); ctx.stroke();
    ctx.fillStyle = '#33403f'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    if (c.xlabel) ctx.fillText(c.xlabel, m.l + pw / 2, h - 4);
    drawTitle(ctx, c, w / 2);
  }

  /* ---------- registro y eventos ---------- */
  function draw(ch, hover, prog = 1) {
    if (ch.type === 'line') drawLine(ch, hover, prog);
    else if (ch.type === 'heat') drawHeat(ch, hover, prog);
    else drawBar(ch, hover, prog);
  }

  /* ---------- animación "cámara lenta" ---------- */
  let duration = 2500; // ms
  const sizeKey = (c) => c.clientWidth + 'x' + c.clientHeight + '@' + (window.devicePixelRatio || 1);

  function animate(ch) {
    if (ch.raf) cancelAnimationFrame(ch.raf);
    ch.drawnKey = sizeKey(ch.canvas);
    if (duration <= 0) { ch.animating = false; draw(ch, null, 1); return; }
    const t0 = performance.now();
    ch.animating = true;
    const frame = (now) => {
      // si el usuario cambió de pestaña a mitad de la animación, se retoma al volver
      if (ch.canvas.offsetParent === null) { ch.animating = false; ch.raf = null; ch.pending = true; return; }
      const p = Math.min(1, (now - t0) / duration);
      draw(ch, null, p);
      if (p < 1) ch.raf = requestAnimationFrame(frame);
      else { ch.animating = false; ch.raf = null; }
    };
    ch.raf = requestAnimationFrame(frame);
    draw(ch, null, 0);
  }

  function bind(canvas) {
    if (canvas._bound) return;
    canvas._bound = true;
    canvas.addEventListener('mousemove', (e) => {
      const ch = registry.get(canvas); if (!ch || ch.animating) return;
      const r = canvas.getBoundingClientRect();
      draw(ch, { mx: e.clientX - r.left, my: e.clientY - r.top });
    });
    canvas.addEventListener('mouseleave', () => { const ch = registry.get(canvas); if (ch && !ch.animating) draw(ch, null); });
  }

  function register(type, canvas, cfg) {
    if (typeof canvas === 'string') canvas = document.getElementById(canvas);
    if (!canvas) return;
    const old = registry.get(canvas);
    if (old && old.raf) cancelAnimationFrame(old.raf);
    // Cada gráfica nueva (tras pulsar Simular) queda pendiente de animarse:
    // se anima ya si está visible, o la primera vez que se abra su pestaña.
    const ch = { type, canvas, cfg, drawnKey: null, pending: true };
    registry.set(canvas, ch);
    bind(canvas);
    if (canvas.offsetParent !== null) { ch.pending = false; animate(ch); }
  }

  // Al cambiar el tamaño de la ventana: redibujo inmediato, sin animar
  function redrawAll() {
    registry.forEach((ch) => {
      const c = ch.canvas;
      if (c.offsetParent === null || ch.animating) return;
      const key = sizeKey(c);
      if (ch.drawnKey !== key) { draw(ch, null, 1); ch.drawnKey = key; }
    });
  }

  // Al abrir una pestaña: animar solo las gráficas de la última simulación
  // que aún no se han visto; las demás se muestran al instante.
  function showVisible() {
    registry.forEach((ch) => {
      const c = ch.canvas;
      if (c.offsetParent === null || ch.animating) return;
      if (ch.pending) { ch.pending = false; animate(ch); }
      else if (ch.drawnKey !== sizeKey(c)) { draw(ch, null, 1); ch.drawnKey = sizeKey(c); }
    });
  }

  // Repetir la animación de las gráficas visibles (al cambiar la velocidad)
  function animateVisible() {
    registry.forEach((ch) => { if (ch.canvas.offsetParent !== null) { ch.pending = false; animate(ch); } });
  }

  let rt = null;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(redrawAll, 120); });

  return {
    line: (cv, cfg) => register('line', cv, cfg),
    heatmap: (cv, cfg) => register('heat', cv, cfg),
    barh: (cv, cfg) => register('bar', cv, cfg),
    redrawAll,
    animateVisible,
    showVisible,
    setDuration: (ms) => { duration = ms; },
    COLORS
  };
})();
