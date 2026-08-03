/* ============================================================================
   furniture.js — loose furniture, fittings and props.  window.FURN

   Conventions (match plan.js / builders.js):
     - 1 world unit = 1 foot, Y up.
     - Every export returns a THREE.Group already placed in WORLD coordinates.
     - "y" is the FINISHED FLOOR LEVEL of the room the piece stands in;
       every piece is modelled with its local origin on the floor, at the
       centre of its footprint.
     - "rot" is radians about Y.  Local +Z is the FRONT of a piece before the
       rotation is applied (so a bed's headboard sits on the -Z side, a
       wardrobe's doors open toward +Z, a sofa faces +Z, a car drives +Z).
     - No THREE.Light objects are created here — the app owns lighting.
       Emissive parts carry material.emissive and mesh.userData.isLamp = true.
   ========================================================================== */
(function () {
  'use strict';

  /* ---- tiny helpers -------------------------------------------------------- */
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function box(w, h, d, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cyl(rt, rb, h, mat, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function sph(r, mat, seg) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 14, (seg || 14) - 4), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  /* add a mesh to a group at a local position */
  function put(g, m, x, y, z) { m.position.set(x || 0, y || 0, z || 0); g.add(m); return m; }

  /* place a locally-built group into the world */
  function place(g, x, y, z, rot) {
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = !o.userData.noShadow;
      o.receiveShadow = true;
    });
    g.position.set(x, y, z);
    g.rotation.y = rot || 0;
    return g;
  }

  /* yaw so that local +Z looks along (dx,dz) */
  const faceTo = (dx, dz) => Math.atan2(dx, dz);

  /* deterministic pseudo-random so a re-build looks identical */
  function rng(seed) {
    let s = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
    return function () { s = Math.abs(Math.sin(s * 78.233 + 1.3) * 43758.5453) % 1; return s; };
  }

  /* clone a cached TEX texture so furniture can use its own repeat */
  function rep(t, r) {
    const c = t.clone();
    c.needsUpdate = true;
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(r, r);
    return c;
  }

  /* ---- furniture material bank (lazy — TEX/B must exist first) ------------- */
  const F = {};
  function fm() {
    if (F.ready) return F;
    F.ready = true;
    const M = B.mats();

    F.walnut     = new THREE.MeshStandardMaterial({ map: rep(TEX.woodDark(), 1.0), roughness: 0.42, metalness: 0.04 });
    F.teak       = new THREE.MeshStandardMaterial({ map: rep(TEX.wood(), 1.0), roughness: 0.48, metalness: 0.03 });
    F.teakLight  = new THREE.MeshStandardMaterial({ map: rep(TEX.woodFloor(), 1.2), roughness: 0.52, metalness: 0.02 });
    F.cream      = new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.95, metalness: 0 });
    F.creamDeep  = new THREE.MeshStandardMaterial({ color: 0xd6c9ad, roughness: 0.95, metalness: 0 });
    F.linen      = new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.98, metalness: 0 });
    F.teal       = new THREE.MeshStandardMaterial({ color: 0x1f5d6b, roughness: 0.85, metalness: 0 });
    F.tealDeep   = new THREE.MeshStandardMaterial({ color: 0x123f4b, roughness: 0.85, metalness: 0 });
    F.terracotta = new THREE.MeshStandardMaterial({ color: 0x9c4a33, roughness: 0.88, metalness: 0 });
    F.olive      = new THREE.MeshStandardMaterial({ color: 0x6b6a3a, roughness: 0.9, metalness: 0 });
    F.rattan     = new THREE.MeshStandardMaterial({ color: 0xb09468, roughness: 0.92, metalness: 0 });
    F.steel      = new THREE.MeshStandardMaterial({ color: 0xb7bcc0, roughness: 0.3, metalness: 0.85 });
    F.charcoal   = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.6, metalness: 0.15 });
    F.screen     = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.18, metalness: 0.3 });
    F.pv         = new THREE.MeshStandardMaterial({ color: 0x182440, roughness: 0.22, metalness: 0.55 });
    F.poly       = new THREE.MeshStandardMaterial({ color: 0x2c322e, roughness: 0.82, metalness: 0.04 });
    F.leaf       = new THREE.MeshStandardMaterial({ color: 0x3f7434, roughness: 0.85, metalness: 0 });
    F.leaf2      = new THREE.MeshStandardMaterial({ color: 0x2f5a29, roughness: 0.88, metalness: 0 });
    F.soil       = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 });
    F.pot        = new THREE.MeshStandardMaterial({ color: 0xb2653f, roughness: 0.7, metalness: 0.03 });

    /* switchable light sources — the app may drive emissiveIntensity at night */
    F.bulb  = new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffc978, emissiveIntensity: 1.0, roughness: 0.35 });
    F.shadeBrass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.26, metalness: 0.9, side: THREE.DoubleSide });
    F.rugBorder = new THREE.MeshStandardMaterial({ map: rep(TEX.mosaic(), 5), color: 0x8f5a44, roughness: 0.95 });
    F.shade = new THREE.MeshStandardMaterial({ color: 0xf2e4c6, emissive: 0xffb765, emissiveIntensity: 0.45, roughness: 0.92, side: THREE.DoubleSide });
    F.tail  = new THREE.MeshStandardMaterial({ color: 0x8e2018, emissive: 0xff2a17, emissiveIntensity: 0.55, roughness: 0.4 });

    /* book blocks */
    F.books = [
      new THREE.MeshStandardMaterial({ color: 0x7d2b22, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x1d4f59, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.7, metalness: 0.15 }),
      new THREE.MeshStandardMaterial({ color: 0x2f3a2c, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0xd9cdb2, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x4a2f5c, roughness: 0.85 }),
    ];
    return F;
  }

  /* car body paint, cached per colour */
  const carPaint = {};
  function paintCar(c) {
    const k = 'p' + c;
    if (!carPaint[k]) carPaint[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.55 });
    return carPaint[k];
  }

  /* ---- procedural art canvases for framed pictures ------------------------- */
  const artCache = {};
  function artMat(i) {
    const k = 'a' + (i % 4);
    if (artCache[k]) return artCache[k];
    const S = 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const v = i % 4;
    if (v === 0) {           /* misty Margalla hills */
      const gr = x.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0, '#e8d9bd'); gr.addColorStop(1, '#c6b592');
      x.fillStyle = gr; x.fillRect(0, 0, S, S);
      const tones = ['#7d8a86', '#5d6d6b', '#3f4d4d'];
      for (let h = 0; h < 3; h++) {
        x.fillStyle = tones[h];
        x.beginPath(); x.moveTo(0, S);
        for (let px = 0; px <= S; px += 16) x.lineTo(px, S * (0.55 + h * 0.11) - Math.sin(px * 0.03 + h) * 18);
        x.lineTo(S, S); x.closePath(); x.fill();
      }
    } else if (v === 1) {    /* mughal arch motif */
      x.fillStyle = '#efe4cc'; x.fillRect(0, 0, S, S);
      x.strokeStyle = '#1f5d6b'; x.lineWidth = 6;
      x.beginPath(); x.moveTo(64, 220); x.lineTo(64, 130);
      x.arc(128, 130, 64, PI, 0); x.lineTo(192, 220); x.stroke();
      x.fillStyle = '#9c4a33';
      x.beginPath(); x.arc(128, 132, 30, 0, 6.2832); x.fill();
      x.fillStyle = '#c9a24a';
      x.fillRect(48, 226, 160, 10);
    } else if (v === 2) {    /* abstract colour field */
      x.fillStyle = '#e3d7bf'; x.fillRect(0, 0, S, S);
      const pal = ['#1f5d6b', '#9c4a33', '#c9a24a', '#3c4a3a'];
      for (let n = 0; n < 7; n++) {
        x.fillStyle = pal[n % pal.length];
        x.globalAlpha = 0.55 + (n % 3) * 0.15;
        x.fillRect(18 + n * 12, 30 + ((n * 37) % 120), 40 + (n % 3) * 46, 24 + (n % 4) * 34);
      }
      x.globalAlpha = 1;
    } else {                 /* botanical study */
      x.fillStyle = '#f4eee0'; x.fillRect(0, 0, S, S);
      x.strokeStyle = '#3f5a33'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(128, 232); x.quadraticCurveTo(120, 140, 132, 44); x.stroke();
      x.fillStyle = '#4d7a3a';
      for (let n = 0; n < 9; n++) {
        const yy = 60 + n * 19, sgn = n % 2 ? 1 : -1;
        x.beginPath();
        x.ellipse(128 + sgn * 34, yy, 32, 12, sgn * 0.5, 0, 6.2832);
        x.fill();
      }
      x.fillStyle = '#9c4a33';
      x.beginPath(); x.arc(132, 44, 13, 0, 6.2832); x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    artCache[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0.02 });
    return artCache[k];
  }

  /* =========================================================================
     SHARED SUB-ASSEMBLIES (local space, origin on floor at footprint centre)
     ========================================================================= */

  /* small table lamp with a warm shade */
  function lampUnit(s) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    s = s || 1;
    put(g, cyl(0.34 * s, 0.42 * s, 0.12 * s, M.brass, 14), 0, 0.06 * s, 0);
    put(g, cyl(0.09 * s, 0.13 * s, 1.15 * s, M.brass, 12), 0, 0.68 * s, 0);
    const sh = put(g, cyl(0.44 * s, 0.62 * s, 0.85 * s, Fm.shade, 18), 0, 1.66 * s, 0);
    sh.userData.isLamp = true;
    return g;
  }

  /* bedside / lamp table */
  function sideTable(w, h, d) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    put(g, box(w, h - 0.12, d, Fm.walnut), 0, (h - 0.12) / 2 + 0.06, 0);
    put(g, box(w + 0.18, 0.13, d + 0.18, M.marbleWarm), 0, h + 0.065, 0);
    put(g, box(w - 0.3, h * 0.34, 0.06, Fm.teak), 0, h * 0.62, d / 2 + 0.02);
    put(g, sph(0.09, M.brass, 10), 0, h * 0.62, d / 2 + 0.09);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.06, 0.06, 0.24, M.brass, 8), sx * (w / 2 - 0.16), 0.12, sz * (d / 2 - 0.16));
    return g;
  }

  /* upholstered seat, used for the sofa and the armchairs */
  function seatUnit(w, seats) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const d = 3.1, armW = 0.75;
    put(g, box(w, 0.85, d, Fm.walnut), 0, 0.85, 0);                    /* plinth */
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.09, 0.07, 0.45, M.brass, 8), sx * (w / 2 - 0.35), 0.22, sz * (d / 2 - 0.35));
    const inner = w - armW * 2;
    for (let i = 0; i < seats; i++) {
      const cxs = -inner / 2 + inner / seats * (i + 0.5);
      put(g, box(inner / seats - 0.12, 0.55, d - 0.7, Fm.cream), cxs, 1.55, 0.16);   /* seat */
      put(g, box(inner / seats - 0.16, 1.5, 0.5, Fm.creamDeep), cxs, 2.55, -d / 2 + 0.55); /* back */
    }
    put(g, box(w, 1.3, 0.45, Fm.walnut), 0, 2.5, -d / 2 + 0.22);       /* back frame */
    for (const sx of [-1, 1]) {
      put(g, box(armW, 1.35, d - 0.25, Fm.creamDeep), sx * (w / 2 - armW / 2), 1.95, 0.1);
      put(g, box(armW + 0.1, 0.12, d - 0.15, M.brass), sx * (w / 2 - armW / 2), 2.66, 0.1); /* brass piping */
    }
    return g;
  }

  /* dining / desk chair */
  function chairUnit(mat) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const w = 1.55, d = 1.5;
    put(g, box(w, 0.18, d, mat || Fm.walnut), 0, 1.42, 0);
    put(g, box(w - 0.2, 0.22, d - 0.2, Fm.cream), 0, 1.6, 0);
    put(g, box(w - 0.1, 1.65, 0.16, mat || Fm.walnut), 0, 2.32, -d / 2 + 0.1);
    put(g, box(w - 0.5, 0.9, 0.09, Fm.teal), 0, 2.45, -d / 2 + 0.18);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, box(0.14, 1.42, 0.14, mat || Fm.walnut), sx * (w / 2 - 0.1), 0.71, sz * (d / 2 - 0.1));
    return g;
  }

  /* shelving carcass with books, reused by bookcase() and desk() */
  function shelfUnit(w, h, dp, seed) {
    const Fm = fm();
    const g = new THREE.Group();
    const r = rng(seed || 7);
    put(g, box(0.16, h, dp, Fm.walnut), -w / 2 + 0.08, h / 2, 0);
    put(g, box(0.16, h, dp, Fm.walnut), w / 2 - 0.08, h / 2, 0);
    put(g, box(w, 0.18, dp, Fm.walnut), 0, h - 0.09, 0);
    put(g, box(w, 0.35, dp, Fm.walnut), 0, 0.175, 0);
    put(g, box(w - 0.32, h - 0.6, 0.09, Fm.teak), 0, h / 2 + 0.1, -dp / 2 + 0.05);
    const bays = Math.max(3, Math.round((h - 0.9) / 1.35));
    for (let i = 1; i <= bays; i++) {
      const sy = 0.35 + (h - 0.8) * (i / (bays + 1));
      put(g, box(w - 0.3, 0.12, dp - 0.12, Fm.walnut), 0, sy, 0);
      /* book blocks */
      let cur = -w / 2 + 0.3;
      let guard = 0;
      while (cur < w / 2 - 0.5 && guard++ < 6) {
        const bw = 0.5 + r() * 0.9;
        const bh = 0.75 + r() * 0.35;
        if (cur + bw > w / 2 - 0.25) break;
        const blk = put(g, box(bw, bh, dp - 0.4, Fm.books[Math.floor(r() * Fm.books.length)]),
          cur + bw / 2, sy + 0.06 + bh / 2, 0.05);
        if (r() > 0.75) blk.rotation.z = 0.16;
        cur += bw + 0.16 + r() * 0.35;
      }
    }
    return g;
  }

  /* =========================================================================
     BEDROOM
     ========================================================================= */

  function bed(cx, cz, y, rot, size) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const s = size === 'king' ? { w: 6.4, l: 7.0, p: 2 }
      : size === 'single' ? { w: 3.4, l: 6.6, p: 1 }
        : { w: 5.2, l: 6.9, p: 2 };
    const w = s.w, l = s.l, head = -l / 2;

    /* frame + legs */
    put(g, box(w, 0.8, l, Fm.walnut), 0, 0.85, 0);
    put(g, box(w + 0.16, 0.14, l + 0.16, Fm.teak), 0, 1.3, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.12, 0.09, 0.45, M.brass, 8), sx * (w / 2 - 0.22), 0.22, sz * (l / 2 - 0.22));

    /* headboard: panelled, brass capped */
    put(g, box(w + 0.7, 3.9, 0.3, Fm.walnut), 0, 1.95, head - 0.18);
    const np = size === 'single' ? 2 : 3;
    for (let i = 0; i < np; i++) {
      const px = -w / 2 + (w / np) * (i + 0.5);
      put(g, box(w / np - 0.35, 2.5, 0.16, Fm.creamDeep), px, 2.2, head - 0.05);
    }
    put(g, box(w + 0.85, 0.16, 0.42, M.brass), 0, 3.95, head - 0.18);

    /* mattress, duvet, foot runner */
    put(g, box(w - 0.12, 0.85, l - 0.2, Fm.linen), 0, 1.79, 0);
    const dvL = l - 1.9;
    put(g, box(w + 0.28, 0.32, dvL, Fm.cream), 0, 2.34, head + 1.9 + dvL / 2);
    put(g, box(w + 0.36, 0.26, 1.7, Fm.teal), 0, 2.5, l / 2 - 1.2);

    /* pillows + accent cushions */
    for (let i = 0; i < s.p; i++) {
      const px = s.p === 1 ? 0 : (i ? 1 : -1) * (w / 4 + 0.1);
      const pl = put(g, box(w / (s.p + 0.35), 0.5, 1.25, Fm.linen), px, 2.5, head + 1.0);
      pl.rotation.x = -0.22;
    }
    for (let i = 0; i < (size === 'single' ? 1 : 2); i++) {
      const px = (size === 'single') ? 0 : (i ? 1 : -1) * (w / 5);
      const cu = put(g, box(1.15, 0.28, 1.05, i ? Fm.terracotta : Fm.teal), px, 2.72, head + 1.85);
      cu.rotation.x = -0.3;
    }

    /* bedside tables + brass lamps */
    const sides = size === 'single' ? [-1] : [-1, 1];
    sides.forEach((sx) => {
      const t = sideTable(1.75, 1.7, 1.6);
      t.position.set(sx * (w / 2 + 1.15), 0, head + 0.85);
      g.add(t);
      const lp = lampUnit(0.85);
      lp.position.set(sx * (w / 2 + 1.15), 1.8, head + 0.85);
      g.add(lp);
    });

    return place(g, cx, y, cz, rot);
  }

  function wardrobe(cx, cz, y, rot, w) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    w = w || 6;
    const h = 7.5, d = 2.2;
    put(g, box(w, h - 0.45, d, Fm.walnut), 0, 0.45 + (h - 0.45) / 2, -0.05);
    put(g, box(w - 0.3, 0.45, d - 0.2, Fm.teak), 0, 0.225, -0.05);          /* plinth */
    put(g, box(w + 0.35, 0.4, d + 0.3, Fm.teak), 0, h + 0.2, -0.05);        /* cornice */
    put(g, box(w + 0.2, 0.16, d + 0.16, M.brass), 0, h - 0.05, -0.05);      /* brass band */

    const n = clamp(Math.round(w / 2.1), 2, 4);
    const dw = w / n;
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + dw * (i + 0.5);
      put(g, box(dw - 0.08, h - 0.6, 0.12, Fm.teak), px, 0.45 + (h - 0.6) / 2, d / 2 + 0.01);
      /* two inset panels per door */
      for (const k of [0, 1]) {
        put(g, box(dw - 0.75, (h - 1.6) / 2 - 0.35, 0.07, Fm.walnut),
          px, 0.95 + k * ((h - 1.6) / 2 + 0.2) + ((h - 1.6) / 2 - 0.35) / 2, d / 2 + 0.08);
      }
      /* brass drop handle */
      const hx = px + (i % 2 ? -1 : 1) * (dw / 2 - 0.28);
      put(g, cyl(0.05, 0.05, 0.95, M.brass, 8), hx, 3.7, d / 2 + 0.16);
      put(g, sph(0.1, M.brass, 10), hx, 3.2, d / 2 + 0.16);
    }
    return place(g, cx, y, cz, rot);
  }

  function dresser(cx, cz, y, rot, w) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    w = w || 5;
    const h = 2.7, d = 1.7;
    put(g, box(w, h - 0.4, d, Fm.walnut), 0, 0.4 + (h - 0.4) / 2, 0);
    put(g, box(w + 0.22, 0.16, d + 0.2, M.marbleWarm), 0, h + 0.08, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.08, 0.06, 0.4, M.brass, 8), sx * (w / 2 - 0.2), 0.2, sz * (d / 2 - 0.2));

    const cols = w > 4 ? 2 : 1, rows = 3;
    for (let c = 0; c < cols; c++) for (let r2 = 0; r2 < rows; r2++) {
      const px = -w / 2 + (w / cols) * (c + 0.5);
      const py = 0.62 + r2 * ((h - 0.75) / rows);
      put(g, box(w / cols - 0.25, (h - 0.75) / rows - 0.12, 0.09, Fm.teak), px, py, d / 2 + 0.02);
      put(g, box(0.7, 0.1, 0.12, M.brass), px, py, d / 2 + 0.1);
    }

    /* framed mirror above */
    const mw = w * 0.62, mh = 3.6;
    put(g, box(mw + 0.32, mh + 0.32, 0.16, Fm.walnut), 0, h + 0.4 + mh / 2, -d / 2 + 0.1);
    put(g, box(mw + 0.5, 0.18, 0.26, M.brass), 0, h + 0.4 + mh + 0.24, -d / 2 + 0.1);
    const mir = put(g, box(mw, mh, 0.05, M.glass), 0, h + 0.4 + mh / 2, -d / 2 + 0.2);
    mir.userData.isGlass = true;
    return place(g, cx, y, cz, rot);
  }

  /* =========================================================================
     LIVING
     ========================================================================= */

  function sofaSet(cx, cz, y, rot) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();

    /* rug underneath the whole arrangement */
    const r = rugUnit(11.5, 9);
    g.add(r);

    /* 3-seater at the -Z side, facing +Z */
    const so = seatUnit(7.4, 3);
    so.position.set(0, 0, -3.4);
    g.add(so);
    put(g, box(1.2, 0.26, 1.05, Fm.terracotta), -2.2, 2.35, -2.6).rotation.x = -0.34;
    put(g, box(1.2, 0.26, 1.05, Fm.teal), 2.2, 2.35, -2.6).rotation.x = -0.34;

    /* two armchairs facing the centre */
    for (const sx of [-1, 1]) {
      const ac = seatUnit(3.1, 1);
      ac.position.set(sx * 4.5, 0, 0.6);
      ac.rotation.y = sx * PI / 2;
      g.add(ac);
    }

    /* marble coffee table on a brass frame */
    put(g, box(4.0, 0.2, 2.1, M.marble), 0, 1.45, 0.1);
    put(g, box(3.4, 0.12, 1.5, M.brass), 0, 1.3, 0.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.08, 0.08, 1.3, M.brass, 10), sx * 1.65, 0.65, 0.1 + sz * 0.8);
    put(g, box(0.9, 0.14, 0.6, Fm.books[2]), 0.9, 1.62, 0.1);   /* coffee-table book */

    return place(g, cx, y, cz, rot);
  }

  function diningSet(cx, cz, y, rot, seats) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    seats = clamp(seats || 6, 2, 8);
    const oval = seats >= 6;
    const L = clamp(2.6 + seats * 0.85, 4.0, 9.6);   /* along Z */
    const W = oval ? 3.6 : 3.2;                      /* along X */
    const th = 2.45;

    /* top */
    if (oval) {
      const t = put(g, cyl(1, 1, 0.24, Fm.teak, 40), 0, th, 0);
      t.scale.set(W / 2, 1, L / 2);
      const ed = put(g, cyl(1, 1, 0.1, M.brass, 40), 0, th - 0.16, 0);
      ed.scale.set(W / 2 - 0.02, 1, L / 2 - 0.02);
    } else {
      put(g, box(W, 0.24, L, Fm.teak), 0, th, 0);
      put(g, box(W - 0.35, 0.22, L - 0.35, Fm.walnut), 0, th - 0.22, 0);
    }
    /* twin pedestals */
    for (const sz of [-1, 1]) {
      put(g, cyl(0.42, 0.55, th - 0.35, Fm.walnut, 14), 0, (th - 0.35) / 2, sz * (L / 2 - 1.35));
      put(g, box(0.5, 0.22, L / 2.6, Fm.walnut), 0, 0.11, sz * (L / 2 - 1.35));
      put(g, box(W - 1.1, 0.2, 0.4, Fm.walnut), 0, 0.1, sz * (L / 2 - 1.35));
    }

    /* chairs around an ellipse */
    const rx = W / 2 + 1.35, rz = L / 2 + 1.25;
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * PI * 2 + PI / seats;
      const px = Math.sin(a) * rx, pz = Math.cos(a) * rz;
      const ch = chairUnit(Fm.walnut);
      ch.position.set(px, 0, pz);
      ch.rotation.y = faceTo(-px, -pz);
      g.add(ch);
    }

    /* centrepiece: brass bowl + candles */
    put(g, cyl(0.75, 0.4, 0.4, M.brass, 18), 0, th + 0.32, 0);
    for (const sz of [-1, 1]) {
      put(g, cyl(0.11, 0.13, 0.85, M.brass, 10), sz * 0.55, th + 0.55, sz * 1.5);
      const fl = put(g, sph(0.11, Fm.bulb, 8), sz * 0.55, th + 1.05, sz * 1.5);
      fl.userData.isLamp = true;
    }
    return place(g, cx, y, cz, rot);
  }

  function tvUnit(cx, cz, y, rot) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();

    /* slatted media wall behind (-Z) */
    put(g, box(9.5, 8.5, 0.25, Fm.walnut), 0, 4.4, -1.15);
    for (let i = 0; i < 11; i++)
      put(g, box(0.22, 8.2, 0.14, Fm.teak), -4.4 + i * 0.88, 4.4, -1.0);

    /* low console */
    put(g, box(7.0, 1.35, 1.5, Fm.walnut), 0, 1.0, 0);
    put(g, box(7.2, 0.14, 1.65, M.marbleDark), 0, 1.74, 0);
    for (let i = 0; i < 3; i++) {
      const px = -2.33 + i * 2.33;
      put(g, box(2.1, 1.0, 0.09, Fm.teak), px, 1.0, 0.78);
      put(g, box(0.85, 0.09, 0.11, M.brass), px, 1.0, 0.85);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.07, 0.05, 0.35, M.brass, 8), sx * 3.1, 0.17, sz * 0.55);

    /* wall-mounted screen + soundbar */
    put(g, box(6.2, 3.6, 0.14, Fm.charcoal), 0, 5.2, -0.95);
    const sc = put(g, box(5.95, 3.35, 0.05, Fm.screen), 0, 5.2, -0.86);
    sc.userData.isScreen = true;
    put(g, box(4.2, 0.32, 0.3, Fm.charcoal), 0, 3.0, -0.9);
    put(g, box(0.9, 0.5, 0.6, Fm.terracotta), 2.5, 2.06, 0.1);   /* prop */
    return place(g, cx, y, cz, rot);
  }

  function desk(cx, cz, y, rot) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const w = 5.2, d = 2.4, h = 2.5;

    put(g, box(w, 0.18, d, Fm.teak), 0, h, 0);
    put(g, box(w - 0.5, 0.12, d - 0.4, Fm.walnut), 0, h - 0.15, 0);
    put(g, box(w - 0.6, 1.05, 0.12, Fm.walnut), 0, h - 0.75, -d / 2 + 0.2);   /* modesty panel */
    /* pedestal of drawers on the right */
    put(g, box(1.6, h - 0.3, d - 0.3, Fm.walnut), w / 2 - 0.9, (h - 0.3) / 2, 0);
    for (let i = 0; i < 2; i++) {
      put(g, box(1.35, 0.75, 0.09, Fm.teak), w / 2 - 0.9, 0.62 + i * 0.95, d / 2 - 0.1);
      put(g, box(0.55, 0.09, 0.11, M.brass), w / 2 - 0.9, 0.62 + i * 0.95, d / 2 - 0.03);
    }
    for (const sz of [-1, 1])
      put(g, cyl(0.09, 0.07, h - 0.1, M.brass, 10), -w / 2 + 0.35, (h - 0.1) / 2, sz * (d / 2 - 0.35));

    /* desk-top props */
    put(g, box(1.5, 0.06, 0.95, Fm.charcoal), -0.9, h + 0.12, 0.1);          /* laptop base */
    const lid = put(g, box(1.5, 0.9, 0.05, Fm.screen), -0.9, h + 0.55, -0.3);
    lid.rotation.x = -0.22;
    const lmp = lampUnit(0.6);
    lmp.position.set(w / 2 - 0.9, h + 0.09, -0.3);
    g.add(lmp);
    put(g, cyl(0.22, 0.2, 0.42, M.brass, 12), 1.0, h + 0.3, 0.4);            /* pen cup */

    /* chair, pushed in from +Z */
    const ch = chairUnit(Fm.walnut);
    ch.position.set(0, 0, d / 2 + 1.05);
    ch.rotation.y = PI;
    g.add(ch);

    /* bookshelf behind (-Z) */
    const sh = shelfUnit(5.4, 6.4, 1.15, 3);
    sh.position.set(0, 0, -d / 2 - 0.9);
    sh.rotation.y = PI;
    g.add(sh);

    return place(g, cx, y, cz, rot);
  }

  function bookcase(cx, cz, y, rot, w) {
    const g = new THREE.Group();
    const u = shelfUnit(w || 5.5, 7.2, 1.25, (cx * 7 + cz * 13) | 0);
    g.add(u);
    /* brass toe rail */
    put(g, box((w || 5.5) - 0.4, 0.1, 0.12, B.mats().brass), 0, 0.42, 0.62);
    return place(g, cx, y, cz, rot);
  }

  /* =========================================================================
     KITCHEN
     ========================================================================= */

  /* Assumption: the L runs along the +X wall and the +Z wall of the rect,
     which suits the plan's kitchen (x 20..30, z 42..54 — window on z=54,
     door from the pantry on z=42).  Pass opt.flip to mirror it to -X / -Z. */
  function kitchen(rect, y, opt) {
    opt = opt || {};
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const x1 = rect.x1, z1 = rect.z1, x2 = rect.x2, z2 = rect.z2;
    const w = x2 - x1, d = z2 - z1;
    const CD = 2.0, CH = 3.0;                 /* counter depth / height */
    const cab = Fm.walnut, top = M.marble;
    const flip = !!opt.flip;
    const sgnX = flip ? 1 : -1;               /* inward direction from the run */
    const runX = flip ? x1 + CD / 2 : x2 - CD / 2;
    const runZ = flip ? z1 + CD / 2 : z2 - CD / 2;

    /* ---- run A: along the X wall, spanning Z ---- */
    const aZ1 = z1 + 0.25, aZ2 = z2 - 0.25, aL = aZ2 - aZ1;
    put(g, box(CD, CH - 0.35, aL, cab), runX, (CH - 0.35) / 2 + 0.35, (aZ1 + aZ2) / 2);
    put(g, box(CD - 0.25, 0.35, aL - 0.2, Fm.charcoal), runX, 0.175, (aZ1 + aZ2) / 2);
    put(g, box(CD + 0.16, 0.18, aL + 0.16, top), runX, CH + 0.09, (aZ1 + aZ2) / 2);
    put(g, box(0.1, 1.55, aL, M.mosaic), runX - sgnX * (CD / 2 + 0.05), CH + 0.95, (aZ1 + aZ2) / 2); /* splashback */
    const nA = clamp(Math.round(aL / 2.2), 2, 5);
    for (let i = 0; i < nA; i++) {
      const pz = aZ1 + (aL / nA) * (i + 0.5);
      put(g, box(0.09, CH - 0.6, aL / nA - 0.12, Fm.teak), runX + sgnX * (CD / 2 + 0.02), 1.65, pz);
      put(g, box(0.11, 0.09, 0.75, M.brass), runX + sgnX * (CD / 2 + 0.1), 2.5, pz);
    }
    /* uppers over run A, broken by the hood */
    const hobZ = (aZ1 + aZ2) / 2;
    for (const seg of [[aZ1, hobZ - 1.6], [hobZ + 1.6, aZ2]]) {
      const sl = seg[1] - seg[0];
      if (sl < 1.2) continue;
      put(g, box(1.3, 2.6, sl - 0.2, cab), runX + sgnX * (CD / 2 - 0.65), 6.3, (seg[0] + seg[1]) / 2);
      put(g, box(0.09, 2.3, sl - 0.45, Fm.teak), runX + sgnX * (CD / 2 - 0.02), 6.3, (seg[0] + seg[1]) / 2);
      put(g, box(0.12, 0.08, sl - 1.0, M.brass), runX + sgnX * (CD / 2 + 0.06), 5.2, (seg[0] + seg[1]) / 2);
    }
    /* hob + chimney hood */
    put(g, box(CD - 0.55, 0.06, 2.6, Fm.charcoal), runX, CH + 0.2, hobZ);
    for (let i = 0; i < 4; i++)
      put(g, cyl(0.28, 0.3, 0.07, F.steel, 12), runX + (i % 2 ? 0.35 : -0.35), CH + 0.27, hobZ + (i < 2 ? -0.6 : 0.6));
    put(g, box(CD - 0.2, 0.5, 3.0, F.steel), runX + sgnX * 0.15, 6.1, hobZ);
    const hd = put(g, box(1.0, 2.4, 1.3, F.steel), runX + sgnX * 0.45, 7.5, hobZ);
    hd.userData.isHood = true;

    /* ---- run B: along the Z wall, spanning X (returns the L) ---- */
    const bX1 = flip ? x1 + CD + 0.1 : x1 + 0.25;
    const bX2 = flip ? x2 - 0.25 : x2 - CD - 0.1;
    const bL = bX2 - bX1;
    if (bL > 2) {
      put(g, box(bL, CH - 0.35, CD, cab), (bX1 + bX2) / 2, (CH - 0.35) / 2 + 0.35, runZ);
      put(g, box(bL - 0.2, 0.35, CD - 0.25, Fm.charcoal), (bX1 + bX2) / 2, 0.175, runZ);
      put(g, box(bL + 0.16, 0.18, CD + 0.16, top), (bX1 + bX2) / 2, CH + 0.09, runZ);
      const nB = clamp(Math.round(bL / 2.2), 2, 4);
      const sgnZ = flip ? 1 : -1;
      for (let i = 0; i < nB; i++) {
        const px = bX1 + (bL / nB) * (i + 0.5);
        put(g, box(bL / nB - 0.12, CH - 0.6, 0.09, Fm.teak), px, 1.65, runZ + sgnZ * (CD / 2 + 0.02));
        put(g, box(0.75, 0.09, 0.11, M.brass), px, 2.5, runZ + sgnZ * (CD / 2 + 0.1));
      }
      /* sink under the window in run B */
      const sx = (bX1 + bX2) / 2;
      put(g, box(2.4, 0.42, 1.4, F.steel), sx, CH - 0.05, runZ);
      put(g, box(2.2, 0.3, 1.2, Fm.charcoal), sx, CH - 0.02, runZ);
      put(g, cyl(0.07, 0.07, 1.3, M.brass, 10), sx, CH + 0.75, runZ + sgnZ * -0.75);
      const spout = put(g, cyl(0.06, 0.06, 0.85, M.brass, 10), sx, CH + 1.35, runZ + sgnZ * -0.4);
      spout.rotation.x = sgnZ * PI / 2.4;
    }

    /* ---- island if the room is wide enough ---- */
    const wantIsland = (opt.island !== undefined) ? opt.island : (w >= 9);
    if (wantIsland) {
      const ix = flip ? (x1 + CD + (w - CD) / 2) : (x1 + (w - CD) / 2);
      const iz = flip ? (z1 + CD + (d - CD) / 2) : (z1 + (d - CD) / 2);
      const iw = clamp(w - CD - 2.6, 2.6, 5.5), idp = 2.6;
      put(g, box(iw, CH - 0.3, idp, cab), ix, (CH - 0.3) / 2 + 0.3, iz);
      put(g, box(iw - 0.3, 0.3, idp - 0.3, Fm.charcoal), ix, 0.15, iz);
      put(g, box(iw + 1.1, 0.2, idp + 0.35, top), ix, CH + 0.1, iz);
      for (let i = 0; i < 2; i++) {
        const px = ix - iw / 4 + i * (iw / 2);
        put(g, box(iw / 2 - 0.2, CH - 0.8, 0.09, Fm.teak), px, 1.7, iz - idp / 2 - 0.02);
        put(g, box(0.7, 0.09, 0.11, M.brass), px, 2.45, iz - idp / 2 - 0.1);
      }
      /* two bar stools on the overhang side */
      for (let i = 0; i < 2; i++) {
        const px = ix - 1.1 + i * 2.2, pz = iz + idp / 2 + 1.0;
        put(g, cyl(0.62, 0.62, 0.22, Fm.teak, 14), px, 2.3, pz);
        put(g, cyl(0.11, 0.13, 2.2, M.brass, 10), px, 1.1, pz);
        put(g, cyl(0.62, 0.68, 0.12, M.brass, 14), px, 0.06, pz);
        put(g, new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 16), M.brass), px, 0.85, pz).rotation.x = PI / 2;
      }
    }
    g.position.y = y;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  /* =========================================================================
     BATHROOM
     ========================================================================= */

  function bathFit(rect, y, opt) {
    opt = opt || {};
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const x1 = rect.x1, z1 = rect.z1, x2 = rect.x2, z2 = rect.z2;
    const w = x2 - x1, d = z2 - z1;
    const s = opt.scale || clamp(Math.min(w, d) / 6, 0.72, 1.0);
    const white = M.tile;

    /* ---- WC against the -X wall, near the door end ---- */
    const wx = x1 + 1.1 * s, wz = z1 + 1.9 * s;
    put(g, box(1.3 * s, 1.05 * s, 2.0 * s, white), wx, 0.52 * s, wz);
    put(g, box(1.15 * s, 0.18 * s, 1.7 * s, Fm.linen), wx, 1.13 * s, wz + 0.12 * s);
    put(g, box(0.55 * s, 1.9 * s, 1.4 * s, white), x1 + 0.42 * s, 0.95 * s, wz);
    put(g, box(0.12 * s, 0.1 * s, 0.5 * s, M.brass), x1 + 0.75 * s, 1.75 * s, wz);

    /* ---- vanity against the +X wall ---- */
    const vw = 1.9 * s, vl = clamp(d * 0.42, 2.8, 4.6) * 1;
    const vx = x2 - vw / 2 - 0.1, vz = z1 + d * 0.36;
    put(g, box(vw, 2.1 * s, vl, Fm.walnut), vx, 1.05 * s + 0.35, vz);
    put(g, box(vw + 0.16, 0.18, vl + 0.16, M.marble), vx, 2.1 * s + 0.44, vz);
    for (const sz of [-1, 1])
      put(g, cyl(0.07, 0.06, 0.38, M.brass, 8), vx, 0.19, vz + sz * (vl / 2 - 0.4));
    put(g, box(0.09, 1.35 * s, vl - 0.7, Fm.teak), vx - vw / 2 - 0.02, 1.5, vz);
    put(g, box(0.11, 0.09, 0.7, M.brass), vx - vw / 2 - 0.1, 1.9, vz);
    /* basin + tap */
    const bs = put(g, cyl(0.78 * s, 0.6 * s, 0.5, white, 20), vx, 2.1 * s + 0.72, vz);
    bs.userData.isBasin = true;
    put(g, cyl(0.055, 0.055, 0.95, M.brass, 10), vx + 0.55 * s, 2.1 * s + 0.95, vz);
    const sp = put(g, cyl(0.05, 0.05, 0.6, M.brass, 10), vx + 0.28 * s, 2.1 * s + 1.4, vz);
    sp.rotation.z = PI / 2.3;
    /* mirror + wall light */
    put(g, box(0.16, 3.4 * s, vl - 0.5, Fm.walnut), x2 - 0.14, 3.4 + 1.7 * s, vz);
    const mir = put(g, box(0.05, 3.1 * s, vl - 0.8, M.glass), x2 - 0.22, 3.4 + 1.7 * s, vz);
    mir.userData.isGlass = true;
    const wl = put(g, cyl(0.16, 0.16, vl - 1.6, Fm.shade, 10), x2 - 0.4, 3.4 + 3.4 * s + 0.4, vz);
    wl.rotation.x = PI / 2; wl.userData.isLamp = true;

    /* ---- shower enclosure in the far corner ---- */
    if (opt.shower !== false) {
      const sw = clamp(w * 0.55, 2.6, 3.6), sd = clamp(d * 0.3, 2.6, 3.8);
      const sx1 = x1 + 0.1, sz1 = z2 - sd - 0.1;
      const scx = sx1 + sw / 2, scz = sz1 + sd / 2;
      put(g, box(sw, 0.35, sd, M.marbleWarm), scx, 0.175, scz);              /* tray */
      put(g, box(sw - 0.3, 0.06, sd - 0.3, Fm.tealDeep), scx, 0.36, scz);    /* mosaic pan */
      const p1 = put(g, box(0.08, 7.0, sd, M.glass), sx1 + sw, 3.6, scz);
      const p2 = put(g, box(sw, 7.0, 0.08, M.glass), scx, 3.6, sz1);
      p1.userData.isGlass = p2.userData.isGlass = true;
      put(g, box(0.14, 7.1, 0.14, M.brass), sx1 + sw, 3.6, sz1);
      put(g, box(0.12, 0.12, sd, M.brass), sx1 + sw, 7.1, scz);
      put(g, box(sw, 0.12, 0.12, M.brass), scx, 7.1, sz1);
      /* rain head + riser + valve */
      put(g, cyl(0.06, 0.06, 1.0, M.brass, 10), x1 + 0.5, 6.6, scz).rotation.z = PI / 2;
      put(g, cyl(0.55, 0.55, 0.1, M.brass, 18), x1 + 1.0, 6.55, scz);
      put(g, cyl(0.07, 0.07, 2.6, M.brass, 10), x1 + 0.35, 5.3, scz);
      put(g, cyl(0.22, 0.22, 0.16, M.brass, 12), x1 + 0.35, 4.0, scz).rotation.z = PI / 2;
      /* wall tiling behind the shower */
      put(g, box(0.06, 7.0, sd, M.mosaic), x1 + 0.06, 3.6, scz);
    }

    /* towel rail + a small stool */
    put(g, cyl(0.06, 0.06, 2.0, M.brass, 8), x1 + 0.2, 4.2, z1 + d * 0.62).rotation.x = PI / 2;
    put(g, box(0.12, 1.5, 1.5, Fm.linen), x1 + 0.42, 3.6, z1 + d * 0.62);

    g.position.y = y;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  /* =========================================================================
     SOFT FURNISHING / DECOR
     ========================================================================= */

  /* local-space rug, origin at floor centre */
  function rugUnit(w, d) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const b = put(g, box(w, 0.05, d, Fm.rugBorder), 0, 0.025, 0);
    const f = put(g, box(w - 1.3, 0.05, d - 1.3, Fm.cream), 0, 0.055, 0);
    const m = put(g, box(w * 0.5, 0.04, d * 0.5, Fm.tealDeep), 0, 0.08, 0);
    const k = put(g, box(w * 0.22, 0.03, w * 0.22, Fm.terracotta), 0, 0.1, 0);
    k.rotation.y = PI / 4;
    [b, f, m, k].forEach((x) => { x.castShadow = false; x.receiveShadow = true; x.userData.noShadow = true; });
    return g;
  }

  function rug(cx, cz, y, w, d, rot) {
    const g = new THREE.Group();
    g.add(rugUnit(w || 8, d || 5));
    g.position.set(cx, y, cz);
    g.rotation.y = rot || 0;
    return g;
  }

  function chandelier(cx, cz, yCeil, scale) {
    const M = B.mats(), Fm = fm();
    const s = scale || 1;
    const g = new THREE.Group();
    const drop = 3.2 * s;

    put(g, cyl(0.5 * s, 0.5 * s, 0.16 * s, M.brass, 16), 0, -0.08 * s, 0);       /* canopy */
    put(g, cyl(0.08 * s, 0.08 * s, drop, M.brass, 8), 0, -drop / 2, 0);          /* stem  */
    const hub = -drop;
    put(g, sph(0.34 * s, M.brass, 12), 0, hub + 0.1 * s, 0);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55 * s, 0.09 * s, 8, 28), M.brass);
    ring.rotation.x = PI / 2; put(g, ring, 0, hub - 0.35 * s, 0);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.05 * s, 0.06 * s, 6, 24), M.brass);
    ring2.rotation.x = PI / 2; put(g, ring2, 0, hub - 1.35 * s, 0);

    const arms = 6, L = 1.6 * s, tilt = 0.42;
    for (let i = 0; i < arms; i++) {
      const ag = new THREE.Group();
      ag.rotation.y = (i / arms) * PI * 2;
      const arm = cyl(0.06 * s, 0.06 * s, L, M.brass, 8);
      arm.rotation.z = PI / 2 - tilt;
      arm.position.set(-Math.cos(tilt) * L / 2, Math.sin(tilt) * L / 2, 0);
      ag.add(arm);
      const ex = -Math.cos(tilt) * L, ey = Math.sin(tilt) * L;
      const cup = cyl(0.24 * s, 0.16 * s, 0.14 * s, M.brass, 12);
      cup.position.set(ex, ey + 0.07 * s, 0); ag.add(cup);
      const candle = cyl(0.11 * s, 0.12 * s, 0.75 * s, Fm.linen, 10);
      candle.position.set(ex, ey + 0.5 * s, 0); ag.add(candle);
      const flame = sph(0.15 * s, Fm.bulb, 10);
      flame.position.set(ex, ey + 1.0 * s, 0);
      flame.scale.y = 1.5;
      flame.userData.isLamp = true;
      ag.add(flame);
      ag.position.y = hub;
      g.add(ag);
    }

    /* crystal strands */
    const cr = rng(cx * 3.7 + cz * 5.1);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * PI * 2;
      const rr = (1.05 + cr() * 0.5) * s;
      const dy = -(0.4 + cr() * 1.1) * s;
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.12 * s, 0), Fm.bulb);
      c.userData.isLamp = true;
      c.castShadow = false;
      put(g, c, Math.cos(a) * rr, hub - 0.5 * s + dy, Math.sin(a) * rr);
    }
    put(g, sph(0.22 * s, M.brass, 12), 0, hub - 1.75 * s, 0);   /* finial */

    g.position.set(cx, yCeil, cz);
    g.traverse((o) => { if (o.isMesh && !o.userData.isLamp) o.castShadow = true; });
    return g;
  }

  function pendant(cx, cz, yCeil, scale) {
    const M = B.mats(), Fm = fm();
    const s = scale || 1;
    const g = new THREE.Group();
    const drop = 2.6 * s;
    put(g, cyl(0.3 * s, 0.3 * s, 0.12 * s, M.brass, 14), 0, -0.06 * s, 0);
    put(g, cyl(0.035 * s, 0.035 * s, drop, Fm.charcoal, 6), 0, -drop / 2, 0);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.85 * s, 1.0 * s, 22, 1, true), Fm.shadeBrass);
    put(g, shade, 0, -drop - 0.5 * s, 0);
    const disc = put(g, cyl(0.8 * s, 0.8 * s, 0.06 * s, Fm.bulb, 20), 0, -drop - 0.96 * s, 0);
    disc.userData.isLamp = true;
    disc.castShadow = false;
    g.position.set(cx, yCeil, cz);
    g.traverse((o) => { if (o.isMesh && !o.userData.isLamp) o.castShadow = true; });
    return g;
  }

  /* Assumption: (x,z) is the point ON the wall; the panel is hung with its
     centre 4.9 ft above the given floor level and stands 1.5" off the face.  */
  function wallArt(x, z, y, rot, w, h) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    w = w || 3.2; h = h || 2.4;
    const cy = Math.max(y + h / 2 + 2.2, y + 4.9);
    const fr = 0.22;
    put(g, box(w + fr * 2, h + fr * 2, 0.16, Fm.walnut), 0, 0, 0.08);
    put(g, box(w + 0.06, h + 0.06, 0.06, M.brass), 0, 0, 0.17);
    put(g, box(w, h, 0.04, artMat((Math.abs(Math.round(x * 5 + z * 3)) | 0))), 0, 0, 0.2);
    g.position.set(x, cy, z);
    g.rotation.y = rot || 0;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function plant(cx, cz, y, scale) {
    const M = B.mats(), Fm = fm();
    const s = scale || 1;
    const g = new THREE.Group();
    const r = rng(cx * 11.3 + cz * 4.7);

    put(g, cyl(0.85 * s, 0.68 * s, 1.5 * s, Fm.pot, 18), 0, 0.75 * s, 0);
    put(g, cyl(0.92 * s, 0.9 * s, 0.16 * s, M.brass, 18), 0, 1.44 * s, 0);
    put(g, cyl(0.78 * s, 0.78 * s, 0.1 * s, Fm.soil, 16), 0, 1.5 * s, 0);

    const trunkH = 3.0 * s;
    put(g, cyl(0.11 * s, 0.17 * s, trunkH, Fm.soil, 8), 0, 1.5 * s + trunkH / 2, 0);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * PI * 2 + r();
      const br = cyl(0.06 * s, 0.09 * s, 1.5 * s, Fm.soil, 6);
      br.position.set(Math.cos(a) * 0.4 * s, 1.5 * s + trunkH * (0.6 + b * 0.12), Math.sin(a) * 0.4 * s);
      br.rotation.z = Math.cos(a) * 0.6; br.rotation.x = -Math.sin(a) * 0.6;
      g.add(br);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2 * 1.7 + r() * 0.5;
      const rr = (0.5 + r() * 1.15) * s;
      const hy = 1.5 * s + trunkH * (0.55 + r() * 0.55);
      const lf = new THREE.Mesh(new THREE.IcosahedronGeometry((0.55 + r() * 0.35) * s, 0), i % 3 ? Fm.leaf : Fm.leaf2);
      lf.scale.set(1.25, 0.55, 1.25);
      lf.rotation.set(r() * 0.6, a, r() * 0.5);
      lf.castShadow = true;
      put(g, lf, Math.cos(a) * rr, hy, Math.sin(a) * rr);
    }
    return place(g, cx, y, cz, 0);
  }

  /* =========================================================================
     EXTERIOR / SERVICE
     ========================================================================= */

  function car(cx, cz, y, rot, color) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const body = paintCar(color === undefined ? 0x1b3a5c : color);
    const L = 15.0, W = 6.0;
    const wr = 1.1;

    /* lower body + sills */
    put(g, box(W, 1.9, L, body), 0, wr + 0.75, 0);
    put(g, box(W + 0.1, 0.5, L * 0.52, Fm.charcoal), 0, wr + 0.05, 0);
    /* bonnet & boot decks */
    put(g, box(W - 0.35, 0.5, 4.6, body), 0, wr + 1.9, L / 2 - 2.6);
    put(g, box(W - 0.35, 0.55, 3.4, body), 0, wr + 1.9, -L / 2 + 2.0);
    /* cabin */
    put(g, box(W - 0.75, 1.75, 6.6, body), 0, wr + 2.6, -0.35);
    put(g, box(W - 0.6, 0.22, 6.2, body), 0, wr + 3.5, -0.35);            /* roof */
    /* screens */
    const wsF = put(g, box(W - 0.9, 2.0, 0.12, M.glassDark), 0, wr + 2.65, 3.1);
    wsF.rotation.x = 0.62;
    const wsR = put(g, box(W - 1.0, 1.8, 0.12, M.glassDark), 0, wr + 2.7, -3.75);
    wsR.rotation.x = -0.55;
    for (const sx of [-1, 1]) {
      put(g, box(0.08, 1.35, 2.6, M.glassDark), sx * (W / 2 - 0.36), wr + 2.85, 0.85);
      put(g, box(0.08, 1.2, 2.1, M.glassDark), sx * (W / 2 - 0.36), wr + 2.85, -2.1);
      /* mirrors */
      put(g, box(0.55, 0.35, 0.28, Fm.charcoal), sx * (W / 2 + 0.1), wr + 2.6, 2.3);
    }
    /* wheels */
    for (const sx of [-1, 1]) for (const sz of [1, -1]) {
      const wl = cyl(wr, wr, 0.85, Fm.charcoal, 20);
      wl.rotation.z = PI / 2;
      put(g, wl, sx * (W / 2 - 0.28), wr, sz * (L / 2 - 3.0));
      const hub = cyl(0.55, 0.55, 0.92, F.steel, 14);
      hub.rotation.z = PI / 2;
      put(g, hub, sx * (W / 2 - 0.28), wr, sz * (L / 2 - 3.0));
    }
    /* lights, grille, bumpers */
    for (const sx of [-1, 1]) {
      const hl = put(g, box(1.5, 0.5, 0.16, Fm.bulb), sx * 1.9, wr + 1.55, L / 2 - 0.02);
      hl.userData.isLamp = true;
      put(g, box(1.5, 0.42, 0.16, Fm.tail), sx * 1.9, wr + 1.6, -L / 2 + 0.02);
    }
    put(g, box(3.0, 0.7, 0.2, Fm.charcoal), 0, wr + 1.5, L / 2 + 0.02);
    put(g, box(W - 0.15, 0.5, 0.4, Fm.charcoal), 0, wr + 0.55, L / 2 - 0.05);
    put(g, box(W - 0.15, 0.5, 0.4, Fm.charcoal), 0, wr + 0.55, -L / 2 + 0.05);
    put(g, box(1.4, 0.35, 0.08, F.steel), 0, wr + 0.6, -L / 2 - 0.02);   /* plate */
    return place(g, cx, y, cz, rot);
  }

  function waterTank(cx, cz, y) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const sh = 4.0, sw = 9.0, sd = 5.0;

    /* steel stand */
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      put(g, box(0.32, sh, 0.32, F.steel), sx * (sw / 2 - 0.3), sh / 2, sz * (sd / 2 - 0.3));
    }
    for (const sx of [-1, 1]) {
      put(g, box(0.16, 0.16, sd - 0.9, F.steel), sx * (sw / 2 - 0.3), sh * 0.45, 0);
    }
    for (const sz of [-1, 1]) {
      put(g, box(sw - 0.5, 0.18, 0.18, F.steel), 0, sh * 0.45, sz * (sd / 2 - 0.3));
      put(g, box(sw - 0.5, 0.2, 0.2, F.steel), 0, sh - 0.1, sz * (sd / 2 - 0.3));
    }
    put(g, box(sw, 0.22, sd, F.steel), 0, sh + 0.11, 0);

    /* two poly tanks */
    for (const sx of [-1, 1]) {
      const tx = sx * (sw / 4 + 0.1);
      put(g, cyl(1.85, 1.95, 4.2, Fm.poly, 22), tx, sh + 2.3, 0);
      put(g, cyl(1.9, 1.9, 0.18, Fm.charcoal, 22), tx, sh + 3.6, 0);
      put(g, cyl(0.7, 0.7, 0.35, Fm.charcoal, 16), tx, sh + 4.55, 0);
      put(g, cyl(0.16, 0.16, 2.6, F.steel, 10), tx + 1.6, sh + 1.4, 1.2);
    }
    put(g, box(3.4, 0.16, 0.16, F.steel), 0, sh + 4.5, 0);    /* linking pipe */
    return place(g, cx, y, cz, 0);
  }

  function solarArray(rect, y) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    const w = rect.x2 - rect.x1, d = rect.z2 - rect.z1;
    const pw = 5.4, pd = 3.4, tilt = -0.36;      /* tilted to face -Z */
    const nx = clamp(Math.floor(w / (pw + 0.6)), 1, 3);
    const nz = clamp(Math.floor(d / (pd + 2.4)), 1, 3);
    const stepX = w / nx, stepZ = d / nz;

    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const px = rect.x1 + stepX * (i + 0.5);
      const pz = rect.z1 + stepZ * (j + 0.5);
      const pg = new THREE.Group();
      pg.position.set(px, 0, pz);
      /* frame legs: short at -Z, tall at +Z */
      put(pg, box(0.22, 0.9, 0.22, F.steel), -pw / 2 + 0.4, 0.45, -pd / 2 + 0.3);
      put(pg, box(0.22, 0.9, 0.22, F.steel), pw / 2 - 0.4, 0.45, -pd / 2 + 0.3);
      put(pg, box(0.22, 2.3, 0.22, F.steel), -pw / 2 + 0.4, 1.15, pd / 2 - 0.3);
      put(pg, box(0.22, 2.3, 0.22, F.steel), pw / 2 - 0.4, 1.15, pd / 2 - 0.3);
      put(pg, box(pw - 0.5, 0.16, 0.16, F.steel), 0, 1.8, pd / 2 - 0.3);
      put(pg, box(pw - 0.5, 0.16, 0.16, F.steel), 0, 0.85, -pd / 2 + 0.3);
      const pan = new THREE.Group();
      put(pan, box(pw, 0.14, pd, Fm.pv), 0, 0, 0);
      put(pan, box(pw + 0.14, 0.2, 0.12, F.steel), 0, -0.02, pd / 2);
      put(pan, box(pw + 0.14, 0.2, 0.12, F.steel), 0, -0.02, -pd / 2);
      pan.position.set(0, 1.55, 0);
      pan.rotation.x = tilt;
      pg.add(pan);
      g.add(pg);
    }
    g.position.y = y;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  function outdoorSeating(cx, cz, y, rot) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();

    /* rattan two-and-a-half seater, facing +Z */
    put(g, box(7.0, 0.9, 3.0, Fm.rattan), 0, 0.75, -2.2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, box(0.22, 0.35, 0.22, Fm.charcoal), sx * 3.2, 0.17, -2.2 + sz * 1.2);
    put(g, box(7.0, 1.9, 0.45, Fm.rattan), 0, 2.1, -3.5);
    for (let i = 0; i < 4; i++)
      put(g, box(6.6, 0.16, 0.2, Fm.teak), 0, 1.45 + i * 0.45, -3.42);
    for (const sx of [-1, 1])
      put(g, box(0.45, 1.5, 2.9, Fm.rattan), sx * 3.28, 1.7, -2.2);
    /* cushions */
    for (let i = 0; i < 3; i++) {
      const px = -2.2 + i * 2.2;
      put(g, box(2.0, 0.42, 2.5, Fm.cream), px, 1.4, -2.1);
      const bk = put(g, box(1.9, 1.4, 0.4, i === 1 ? Fm.teal : Fm.cream), px, 2.15, -3.15);
      bk.rotation.x = 0.12;
    }
    put(g, box(1.1, 0.26, 0.95, Fm.terracotta), -2.4, 1.8, -2.4).rotation.x = -0.3;

    /* low table */
    put(g, box(4.0, 0.16, 2.4, Fm.teak), 0, 1.35, 0.9);
    put(g, box(3.5, 0.9, 2.0, Fm.rattan), 0, 0.85, 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, box(0.2, 0.4, 0.2, Fm.charcoal), sx * 1.7, 0.2, 0.9 + sz * 0.9);
    const ln = put(g, cyl(0.28, 0.32, 0.7, Fm.shade, 12), 1.2, 1.78, 0.9);
    ln.userData.isLamp = true;
    return place(g, cx, y, cz, rot);
  }

  function planter(cx, cz, y, w) {
    const M = B.mats(), Fm = fm();
    const g = new THREE.Group();
    w = w || 5;
    const d = 2.0, h = 1.9;
    const r = rng(cx * 6.1 + cz * 2.9);

    for (const sz of [-1, 1])
      put(g, box(w, h, 0.2, M.stoneTrim), 0, h / 2, sz * (d / 2 - 0.1));
    for (const sx of [-1, 1])
      put(g, box(0.2, h, d - 0.4, M.stoneTrim), sx * (w / 2 - 0.1), h / 2, 0);
    put(g, box(w + 0.24, 0.16, d + 0.24, M.stone), 0, h + 0.08, 0);
    put(g, box(w - 0.5, 0.2, d - 0.5, Fm.soil), 0, h - 0.12, 0);

    const n = clamp(Math.round(w / 1.5), 2, 5);
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + (w / n) * (i + 0.5);
      const s = 0.55 + r() * 0.3;
      const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), i % 2 ? Fm.leaf : Fm.leaf2);
      sh.scale.set(1.2, 1.0, 1.0);
      sh.castShadow = true;
      put(g, sh, px, h + s * 0.75, (r() - 0.5) * 0.5);
      if (r() > 0.5) {
        const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), Fm.terracotta);
        put(g, fl, px + 0.25, h + s * 1.5, 0.1);
      }
      /* trailing greenery over the edge */
      put(g, box(0.5, 0.7, 0.3, Fm.leaf2), px, h - 0.2, d / 2 - 0.05);
    }
    return place(g, cx, y, cz, 0);
  }

  /* ---- public API ---------------------------------------------------------- */
  window.FURN = {
    bed, wardrobe, dresser,
    sofaSet, diningSet, tvUnit,
    kitchen, bathFit,
    desk, bookcase, rug,
    chandelier, pendant, wallArt, plant,
    car, waterTank, solarArray, outdoorSeating, planter,
  };
})();
