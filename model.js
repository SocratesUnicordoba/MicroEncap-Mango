/* ============================================================
 * model.js — MicroEncap Mango v1.0
 * Modelo integrado v7.4 (port a JavaScript del código MATLAB)
 * Simulación del secado por atomización y microencapsulación de jugo
 * de mango (Magdalena river) con material vegetal (toronjil,
 * hierbabuena o cúrcuma) y maltodextrina.
 *
 * Equivalencias con MATLAB:
 *   ode15s            -> integrador adaptativo Dormand–Prince 5(4)
 *                        con detección de evento (X = X_target)
 *   gradient/cumtrapz -> implementaciones propias
 * Las etiquetas [C#], [REVISAR] y [PENDIENTE] se conservan del original.
 * ============================================================ */
'use strict';

const Model = (() => {
  const K0 = 273.15;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------------- CONFIGURACIÓN GENERAL (receta real v7.4) ---------------- */
  function defaultConfig() {
    return {
      // Composición másica de la alimentación (fracciones que suman 1)
      w_pv: 0.00,        // proteína de suero: no está en la receta real
      w_eo: 0.00,        // aceite esencial: no está en la receta real
      w_plant: 0.0383,   // material vegetal seco y pulverizado
      w_md: 0.1750,      // maltodextrina (PARED)
      w_juice: 0.7867,   // jugo de mango ajustado a 5 °Brix

      juice: {
        TS: 0.050, f_sugar: 0.83, f_mango: 0.145, f_ascorbic: 0.0033,
        f_citric: 0.0167, f_pectin: 0.0056,
        Tg_mango: 318, Tg_sugar: 335, Tg_pectin: 340, Tg_ascorbic: 340, Tg_citric: 284,
        rho_solid: 1550, cp_solid: 1250,
        rho_asc: 1650, rho_cit: 1540, rho_pec: 1400,
        cp_asc: 1250, cp_cit: 1200, cp_pec: 1400
      },

      rho_pv: 1400, cp_pv: 1700, Tg_pv: 373,   // proteína de suero
      rho_md: 1500, cp_md: 1600, Tg_md: 378,   // maltodextrina [REVISAR]
      rho_eo: 880, cp_eo: 1900,                // aceite esencial
      rho_plant: 1400, cp_plant: 1600,         // [PENDIENTE] material vegetal

      // Operación
      T_air: 170 + K0,   // T entrada VIBRASEC (K)
      tau_hot: 2.5,
      RH: 0.001,
      v_air: 1.0,

      // Propiedades del aire (ref. 25 °C)
      R_v: 461.5, cp_air: 1005, D_ab_ref: 2.6e-5, k_air_ref: 0.028,
      mu_air_ref: 1.9e-5, rho_air_ref: 1.0, T_ref: 298.15,

      // Programa de temperatura del aire (dos zonas)
      tau_cool: 2.0, tau_total: 15.0, T_air_exit: 70 + K0, use_two_zones: true,

      // Criterios de parada
      X_target: 0.08, use_exit_event: true,

      // Gota
      D0: 80e-6, atom_rpm: 22000, rho_w: 1000, cp_w: 4180, lambda_v: 2.26e6, Tp0: 25 + K0,

      // Secado
      X_cr: 2.0, X_eq: 0.03, Xm: 0.07, Cg: 8.0, Kg: 0.85,
      D0w: 5e-3, Ea: 2.5e4, Rg: 8.314,

      // Interruptores
      use_film_props: true, use_activity: true, use_internal_diff: true,
      use_blowing: true, freeze_diameter: true,

      k_gt: 3.5,

      arrhenius: {
        EO: { A0: 3.0e4, Ea: 35e3 },
        AA: { A0: 5.0e5, Ea: 50e3 },
        X_mob: 0.05
      },

      sticky_X_min: 0.03,
      sticky_X_max: 0.10
    };
  }

  function defaultOp() {
    return {
      mdot_feed_Lh: 1.0,     // [PENDIENTE]
      eta_cyclone: 0.90,
      loss_wall_base: 0.03,
      k_stick: 0.002,
      sticky_threshold: 50,  // [REVISAR]
      T_storage: 25,
      dT_stable: 20,
      aw_storage: 0.33
    };
  }

  /* ---------------- build_p / feed_composition ---------------- */
  function feedComposition(cfg, wAguaForm) {
    const J = cfg.juice;
    let f = [J.f_sugar, J.f_mango, J.f_ascorbic, J.f_citric, J.f_pectin];
    const sf = f.reduce((a, b) => a + b, 0);
    f = f.map((v) => v / sf); // [C9]

    const s_juice = cfg.w_juice * J.TS;
    const s_sugar = s_juice * f[0], s_mango = s_juice * f[1], s_ascorbic = s_juice * f[2],
      s_citric = s_juice * f[3], s_pectin = s_juice * f[4];

    const c = {
      w_pv: cfg.w_pv, w_eo: cfg.w_eo, w_md: cfg.w_md, w_juice: cfg.w_juice, w_plant: cfg.w_plant,
      w_sugar: s_sugar, w_mango: s_mango, w_ascorbic: s_ascorbic, w_citric: s_citric, w_pectin: s_pectin
    };
    c.w_agua = wAguaForm + cfg.w_juice * (1 - J.TS);
    c.xs = cfg.w_pv + cfg.w_eo + cfg.w_md + cfg.w_plant + s_juice; // [C3]
    c.X0_db = c.w_agua / c.xs;

    const w = [cfg.w_pv, cfg.w_md, cfg.w_eo, s_mango, s_sugar, s_ascorbic, s_citric, s_pectin, cfg.w_plant];
    const rho = [cfg.rho_pv, cfg.rho_md, cfg.rho_eo, J.rho_solid, J.rho_solid, J.rho_asc, J.rho_cit, J.rho_pec, cfg.rho_plant];
    const cp = [cfg.cp_pv, cfg.cp_md, cfg.cp_eo, J.cp_solid, J.cp_solid, J.cp_asc, J.cp_cit, J.cp_pec, cfg.cp_plant];
    let sw = 0, swr = 0, swc = 0;
    for (let i = 0; i < w.length; i++) { sw += w[i]; swr += w[i] / rho[i]; swc += w[i] * cp[i]; }
    c.rho_s = sw / swr;
    c.cp_s = swc / sw;

    c.x_pv = cfg.w_pv / c.xs; c.x_md = cfg.w_md / c.xs; c.x_eo = cfg.w_eo / c.xs;
    c.x_plant = cfg.w_plant / c.xs; c.x_sugar = s_sugar / c.xs; c.x_mango = s_mango / c.xs;
    c.x_ascorbic = s_ascorbic / c.xs; c.x_citric = s_citric / c.xs; c.x_pectin = s_pectin / c.xs;
    return c;
  }

  function buildP(cfg) {
    const p = clone(cfg);
    let wAgua = 1 - cfg.w_pv - cfg.w_eo - cfg.w_md - cfg.w_juice - cfg.w_plant; // [C8]
    if (wAgua < -1e-6) {
      throw new Error(`La formulación suma más de 100 % (agua añadida = ${(100 * wAgua).toFixed(2)} %).`);
    }
    wAgua = Math.max(wAgua, 0);
    const comp = feedComposition(cfg, wAgua);
    p.comp = comp; p.rho_s = comp.rho_s; p.cp_s = comp.cp_s; p.w_agua_form = wAgua;

    // [C6] Tg seca con la ecuación de Fox
    const J = cfg.juice;
    const wm = [comp.w_pv, comp.w_md, comp.w_mango, comp.w_sugar, comp.w_ascorbic, comp.w_citric, comp.w_pectin];
    const Tgm = [cfg.Tg_pv, cfg.Tg_md, J.Tg_mango, J.Tg_sugar, J.Tg_ascorbic, J.Tg_citric, J.Tg_pectin];
    let s1 = 0, s2 = 0;
    for (let i = 0; i < wm.length; i++) { s1 += wm[i]; s2 += wm[i] / Tgm[i]; }
    p.Tg_dry = s1 / s2;
    return p;
  }

  /* ---------------- funciones físicas ---------------- */
  function airTemperature(t, p) { // [C7]
    if (!p.use_two_zones) return p.T_air;
    const frac = Math.min(Math.max((t - p.tau_hot) / p.tau_cool, 0), 1);
    return p.T_air + frac * (p.T_air_exit - p.T_air);
  }

  function particleDiameter(m_w, p) { // [C4]
    let X = m_w / p.m_s;
    if (p.freeze_diameter) X = Math.max(X, p.X_cr);
    const V = X * p.m_s / p.rho_w + p.m_s / p.rho_s;
    return Math.cbrt(6 * V / Math.PI);
  }

  function pSat(T) { // [C10] Antoine en dos tramos, Pa
    const Tc = T - K0;
    const logp = Tc < 99 ? 8.07131 - 1730.63 / (233.426 + Tc)
                         : 8.14019 - 1810.94 / (244.485 + Tc);
    return 133.322 * Math.pow(10, logp);
  }

  function computeAw(X, p) { // GAB invertida
    if (X <= 0) return 0;
    const a = X * (p.Cg - 1) * p.Kg * p.Kg;
    const b = -X * (p.Cg - 2) * p.Kg + p.Xm * p.Cg * p.Kg;
    const c = -X;
    let aw;
    if (Math.abs(a) < 1e-20) aw = -c / b;
    else aw = (-b + Math.sqrt(Math.max(b * b - 4 * a * c, 0))) / (2 * a);
    return Math.min(Math.max(aw, 0), 1);
  }

  function gabX(aw, p) { // [C12] GAB directa
    const y = p.Kg * aw;
    return p.Xm * p.Cg * y / ((1 - y) * (1 - y + p.Cg * y));
  }

  function tgGT(TgDry, X, k) {
    return (TgDry + k * X * 135) / (1 + k * X);
  }

  function airProps(Ta, Tp, p, film) {
    if (film) {
      const Tf = (Ta + Tp) / 2;
      return {
        rho: p.rho_air_ref * (p.T_ref / Tf),
        mu: p.mu_air_ref * Math.pow(Tf / p.T_ref, 0.7),
        k: p.k_air_ref * Math.pow(Tf / p.T_ref, 0.8),
        D: p.D_ab_ref * Math.pow(Tf / p.T_ref, 1.75)
      };
    }
    return { rho: p.rho_air_ref, mu: p.mu_air_ref, k: p.k_air_ref, D: p.D_ab_ref };
  }

  /* ---------------- drying_model: sistema de EDO ---------------- */
  function dryingModel(t, y, p) {
    const m_w = Math.max(y[0], 1e-12);
    const Tp = y[1];
    const Ta = airTemperature(t, p);
    const air = airProps(Ta, Tp, p, p.use_film_props);

    const X = m_w / p.m_s;
    const D = particleDiameter(m_w, p);
    const A = Math.PI * D * D;

    const aw = p.use_activity ? computeAw(X, p) : 1.0;
    const rho_vs = aw * pSat(Tp) / (p.R_v * Tp);
    const rho_vinf = p.RH * pSat(Ta) / (p.R_v * Ta);

    const Re = air.rho * p.v_air * D / air.mu;
    const Sc = air.mu / (air.rho * air.D);
    const Pr = p.cp_air * air.mu / air.k;
    const Sh = 2 + 0.6 * Math.sqrt(Re) * Math.cbrt(Sc);
    const Nu = 2 + 0.6 * Math.sqrt(Re) * Math.cbrt(Pr);
    let km = Sh * air.D / D;
    const htc = Nu * air.k / D;

    if (p.use_blowing) {
      const denom = Math.max(air.rho - rho_vs, 0.10 * air.rho);
      const BM = Math.min(Math.max((rho_vs - rho_vinf) / denom, 0), 2.0);
      if (BM > 1e-8) km = km * Math.log(1 + BM) / BM;
    }

    let K_tot;
    if (p.use_internal_diff && X < p.X_cr) {
      const D_eff = p.D0w * Math.exp(-p.Ea / (p.Rg * Tp));
      const K_int = 5 * D_eff / (D / 2);
      K_tot = 1 / (1 / km + 1 / K_int);
    } else {
      K_tot = km;
    }

    const f = Math.min(Math.max((X - p.X_eq) / (p.X_cr - p.X_eq), 0), 1);
    const evap = Math.max(K_tot * A * (rho_vs - rho_vinf) * f, 0);

    const m_tot = m_w + p.m_s;
    const cp_p = (m_w * p.cp_w + p.m_s * p.cp_s) / m_tot;
    const dTpdt = (htc * A * (Ta - Tp) - evap * p.lambda_v) / (m_tot * cp_p);
    return [-evap, dTpdt];
  }

  /* ---------------- Integrador Dormand–Prince 5(4) ---------------- */
  const DP = {
    c: [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1],
    a: [
      [],
      [1 / 5],
      [3 / 40, 9 / 40],
      [44 / 45, -56 / 15, 32 / 9],
      [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
      [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
      [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]
    ],
    e: [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40]
  };

  function dpStep(f, t, y, h) {
    const n = y.length, k = [];
    k[0] = f(t, y);
    for (let s = 1; s < 7; s++) {
      const ys = new Array(n);
      for (let i = 0; i < n; i++) {
        let acc = y[i];
        for (let j = 0; j < s; j++) acc += h * DP.a[s][j] * k[j][i];
        ys[i] = acc;
      }
      if (s === 6) {
        // la fila 6 de 'a' es la solución de 5º orden
        k[6] = f(t + h, ys);
        const err = new Array(n);
        for (let i = 0; i < n; i++) {
          let e = 0;
          for (let j = 0; j < 7; j++) e += DP.e[j] * k[j][i];
          err[i] = h * e;
        }
        return { yn: ys, err };
      }
      k[s] = f(t + DP.c[s] * h, ys);
    }
  }

  function integrate(f, t0, tEnd, y0, opt) {
    const rtol = opt.rtol, atol = opt.atol, hmax = opt.hmax;
    let t = t0, y = y0.slice(), h = opt.h0;
    const T = [t], Y = [y.slice()];
    let eventHit = false, te = null, steps = 0;

    while (t < tEnd - 1e-14 && steps < 500000) {
      h = Math.min(h, hmax, tEnd - t);
      const { yn, err } = dpStep(f, t, y, h);
      let en = 0;
      for (let i = 0; i < y.length; i++) {
        const sc = atol[i] + rtol * Math.max(Math.abs(y[i]), Math.abs(yn[i]));
        en = Math.max(en, Math.abs(err[i]) / sc);
      }
      if (!isFinite(en)) { h *= 0.2; continue; } // etapa inválida: reducir paso
      if (en <= 1 || h < 1e-13) {
        yn[0] = Math.max(yn[0], 0); // NonNegative
        if (opt.event) {
          const g0 = opt.event(t, y), g1 = opt.event(t + h, yn);
          if (g0 > 0 && g1 <= 0) { // dirección -1
            let lo = 0, hi = h, yr = yn;
            for (let it = 0; it < 50; it++) {
              const hm = 0.5 * (lo + hi);
              const r = dpStep(f, t, y, hm).yn;
              if (opt.event(t + hm, r) > 0) lo = hm; else { hi = hm; yr = r; }
            }
            yr[0] = Math.max(yr[0], 0);
            t = t + hi; y = yr;
            T.push(t); Y.push(y.slice());
            eventHit = true; te = t;
            break;
          }
        }
        t += h; y = yn; steps++;
        T.push(t); Y.push(y.slice());
        const fac = en === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * Math.pow(en, -0.2)));
        h *= fac;
      } else {
        h *= Math.max(0.2, 0.9 * Math.pow(en, -0.25));
      }
    }
    return { T, Y, eventHit, te, steps };
  }

  /* ---------------- utilidades numéricas ---------------- */
  function gradient(y, t) {
    const n = y.length, g = new Array(n);
    if (n === 1) return [0];
    g[0] = (y[1] - y[0]) / (t[1] - t[0]);
    g[n - 1] = (y[n - 1] - y[n - 2]) / (t[n - 1] - t[n - 2]);
    for (let i = 1; i < n - 1; i++) g[i] = (y[i + 1] - y[i - 1]) / (t[i + 1] - t[i - 1]);
    return g;
  }

  function arrheniusIntegral(t, Tp, X, arr, X_mob) {
    const R = 8.314, n = t.length, Ret = new Array(n);
    const g = t.map((_, i) => {
      const k = arr.A0 * Math.exp(-arr.Ea / (R * Tp[i]));
      const fm = 1 / (1 + Math.pow(X_mob / Math.max(X[i], 1e-6), 2));
      return k * fm;
    });
    let acc = 0; Ret[0] = 1;
    for (let i = 1; i < n; i++) {
      acc += 0.5 * (g[i] + g[i - 1]) * (t[i] - t[i - 1]);
      Ret[i] = Math.exp(-acc);
    }
    return Ret;
  }

  /* ---------------- postprocess ---------------- */
  function postprocess(T, Y, p) {
    const res = {};
    res.t = T.slice();
    res.m_w = Y.map((v) => v[0]);
    res.Tp = Y.map((v) => v[1]);
    res.X = res.m_w.map((m) => m / p.m_s);
    res.D = res.m_w.map((m) => particleDiameter(m, p));
    res.aw = res.X.map((x) => computeAw(x, p));
    res.dXdt = gradient(res.X, res.t);
    res.dmdt = gradient(res.m_w, res.t);
    res.dTdt = gradient(res.Tp, res.t);
    res.Ta_local = res.t.map((tt) => airTemperature(tt, p));
    res.Re = []; res.Sc = []; res.Pr = []; res.Sh = []; res.Nu = [];
    for (let i = 0; i < res.t.length; i++) {
      const a = airProps(res.Ta_local[i], res.Tp[i], p, true);
      const Re = a.rho * p.v_air * res.D[i] / a.mu;
      const Sc = a.mu / (a.rho * a.D);
      const Pr = p.cp_air * a.mu / a.k;
      res.Re.push(Re); res.Sc.push(Sc); res.Pr.push(Pr);
      res.Sh.push(2 + 0.6 * Math.sqrt(Re) * Math.cbrt(Sc));
      res.Nu.push(2 + 0.6 * Math.sqrt(Re) * Math.cbrt(Pr));
    }
    res.Ret_EO = arrheniusIntegral(res.t, res.Tp, res.X, p.arrhenius.EO, p.arrhenius.X_mob);
    res.Ret_AA = arrheniusIntegral(res.t, res.Tp, res.X, p.arrhenius.AA, p.arrhenius.X_mob);
    return res;
  }

  /* ---------------- estimate_powder ---------------- */
  function estimatePowder(p, res, op, tauExit) {
    const c = p.comp, pw = {}, n = res.X.length - 1;
    pw.mdot_feed = op.mdot_feed_Lh * p.rho_feed / 1000; // kg/h
    pw.m_solids_fed = pw.mdot_feed * c.xs;
    pw.m_water_fed = pw.mdot_feed * c.w_agua;
    pw.tau_exit = tauExit;
    pw.X_fin = res.X[n]; pw.Tp_fin = res.Tp[n]; pw.aw_fin = res.aw[n];
    pw.ret_EO = res.Ret_EO[n]; pw.ret_AA = res.Ret_AA[n];
    pw.hum_res = pw.X_fin / (1 + pw.X_fin);
    pw.Tg_dry = p.Tg_dry;
    pw.Tg_fin = tgGT(pw.Tg_dry, pw.X_fin, p.k_gt);

    let cnt = 0, mx = -Infinity;
    for (let i = 0; i <= n; i++) {
      if (res.X[i] < p.sticky_X_max && res.X[i] > p.sticky_X_min) {
        cnt++;
        mx = Math.max(mx, res.Tp[i] - tgGT(p.Tg_dry, res.X[i], p.k_gt));
      }
    }
    pw.sticky_margin_chamber = cnt > 2 ? mx : pw.Tp_fin - pw.Tg_fin;

    const excess = Math.max(0, pw.sticky_margin_chamber - op.sticky_threshold);
    pw.loss_wall = Math.min(0.30, op.loss_wall_base + op.k_stick * excess);
    pw.sticky_chamber = pw.sticky_margin_chamber > op.sticky_threshold;

    pw.m_loss_wall = pw.m_solids_fed * pw.loss_wall;
    pw.m_escape_cyclone = pw.m_solids_fed * (1 - pw.loss_wall) * (1 - op.eta_cyclone);
    pw.m_dry_collected = pw.m_solids_fed * op.eta_cyclone * (1 - pw.loss_wall);
    pw.m_polvo_final = pw.m_dry_collected * (1 + pw.X_fin);
    pw.m_agua_polvo = pw.m_dry_collected * pw.X_fin;
    pw.m_agua_evap = Math.max(pw.m_water_fed - pw.m_solids_fed * pw.X_fin, 0);

    // [C2] PARED = MD + proteína + pectina; NÚCLEO = aceite + vegetal + pulpa + vit C
    pw.wall = (c.x_md + c.x_pv + c.x_pectin) * pw.m_dry_collected;
    pw.core = (c.x_eo + c.x_plant + c.x_mango + c.x_ascorbic) * pw.m_dry_collected;
    pw.ratio = pw.wall / Math.max(pw.core, 1e-12);

    const EE_raw = 0.55 + 0.20 * Math.log(pw.ratio + 0.01) / Math.log(2) - 0.15 * c.x_sugar;
    pw.EE = Math.min(0.85, Math.max(0.30, EE_raw));
    pw.EE_sat = EE_raw >= 0.85;
    pw.activo_enc = pw.EE * pw.core;
    pw.activo_sup = pw.core - pw.activo_enc;

    pw.m_EO_fed = pw.mdot_feed * c.w_eo; // [C1]
    pw.m_AA_fed = pw.mdot_feed * c.w_ascorbic;
    pw.m_EO_enc = pw.m_EO_fed * pw.ret_EO * pw.EE;
    pw.m_AA_enc = pw.m_AA_fed * pw.ret_AA * pw.EE;

    pw.yield_solids = op.eta_cyclone * (1 - pw.loss_wall);
    pw.yield_feed = pw.m_polvo_final / pw.mdot_feed;

    pw.T_storage = op.T_storage;
    pw.stable_storage = (pw.Tg_fin - K0) > op.T_storage + op.dT_stable;

    pw.X_alm = gabX(op.aw_storage, p); // [C12]
    pw.Tg_alm = tgGT(pw.Tg_dry, pw.X_alm, p.k_gt);
    pw.stable_storage_aw = (pw.Tg_alm - K0) > op.T_storage + op.dT_stable;
    pw.event_hit = true;
    return pw;
  }

  /* ---------------- run_single_case ---------------- */
  function runSingleCase(cfgIn, op, opts = {}) {
    const cfg = clone(cfgIn);
    const p = buildP(cfg);
    const warnings = [];

    const V0 = Math.PI / 6 * Math.pow(cfg.D0, 3);
    const rho_mix = 1 / ((1 - p.comp.xs) / cfg.rho_w + p.comp.xs / p.rho_s);
    p.rho_feed = rho_mix;
    p.m_s = p.comp.xs * rho_mix * V0;
    const m_w0 = rho_mix * V0 - p.m_s;
    p.X0_db = m_w0 / p.m_s; // [C3]

    if (p.X_cr >= p.X0_db) {
      warnings.push(`X_cr (${p.X_cr.toFixed(2)}) ≥ X0 base seca (${p.X0_db.toFixed(2)}): no habrá período de velocidad constante ni encogimiento.`);
    }

    const y0 = [m_w0, cfg.Tp0];
    const t0 = performance.now();
    const sol = integrate((t, y) => dryingModel(t, y, p), 0, cfg.tau_total, y0, {
      rtol: opts.rtol || 1e-6,
      atol: [Math.max(m_w0 * (opts.rtol || 1e-6) * 1e-3, 1e-20), opts.rtol || 1e-6],
      hmax: 0.5,
      h0: 1e-6,
      event: cfg.use_exit_event ? (t, y) => y[0] / p.m_s - p.X_target : null
    });
    const elapsed = performance.now() - t0;
    const tauExit = sol.T[sol.T.length - 1];

    const res = postprocess(sol.T, sol.Y, p);
    const powder = estimatePowder(p, res, op, tauExit);
    powder.event_hit = sol.eventHit; // [C11]

    if (!sol.eventHit) {
      warnings.push(`La partícula no alcanzó X_target = ${p.X_target.toFixed(2)} dentro de τ_total (X_fin = ${powder.X_fin.toFixed(3)} a t = ${tauExit.toFixed(1)} s).`);
    }
    if (powder.EE_sat) {
      warnings.push('La eficiencia de encapsulación (EE) está en el tope del modelo (85 %): no discrimina entre condiciones [REVISAR].');
    }
    return { p, res, powder, op: clone(op), elapsed, tauExit, eventHit: sol.eventHit, te: sol.te, steps: sol.steps, warnings };
  }

  /* ---------------- un punto del barrido w_md × T_aire ---------------- */
  function sweepPoint(cfgBase, op, wmd, TaC) {
    const cfg = clone(cfgBase);
    cfg.w_md = wmd;
    cfg.w_juice = 1 - cfg.w_md - cfg.w_plant - cfg.w_pv - cfg.w_eo;
    cfg.T_air = TaC + K0;
    const r = runSingleCase(cfg, op);
    const pw = r.powder;
    return {
      wmd, TaC,
      EE: 100 * pw.EE,
      Tg_fin: pw.Tg_fin - K0,
      Yield: 100 * pw.yield_solids,
      Powder: 1000 * pw.m_polvo_final,
      StickyM: pw.sticky_margin_chamber,
      Stable: pw.stable_storage ? 1 : 0,
      RetEO: 100 * pw.ret_EO,
      RetAA: 100 * pw.ret_AA,
      TauExit: r.tauExit,
      Tpmax: Math.max(...r.res.Tp) - K0,
      Hit: r.eventHit
    };
  }

  /* ---------------- reporte de texto (print_report) ---------------- */
  function reportText(r) {
    const p = r.p, pw = r.powder, res = r.res, op = r.op;
    const L = [];
    const f = (v, d = 1) => (isFinite(v) ? v.toFixed(d) : '—');
    L.push('==========================================================');
    L.push(' REPORTE — SECADO + POLVO MICROENCAPSULADO');
    L.push('==========================================================');
    L.push('FORMULACIÓN');
    L.push(`  Jugo de mango (feed)    : ${f(100 * p.w_juice, 2)} %`);
    L.push(`  Material vegetal (feed) : ${f(100 * p.w_plant, 2)} %`);
    L.push(`  Maltodextrina (feed)    : ${f(100 * p.w_md, 2)} %`);
    L.push(`  Sólidos en feed (xs)    : ${f(p.comp.xs, 3)} kg/kg feed`);
    L.push(`  X0 base seca            : ${f(p.X0_db, 3)} kg agua/kg sólido`);
    L.push(`  Relación pared:núcleo   : ${f(pw.ratio, 2)} : 1`);
    L.push('');
    L.push('CONDICIONES');
    L.push(`  T aire (zona caliente)  : ${f(p.T_air - K0)} °C`);
    L.push(`  T aire (salida)         : ${f(p.T_air_exit - K0)} °C`);
    L.push(`  τ_hot / τ_cool          : ${f(p.tau_hot)} / ${f(p.tau_cool)} s`);
    L.push(`  X_target salida         : ${f(p.X_target, 2)}`);
    L.push(`  D0                      : ${f(p.D0 * 1e6)} µm`);
    L.push('');
    L.push('MODELO DE GOTA');
    L.push(`  Residencia efectiva     : ${f(pw.tau_exit, 2)} s`);
    if (!pw.event_hit) L.push(`  [!] No alcanzó X_target: X_fin=${f(pw.X_fin, 3)} a t=${f(pw.tau_exit)} s`);
    L.push(`  X inicial / X_fin       : ${f(res.X[0], 3)} / ${f(pw.X_fin, 3)}`);
    L.push(`  Tp_max / Tp al salir    : ${f(Math.max(...res.Tp) - K0)} / ${f(pw.Tp_fin - K0)} °C`);
    L.push(`  D inicial / D final     : ${f(res.D[0] * 1e6)} / ${f(res.D[res.D.length - 1] * 1e6)} µm`);
    L.push(`  aw final                : ${f(pw.aw_fin, 3)}`);
    L.push('');
    L.push('BALANCE (1 h)');
    L.push(`  Alimentación            : ${f(1000 * pw.mdot_feed)} g/h`);
    L.push(`  Sólidos en feed         : ${f(1000 * pw.m_solids_fed)} g/h`);
    L.push(`  Agua evaporada          : ${f(1000 * pw.m_agua_evap)} g/h`);
    L.push(`  Pérdida en pared        : ${f(100 * pw.loss_wall)} % -> ${f(1000 * pw.m_loss_wall)} g/h`);
    L.push(`  Escape ciclón           : ${f(1000 * pw.m_escape_cyclone)} g/h`);
    L.push(`  Sólidos en polvo        : ${f(1000 * pw.m_dry_collected)} g/h`);
    L.push(`  Agua en polvo (${f(100 * pw.hum_res)} %)   : ${f(1000 * pw.m_agua_polvo)} g/h`);
    L.push(`  POLVO COLECTADO         : ${f(1000 * pw.m_polvo_final)} g/h`);
    L.push('');
    L.push('RENDIMIENTO');
    L.push(`  Rendimiento s/ sólidos  : ${f(100 * pw.yield_solids)} %`);
    L.push(`  Rendimiento s/ feed     : ${f(100 * pw.yield_feed)} %`);
    L.push(`  EE                      : ${f(100 * pw.EE)} %${pw.EE_sat ? '  [!] en el tope del modelo (no informativa)' : ''}`);
    L.push('');
    L.push('RETENCIÓN TÉRMICA (Arrhenius)');
    L.push(`  Aceite esencial         : ${f(100 * pw.ret_EO)} % (${f(1000 * pw.m_EO_enc, 3)} g/h encaps.)`);
    L.push(`  Ácido ascórbico         : ${f(100 * pw.ret_AA)} % (${f(1000 * pw.m_AA_enc, 4)} g/h encaps.)`);
    L.push('');
    L.push(`ESTABILIDAD (k_gt=${f(p.k_gt)}, ventana pegajosidad X en [${f(p.sticky_X_min, 2)}, ${f(p.sticky_X_max, 2)}])`);
    L.push(`  Tg seca / Tg(X_fin)     : ${f(pw.Tg_dry - K0)} / ${f(pw.Tg_fin - K0)} °C`);
    L.push(`  Tp−Tg máx en cámara     : ${f(pw.sticky_margin_chamber)} °C (umbral=${op.sticky_threshold})  ${pw.sticky_chamber ? '[!] > umbral' : '[OK] ≤ umbral'}`);
    L.push(`  ${pw.stable_storage ? '[OK] Estable con X_fin (criterio original)' : '[!] Colapso con X_fin (criterio original)'}`);
    L.push(`  Almacenamiento a aw=${f(op.aw_storage, 2)}: X=${f(pw.X_alm, 3)}, Tg=${f(pw.Tg_alm - K0)} °C -> ${pw.stable_storage_aw ? '[OK]' : '[!] Tg insuficiente'}`);
    L.push('==========================================================');
    return L.join('\n');
  }

  return {
    K0, clone, defaultConfig, defaultOp, buildP, runSingleCase, sweepPoint,
    computeAw, gabX, tgGT, airTemperature, pSat, reportText, integrate
  };
})();

if (typeof module !== 'undefined') module.exports = Model;
