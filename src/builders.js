/* ============================================================================
   builders.js — reusable architectural components.
   Everything is authored in feet and assembled from THREE primitives.
   ========================================================================== */
(function () {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ---- shared materials --------------------------------------------------- */
  const M = {};
  function mats() {
    if (M.ready) return M;
    M.ready = true;
    M.plasterExt = new THREE.MeshStandardMaterial({ map: TEX.plasterWarm(0.12), color: 0xffffff, roughness: 0.92, metalness: 0 });
    M.plasterInt = new THREE.MeshStandardMaterial({ map: TEX.plasterCool(0.12), color: 0xffffff, roughness: 0.95, metalness: 0 });
    M.stone      = new THREE.MeshStandardMaterial({ map: TEX.sandstone(0.16), roughness: 0.88, metalness: 0 });
    M.stoneTrim  = new THREE.MeshStandardMaterial({ color: 0xd8c6a6, roughness: 0.7, metalness: 0.02 });
    M.marble     = new THREE.MeshStandardMaterial({ map: TEX.marble(0.18), roughness: 0.22, metalness: 0.04 });
    M.marbleDark = new THREE.MeshStandardMaterial({ map: TEX.marbleDark(0.18), roughness: 0.24, metalness: 0.06 });
    M.marbleWarm = new THREE.MeshStandardMaterial({ map: TEX.marbleWarm(0.18), roughness: 0.26, metalness: 0.04 });
    M.woodFloor  = new THREE.MeshStandardMaterial({ map: TEX.woodFloor(0.14), roughness: 0.45, metalness: 0.02 });
    M.wood       = new THREE.MeshStandardMaterial({ map: TEX.wood(0.25), roughness: 0.5, metalness: 0.02 });
    M.woodDark   = new THREE.MeshStandardMaterial({ map: TEX.woodDark(0.25), roughness: 0.44, metalness: 0.03 });
    M.brass      = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.24, metalness: 0.95 });
    M.iron       = new THREE.MeshStandardMaterial({ color: 0x27282b, roughness: 0.4, metalness: 0.85 });
    M.glass      = new THREE.MeshStandardMaterial({ color: 0xbfd8de, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
    M.glassDark  = new THREE.MeshStandardMaterial({ color: 0x35505c, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
    M.tile       = new THREE.MeshStandardMaterial({ color: 0xdfe6e5, roughness: 0.18, metalness: 0.03 });
    M.mosaic     = new THREE.MeshStandardMaterial({ map: TEX.mosaic(6), roughness: 0.35, metalness: 0.05 });
    M.grass      = new THREE.MeshStandardMaterial({ map: TEX.grass(6), roughness: 1 });
    M.pavers     = new THREE.MeshStandardMaterial({ map: TEX.pavers(1.2), roughness: 0.85 });
    M.water      = new THREE.MeshStandardMaterial({ color: 0x2a6b78, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.85 });
    M.jali       = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.7, alphaMap: TEX.jali(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    M.concrete   = new THREE.MeshStandardMaterial({ color: 0xb9b4ab, roughness: 0.95 });
    M.paint      = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
    return M;
  }

  /* ---- opening profile (rect or arch) ------------------------------------- */
  function profile(o, inflate = 0) {
    const p = new THREE.Path();
    const w = o.w + inflate * 2;
    const cx = o.at, x1 = cx - w / 2, x2 = cx + w / 2;
    const sill = (o.sill || 0) - inflate;
    const top = (o.sill || 0) + o.h + inflate;
    const arched = o.kind === 'arch' || o.kind === 'archwin';
    if (arched) {
      const r = w / 2;
      const spring = top - r;
      p.moveTo(x1, sill);
      p.lineTo(x1, spring);
      p.absarc(cx, spring, r, Math.PI, 0, true);
      p.lineTo(x2, sill);
      p.closePath();
    } else {
      p.moveTo(x1, sill); p.lineTo(x2, sill); p.lineTo(x2, top); p.lineTo(x1, top); p.closePath();
    }
    return p;
  }

  function pathToShape(p) {
    const s = new THREE.Shape();
    s.curves = p.curves.slice();
    s.autoClose = true;
    return s;
  }

  const extrude = (shape, depth) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 26, steps: 1 });

  /* ---- WALL --------------------------------------------------------------
     Builds a wall panel in its own 2D plane (u along the wall, v vertical),
     punches the openings as holes, extrudes to thickness, then places it.
     Returns a Group holding the wall plus its frames, glass and leaves.
  ------------------------------------------------------------------------- */
  function wall(a, b, y0, h, t, openings, opt = {}) {
    const Mt = mats();
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    const g = new THREE.Group();
    g.userData.isWall = true;

    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(L, 0); shape.lineTo(L, h); shape.lineTo(0, h); shape.closePath();
    (openings || []).forEach((o) => shape.holes.push(profile(o)));

    const mat = opt.mat || (opt.ext ? Mt.plasterExt : Mt.plasterInt);
    const mesh = new THREE.Mesh(extrude(shape, t), mat);
    mesh.geometry.translate(0, 0, -t / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.isWallMesh = true;
    g.add(mesh);

    /* frames, glazing and leaves */
    (openings || []).forEach((o) => {
      if (o.kind === 'cased' || o.kind === 'void') {
        // architrave only
        const fs = pathToShape(profile(o, 0.28));
        fs.holes.push(profile(o, 0));
        const fm = new THREE.Mesh(extrude(fs, t + 0.16), Mt.stoneTrim);
        fm.geometry.translate(0, 0, -(t + 0.16) / 2);
        fm.castShadow = true;
        g.add(fm);
        return;
      }
      const isWin = o.kind === 'win' || o.kind === 'archwin';

      /* frame ring */
      const fs = pathToShape(profile(o, 0.22));
      fs.holes.push(profile(o, 0));
      const frame = new THREE.Mesh(extrude(fs, t + 0.2), isWin ? Mt.stoneTrim : Mt.woodDark);
      frame.geometry.translate(0, 0, -(t + 0.2) / 2);
      frame.castShadow = true;
      g.add(frame);

      /* infill: glass for windows, timber leaves for doors */
      const inner = pathToShape(profile(o, -0.06));
      const infill = new THREE.Mesh(extrude(inner, 0.1), isWin ? Mt.glass : Mt.woodDark);
      infill.geometry.translate(0, 0, -0.05);
      infill.userData.isGlass = isWin;
      g.add(infill);

      /* muntins / panel lines */
      const bars = new THREE.Group();
      const barMat = isWin ? Mt.stoneTrim : Mt.brass;
      const bw = 0.1;
      const sill = o.sill || 0, top = sill + o.h;
      const midY = isWin ? sill + o.h * 0.52 : sill + o.h * 0.42;
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(o.w - 0.1, bw, 0.16), barMat);
      hbar.position.set(o.at, midY, 0);
      bars.add(hbar);
      const vbar = new THREE.Mesh(new THREE.BoxGeometry(bw, o.h - 0.1, 0.16), barMat);
      vbar.position.set(o.at, sill + o.h / 2, 0);
      bars.add(vbar);
      g.add(bars);

      /* sill slab + chhajja (projecting sun-shade) on exterior windows */
      if (isWin && opt.ext) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.9, 0.22, t + 0.9), Mt.stoneTrim);
        sl.position.set(o.at, sill - 0.11, 0);
        sl.castShadow = true;
        g.add(sl);
        const ch = new THREE.Mesh(new THREE.BoxGeometry(o.w + 1.6, 0.3, t + 1.5), Mt.stoneTrim);
        ch.position.set(o.at, top + 0.5, 0);
        ch.castShadow = true;
        g.add(ch);
        const cor = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 1.1), Mt.stoneTrim);
        cor.position.set(o.at - o.w / 2 - 0.4, top + 0.05, t / 2 + 0.35);
        g.add(cor);
        const cor2 = cor.clone(); cor2.position.x = o.at + o.w / 2 + 0.4;
        g.add(cor2);
      }

      /* door handle */
      if (!isWin) {
        const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), Mt.brass);
        hd.position.set(o.at + o.w / 2 - 0.5, sill + 3.4, t / 2 + 0.05);
        g.add(hd);
      }
    });

    g.position.set(a[0], y0, a[1]);
    g.rotation.y = Math.atan2(-dz, dx);
    return g;
  }

  /* ---- SLAB with optional rectangular voids -------------------------------- */
  function slab(rect, y, thick, mat, holes = []) {
    const s = new THREE.Shape();
    s.moveTo(rect.x1, rect.z1); s.lineTo(rect.x2, rect.z1);
    s.lineTo(rect.x2, rect.z2); s.lineTo(rect.x1, rect.z2); s.closePath();
    holes.forEach((h) => {
      const p = new THREE.Path();
      p.moveTo(h.x1, h.z1); p.lineTo(h.x2, h.z1); p.lineTo(h.x2, h.z2); p.lineTo(h.x1, h.z2); p.closePath();
      s.holes.push(p);
    });
    const m = new THREE.Mesh(extrude(s, thick), mat || mats().concrete);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = m.castShadow = true;
    return m;
  }

  /* ---- FLOOR FINISH (thin plate, one per room, raycast target) ------------- */
  function floorPlate(r, y, mat) {
    const w = r.x2 - r.x1, d = r.z2 - r.z1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mat);
    m.position.set((r.x1 + r.x2) / 2, y + 0.04, (r.z1 + r.z2) / 2);
    m.receiveShadow = true;
    return m;
  }

  /* ---- COLUMN with base, shaft, capital ------------------------------------ */
  function column(x, z, y0, h, r = 0.62, order = 'classic') {
    const Mt = mats();
    const g = new THREE.Group();
    const baseH = 0.9, capH = 0.8;
    const base = new THREE.Mesh(new THREE.BoxGeometry(r * 3, baseH, r * 3), Mt.stone);
    base.position.y = baseH / 2;
    g.add(base);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.22, r * 1.32, 0.42, 20), Mt.stoneTrim);
    plinth.position.y = baseH + 0.21;
    g.add(plinth);
    const shaftH = h - baseH - capH - 0.42;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r, shaftH, 24), Mt.stoneTrim);
    shaft.position.y = baseH + 0.42 + shaftH / 2;
    g.add(shaft);
    if (order === 'fluted') {
      for (let i = 0; i < 16; i++) {
        const f = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, shaftH * 0.94, 6), Mt.stone);
        const a = (i / 16) * Math.PI * 2;
        f.position.set(Math.cos(a) * r * 0.9, baseH + 0.42 + shaftH / 2, Math.sin(a) * r * 0.9);
        g.add(f);
      }
    }
    const neck = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, 0.09, 8, 24), Mt.stoneTrim);
    neck.rotation.x = Math.PI / 2;
    neck.position.y = baseH + 0.42 + shaftH;
    g.add(neck);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.5, r * 0.9, capH * 0.62, 20), Mt.stoneTrim);
    cap.position.y = baseH + 0.42 + shaftH + capH * 0.31;
    g.add(cap);
    const abacus = new THREE.Mesh(new THREE.BoxGeometry(r * 3.1, capH * 0.4, r * 3.1), Mt.stoneTrim);
    abacus.position.y = baseH + 0.42 + shaftH + capH * 0.62 + capH * 0.2;
    g.add(abacus);
    g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    g.position.set(x, y0, z);
    return g;
  }

  /* ---- ARCADE: a run of arches on columns ---------------------------------- */
  function arcade(a, b, y0, h, bays, opt = {}) {
    const Mt = mats();
    const g = new THREE.Group();
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    const t = opt.t || 0.85;
    const colR = opt.r || 0.55;
    const pier = colR * 1.5;

    /* the arch spandrel wall sits above, carried on the columns */
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(L, 0); shape.lineTo(L, h); shape.lineTo(0, h); shape.closePath();
    const bayW = L / bays;
    for (let i = 0; i < bays; i++) {
      const cx = bayW * (i + 0.5);
      const w = bayW - pier * 2;
      shape.holes.push(profile({ at: cx, w, h: h - 1.0, sill: 0, kind: 'arch' }));
    }
    const panel = new THREE.Mesh(extrude(shape, t), opt.mat || Mt.plasterExt);
    panel.geometry.translate(0, 0, -t / 2);
    panel.castShadow = panel.receiveShadow = true;
    panel.userData.isWallMesh = true;
    g.add(panel);

    /* keystones */
    for (let i = 0; i < bays; i++) {
      const cx = bayW * (i + 0.5);
      const w = bayW - pier * 2;
      const ks = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, t + 0.24), Mt.stoneTrim);
      ks.position.set(cx, h - 1.0 - w / 2 + w / 2 + 0.1, 0);
      ks.position.y = h - 1.0 + 0.05;
      g.add(ks);
    }

    g.position.set(a[0], y0, a[1]);
    g.rotation.y = Math.atan2(-dz, dx);

    /* free-standing columns in front of the piers */
    const cols = new THREE.Group();
    for (let i = 0; i <= bays; i++) {
      const u = Math.min(Math.max(bayW * i, pier), L - pier);
      const px = a[0] + (dx / L) * u, pz = a[1] + (dz / L) * u;
      cols.add(column(px, pz, y0, h - 0.6, colR, opt.order || 'fluted'));
    }
    const out = new THREE.Group();
    out.add(g, cols);
    return out;
  }

  /* ---- CORNICE / string course --------------------------------------------- */
  function band(rect, y, h, proj, mat) {
    const Mt = mats();
    const g = new THREE.Group();
    const w = rect.x2 - rect.x1, d = rect.z2 - rect.z1;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(w + proj * 2, h, d + proj * 2), mat || Mt.stoneTrim);
    outer.position.set((rect.x1 + rect.x2) / 2, y + h / 2, (rect.z1 + rect.z2) / 2);
    outer.castShadow = outer.receiveShadow = true;
    g.add(outer);
    return g;
  }

  /* ---- PARAPET with optional balusters -------------------------------------- */
  function parapet(pts, y0, h, t, opt = {}) {
    const Mt = mats();
    const g = new THREE.Group();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz);
      if (L < 0.01) continue;
      const solidH = opt.balusters ? h * 0.38 : h;
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, solidH, t), Mt.plasterExt);
      m.position.set((a[0] + b[0]) / 2, y0 + solidH / 2, (a[1] + b[1]) / 2);
      m.rotation.y = Math.atan2(-dz, dx);
      m.castShadow = m.receiveShadow = true;
      g.add(m);

      /* coping */
      const cop = new THREE.Mesh(new THREE.BoxGeometry(L, 0.28, t + 0.5), Mt.stoneTrim);
      cop.position.set((a[0] + b[0]) / 2, y0 + h - 0.14, (a[1] + b[1]) / 2);
      cop.rotation.y = m.rotation.y;
      cop.castShadow = true;
      g.add(cop);

      if (opt.balusters) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.22, t + 0.2), Mt.stoneTrim);
        rail.position.set((a[0] + b[0]) / 2, y0 + solidH + 0.11, (a[1] + b[1]) / 2);
        rail.rotation.y = m.rotation.y;
        g.add(rail);
        const gap = h - solidH - 0.5;
        const n = Math.max(2, Math.floor(L / 0.85));
        for (let k = 0; k < n; k++) {
          const u = ((k + 0.5) / n) * L;
          const px = a[0] + (dx / L) * u, pz = a[1] + (dz / L) * u;
          const b1 = new THREE.Mesh(new THREE.LatheGeometry(balusterProfile(gap), 12), Mt.stoneTrim);
          b1.position.set(px, y0 + solidH + 0.2, pz);
          b1.castShadow = true;
          g.add(b1);
        }
      }
    }
    return g;
  }

  function balusterProfile(h) {
    const pts = [];
    const s = h / 10;
    const r = [0.20, 0.24, 0.16, 0.11, 0.14, 0.19, 0.21, 0.17, 0.12, 0.15, 0.22];
    for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector2(r[i], i * s));
    return pts;
  }

  /* ---- RAILING (iron / glass+brass) ----------------------------------------- */
  function railing(pts, y0, h, style = 'iron') {
    const Mt = mats();
    const g = new THREE.Group();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz);
      if (L < 0.01) continue;
      const rot = Math.atan2(-dz, dx);
      const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;

      const top = new THREE.Mesh(new THREE.BoxGeometry(L, 0.13, 0.22), style === 'glass' ? Mt.brass : Mt.iron);
      top.position.set(cx, y0 + h, cz); top.rotation.y = rot; g.add(top);

      if (style === 'glass') {
        const gl = new THREE.Mesh(new THREE.BoxGeometry(L - 0.2, h - 0.35, 0.06), Mt.glass);
        gl.position.set(cx, y0 + (h - 0.35) / 2 + 0.1, cz); gl.rotation.y = rot; g.add(gl);
        for (const u of [0.06, 0.94]) {
          const px = a[0] + dx * u, pz = a[1] + dz * u;
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 12), Mt.brass);
          p.position.set(px, y0 + h / 2, pz); g.add(p);
        }
      } else {
        const bot = new THREE.Mesh(new THREE.BoxGeometry(L, 0.1, 0.16), Mt.iron);
        bot.position.set(cx, y0 + 0.12, cz); bot.rotation.y = rot; g.add(bot);
        const n = Math.max(2, Math.round(L / 0.6));
        for (let k = 0; k <= n; k++) {
          const u = k / n;
          const px = a[0] + dx * u, pz = a[1] + dz * u;
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, h - 0.1, 8), Mt.iron);
          bar.position.set(px, y0 + (h - 0.1) / 2 + 0.1, pz); g.add(bar);
          if (k < n) {
            const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 16, Math.PI * 1.5), Mt.iron);
            scroll.position.set(px + (dx / n) * 0.5, y0 + h * 0.62, pz + (dz / n) * 0.5);
            scroll.rotation.y = rot + Math.PI / 2;
            g.add(scroll);
          }
        }
      }
    }
    g.traverse((o) => (o.castShadow = true));
    return g;
  }

  /* ---- RAKED RAILING: a single run that follows the pitch of a flight --------
     The run is defined in the Z/Y plane at a fixed x: it goes from (z0,y0) to
     (z1,y1) where y is the walking line (top of nosing). `h` is the vertical
     handrail height measured above that line, so the rail stays a constant
     distance above the treads for the whole flight.
  --------------------------------------------------------------------------- */
  function rakedRailing(x, z0, y0, z1, y1, h, style = 'iron') {
    const Mt = mats();
    const g = new THREE.Group();
    const dz = z1 - z0, dy = y1 - y0;
    const L = Math.hypot(dz, dy);
    if (L < 0.01) return g;
    /* a box authored along +Z is tilted onto the rake by this X rotation */
    const rx = -Math.atan2(dy, dz);
    const cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
    const kick = 0.35;                       // clearance above the nosing line

    const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, L), style === 'glass' ? Mt.brass : Mt.iron);
    top.position.set(x, cy + h, cz);
    top.rotation.x = rx;
    g.add(top);

    if (style === 'glass') {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - kick - 0.1, L - 0.2), Mt.glass);
      gl.position.set(x, cy + kick + (h - kick - 0.1) / 2, cz);
      gl.rotation.x = rx;
      g.add(gl);
      for (const u of [0.06, 0.94]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 12), Mt.brass);
        p.position.set(x, y0 + dy * u + h / 2, z0 + dz * u);
        g.add(p);
      }
    } else {
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, L), Mt.iron);
      bot.position.set(x, cy + kick, cz);
      bot.rotation.x = rx;
      g.add(bot);
      const n = Math.max(2, Math.round(L / 0.6));
      const barH = h - kick;
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        const pz = z0 + dz * u, py = y0 + dy * u;   // walking line under this baluster
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, barH, 8), Mt.iron);
        bar.position.set(x, py + kick + barH / 2, pz);
        g.add(bar);
        if (k < n) {
          const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 16, Math.PI * 1.5), Mt.iron);
          scroll.position.set(x, py + (dy / n) * 0.5 + h * 0.62, pz + (dz / n) * 0.5);
          scroll.rotation.y = Math.PI / 2;
          scroll.rotation.x = rx;
          g.add(scroll);
        }
      }
    }
    g.traverse((o) => (o.castShadow = true));
    return g;
  }

  /* ---- STAIR: dog-leg, two flights + half landing ---------------------------- */
  function stair(core, yFrom, yTo, opt = {}) {
    const Mt = mats();
    const g = new THREE.Group();
    const rise = yTo - yFrom;
    const steps = Math.round(rise / 0.58);        // ~7" risers
    const per = rise / steps;
    const half = Math.ceil(steps / 2);
    const w = (core.x2 - core.x1) / 2 - 0.4;      // two flights side by side
    const run = 0.9;
    const flightLen = half * run;

    /* up-flight along +Z on the left half */
    for (let i = 0; i < half; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, run), Mt.marbleWarm);
      s.position.set(core.x1 + 0.2 + w / 2, yFrom + per * (i + 1) - 0.175, core.z1 + 1.2 + run * (i + 0.5));
      s.castShadow = s.receiveShadow = true;
      g.add(s);
      const riser = new THREE.Mesh(new THREE.BoxGeometry(w, per, 0.1), Mt.marble);
      riser.position.set(core.x1 + 0.2 + w / 2, yFrom + per * (i + 0.5), core.z1 + 1.2 + run * i);
      g.add(riser);
    }
    /* half landing */
    const landZ = core.z1 + 1.2 + flightLen;
    const land = new THREE.Mesh(new THREE.BoxGeometry(core.x2 - core.x1 - 0.4, 0.42, 3.6), Mt.marbleWarm);
    land.position.set((core.x1 + core.x2) / 2, yFrom + rise / 2 + per * 0.5 - 0.21, landZ + 1.8);
    land.castShadow = land.receiveShadow = true;
    g.add(land);

    /* down-flight along -Z on the right half */
    for (let i = 0; i < steps - half; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, run), Mt.marbleWarm);
      s.position.set(core.x2 - 0.2 - w / 2, yFrom + rise / 2 + per * (i + 1.5) - 0.175, landZ + 3.6 - run * (i + 0.5));
      s.castShadow = s.receiveShadow = true;
      g.add(s);
    }

    /* balustrade along the stair well — one raked run per flight, each riding
       the nosing line of its own flight so the handrail keeps a constant 3 ft
       above the treads instead of floating at a single height. */
    const xMid = (core.x1 + core.x2) / 2;
    const style = opt.rail || 'iron';
    /* up-flight: the nosing line runs (z, y) = (core.z1+1.2, yFrom) -> (landZ, top of last tread) */
    g.add(rakedRailing(xMid, core.z1 + 1.2, yFrom, landZ, yFrom + per * half, 3.0, style));
    /* down-flight: starts at the landing top and climbs back along -Z */
    const nUp2 = steps - half;
    if (nUp2 > 0) {
      g.add(rakedRailing(
        xMid,
        landZ + 3.6, yFrom + rise / 2 + per * 0.5,
        landZ + 3.6 - run * nUp2, yFrom + rise / 2 + per * (nUp2 + 0.5),
        3.0, style
      ));
    }
    return g;
  }

  /* ---- PERGOLA -------------------------------------------------------------- */
  function pergola(rect, y0, h, opt = {}) {
    const Mt = mats();
    const g = new THREE.Group();
    const { x1, z1, x2, z2 } = rect;
    const post = 0.42;
    [[x1 + 0.5, z1 + 0.5], [x2 - 0.5, z1 + 0.5], [x1 + 0.5, z2 - 0.5], [x2 - 0.5, z2 - 0.5]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(post, h, post), Mt.woodDark);
      p.position.set(px, y0 + h / 2, pz);
      p.castShadow = true;
      g.add(p);
    });
    const beamY = y0 + h - 0.3;
    for (const pz of [z1 + 0.5, z2 - 0.5]) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1 + 0.8, 0.5, 0.35), Mt.woodDark);
      bm.position.set((x1 + x2) / 2, beamY, pz);
      bm.castShadow = true;
      g.add(bm);
    }
    const n = Math.floor((x2 - x1) / 1.4);
    for (let i = 0; i <= n; i++) {
      const px = x1 + 0.5 + ((x2 - x1 - 1) * i) / n;
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, z2 - z1 + 1.4), Mt.wood);
      r.position.set(px, beamY + 0.42, (z1 + z2) / 2);
      r.castShadow = true;
      g.add(r);
    }
    return g;
  }

  /* ---- JALI SCREEN PANEL ---------------------------------------------------- */
  function jali(a, b, y0, h) {
    const Mt = mats();
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    const t = TEX.jali().clone();
    t.needsUpdate = true;
    t.repeat.set(Math.max(1, Math.round(L / 2.6)), Math.max(1, Math.round(h / 2.6)));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const m = new THREE.MeshStandardMaterial({ color: 0xe6d9be, roughness: 0.72, alphaMap: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    const g = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(L, h, 0.22), m);
    panel.position.set((a[0] + b[0]) / 2, y0 + h / 2, (a[1] + b[1]) / 2);
    panel.rotation.y = Math.atan2(-dz, dx);
    panel.castShadow = true;
    g.add(panel);
    /* surrounding frame */
    const rot = panel.rotation.y;
    const fr = (w, hh, oy) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.34), Mt.stoneTrim);
      f.position.set((a[0] + b[0]) / 2, y0 + oy, (a[1] + b[1]) / 2);
      f.rotation.y = rot; f.castShadow = true; g.add(f);
    };
    fr(L, 0.28, 0.14); fr(L, 0.28, h - 0.14);
    return g;
  }

  /* ---- DOME / chhatri finial ------------------------------------------------ */
  function chhatri(x, z, y0, r = 2.0, h = 4.5) {
    const Mt = mats();
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(column(x + Math.cos(a) * r, z + Math.sin(a) * r, y0, h, 0.3, 'classic'));
    }
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.2, 0.5, 20), Mt.stoneTrim);
    drum.position.set(x, y0 + h + 0.25, z);
    g.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), Mt.stoneTrim);
    dome.position.set(x, y0 + h + 0.5, z);
    dome.scale.y = 1.15;
    g.add(dome);
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.5, 10), Mt.brass);
    fin.position.set(x, y0 + h + 0.5 + r * 1.2 + 0.6, z);
    g.add(fin);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), Mt.brass);
    ball.position.set(x, y0 + h + 0.5 + r * 1.2 + 0.2, z);
    g.add(ball);
    g.traverse((o) => (o.castShadow = true));
    return g;
  }

  window.B = { mats, wall, slab, floorPlate, column, arcade, band, parapet, railing, stair, pergola, jali, chhatri, profile, pathToShape, extrude };
})();
