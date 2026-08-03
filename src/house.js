/* ============================================================================
   house.js — the building itself.   window.HOUSE

   Assembles PLAN + B (builders) + FURN (furniture) into three stacked levels.

   Conventions (match plan.js / builders.js / furniture.js):
     - 1 world unit = 1 foot, Y up, X 0..30 (plot width), Z 0..60 (plot depth).
     - Levels:  ground floor  y = PLAN.Y.plinth   (2.0)
                first  floor  y = PLAN.Y.ffFloor  (14.5)
                roof terrace  y = PLAN.Y.roof     (26.5)
     - Finished floor surface sits 0.10 ft above the structural level; loose
       furniture is therefore placed at level + FIN.
     - Coplanar surfaces are always offset by >= 0.02 ft to avoid z-fighting.
   ========================================================================== */
(function () {
  'use strict';

  const PI = Math.PI;
  const FIN = 0.10;            /* thickness of the floor finish plate       */

  const LEVEL_Y = (function () {
    const P = window.PLAN;
    return P
      ? { ground: P.Y.plinth, first: P.Y.ffFloor, roof: P.Y.roof }
      : { ground: 2.0, first: 14.5, roof: 26.5 };
  })();

  /* ==========================================================================
     tiny helpers
     ========================================================================== */
  const M = () => B.mats();

  function box(w, h, d, mat, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function strut(p1, p2, r, mat) {
    const d = new THREE.Vector3().subVectors(p2, p1);
    const len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    m.position.copy(p1).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    m.castShadow = true;
    return m;
  }

  const cxOf = (r) => (r.x1 + r.x2) / 2;
  const czOf = (r) => (r.z1 + r.z2) / 2;
  const inset = (r, d) => ({ x1: r.x1 + d, z1: r.z1 + d, x2: r.x2 - d, z2: r.z2 - d });

  /* ---- a cornice / string-course run along one edge of the building -------
     `out` is the outward side: 'N' = -Z (street), 'S' = +Z, 'W' = -X, 'E' = +X.
     Implemented with B.band on a thin rectangle so the box only ever grows
     `proj` beyond the wall face and `inn` back into the solid slab.        */
  function bandRun(a, b, out, y, h, proj, inn, mat) {
    let rect;
    if (out === 'N') rect = { x1: a[0], z1: a[1], x2: b[0], z2: a[1] + inn };
    else if (out === 'S') rect = { x1: a[0], z1: a[1] - inn, x2: b[0], z2: a[1] };
    else if (out === 'W') rect = { x1: a[0], z1: a[1], x2: a[0] + inn, z2: b[1] };
    else rect = { x1: a[0] - inn, z1: a[1], x2: a[0], z2: b[1] };
    if (rect.x2 < rect.x1) { const t = rect.x1; rect.x1 = rect.x2; rect.x2 = t; }
    if (rect.z2 < rect.z1) { const t = rect.z1; rect.z1 = rect.z2; rect.z2 = t; }
    return B.band(rect, y, h, proj, mat || M().stoneTrim);
  }

  /* ---- opening sanity ------------------------------------------------------
     B.wall punches openings as holes in an extruded shape; a hole that runs
     off the end of the wall produces an untriangulatable polygon, and two
     holes that OVERLAP make Earcut emit a self-intersecting triangulation
     (it does not throw) — the panel between them renders torn. PLAN is
     read-only, so anything that does not fit is slid back inside the wall;
     if that makes holes collide the run is respaced evenly, and whatever
     still cannot be placed is dropped.                                      */
  function safeOpenings(a, b, openings) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const EPS = 1e-6;                    /* holes may touch, never overlap    */
    const src = (openings || []).filter((o) => {
      if (o.w + 0.4 > L) { console.warn('[HOUSE] opening too wide for wall, dropped', o); return false; }
      return true;
    });
    if (!src.length) return [];

    const clamp = (o, at) => Math.min(Math.max(at, 0.2 + o.w / 2), L - 0.2 - o.w / 2);
    const apart = (i, j, ats) => Math.abs(ats[j] - ats[i]) >= (src[i].w + src[j].w) / 2 - EPS;
    /* every hole inside the wall and clear of every other hole? */
    const clean = (ats) => src.every((o, i) => {
      if (Math.abs(clamp(o, ats[i]) - ats[i]) > EPS) return false;
      for (let j = i + 1; j < src.length; j++) if (!apart(i, j, ats)) return false;
      return true;
    });

    /* 1 — planned positions, strays pulled back inside the wall */
    let ats = src.map((o) => clamp(o, o.at));

    /* 2 — clamping collided two holes: respace the run evenly instead */
    if (!clean(ats)) {
      const even = src.map((o, i) => (L * (i + 1)) / (src.length + 1));
      if (clean(even)) {
        ats = even;
      } else {
        /* 3 — last resort: keep what fits in order, drop the rest */
        const kept = [], kAt = [];
        src.forEach((o, i) => {
          const at = ats[i];
          const ok = kept.every((p, k) => Math.abs(kAt[k] - at) >= (o.w + p.w) / 2 - EPS);
          if (ok) { kept.push(o); kAt.push(at); }
          else console.warn('[HOUSE] opening overlaps a neighbour, dropped', o);
        });
        return kept.map((o, k) => (kAt[k] === o.at ? o : Object.assign({}, o, { at: kAt[k] })));
      }
    }
    return src.map((o, i) => (ats[i] === o.at ? o : Object.assign({}, o, { at: ats[i] })));
  }

  /* ---- contrasting inlay border inside a floor plate ---------------------- */
  function borderRing(r, y, mat, w, ins) {
    const g = new THREE.Group();
    const R = inset(r, ins);
    const yy = y + FIN + 0.01;          /* centre; sits just proud of the plate */
    const h = 0.06;
    const W = R.x2 - R.x1, D = R.z2 - R.z1;
    if (W <= 2 * w || D <= 2 * w) return g;
    g.add(box(W, h, w, mat, (R.x1 + R.x2) / 2, yy, R.z1 + w / 2));
    g.add(box(W, h, w, mat, (R.x1 + R.x2) / 2, yy, R.z2 - w / 2));
    g.add(box(w, h, D - 2 * w, mat, R.x1 + w / 2, yy, (R.z1 + R.z2) / 2));
    g.add(box(w, h, D - 2 * w, mat, R.x2 - w / 2, yy, (R.z1 + R.z2) / 2));
    g.traverse((o) => { o.castShadow = false; o.receiveShadow = true; });
    return g;
  }

  /* ---- rusticated quoin stack at a building corner ------------------------
     (x,z) is the corner; sx / sz point into the building.                   */
  function quoins(x, z, y0, y1, sx, sz, mat) {
    const g = new THREE.Group();
    const long = 2.1, short = 1.15, t = 0.3, h = 1.05;
    let i = 0;
    for (let y = y0; y + h <= y1 - 0.05; y += h, i++) {
      const wide = i % 2 === 0;
      const w = wide ? long : short;
      const d = wide ? short : long;
      g.add(box(w, h - 0.05, d, mat || M().stone,
        x + sx * (w / 2 - t), y + (h - 0.05) / 2, z + sz * (d / 2 - t)));
    }
    return g;
  }

  /* ---- flat pilaster applied to a facade ---------------------------------
     face: 'N' | 'S' | 'W' | 'E' — the direction the pilaster faces.         */
  function pilaster(x, z, y0, h, w, proj, face, mat) {
    const g = new THREE.Group();
    const m = mat || M().stoneTrim;
    const alongX = (face === 'N' || face === 'S');
    const s = (face === 'N' || face === 'W') ? -1 : 1;
    const sw = alongX ? w : proj, sd = alongX ? proj : w;
    const off = s * proj / 2;
    const px = alongX ? x : x + off;
    const pz = alongX ? z + off : z;
    /* base */
    g.add(box(sw + 0.35, 0.7, sd + 0.35, m, px, y0 + 0.35, pz));
    /* shaft */
    g.add(box(sw, h - 1.6, sd, m, px, y0 + 0.7 + (h - 1.6) / 2, pz));
    /* capital */
    g.add(box(sw + 0.3, 0.35, sd + 0.3, m, px, y0 + h - 0.72, pz));
    g.add(box(sw + 0.5, 0.28, sd + 0.5, m, px, y0 + h - 0.4, pz));
    /* a small brass rosette on the shaft */
    const ro = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12), M().brass);
    ro.rotation.x = PI / 2;
    if (alongX) ro.position.set(px, y0 + h * 0.72, pz + s * (proj / 2 + 0.03));
    else { ro.rotation.z = PI / 2; ro.rotation.x = 0; ro.position.set(px + s * (proj / 2 + 0.03), y0 + h * 0.72, pz); }
    ro.castShadow = true;
    g.add(ro);
    return g;
  }

  /* ---- carved stone corbel / bracket carrying the jharoka -----------------
     Springs from the facade plane z = zFace and reaches out toward -Z.      */
  function corbel(xc, yBottom, zFace, width, H, P, mat) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0, H);
    s.lineTo(P, H);
    s.lineTo(P, H - 0.42);
    s.quadraticCurveTo(P * 0.62, H - 0.72, P * 0.48, H * 0.46);
    s.quadraticCurveTo(P * 0.40, 0.28, 0, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 14, steps: 1 });
    const m = new THREE.Mesh(geo, mat || M().stone);
    m.rotation.y = PI / 2;
    m.position.set(xc - width / 2, yBottom, zFace);
    m.castShadow = true;
    m.receiveShadow = true;
    const g = new THREE.Group();
    g.add(m);
    /* volute scrolls on both cheeks */
    for (const sx of [-1, 1]) {
      const v = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 8, 18, PI * 1.6), M().stoneTrim);
      v.rotation.y = PI / 2;
      v.position.set(xc + sx * (width / 2 + 0.02), yBottom + H * 0.42, zFace - P * 0.42);
      v.castShadow = true;
      g.add(v);
    }
    /* top pad the slab lands on */
    g.add(box(width + 0.45, 0.26, P + 0.2, M().stoneTrim, xc, yBottom + H + 0.13, zFace - P / 2 + 0.1));
    return g;
  }

  /* ---- glazed lantern over the atrium ------------------------------------ */
  function skylight(rect, y) {
    const m = M();
    const g = new THREE.Group();
    const t = 0.55, kerbH = 1.25;
    const x1 = rect.x1 - t, x2 = rect.x2 + t, z1 = rect.z1 - t, z2 = rect.z2 + t;
    /* kerb */
    g.add(box(x2 - x1, kerbH, t, m.stoneTrim, (x1 + x2) / 2, y + kerbH / 2, z1 + t / 2));
    g.add(box(x2 - x1, kerbH, t, m.stoneTrim, (x1 + x2) / 2, y + kerbH / 2, z2 - t / 2));
    g.add(box(t, kerbH, z2 - z1 - 2 * t, m.stoneTrim, x1 + t / 2, y + kerbH / 2, (z1 + z2) / 2));
    g.add(box(t, kerbH, z2 - z1 - 2 * t, m.stoneTrim, x2 - t / 2, y + kerbH / 2, (z1 + z2) / 2));
    /* moulded eaves */
    g.add(box(x2 - x1 + 0.8, 0.22, z2 - z1 + 0.8, m.stoneTrim,
      (x1 + x2) / 2, y + kerbH + 0.11, (z1 + z2) / 2));

    /* hipped glass roof — a four-sided pyramid, rotated so its edges run
       parallel to the plot axes */
    const side = Math.max(x2 - x1, z2 - z1) + 0.8;
    const rad = side / Math.SQRT2;
    const hgt = 3.4;
    const base = y + kerbH + 0.22;
    const glassMat = m.glass;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, hgt, 4), glassMat);
    cone.rotation.y = PI / 4;
    cone.position.set((x1 + x2) / 2, base + hgt / 2, (z1 + z2) / 2);
    cone.castShadow = false;            /* let the sun through into the atrium */
    cone.receiveShadow = false;
    cone.userData.isGlass = true;
    g.add(cone);

    /* brass hip ribs + finial */
    const apex = new THREE.Vector3((x1 + x2) / 2, base + hgt, (z1 + z2) / 2);
    const hs = side / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(strut(new THREE.Vector3(apex.x + sx * hs, base, apex.z + sz * hs), apex, 0.07, m.brass));
    }
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.13, 1.5, 10), m.brass);
    fin.position.set(apex.x, apex.y + 0.75, apex.z);
    fin.castShadow = true;
    g.add(fin);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), m.brass);
    ball.position.set(apex.x, apex.y + 1.55, apex.z);
    ball.castShadow = true;
    g.add(ball);
    return g;
  }

  /* ==========================================================================
     furniture bridge — every FURN entry is called with its documented
     signature, but wrapped so a missing or throwing piece can never take the
     whole build down.
     ========================================================================== */
  const ALIAS = { console: 'dresser', seating: 'outdoorSeating' };

  function F(target, name, args) {
    const FU = window.FURN;
    if (!FU) return null;
    const fn = FU[name] || FU[ALIAS[name]];
    if (typeof fn !== 'function') { console.warn('[HOUSE] FURN.' + name + ' missing'); return null; }
    let o = null;
    try { o = fn.apply(null, args); } catch (e) { console.warn('[HOUSE] FURN.' + name + ' failed', e); return null; }
    if (!o || !o.isObject3D) return null;
    o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty() || !isFinite(b.min.x) || !isFinite(b.max.y) || !isFinite(b.max.z)) {
      console.warn('[HOUSE] FURN.' + name + ' produced no finite geometry');
      return null;
    }
    o.userData.furniture = name;
    if (target) target.add(o);
    return o;
  }

  /* scale a world-placed piece about its own anchor point (used to shrink the
     cars by a hair so their bumpers clear the arcade columns) */
  function shrinkAbout(obj, s, x, y, z) {
    const w = new THREE.Group();
    w.add(obj);
    w.scale.setScalar(s);
    w.position.set(x * (1 - s), y * (1 - s), z * (1 - s));
    return w;
  }

  /* ==========================================================================
     floor finishes
     ========================================================================== */
  function floorMaterial(def) {
    const m = M();
    if (def.kind === 'wet') return m.tile;
    if (def.kind === 'open') return m.pavers;
    if (def.kind === 'service') return m.marble;
    if (def.kind === 'circulation') return m.marble;
    if (/Bedroom|Master Bedroom|Study|Dressing/.test(def.n)) return m.woodFloor;
    return m.marbleWarm;
  }

  function floorFor(def, y, level, into) {
    const m = M();
    const r = { x1: def.x1, z1: def.z1, x2: def.x2, z2: def.z2 };
    const plate = B.floorPlate(r, y + 0.02, floorMaterial(def));
    plate.castShadow = false;
    into.add(plate);
    if (def.n === 'Entrance Lobby' || def.n === 'TV Lounge & Dining') {
      into.add(borderRing(r, y, m.mosaic, 0.55, 0.75));
      into.add(borderRing(r, y, m.marbleDark, 0.16, 1.55));
    } else if (def.kind === 'circulation') {
      into.add(borderRing(r, y, m.marbleDark, 0.4, 0.6));
    }
    return plate;
  }

  /* ==========================================================================
     BUILD
     ========================================================================== */
  function build() {
    const P = window.PLAN;
    const Y = P.Y, T = P.T, ENV = P.ENV, ATRIUM = P.ATRIUM;
    const m = M();

    const group = new THREE.Group();
    group.name = 'house';

    const levels = { ground: new THREE.Group(), first: new THREE.Group(), roof: new THREE.Group() };
    const shell = { ground: new THREE.Group(), first: new THREE.Group(), roof: new THREE.Group() };
    const furniture = { ground: new THREE.Group(), first: new THREE.Group(), roof: new THREE.Group() };
    ['ground', 'first', 'roof'].forEach((k) => {
      levels[k].name = 'level-' + k;
      shell[k].name = 'shell-' + k;
      furniture[k].name = 'furniture-' + k;
      levels[k].add(shell[k]);
      levels[k].add(furniture[k]);
      group.add(levels[k]);
    });

    const rooms = [];
    function addRoom(level, def, y, mesh) {
      const rect = { x1: def.x1, z1: def.z1, x2: def.x2, z2: def.z2 };
      const o = {
        name: def.n, level: level, area: P.areaOf(rect), kind: def.kind,
        note: def.note || '', cx: cxOf(rect), cz: czOf(rect), y: y,
        rect: rect, mesh: mesh,
      };
      if (mesh) { mesh.userData.room = o; mesh.userData.isRoomFloor = true; }
      rooms.push(o);
      return o;
    }

    /* the stair core actually used: the plan core is 10 ft wide, the flights
       only need the eastern 7 ft, which leaves a 3 ft gallery along x = 20 so
       the first-floor dressing-room door has something to stand on. */
    const CORE = { x1: 23, z1: 21.3, x2: 30, z2: 36 };
    const CORE_MIRROR = CORE.x1 + CORE.x2;      /* mirror plane x = 26.5      */
    const STAIR_VOID = { x1: 23.2, z1: 26.6, x2: 29.6, z2: 34.4 };

    function flight(yFrom, yTo) {
      /* B.stair always runs its up-flight along the x1 half; mirroring in X
         puts it against the party wall so you enter the core, turn right and
         climb — the door in PLAN.WALLS sits on the x = 20 side. */
      const w = new THREE.Group();
      w.add(B.stair(CORE, yFrom, yTo, { rail: 'iron' }));
      w.scale.x = -1;
      w.position.x = CORE_MIRROR;
      return w;
    }

    /* ======================================================================
       GROUND FLOOR
       ====================================================================== */
    const G = levels.ground;
    const gy = Y.plinth;

    /* ---- raised plinth: envelope + 1 ft skirt front and rear ------------- */
    const PL = { x1: 0, z1: ENV.z1 - 1, x2: 30, z2: ENV.z2 + 0.5 };
    G.add(box(PL.x2 - PL.x1, 1.78, PL.z2 - PL.z1, m.stone,
      cxOf(PL), 0.89, czOf(PL)));
    G.add(B.band(PL, 0.0, 0.42, 0.18, m.stone));                 /* base course */
    G.add(B.band(PL, 1.75, 0.25, 0.35, m.stoneTrim));            /* moulded coping */

    /* ---- three entrance steps, on the pedestrian walk -------------------
       Aligned on the wicket-gate path that site.js paves at x 15.25..18.75,
       so the two porch bays and the 12 ft vehicle gate stay clear.        */
    (function steps() {
      const w = 3.0, cx = 16.5, rise = gy / 3, tread = 1.15;
      for (let i = 0; i < 3; i++) {
        const top = rise * (i + 1);            /* i = 0 is the lowest, widest step */
        const z1 = PL.z1 - tread * (3 - i);
        G.add(box(w + (2 - i) * 0.5, top, tread, m.stoneTrim, cx, top / 2, z1 + tread / 2));
      }
      /* cheek walls */
      for (const s of [-1, 1]) {
        G.add(box(0.45, gy + 0.15, 3.45, m.stone, cx + s * (w / 2 + 0.5), (gy + 0.15) / 2, PL.z1 - 1.72));
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), m.stoneTrim);
        ball.position.set(cx + s * (w / 2 + 0.5), gy + 0.42, PL.z1 - 3.2);
        ball.castShadow = true;
        G.add(ball);
      }
    })();

    /* ---- driveway ramp: grade up to the porch plinth ----------------------
       A stone wedge across the vehicle gate opening (leaves hinge at x = 1.2 /
       13.2), kept inside the pots that line the drive at x = 1.35 / 13.35, so
       the two cars in the porch can actually reach the street.            */
    (function driveRamp() {
      const rx1 = 2.3, rx2 = 12.4, rz2 = PL.z1 + 0.05;
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(rz2, 0);
      s.lineTo(rz2, gy);
      s.closePath();
      const wedge = new THREE.Mesh(
        new THREE.ExtrudeGeometry(s, { depth: rx2 - rx1, bevelEnabled: false, steps: 1 }), m.stone);
      wedge.rotation.y = -PI / 2;        /* local +X -> world +Z, local +Z -> world -X */
      wedge.position.set(rx2, 0, 0);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      G.add(wedge);
    })();

    /* ---- floors ---------------------------------------------------------- */
    P.ROOMS.ground.forEach((def) => {
      const y = def.n === 'Rear Court (OTS)' ? Y.grade : gy;
      const plate = floorFor(def, y, 'ground', G);
      addRoom('ground', def, y, plate);
    });

    /* ---- walls ----------------------------------------------------------- */
    P.WALLS.ground.forEach((w) => {
      shell.ground.add(B.wall(w.a, w.b, gy, Y.gfWall, w.t, safeOpenings(w.a, w.b, w.o), { ext: !!w.ext }));
    });

    /* ---- the porch front is an open arcade, not a wall -------------------- */
    shell.ground.add(B.arcade([0, ENV.z1], [14, ENV.z1], gy, Y.gfWall, 2, { r: 0.5, t: 0.8, order: 'fluted' }));

    /* ---- main entrance: carved surround + chhajja hood --------------------
       Layered strictly one above the other so nothing interpenetrates:
       pilasters 2.0-11.6 | lintel 11.6-12.1 | brackets 12.1-12.6 |
       hood 12.6-12.94 | mosaic band 12.96-13.46 (porch ceiling is 13.5).   */
    (function entrance() {
      const dx = 10, dz = 22, face = dz - T.ext / 2;      /* porch side of the wall */
      const g = new THREE.Group();
      /* pilasters: shaft + capital top out at y = 11.34 */
      g.add(pilaster(dx - 3.15, face, gy, 9.6, 0.95, 0.42, 'N'));
      g.add(pilaster(dx + 3.15, face, gy, 9.6, 0.95, 0.42, 'N'));
      /* keystone straddling the crown of the arch (arch crowns at y = 11.0) */
      g.add(box(0.78, 0.99, 0.5, m.stoneTrim, dx, 10.845, face - 0.2));
      /* lintel band, 11.34 -> 11.90 */
      g.add(box(7.3, 0.56, 0.62, m.stoneTrim, dx, 11.62, face - 0.31));
      /* brackets over the pilasters, 11.90 -> 12.40 */
      for (const s of [-1, 1]) {
        g.add(box(0.95, 0.5, 1.3, m.stoneTrim, dx + s * 3.15, 12.15, face - 0.65));
      }
      /* chhajja hood, 12.40 -> 12.74 */
      g.add(box(7.5, 0.34, 2.5, m.stoneTrim, dx, 12.57, face - 1.25));
      /* mosaic tympanum band above the hood, 12.76 -> 13.36 */
      g.add(box(6.6, 0.6, 0.12, m.mosaic, dx, 13.06, face - 0.06));
      G.add(g);
    })();

    /* ---- stair, ground flight -------------------------------------------- */
    G.add(flight(gy, Y.ffFloor));

    /* ---- first-floor slab (= ground ceiling) ------------------------------ */
    G.add(B.slab(ENV, Y.ffFloor, 1.0, m.concrete, [ATRIUM, STAIR_VOID]));
    /* 3 ft cantilever forward for the jharoka */
    G.add(B.slab({ x1: 14, z1: 3, x2: 30, z2: ENV.z1 }, Y.ffFloor, 1.0, m.concrete));

    /* ---- carved corbels carrying the jharoka -----------------------------
       They spring from just above the window hoods that B.wall puts on the
       drawing-room windows (those sit at y 11.85..12.15), so nothing clashes. */
    (function jharokaBrackets() {
      const zFace = ENV.z1 - T.ext / 2;
      /* moulded band the brackets stand on, 12.16 -> 12.40 */
      G.add(bandRun([14, ENV.z1], [30, ENV.z1], 'N', 12.16, 0.24, 0.2, 0.4, m.stoneTrim));
      [15.6, 20.0, 24.4, 28.8].forEach((x) => {
        G.add(corbel(x, 12.42, zFace, 1.1, 1.08, 2.7, m.stone));
      });
    })();

    /* ---- facade enrichment -------------------------------------------------
       Trim is parented to the level it belongs to so the dollhouse / storey
       views strip it away with the storey it decorates.                    */
    (function facade() {
      /* string course at first-floor level (buried inside the slab, so only
         the projecting rim is ever visible) */
      G.add(bandRun([0, ENV.z1], [30, ENV.z1], 'N', 13.6, 0.55, 0.34, 0.5));
      G.add(bandRun([0, ENV.z2], [30, ENV.z2], 'S', 13.6, 0.55, 0.34, 0.5));
      /* pilasters on the drawing-room facade: the two outer ones are narrow
         strips that die exactly against the window hoods (x 14.7 / 29.3). */
      const zG = ENV.z1 - T.ext / 2;
      G.add(pilaster(14.35, zG, gy, Y.gfWall, 0.68, 0.4, 'N'));
      G.add(pilaster(22.00, zG, gy, Y.gfWall, 1.20, 0.44, 'N'));
      G.add(pilaster(29.65, zG, gy, Y.gfWall, 0.68, 0.4, 'N'));
      /* deep cornice at roof level */
      const FLg = levels.first;
      FLg.add(bandRun([14, 3], [30, 3], 'N', 25.55, 0.7, 0.45, 0.55));
      FLg.add(bandRun([0, ENV.z2], [22, ENV.z2], 'S', 25.55, 0.7, 0.45, 0.55));
      FLg.add(bandRun([0, ENV.z1], [0, ENV.z2], 'W', 25.55, 0.7, 0.45, 0.55));
      FLg.add(bandRun([30, 3], [30, ENV.z2], 'E', 25.55, 0.7, 0.45, 0.55));
      /* rusticated quoins on the two jharoka corners — the signature corner.
         They stop at 24.2, just under the first-floor window hoods.        */
      FLg.add(quoins(14, 3, Y.ffFloor, 24.2, 1, 1));
      FLg.add(quoins(30, 3, Y.ffFloor, 24.2, -1, 1));
    })();

    /* ---- ground-floor furniture ------------------------------------------ */
    (function groundFurniture() {
      const fg = furniture.ground, fy = gy + FIN;

      /* two cars in the porch (shrunk 6% so bumpers clear the arcade) */
      [[3.4, 0x1b3a5c], [10.2, 0x6d2b2b]].forEach(([x, col]) => {
        const c = F(null, 'car', [x, 14.4, fy, PI, col]);
        if (c) fg.add(shrinkAbout(c, 0.94, x, fy, 14.4));
      });

      /* TV lounge & dining: media wall on the party wall, seating facing it,
         dining table under the atrium void */
      F(fg, 'tvUnit', [1.65, 36.2, fy, PI / 2]);
      F(fg, 'sofaSet', [8.6, 36.2, fy, -PI / 2]);
      F(fg, 'rug', [16.3, 36.0, fy, 6.2, 10.0, 0]);
      F(fg, 'diningSet', [16.3, 36.0, fy, 0, 6]);
      F(fg, 'plant', [1.9, 31.2, fy, 1.05]);
      /* the atrium chandelier hangs from the skylight lantern on a long brass
         drop rod and falls through the first-floor void into the lounge */
      (function () {
        const yTop = Y.roof + 4.8, yHang = 22.0;   /* springs from the lantern apex */
        fg.add(box(0.14, yTop - yHang, 0.14, m.brass, 10.0, (yTop + yHang) / 2, 36.0));
        F(fg, 'chandelier', [10.0, 36.0, yHang, 1.55]);
      })();

      /* drawing room */
      F(fg, 'sofaSet', [22.0, 14.4, fy, PI]);
      F(fg, 'wallArt', [30 - T.party / 2, 14.4, fy, -PI / 2, 4.2, 3.0]);
      F(fg, 'chandelier', [22.0, 14.0, Y.gfCeil, 1.05]);
      F(fg, 'plant', [15.2, 20.2, fy, 0.95]);

      /* entrance lobby — the only free wall is the corner beside the cased
         opening into the lounge, so the console is a narrow one */
      F(fg, 'console', [18.4, 28.9, fy, PI, 2.4]);
      F(fg, 'wallArt', [18.4, 30 - T.int / 2, fy, PI, 2.0, 1.6]);
      F(fg, 'plant', [7.3, 23.3, fy, 1.0]);
      F(fg, 'pendant', [13.0, 26.0, Y.gfCeil, 1.15]);

      /* kitchen, pantry, store, baths */
      F(fg, 'kitchen', [{ x1: 20.4, z1: 42.4, x2: 29.6, z2: 53.6 }, fy, {}]);
      F(fg, 'bookcase', [29.0, 39.0, fy, -PI / 2, 5.0]);    /* pantry shelving */
      F(fg, 'bookcase', [3.0, 29.1, fy, PI, 4.6]);          /* store shelving  */
      F(fg, 'bathFit', [{ x1: 0.4, z1: 22.4, x2: 5.6, z2: 26.6 }, fy, { shower: false }]);
      F(fg, 'bathFit', [{ x1: 14.4, z1: 42.4, x2: 19.6, z2: 53.6 }, fy, {}]);

      /* bedroom 1 (guest suite) — headboard against the party wall, wardrobe
         clear of the bath door at z = 48, dresser clear of the rear window */
      F(fg, 'bed', [4.0, 48.6, fy, PI / 2, 'double']);
      F(fg, 'wardrobe', [12.6, 44.5, fy, -PI / 2, 4.2]);
      F(fg, 'dresser', [10.8, 52.775, fy, PI, 4.4]);
      F(fg, 'plant', [1.4, 52.6, fy, 0.9]);
    })();

    /* ======================================================================
       FIRST FLOOR
       ====================================================================== */
    const FL = levels.first;
    const fy0 = Y.ffFloor;

    /* ---- floors ---------------------------------------------------------- */
    P.ROOMS.first.forEach((def) => {
      if (def.n === 'Upper Lounge') {
        /* L-shaped: the atrium void is cut out of it */
        const a = B.floorPlate({ x1: def.x1, z1: def.z1, x2: ATRIUM.x1, z2: def.z2 }, fy0 + 0.02, floorMaterial(def));
        const b = B.floorPlate({ x1: ATRIUM.x1, z1: ATRIUM.z2, x2: def.x2, z2: def.z2 }, fy0 + 0.02, floorMaterial(def));
        a.castShadow = b.castShadow = false;
        FL.add(a); FL.add(b);
        addRoom('first', def, fy0, a);
        return;
      }
      if (def.n === 'Staircase') {
        /* floor with the stairwell punched out of it */
        const f = B.slab({ x1: 20.2, z1: 22.2, x2: 29.8, z2: 35.8 }, fy0 + FIN, 0.08, m.marble, [STAIR_VOID]);
        f.castShadow = false;
        FL.add(f);
        FL.add(borderRing({ x1: 20.2, z1: 22.2, x2: 29.8, z2: 26.4 }, fy0, m.marbleDark, 0.32, 0.4));
        addRoom('first', def, fy0, f);
        return;
      }
      const plate = floorFor(def, fy0, 'first', FL);
      addRoom('first', def, fy0, plate);
    });

    /* ---- walls ----------------------------------------------------------- */
    P.WALLS.first.forEach((w) => {
      shell.first.add(B.wall(w.a, w.b, fy0, Y.ffWall, w.t, safeOpenings(w.a, w.b, w.o), { ext: !!w.ext }));
    });

    /* ---- the jharoka: jali screens on both cheeks ------------------------- */
    FL.add(B.jali([13.40, 3.2], [13.40, 5.85], fy0 + 0.6, 6.6));
    FL.add(B.jali([30.60, 3.2], [30.60, 5.85], fy0 + 0.6, 6.6));

    /* ---- front terrace: balustrade, pergola, planting --------------------- */
    (function frontTerrace() {
      FL.add(B.parapet([[0.35, 6.35], [13.65, 6.35]], fy0, Y.parapet, 0.6, { balusters: true }));
      FL.add(B.pergola({ x1: 2.5, z1: 10.6, x2: 11.5, z2: 14.2 }, fy0, 8.2, {}));
      const ft = furniture.first, fy = fy0 + FIN;
      F(ft, 'outdoorSeating', [7.0, 9.6, fy, PI]);
      F(ft, 'planter', [1.3, 13.5, fy, 1.6]);
      F(ft, 'planter', [12.7, 13.5, fy, 1.6]);
      F(ft, 'plant', [12.8, 8.0, fy, 1.1]);
    })();

    /* ---- rear balcony ----------------------------------------------------- */
    FL.add(B.railing([[22.3, 53.7], [29.7, 53.7]], fy0, 3.4, 'glass'));

    /* ---- upper lounge gallery around the atrium void ---------------------- */
    FL.add(B.railing([[ATRIUM.x1 + 0.3, ATRIUM.z1 + 0.3], [ATRIUM.x1 + 0.3, ATRIUM.z2 - 0.3], [ATRIUM.x2, ATRIUM.z2 - 0.3]],
      fy0, 3.2, 'iron'));

    /* ---- stair, upper flight --------------------------------------------- */
    FL.add(flight(fy0, Y.roof));

    /* ---- roof slab: envelope minus the terrace, the balcony, the stairwell
            and the atrium (which becomes the skylight) ---------------------
       The four decks live in their own group so the "Roof" display toggle can
       lift the lid off the first floor; the group hangs off levels.first so
       the storey views keep clipping it with the storey it caps.          */
    const roofDeck = new THREE.Group();
    roofDeck.name = 'roof-deck';
    FL.add(roofDeck);
    roofDeck.add(B.slab({ x1: 14, z1: 3, x2: 30, z2: 15 }, Y.roof, 1.0, m.concrete));
    roofDeck.add(B.slab({ x1: 0, z1: 15, x2: 30, z2: 44 }, Y.roof, 1.0, m.concrete, [ATRIUM, STAIR_VOID]));
    roofDeck.add(B.slab({ x1: 0, z1: 44, x2: 22, z2: ENV.z2 }, Y.roof, 1.0, m.concrete));
    /* Corner pad that carries the western chhatri over the open terrace: a
       5.5 x 5 ft slab cantilevered off the party wall on two stone brackets
       (the corbel helper projects toward -Z, so it is turned to face +X).  */
    roofDeck.add(B.slab({ x1: 0, z1: ENV.z1, x2: 5.5, z2: 11.0 }, Y.roof, 1.0, m.concrete));
    for (const pz of [7.5, 10.2]) {
      const br = new THREE.Group();
      br.add(corbel(0, Y.ffCeil - 2.05, 0, 0.85, 1.95, 1.9, m.stone));
      br.rotation.y = -PI / 2;
      br.position.set(T.party / 2, 0, pz);
      FL.add(br);
    }

    /* ---- first-floor furniture ------------------------------------------- */
    (function firstFurniture() {
      const ff = furniture.first, fy = fy0 + FIN;

      /* master suite: bed against the party wall, cane seating in the jharoka
         bay, dresser on the only free stretch of the z = 22 wall */
      F(ff, 'bed', [26.0, 13.0, fy, -PI / 2, 'king']);
      F(ff, 'wardrobe', [15.5, 18.2, fy, PI / 2, 6.6]);
      F(ff, 'dresser', [20.3, 20.9, fy, PI, 3.4]);
      F(ff, 'seating', [20.5, 5.6, fy, PI]);
      F(ff, 'wallArt', [30 - T.party / 2, 19.0, fy, -PI / 2, 3.0, 2.2]);
      F(ff, 'plant', [15.6, 13.6, fy, 1.0]);
      F(ff, 'pendant', [22.0, 13.0, Y.ffCeil, 1.2]);

      /* baths — rects trimmed so the shower enclosure never lands on a door */
      F(ff, 'bathFit', [{ x1: 14.4, z1: 22.4, x2: 19.6, z2: 28.0 }, fy, {}]);
      F(ff, 'bathFit', [{ x1: 16.6, z1: 36.4, x2: 19.6, z2: 43.6 }, fy, {}]);
      F(ff, 'bathFit', [{ x1: 16.4, z1: 44.4, x2: 21.6, z2: 53.6 }, fy, {}]);

      /* dressing room (only 6 ft wide — one wardrobe run plus a low chest).
         The wardrobe goes on the z = 36 wall and the chest on the x = 14 wall,
         so the bath door (x 15.75..18.25 at z = 30) and the landing door
         (z 31.5..34.5 at x = 20) both keep a clear approach. */
      F(ff, 'wardrobe', [15.8, 34.5, fy, PI, 3.0]);
      F(ff, 'dresser', [15.2, 31.6, fy, PI / 2, 2.6]);

      /* bedroom 2 */
      F(ff, 'bed', [4.0, 22.0, fy, PI / 2, 'double']);
      F(ff, 'wardrobe', [12.6, 20.0, fy, -PI / 2, 6.0]);
      F(ff, 'dresser', [9.6, 30.9, fy, PI, 4.4]);

      /* bedroom 3 — wardrobe kept clear of the rear window at x = 6 */
      F(ff, 'bed', [4.0, 49.6, fy, PI / 2, 'double']);
      F(ff, 'wardrobe', [12.5, 52.475, fy, PI, 6.0]);
      F(ff, 'dresser', [3.0, 45.1, fy, 0, 4.0]);

      /* study / home office — the desk faces west off the party wall so the
         shelf unit behind it no longer stands across the door at z = 36, and
         the bookcase back clears the x = 20 partition face (20.25). */
      F(ff, 'desk', [26.9, 40.0, fy, -PI / 2]);
      F(ff, 'bookcase', [20.9, 40.0, fy, PI / 2, 5.4]);
      F(ff, 'plant', [22.3, 37.0, fy, 0.95]);

      /* upper lounge gallery — the atrium void eats the middle of the room,
         so this is a reading corner along the party wall */
      F(ff, 'rug', [3.9, 38.0, fy, 4.0, 9.0, 0]);
      F(ff, 'bookcase', [1.0, 35.6, fy, PI / 2, 5.2]);
      F(ff, 'console', [1.225, 41.5, fy, PI / 2, 4.0]);
      F(ff, 'plant', [4.6, 42.6, fy, 1.05]);

      /* rear balcony — the settee is pushed south so its back panel clears
         the study door at z = 44 (opening x 23.5..28.5) */
      F(ff, 'planter', [29.0, 45.7, fy, 1.0]);
      F(ff, 'seating', [26.0, 51.0, fy, 0]);
    })();

    /* ======================================================================
       ROOF
       ====================================================================== */
    const R = levels.roof;
    const ry = Y.roof;

    /* ---- terrace paving --------------------------------------------------- */
    const PAVED = [
      { n: 'pave-w', x1: 0, z1: 15, x2: 14, z2: 54 },
      { n: 'pave-pad', x1: 0, z1: 6, x2: 5.5, z2: 11 },
      { n: 'pave-n', x1: 14, z1: 3, x2: 30, z2: 22 },
      { n: 'pave-e', x1: 14, z1: 36, x2: 30, z2: 44 },
      { n: 'pave-e2', x1: 14, z1: 44, x2: 22, z2: 54 },
    ];
    const paveMesh = {};
    PAVED.forEach((r) => {
      /* the west deck spans the atrium, so it is laid as a slab with the void
         punched out — otherwise it caps the skylight and the chandelier rod */
      const p = r.n === 'pave-w'
        ? B.slab(r, ry + 0.10, 0.08, m.pavers, [ATRIUM])
        : B.floorPlate(r, ry + 0.02, m.pavers);
      p.castShadow = false;
      R.add(p);
      paveMesh[r.n] = p;
    });

    P.ROOF_OPEN.forEach((def, i) => {
      const mesh = i === 0 ? paveMesh['pave-w'] : i === 1 ? paveMesh['pave-e'] : paveMesh['pave-n'];
      addRoom('roof', def, ry, mesh);
    });

    /* ---- parapets --------------------------------------------------------- */
    /* street side gets balusters */
    R.add(B.parapet([[14, 3.35], [29.7, 3.35]], ry, Y.parapet, 0.6, { balusters: true }));
    R.add(B.parapet([[0.35, 6.35], [5.2, 6.35]], ry, Y.parapet, 0.6, { balusters: true }));
    /* everything else is a plain coped parapet */
    R.add(B.parapet([[5.2, 6.35], [5.2, 10.7], [0.35, 10.7]], ry, Y.parapet, 0.55, {}));
    /* the return leg runs on x = 14.3: there is no slab west of x = 14 below
       z = 15, so a parapet on 13.7 would hang over the first-floor terrace */
    R.add(B.parapet([[0.35, 15.3], [14.3, 15.3], [14.3, 3.35]], ry, Y.parapet, 0.55, {}));
    /* the party-wall parapet skips z 11..15, where the roof deck stops and
       only the chhatri pad (z 6..11) carries anything */
    R.add(B.parapet([[0.35, 10.7], [0.35, 11.0]], ry, Y.parapet, 0.55, {}));
    R.add(B.parapet([[0.35, 15.0], [0.35, 53.7]], ry, Y.parapet, 0.55, {}));
    R.add(B.parapet([[29.7, 3.35], [29.7, 43.7]], ry, Y.parapet, 0.55, {}));
    R.add(B.parapet([[0.35, 53.7], [21.7, 53.7], [21.7, 43.7], [29.7, 43.7]], ry, Y.parapet, 0.55, {}));

    /* ---- mumty + roof room ------------------------------------------------ */
    P.WALLS.mumty.forEach((w) => {
      shell.roof.add(B.wall(w.a, w.b, ry, Y.mumtyWall, w.t, safeOpenings(w.a, w.b, w.o), { ext: !!w.ext }));
    });
    P.ROOMS.mumty.forEach((def) => {
      if (def.n === 'Stair Mumty') {
        const f = B.slab({ x1: 20.2, z1: 22.2, x2: 29.8, z2: 35.8 }, ry + FIN, 0.08, m.marble, [STAIR_VOID]);
        f.castShadow = false;
        R.add(f);
        addRoom('roof', def, ry, f);
      } else {
        const plate = floorFor(def, ry, 'roof', R);
        addRoom('roof', def, ry, plate);
      }
    });
    const MUM = { x1: 14, z1: 22, x2: 30, z2: 36 };
    R.add(B.slab(MUM, Y.mumtyTop, 1.0, m.concrete));
    R.add(bandRun([14, 22], [30, 22], 'N', 35.55, 0.62, 0.4, 0.5));
    R.add(bandRun([14, 36], [30, 36], 'S', 35.55, 0.62, 0.4, 0.5));
    R.add(bandRun([14, 22], [14, 36], 'W', 35.55, 0.62, 0.4, 0.5));
    R.add(bandRun([30, 22], [30, 36], 'E', 35.55, 0.62, 0.4, 0.5));
    R.add(B.parapet([[14.3, 22.3], [29.7, 22.3], [29.7, 35.7], [14.3, 35.7], [14.3, 22.3]],
      Y.mumtyTop, 1.7, 0.5, {}));

    /* ---- glazed skylight lantern over the atrium -------------------------- */
    R.add(skylight(ATRIUM, ry));

    /* ---- two chhatri kiosks at the front corners -------------------------- */
    R.add(B.chhatri(2.75, 8.75, ry, 1.6, 4.0));
    R.add(B.chhatri(27.25, 8.75, ry, 1.6, 4.0));

    /* ---- pergola over the front roof deck, kept clear of the chhatri ------ */
    R.add(B.pergola({ x1: 17.0, z1: 11.5, x2: 28.0, z2: 18.0 }, ry, 8.2, {}));

    /* ---- roof furniture ---------------------------------------------------- */
    (function roofFurniture() {
      const fr = furniture.roof, fy = ry + FIN;
      F(fr, 'waterTank', [24.6, 29.0, Y.mumtyTop]);
      F(fr, 'solarArray', [{ x1: 14.6, z1: 36.6, x2: 29.4, z2: 43.4 }, fy]);
      F(fr, 'outdoorSeating', [22.5, 15.0, fy, PI]);
      F(fr, 'planter', [17.6, 5.6, fy, 4.5]);
      F(fr, 'planter', [24.4, 5.6, fy, 4.5]);
      F(fr, 'planter', [3.2, 17.4, fy, 4.5]);
      F(fr, 'plant', [12.4, 18.0, fy, 1.1]);
      F(fr, 'plant', [12.4, 50.0, fy, 1.0]);
    })();

    /* ---- shadows: make sure nothing was left out -------------------------- */
    group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.isGlass || o.userData.isLamp) return;
      if (o.castShadow === false && o.userData.noShadow) return;
      o.receiveShadow = true;
    });

    group.userData.rooms = rooms;

    return {
      group: group,
      levels: levels,
      shell: shell,
      furniture: furniture,
      roofDeck: roofDeck,
      rooms: rooms,
      stats: P.AREAS,
    };
  }

  window.HOUSE = { build: build, LEVEL_Y: LEVEL_Y };
})();
