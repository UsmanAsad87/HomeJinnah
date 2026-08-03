/* ============================================================================
   site.js — the plot, its boundary and everything around it.

   Coordinates (1 unit = 1 foot):
     X : 0 .. 30   plot width       Z : 0 .. 60   plot depth (Z=0 is the street)
     Street lies at negative Z.  Neighbours sit at X=-31..-1 and X=31..61.

   Exports  window.SITE
     SITE.build(opts) -> THREE.Group with named sub-groups attached as
       properties: .terrain .lawn .boundary .gate .street .trees .neighbours
                   .waterFeature .lights .rear
     SITE.setGate(gateGroup, t)   t = 0 (shut) .. 1 (swung open)

   No THREE.Light objects are created here — glowing bits carry an emissive
   material and userData.isLamp = true so the app can decide what to do.
   ========================================================================== */
(function () {
  'use strict';

  const PI = Math.PI;

  /* =========================================================================
     seeded pseudo-random  (mulberry32) — the layout must be reproducible
     ====================================================================== */
  function rngFrom(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rr = (rnd, lo, hi) => lo + rnd() * (hi - lo);

  /* =========================================================================
     small helpers
     ====================================================================== */
  function box(w, h, d, mat, x, y, z, rotY) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  /* horizontal paving / soil plate whose TOP face sits at y */
  function plate(rect, y, mat, thick) {
    const t = thick || 0.14;
    const w = rect.x2 - rect.x1, d = rect.z2 - rect.z1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), mat);
    m.position.set((rect.x1 + rect.x2) / 2, y - t / 2, (rect.z1 + rect.z2) / 2);
    m.receiveShadow = true;
    m.castShadow = false;
    return m;
  }

  function cyl(r1, r2, h, mat, x, y, z, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 12), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  /* clone a cached TEX texture so we can give it our own repeat */
  function tiled(fn, ru, rv) {
    const t = fn().clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(ru, rv);
    return t;
  }
  function paveMat(w, d, tile) {
    const s = tile || 6;
    return new THREE.MeshStandardMaterial({ map: tiled(TEX.pavers, w / s, d / s), roughness: 0.88, metalness: 0 });
  }
  function turfMat(w, d, tile) {
    const s = tile || 10;
    return new THREE.MeshStandardMaterial({ map: tiled(TEX.grass, w / s, d / s), roughness: 1, metalness: 0 });
  }

  /* =========================================================================
     local material bank (built lazily, shared across every call)
     ====================================================================== */
  const LM = {};
  function lmats() {
    if (LM.ready) return LM;
    LM.ready = true;

    LM.earth      = new THREE.MeshStandardMaterial({ color: 0xa4906c, roughness: 1, metalness: 0 });
    LM.plotEarth  = new THREE.MeshStandardMaterial({ color: 0x9b8763, roughness: 1, metalness: 0 });
    LM.soil       = new THREE.MeshStandardMaterial({ color: 0x53412e, roughness: 1, metalness: 0 });
    LM.asphalt    = new THREE.MeshStandardMaterial({ color: 0x3b3b3d, roughness: 0.97, metalness: 0 });
    LM.roadLine   = new THREE.MeshStandardMaterial({ color: 0xd6d0bd, roughness: 0.85 });
    LM.footpath   = new THREE.MeshStandardMaterial({ color: 0xb2ada2, roughness: 0.95 });
    LM.kerb       = new THREE.MeshStandardMaterial({ color: 0xc6bdae, roughness: 0.9 });

    /* neighbours — deliberately flat and desaturated so they read as backdrop */
    LM.nbWall     = new THREE.MeshStandardMaterial({ map: TEX.plasterWarm(), color: 0x9a9285, roughness: 0.97, metalness: 0 });
    LM.nbTrim     = new THREE.MeshStandardMaterial({ color: 0xa9a294, roughness: 0.92 });
    LM.nbGlass    = new THREE.MeshStandardMaterial({ color: 0x2b343a, roughness: 0.28, metalness: 0.35 });

    /* planting */
    LM.bark       = new THREE.MeshStandardMaterial({ color: 0x5b4a35, roughness: 0.96 });
    LM.barkPale   = new THREE.MeshStandardMaterial({ color: 0x8a7c63, roughness: 0.93 });
    LM.leafA      = new THREE.MeshStandardMaterial({ color: 0x4a7134, roughness: 0.95, flatShading: true });
    LM.leafB      = new THREE.MeshStandardMaterial({ color: 0x5f8742, roughness: 0.95, flatShading: true });
    LM.leafC      = new THREE.MeshStandardMaterial({ color: 0x2f5a2d, roughness: 0.96, flatShading: true });
    LM.leafD      = new THREE.MeshStandardMaterial({ color: 0x39683a, roughness: 0.96, flatShading: true });
    LM.terracotta = new THREE.MeshStandardMaterial({ color: 0xa6583a, roughness: 0.86 });
    LM.bloomA     = new THREE.MeshStandardMaterial({ color: 0xd8544a, roughness: 0.85 });
    LM.bloomB     = new THREE.MeshStandardMaterial({ color: 0xe8b13c, roughness: 0.85 });
    LM.bloomC     = new THREE.MeshStandardMaterial({ color: 0xd9dce2, roughness: 0.85 });

    /* lighting */
    LM.lampGlass  = new THREE.MeshStandardMaterial({
      color: 0xfff1d2, emissive: new THREE.Color(0xffbe6a), emissiveIntensity: 1.7,
      roughness: 0.32, metalness: 0, transparent: true, opacity: 0.94,
    });
    LM.lampCool   = new THREE.MeshStandardMaterial({
      color: 0xeef4ff, emissive: new THREE.Color(0xbcd2ff), emissiveIntensity: 1.5,
      roughness: 0.3, metalness: 0,
    });
    LM.glow       = new THREE.MeshBasicMaterial({
      color: 0xffd8a0, transparent: true, opacity: 0.075, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });

    LM.cloth      = new THREE.MeshStandardMaterial({ color: 0xe6e2d6, roughness: 0.95, side: THREE.DoubleSide });
    LM.clothB     = new THREE.MeshStandardMaterial({ color: 0xc2d3d8, roughness: 0.95, side: THREE.DoubleSide });
    return LM;
  }

  /* =========================================================================
     carved plaque texture (canvas — no fonts to load, no network)
     ====================================================================== */
  function plaqueTexture(title, sub) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#c9b088';
    x.fillRect(0, 0, 512, 256);
    /* stone grain */
    for (let i = 0; i < 900; i++) {
      x.globalAlpha = 0.05 + Math.random() * 0.08;
      x.fillStyle = Math.random() > 0.5 ? '#8d7452' : '#e7d9bf';
      x.beginPath();
      x.arc(Math.random() * 512, Math.random() * 256, Math.random() * 7 + 1, 0, 6.2832);
      x.fill();
    }
    x.globalAlpha = 1;
    /* incised border */
    x.strokeStyle = 'rgba(84,66,42,0.75)'; x.lineWidth = 7;
    x.strokeRect(16, 16, 480, 224);
    x.strokeStyle = 'rgba(255,246,228,0.5)'; x.lineWidth = 2;
    x.strokeRect(26, 26, 460, 204);

    x.textAlign = 'center';
    x.textBaseline = 'middle';
    /* title — drawn twice to fake a chiselled bevel */
    x.font = 'bold 60px Georgia, "Times New Roman", serif';
    x.fillStyle = 'rgba(255,248,232,0.55)';
    x.fillText(title, 256, 106);
    x.fillStyle = '#4a3a22';
    x.fillText(title, 256, 103);
    /* rule */
    x.strokeStyle = 'rgba(74,58,34,0.6)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(120, 146); x.lineTo(392, 146); x.stroke();
    /* subtitle */
    x.font = '30px Georgia, "Times New Roman", serif';
    x.fillStyle = 'rgba(255,248,232,0.5)';
    x.fillText(sub, 256, 186);
    x.fillStyle = '#54432a';
    x.fillText(sub, 256, 184);

    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    return t;
  }

  /* =========================================================================
     1 + 2 + 3.  TERRAIN, FRONT OPEN SPACE, REAR OPEN SPACE
     ====================================================================== */
  function buildTerrain() {
    const g = new THREE.Group();
    g.name = 'terrain';
    const L = lmats();

    /* generous surrounding ground — dry Islamabad earth */
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200, 1, 1), L.earth);
    ground.rotation.x = -PI / 2;
    ground.position.set(15, -0.06, 30);
    ground.receiveShadow = true;
    ground.userData.label = 'Ground';
    g.add(ground);

    /* the plot itself, at exactly y = 0 */
    g.add(plate({ x1: 0, z1: 0, x2: 30, z2: 60 }, 0, L.plotEarth, 0.3));

    /* ---- FRONT: driveway pavers, X = 0..14, Z = 0..6 --------------------- */
    const drive = plate({ x1: 0, z1: 0, x2: 14, z2: 6 }, 0.08, paveMat(14, 6, 5), 0.24);
    drive.userData.label = 'Driveway';
    g.add(drive);
    /* crossover apron over the footpath */
    g.add(plate({ x1: 1.2, z1: -2, x2: 13.2, z2: 0.1 }, 0.06, paveMat(12, 2.1, 5), 0.2));

    /* pedestrian walk from the small gate up to the house line */
    g.add(plate({ x1: 15.25, z1: 0, x2: 18.75, z2: 6 }, 0.09, paveMat(3.5, 6, 4), 0.22));

    /* ---- REAR: paved service court, Z = 54..60 --------------------------- */
    const court = plate({ x1: 0, z1: 54, x2: 30, z2: 60 }, 0.08, paveMat(30, 6, 5), 0.24);
    court.userData.label = 'Rear Service Court';
    g.add(court);

    /* step up to the rear kitchen door (plan puts it at X = 28) */
    g.add(box(4.0, 0.7, 1.6, B.mats().stoneTrim, 28, 0.35, 54.9));
    g.add(box(4.6, 0.35, 2.2, B.mats().stoneTrim, 28, 0.17, 55.4));

    return g;
  }

  /* =========================================================================
     2.  FRONT LAWN, KERB, PLANTING BED
     ====================================================================== */
  function buildLawn(rnd) {
    const g = new THREE.Group();
    g.name = 'lawn';
    const M = B.mats(), L = lmats();

    /* turf between the drive and the right party line */
    const turf = plate({ x1: 14.5, z1: 0.2, x2: 29.6, z2: 6 }, 0.1, turfMat(15.1, 5.8, 8), 0.2);
    turf.userData.label = 'Front Lawn';
    g.add(turf);

    /* low kerb separating drive from lawn */
    g.add(box(0.5, 0.45, 6.0, M.stoneTrim, 14.25, 0.22, 3.0));
    /* kerb along the walkway edges */
    g.add(box(0.28, 0.32, 6.0, M.stoneTrim, 15.11, 0.16, 3.0));
    g.add(box(0.28, 0.32, 6.0, M.stoneTrim, 18.89, 0.16, 3.0));

    /* ---- stone-edged planting bed in front of the drawing room ---------- */
    const bed = { x1: 19.4, z1: 4.25, x2: 29.4, z2: 5.75 };
    const bw = bed.x2 - bed.x1, bd = bed.z2 - bed.z1;
    g.add(plate(bed, 0.5, L.soil, 0.5));
    /* stone edging */
    g.add(box(bw + 0.6, 0.62, 0.3, M.stone, (bed.x1 + bed.x2) / 2, 0.31, bed.z1 - 0.15));
    g.add(box(bw + 0.6, 0.62, 0.3, M.stone, (bed.x1 + bed.x2) / 2, 0.31, bed.z2 + 0.15));
    g.add(box(0.3, 0.62, bd, M.stone, bed.x1 - 0.15, 0.31, (bed.z1 + bed.z2) / 2));
    g.add(box(0.3, 0.62, bd, M.stone, bed.x2 + 0.15, 0.31, (bed.z1 + bed.z2) / 2));
    g.userData.bed = bed;

    /* bedding plants (clipped box + seasonal colour) */
    const blooms = [L.bloomA, L.bloomB, L.bloomC];
    for (let i = 0; i < 11; i++) {
      const px = bed.x1 + 0.6 + (bw - 1.2) * (i / 10);
      const pz = (bed.z1 + bed.z2) / 2 + rr(rnd, -0.28, 0.28);
      const h = rr(rnd, 0.55, 0.95);
      const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.62, 0), i % 2 ? L.leafB : L.leafD);
      shrub.position.set(px, 0.5 + h * 0.42, pz);
      shrub.scale.y = 0.85;
      shrub.castShadow = shrub.receiveShadow = true;
      g.add(shrub);
      if (i % 2 === 0) {
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), blooms[i % 3]);
        f.position.set(px + rr(rnd, -0.2, 0.2), 0.5 + h * 0.85, pz + rr(rnd, -0.2, 0.2));
        f.castShadow = true;
        g.add(f);
      }
    }

    return g;
  }

  /* =========================================================================
     3.  REAR COURT FITTINGS — washing line, kitchen garden, recharge well
     ====================================================================== */
  function buildRear(rnd) {
    const g = new THREE.Group();
    g.name = 'rear';
    const M = B.mats(), L = lmats();

    /* ---- kitchen garden bed --------------------------------------------- */
    const bed = { x1: 1.0, z1: 55.2, x2: 8.6, z2: 59.2 };
    g.add(plate(bed, 0.55, L.soil, 0.55));
    const bw = bed.x2 - bed.x1, bd = bed.z2 - bed.z1;
    g.add(box(bw + 0.5, 0.68, 0.25, M.stone, (bed.x1 + bed.x2) / 2, 0.34, bed.z1 - 0.12));
    g.add(box(bw + 0.5, 0.68, 0.25, M.stone, (bed.x1 + bed.x2) / 2, 0.34, bed.z2 + 0.12));
    g.add(box(0.25, 0.68, bd, M.stone, bed.x1 - 0.12, 0.34, (bed.z1 + bed.z2) / 2));
    g.add(box(0.25, 0.68, bd, M.stone, bed.x2 + 0.12, 0.34, (bed.z1 + bed.z2) / 2));
    g.userData.kitchenGarden = bed;

    /* four rows of vegetables */
    for (let row = 0; row < 4; row++) {
      const pz = bed.z1 + 0.6 + (bd - 1.2) * (row / 3);
      for (let i = 0; i < 7; i++) {
        const px = bed.x1 + 0.7 + (bw - 1.4) * (i / 6);
        const h = rr(rnd, 0.4, 0.9);
        const v = new THREE.Mesh(new THREE.ConeGeometry(h * 0.42, h, 6), row % 2 ? L.leafB : L.leafD);
        v.position.set(px + rr(rnd, -0.14, 0.14), 0.55 + h / 2, pz + rr(rnd, -0.12, 0.12));
        v.rotation.y = rr(rnd, 0, PI);
        v.castShadow = v.receiveShadow = true;
        g.add(v);
      }
    }
    /* a tomato cane tripod for character */
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2;
      const cane = cyl(0.05, 0.05, 4.2, L.barkPale, 7.4 + Math.cos(a) * 0.7, 2.6, 57.2 + Math.sin(a) * 0.7, 6);
      cane.rotation.z = Math.cos(a) * -0.16;
      cane.rotation.x = Math.sin(a) * 0.16;
      g.add(cane);
    }

    /* ---- washing line ---------------------------------------------------- */
    const wash = new THREE.Group();
    wash.name = 'washingLine';
    const postX = [11.0, 17.6];
    postX.forEach((px) => {
      wash.add(cyl(0.16, 0.19, 7.0, M.iron, px, 3.5, 57.4, 10));
      wash.add(box(0.22, 0.22, 2.6, M.iron, px, 6.8, 57.4));   // cross arm
      wash.add(box(0.5, 0.16, 0.5, M.iron, px, 7.05, 57.4));
    });
    const span = postX[1] - postX[0];
    [[6.2, 56.3], [6.55, 57.4], [6.2, 58.5]].forEach(([ly, lz]) => {
      const line = cyl(0.035, 0.035, span, M.iron, (postX[0] + postX[1]) / 2, ly, lz, 6);
      line.rotation.z = PI / 2;
      line.castShadow = true;
      wash.add(line);
    });
    /* a few hanging sheets */
    const sheets = [[12.4, 0, 2.4, 3.0], [14.2, 0, 2.0, 2.4], [16.1, 1, 2.6, 3.4]];
    sheets.forEach(([sx, mi, sw, sh]) => {
      const cl = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.05), mi ? L.clothB : L.cloth);
      cl.position.set(sx, 6.5 - sh / 2, 57.4);
      cl.rotation.y = rr(rnd, -0.08, 0.08);
      cl.castShadow = true;
      cl.receiveShadow = true;
      wash.add(cl);
    });
    wash.userData.label = 'Washing Line';
    g.add(wash);

    /* ---- rainwater-harvesting recharge well (bylaw requirement) ---------- */
    const well = new THREE.Group();
    well.name = 'rechargeWell';
    const wx = 23.6, wz = 58.2;
    /* stone collar disc */
    const collar = cyl(2.0, 2.15, 0.34, M.stone, wx, 0.17, wz, 28);
    well.add(collar);
    const disc = cyl(1.55, 1.55, 0.24, M.marbleWarm, wx, 0.34, wz, 28);
    well.add(disc);
    /* recessed iron grating */
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.09, 8, 28), M.iron);
    ring.rotation.x = PI / 2;
    ring.position.set(wx, 0.46, wz);
    ring.castShadow = true;
    well.add(ring);
    for (let i = 0; i < 7; i++) {
      const off = -1.14 + (2.28 * i) / 6;
      const half = Math.sqrt(Math.max(0.02, 1.28 * 1.28 - off * off));
      const bar = box(half * 2, 0.09, 0.13, M.iron, wx, 0.46, wz + off);
      well.add(bar);
    }
    /* channel drain leading into the well from the court */
    for (let i = 0; i < 4; i++) {
      well.add(box(1.4, 0.1, 0.16, M.iron, wx - 3.0 - i * 1.5, 0.1, wz));
    }
    /* engraved cover plate */
    const plate2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshStandardMaterial({
      map: plaqueTexture('RECHARGE', 'RAINWATER WELL'), roughness: 0.8, metalness: 0,
    }));
    plate2.rotation.x = -PI / 2;
    plate2.position.set(wx, 0.48, wz - 2.6);
    plate2.receiveShadow = true;
    well.add(plate2);
    well.userData.label = 'Rainwater Harvesting Recharge Well';
    well.userData.isRechargeWell = true;
    well.userData.note = 'Mandatory rainwater recharge pit — 5 ft dia. bore under a stone collar and iron grating.';
    g.add(well);
    g.rechargeWell = well;

    /* ---- misc service kit: taps, a bucket, an AC condenser pad ---------- */
    g.add(box(2.6, 0.35, 2.0, B.mats().concrete, 26.5, 0.17, 58.6));
    g.add(box(2.2, 1.6, 1.5, B.mats().iron, 26.5, 1.15, 58.6));
    g.add(cyl(0.09, 0.09, 2.4, M.brass, 10.0, 1.2, 59.3, 8));
    const tap = cyl(0.07, 0.07, 0.7, M.brass, 10.0, 2.3, 59.0, 8);
    tap.rotation.x = PI / 2;
    g.add(tap);

    return g;
  }

  /* =========================================================================
     4.  BOUNDARY WALL — 6 ft solid + 1 ft wrought-iron grille
         Skipped on X=0 / X=30 between Z=6 and Z=54, where the house party
         wall IS the boundary.
     ====================================================================== */
  function boundaryRun(a, b, opt) {
    const M = B.mats();
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const g = new THREE.Group();
    if (len < 0.2) return g;
    g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    g.rotation.y = Math.atan2(-dz, dx);

    const t = 0.75;
    /* sandstone plinth */
    g.add(box(len, 1.5, t + 0.28, M.stone, 0, 0.75, 0));
    /* plastered body */
    g.add(box(len, 4.2, t, M.plasterExt, 0, 1.5 + 2.1, 0));
    /* a shallow sandstone string course, for the "antique" read */
    g.add(box(len, 0.3, t + 0.2, M.stoneTrim, 0, 4.05, 0));
    /* coping — top of the solid wall at exactly 6.0 ft */
    g.add(box(len, 0.3, t + 0.34, M.stoneTrim, 0, 5.85, 0));

    if (opt && opt.noGrille) return g;

    /* ---- 1 ft wrought-iron grille -------------------------------------- */
    const grille = new THREE.Group();
    grille.add(box(len, 0.11, 0.14, M.iron, 0, 6.08, 0));
    grille.add(box(len, 0.15, 0.2, M.iron, 0, 6.9, 0));
    const n = Math.max(2, Math.round(len / 0.72));
    for (let i = 0; i <= n; i++) {
      const u = -len / 2 + (len * i) / n;
      grille.add(cyl(0.038, 0.038, 0.78, M.iron, u, 6.5, 0, 6));
      /* every third bay gets a small scroll */
      if (i < n && i % 3 === 1) {
        const s = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 6, 14, PI * 1.6), M.iron);
        s.position.set(u + len / n / 2, 6.5, 0);
        s.rotation.y = PI / 2;
        s.castShadow = true;
        grille.add(s);
      }
    }
    g.add(grille);
    return g;
  }

  function buildBoundary() {
    const g = new THREE.Group();
    g.name = 'boundary';
    const off = 0.375;                 // wall centre-line, just inside the plot

    /* --- front (Z = 0), broken by the vehicle gate and the wicket gate --- */
    g.add(boundaryRun([19.95, off], [30, off]));

    /* --- side lines, only where the house is NOT the boundary ------------ */
    g.add(boundaryRun([off, 0.6], [off, 6.0]));
    g.add(boundaryRun([off, 54.0], [off, 60.0]));
    g.add(boundaryRun([30 - off, 0.0], [30 - off, 6.0]));
    g.add(boundaryRun([30 - off, 54.0], [30 - off, 60.0]));

    /* --- rear (Z = 60), full width --------------------------------------- */
    g.add(boundaryRun([0, 60 - off], [30, 60 - off]));

    g.userData.label = 'Boundary Wall — 6 ft solid + 1 ft iron grille';
    return g;
  }

  /* =========================================================================
     5.  FRONT GATE — 12 ft double-leaf vehicle gate + 3.5 ft wicket
     ====================================================================== */
  function lantern(x, y, z) {
    const M = B.mats(), L = lmats();
    const g = new THREE.Group();
    g.add(cyl(0.13, 0.13, 0.5, M.brass, x, y + 0.25, z, 10));
    g.add(box(0.62, 0.1, 0.62, M.brass, x, y + 0.55, z));
    const glass = box(0.52, 0.95, 0.52, L.lampGlass, x, y + 1.08, z);
    glass.castShadow = false;
    glass.userData.isLamp = true;
    g.add(glass);
    /* corner posts of the lantern cage */
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      g.add(box(0.07, 1.0, 0.07, M.brass, x + sx * 0.27, y + 1.08, z + sz * 0.27));
    });
    const capMesh = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.5, 4), M.brass);
    capMesh.position.set(x, y + 1.82, z);
    capMesh.rotation.y = PI / 4;
    capMesh.castShadow = true;
    g.add(capMesh);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M.brass);
    ball.position.set(x, y + 2.12, z);
    g.add(ball);
    return g;
  }

  function gatePier(x, z, w, h) {
    const M = B.mats();
    const g = new THREE.Group();
    g.add(box(w + 0.5, 1.5, w + 0.5, M.stone, x, 0.75, z));
    g.add(box(w, h - 2.6, w, M.plasterExt, x, 1.5 + (h - 2.6) / 2, z));
    g.add(box(w + 0.18, 0.28, w + 0.18, M.stoneTrim, x, 4.0, z));
    g.add(box(w + 0.42, 0.42, w + 0.42, M.stoneTrim, x, h - 0.9, z));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 0.72, 4), M.stoneTrim);
    cap.position.set(x, h - 0.33, z);
    cap.rotation.y = PI / 4;
    cap.castShadow = true;
    g.add(cap);
    return g;
  }

  /* one wrought-iron leaf; hinge is at the group origin, leaf runs along +x*dir */
  function ironLeaf(w, h, dir) {
    const M = B.mats();
    const g = new THREE.Group();
    const px = (u) => dir * u;

    const rail = (y, th, dep) => g.add(box(w, th, dep, M.iron, px(w / 2), y, 0));
    const stile = (u) => g.add(box(0.17, h, 0.24, M.iron, px(u), h / 2, 0));

    stile(0.09); stile(w - 0.09);
    rail(0.18, 0.26, 0.26);
    rail(h * 0.40, 0.18, 0.22);
    rail(h - 0.16, 0.24, 0.28);

    const n = Math.max(5, Math.round(w / 0.52));
    for (let i = 1; i < n; i++) {
      const u = (w * i) / n;
      g.add(cyl(0.05, 0.05, h - 0.4, M.iron, px(u), h / 2, 0, 6));
      if (i % 2 === 0) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 8), M.brass);
        fin.position.set(px(u), h + 0.19, 0);
        fin.castShadow = true;
        g.add(fin);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), M.brass);
        ball.position.set(px(u), h + 0.44, 0);
        g.add(ball);
      }
      /* scrollwork in the lower panel */
      if (i % 2 === 1 && i < n - 1) {
        const s = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 6, 16, PI * 1.7), M.iron);
        s.position.set(px(u + w / n / 2), h * 0.22, 0);
        s.rotation.y = PI / 2;
        s.castShadow = true;
        g.add(s);
      }
    }
    /* brass sunburst in the head panel */
    for (let i = 0; i < 7; i++) {
      const a = PI * (0.12 + (0.76 * i) / 6);
      const ray = cyl(0.035, 0.035, h * 0.42, M.brass, 0, 0, 0, 6);
      ray.position.set(px(w / 2) + Math.cos(a) * (h * 0.19) * dir, h * 0.40 + 0.1 + Math.sin(a) * (h * 0.19), 0);
      ray.rotation.z = a - PI / 2;
      ray.scale.y = 0.44;
      g.add(ray);
    }
    return g;
  }

  function buildGate() {
    const g = new THREE.Group();
    g.name = 'gate';
    const M = B.mats(), L = lmats();
    const zw = 0.375;

    /* ---- piers ----------------------------------------------------------- */
    g.add(gatePier(0.6, zw, 1.2, 8.6));                     // A — corner pier
    g.add(gatePier(14.22, zw, 2.05, 9.4));                  // B — the big centre pier
    g.add(gatePier(19.35, zw, 1.2, 8.6));                   // D
    g.add(lantern(0.6, 8.6, zw));
    g.add(lantern(14.22, 9.4, zw));
    g.add(lantern(19.35, 8.6, zw));

    /* ---- carved name plaque + plot label on the centre pier -------------- */
    const marla = PLAN.PLOT.marla.toFixed(2);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTexture('JINNAH GARDEN', 'PLOT 30 × 60 FT  ·  ' + marla + ' MARLA'),
      roughness: 0.82, metalness: 0,
    });
    const plq = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.93), plaqueMat);
    plq.position.set(14.22, 6.0, zw - 1.06);
    plq.rotation.y = PI;
    plq.receiveShadow = true;
    plq.userData.label = 'House Plaque — JINNAH GARDEN';
    g.add(plq);
    /* stone surround for the plaque */
    g.add(box(2.25, 1.33, 0.16, M.stoneTrim, 14.22, 6.0, zw - 1.0));
    /* a second, smaller sector plaque */
    const sub = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({
      map: plaqueTexture('FECHS', 'ISLAMABAD'), roughness: 0.82,
    }));
    sub.position.set(19.35, 5.6, zw - 0.63);
    sub.rotation.y = PI;
    g.add(sub);
    g.add(box(1.25, 0.72, 0.14, M.stoneTrim, 19.35, 5.6, zw - 0.58));

    /* ---- 12 ft double-leaf vehicle gate, opening X = 1.2 .. 13.2 --------- */
    const leafH = 7.4;
    const gateLeafL = new THREE.Group();
    gateLeafL.name = 'gateLeafL';
    gateLeafL.add(ironLeaf(6.0, leafH, 1));
    gateLeafL.position.set(1.2, 0.12, zw);
    g.add(gateLeafL);

    const gateLeafR = new THREE.Group();
    gateLeafR.name = 'gateLeafR';
    gateLeafR.add(ironLeaf(6.0, leafH, -1));
    gateLeafR.position.set(13.2, 0.12, zw);
    g.add(gateLeafR);

    g.gateLeafL = gateLeafL;
    g.gateLeafR = gateLeafR;

    /* hinge posts flanking the vehicle opening */
    g.add(cyl(0.2, 0.22, leafH + 0.6, M.iron, 1.2, (leafH + 0.6) / 2, zw, 10));
    g.add(cyl(0.2, 0.22, leafH + 0.6, M.iron, 13.2, (leafH + 0.6) / 2, zw, 10));

    /* ---- 3.5 ft pedestrian gate, opening X = 15.25 .. 18.75 -------------- */
    const pedLeaf = new THREE.Group();
    pedLeaf.name = 'pedLeaf';
    pedLeaf.add(ironLeaf(3.5, 6.6, 1));
    pedLeaf.position.set(15.25, 0.12, zw);
    g.add(pedLeaf);
    g.pedLeaf = pedLeaf;
    g.add(cyl(0.17, 0.19, 7.0, M.iron, 15.25, 3.5, zw, 10));
    g.add(cyl(0.17, 0.19, 7.0, M.iron, 18.75, 3.5, zw, 10));
    /* wicket arch over the pedestrian gate */
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 8, 22, PI), M.iron);
    arch.position.set(17.0, 7.0, zw);
    arch.rotation.y = PI / 2;
    arch.castShadow = true;
    g.add(arch);
    const archLamp = box(0.4, 0.55, 0.4, L.lampGlass, 17.0, 8.5, zw);
    archLamp.castShadow = false;
    archLamp.userData.isLamp = true;
    g.add(archLamp);
    g.add(box(0.52, 0.12, 0.52, M.brass, 17.0, 8.84, zw));

    g.userData.label = 'Front Gate';
    return g;
  }

  /* =========================================================================
     6.  STREET — carriageway, footpath, kerbs, centre line, 2 lamps
     ====================================================================== */
  function buildStreet() {
    const g = new THREE.Group();
    g.name = 'street';
    const M = B.mats(), L = lmats();
    const X1 = -60, X2 = 90, W = X2 - X1;

    /* carriageway, top sits just below plot level */
    const road = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, 24), L.asphalt);
    road.position.set((X1 + X2) / 2, -0.30, -14);
    road.receiveShadow = true;
    road.userData.label = 'Carriageway';
    g.add(road);

    /* footpath, Z = -2 .. 0 */
    const fp = new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, 2.0), L.footpath);
    fp.position.set((X1 + X2) / 2, -0.06, -1.0);
    fp.receiveShadow = true;
    fp.userData.label = 'Footpath';
    g.add(fp);
    /* paving joints on the footpath, cheap */
    for (let x = X1; x <= X2; x += 4) {
      g.add(box(0.08, 0.06, 1.9, L.kerb, x, 0.06, -1.0));
    }

    /* kerbstones along Z = -2, dropped across the driveway crossover */
    const kerbRun = (kx1, kx2, top) => {
      const kw = kx2 - kx1;
      if (kw <= 0.05) return;
      const k = new THREE.Mesh(new THREE.BoxGeometry(kw, 0.85, 0.55), L.kerb);
      k.position.set((kx1 + kx2) / 2, top - 0.425, -2.22);
      k.castShadow = k.receiveShadow = true;
      g.add(k);
    };
    kerbRun(X1, 1.2, 0.42);
    kerbRun(1.2, 13.2, 0.12);     // dropped kerb at the vehicle crossover
    kerbRun(13.2, 15.0, 0.42);
    kerbRun(15.0, 19.0, 0.14);    // dropped kerb at the wicket
    kerbRun(19.0, X2, 0.42);

    /* rear kerb of the carriageway (far side) */
    const far = new THREE.Mesh(new THREE.BoxGeometry(W, 0.75, 0.55), L.kerb);
    far.position.set((X1 + X2) / 2, 0.0, -26.2);
    far.receiveShadow = true;
    g.add(far);

    /* dashed centre line */
    for (let x = X1 + 2; x < X2 - 2; x += 9) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 0.6), L.roadLine);
      dash.position.set(x, -0.03, -14);
      dash.receiveShadow = true;
      g.add(dash);
    }

    /* ---- two street lamps ------------------------------------------------ */
    [-7, 37].forEach((lx) => {
      const lamp = new THREE.Group();
      lamp.add(cyl(0.65, 0.8, 0.7, B.mats().concrete, lx, 0.3, -1.1, 10));
      lamp.add(cyl(0.28, 0.38, 17.0, M.iron, lx, 8.6, -1.1, 10));
      /* gooseneck arm reaching over the road */
      const arm = box(4.6, 0.24, 0.24, M.iron, lx, 17.0, -2.9);
      arm.rotation.y = PI / 2;
      lamp.add(arm);
      const knee = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.13, 6, 12, PI / 2), M.iron);
      knee.position.set(lx, 16.2, -1.1);
      knee.rotation.y = -PI / 2;
      knee.rotation.z = 0;
      lamp.add(knee);
      const head = box(1.5, 0.45, 0.95, M.iron, lx, 16.8, -5.0);
      lamp.add(head);
      const lens = box(1.25, 0.22, 0.75, L.lampCool, lx, 16.55, -5.0);
      lens.castShadow = false;
      lens.userData.isLamp = true;
      lamp.add(lens);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 16.4, 14, 1, true), L.glow);
      cone.position.set(lx, 8.3, -5.0);
      cone.rotation.x = PI;
      cone.castShadow = cone.receiveShadow = false;
      lamp.add(cone);
      lamp.userData.label = 'Street Lamp';
      g.add(lamp);
    });

    return g;
  }

  /* =========================================================================
     7.  NEIGHBOURS — cheap background massing, same 6 ft setback
     ====================================================================== */
  function neighbourBlock(x1, x2, outerX, rnd) {
    const g = new THREE.Group();
    const L = lmats();
    const z1 = 6, z2 = 54;
    const w = x2 - x1, d = z2 - z1;
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const topY = 26.5;

    /* plinth + main two-storey mass */
    g.add(box(w + 0.6, 2.0, d + 0.6, L.nbTrim, cx, 1.0, cz));
    const mass = box(w, topY - 2.0, d, L.nbWall, cx, 2.0 + (topY - 2.0) / 2, cz);
    g.add(mass);

    /* floor string course */
    g.add(box(w + 0.5, 0.45, d + 0.5, L.nbTrim, cx, 14.2, cz));
    /* cornice */
    g.add(box(w + 0.7, 0.55, d + 0.7, L.nbTrim, cx, topY - 0.3, cz));

    /* parapet ring, four thin slabs */
    const pt = 0.6, ph = 3.4, py = topY + ph / 2;
    g.add(box(w, ph, pt, L.nbWall, cx, py, z1 + pt / 2));
    g.add(box(w, ph, pt, L.nbWall, cx, py, z2 - pt / 2));
    g.add(box(pt, ph, d, L.nbWall, x1 + pt / 2, py, cz));
    g.add(box(pt, ph, d, L.nbWall, x2 - pt / 2, py, cz));
    g.add(box(w + 0.4, 0.3, pt + 0.4, L.nbTrim, cx, topY + ph, z1 + pt / 2));

    /* stair mumty box */
    g.add(box(11, 9.5, 12, L.nbWall, cx + (outerX > x1 ? -5 : 5), topY + 4.75, cz + 6));

    /* punched windows: street face + outer side face */
    const winMat = L.nbGlass;
    for (let f = 0; f < 2; f++) {
      const wy = 6.5 + f * 11.5;
      for (let i = 0; i < 3; i++) {
        const px = x1 + 5 + ((w - 10) * i) / 2;
        g.add(box(4.0, 5.6, 0.5, winMat, px, wy, z1 - 0.12));
        g.add(box(4.9, 0.4, 0.95, L.nbTrim, px, wy - 3.05, z1 - 0.2));
      }
      const sx = outerX + (outerX > x1 ? -0.12 : 0.12);
      for (let i = 0; i < 4; i++) {
        const pz = z1 + 7 + ((d - 16) * i) / 3 + rr(rnd, -1.0, 1.0);
        g.add(box(0.5, 5.2, 3.4, winMat, sx, wy, pz));
      }
    }

    /* their own front boundary wall */
    g.add(box(w + 0.6, 6.0, 0.75, L.nbWall, cx, 3.0, 0.375));
    g.add(box(w + 0.9, 0.3, 1.05, L.nbTrim, cx, 5.85, 0.375));

    /* a scrap of forecourt */
    g.add(plate({ x1: x1, z1: 0.9, x2: x2, z2: 6 }, 0.05, L.footpath, 0.15));

    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  function buildNeighbours(rnd) {
    const g = new THREE.Group();
    g.name = 'neighbours';
    const left = neighbourBlock(-31, -1, -31, rnd);
    left.userData.label = 'Neighbouring House (west)';
    const right = neighbourBlock(31, 61, 61, rnd);
    right.userData.label = 'Neighbouring House (east)';
    g.add(left, right);
    g.left = left;
    g.right = right;
    return g;
  }

  /* =========================================================================
     8.  TREES, SHRUBS, POTS
     ====================================================================== */
  /* broad chinar-like canopy */
  function chinar(x, z, rnd, scale) {
    const s = scale || 1;
    const g = new THREE.Group();
    const L = lmats();
    const trunkH = 13 * s;
    const tr = cyl(0.55 * s, 0.95 * s, trunkH, L.bark, 0, trunkH / 2, 0, 10);
    g.add(tr);
    /* buttress flare */
    g.add(cyl(0.95 * s, 1.4 * s, 1.2 * s, L.bark, 0, 0.6 * s, 0, 10));

    /* four main limbs */
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + rr(rnd, -0.3, 0.3);
      const lim = cyl(0.2 * s, 0.42 * s, 6.5 * s, L.bark, 0, 0, 0, 8);
      lim.position.set(Math.cos(a) * 1.8 * s, trunkH * 0.86 + 1.4 * s, Math.sin(a) * 1.8 * s);
      lim.rotation.z = -Math.cos(a) * 0.55;
      lim.rotation.x = Math.sin(a) * 0.55;
      g.add(lim);
    }

    /* canopy — layered icospheres, flat shaded */
    const blobs = [
      [0, trunkH + 4.2 * s, 0, 6.0 * s, L.leafA],
      [-3.6 * s, trunkH + 2.4 * s, 1.4 * s, 4.3 * s, L.leafB],
      [3.4 * s, trunkH + 2.9 * s, -1.7 * s, 4.6 * s, L.leafC],
      [1.1 * s, trunkH + 1.6 * s, 3.9 * s, 4.0 * s, L.leafB],
      [-1.4 * s, trunkH + 1.9 * s, -3.9 * s, 3.9 * s, L.leafA],
      [0.4 * s, trunkH + 6.6 * s, 0.6 * s, 3.6 * s, L.leafB],
    ];
    blobs.forEach((b) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(b[3], 1), b[4]);
      m.position.set(b[0] + rr(rnd, -0.5, 0.5), b[1], b[2] + rr(rnd, -0.5, 0.5));
      m.scale.set(1, rr(rnd, 0.66, 0.84), 1);
      m.rotation.y = rr(rnd, 0, PI);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    });

    g.position.set(x, 0, z);
    g.rotation.y = rr(rnd, 0, PI * 2);
    g.userData.label = 'Chinar';
    return g;
  }

  /* slim ashoka / cypress column */
  function ashoka(x, z, rnd, scale) {
    const s = scale || 1;
    const g = new THREE.Group();
    const L = lmats();
    g.add(cyl(0.24 * s, 0.4 * s, 4.0 * s, L.bark, 0, 2.0 * s, 0, 8));
    const tiers = 5;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const r = (2.5 - 1.5 * t) * s;
      const h = (7.0 - 1.6 * t) * s;
      const y = (3.2 + i * 3.5) * s;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), i % 2 ? L.leafC : L.leafD);
      cone.position.set(rr(rnd, -0.16, 0.16) * s, y + h / 2 - 1.2 * s, rr(rnd, -0.16, 0.16) * s);
      cone.rotation.y = rr(rnd, 0, PI);
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rr(rnd, 0, PI * 2);
    g.userData.label = 'Ashoka';
    return g;
  }

  function shrub(x, z, rnd, r) {
    const L = lmats();
    const g = new THREE.Group();
    const n = 3;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * rr(rnd, 0.6, 1.0), 0), i % 2 ? L.leafB : L.leafD);
      m.position.set(rr(rnd, -r * 0.5, r * 0.5), r * rr(rnd, 0.5, 1.0), rr(rnd, -r * 0.5, r * 0.5));
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(x, 0, z);
    return g;
  }

  /* flowering pot */
  function pot(x, z, rnd) {
    const L = lmats(), M = B.mats();
    const g = new THREE.Group();
    const h = rr(rnd, 1.5, 1.9);
    g.add(cyl(0.72, 0.52, h, L.terracotta, 0, h / 2, 0, 14));
    g.add(cyl(0.82, 0.82, 0.2, M.stoneTrim, 0, h - 0.06, 0, 14));
    g.add(cyl(0.66, 0.66, 0.12, L.soil, 0, h - 0.02, 0, 12));
    const blooms = [L.bloomA, L.bloomB, L.bloomC];
    const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), L.leafB);
    foliage.position.y = h + 0.5;
    foliage.scale.y = 0.8;
    foliage.castShadow = true;
    g.add(foliage);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 + rr(rnd, -0.4, 0.4);
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), blooms[Math.floor(rnd() * 3)]);
      f.position.set(Math.cos(a) * 0.62, h + 0.5 + rr(rnd, 0.1, 0.55), Math.sin(a) * 0.62);
      f.castShadow = true;
      g.add(f);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rr(rnd, 0, PI);
    return g;
  }

  function buildTrees(rnd) {
    const g = new THREE.Group();
    g.name = 'trees';

    /* two broad chinars on the street verge, framing the elevation */
    g.add(chinar(-8.5, -4.5, rnd, 1.0));
    /* the eastern chinar is pushed well clear of the hero sight line
       (camera 46,27,-27 -> target 15,9,24) so it frames the elevation
       from the edge instead of masking the porch and gate */
    g.add(chinar(48, -9, rnd, 0.88));

    /* three slim ashokas inside the boundary */
    g.add(ashoka(28.4, 1.5, rnd, 0.9));      // front lawn corner
    g.add(ashoka(1.8, 58.3, rnd, 0.82));     // rear court, west
    g.add(ashoka(28.6, 56.4, rnd, 0.76));    // rear court, east

    /* shrubs hugging the front boundary and the lawn corners */
    [[21.2, 1.0, 1.0], [24.3, 0.95, 0.9], [27.2, 3.2, 0.85], [16.0, 5.4, 0.8], [19.8, 5.4, 0.75]]
      .forEach(([sx, sz, sr]) => g.add(shrub(sx, sz, rnd, sr)));
    [[3.0, 56.0, 0.8], [6.5, 59.0, 0.7]].forEach(([sx, sz, sr]) => g.add(shrub(sx, sz, rnd, sr)));

    /* flowering pots marching up the driveway edge */
    [1.2, 3.0, 4.8].forEach((pz) => g.add(pot(1.35, pz, rnd)));
    [1.2, 3.0, 4.8].forEach((pz) => g.add(pot(13.35, pz, rnd)));
    /* a pair flanking the pedestrian walk at the house line */
    g.add(pot(15.9, 5.4, rnd));
    g.add(pot(18.1, 5.4, rnd));

    g.userData.label = 'Trees & Planting';
    return g;
  }

  /* =========================================================================
     9.  WATER FEATURE — reflecting pool with a brass spout
     ====================================================================== */
  function buildWaterFeature() {
    const g = new THREE.Group();
    g.name = 'waterFeature';
    const M = B.mats();

    const r = { x1: 20.4, z1: 1.0, x2: 27.4, z2: 3.7 };
    const w = r.x2 - r.x1, d = r.z2 - r.z1;
    const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;

    /* basin — dark marble tank, water surface just below the coping */
    g.add(box(w, 1.2, d, M.marbleDark, cx, -0.5, cz));
    const water = box(w - 0.1, 0.5, d - 0.1, M.water, cx, 0.05, cz);
    water.castShadow = false;
    water.userData.isWater = true;
    g.add(water);

    /* stone coping all round, top at 0.55 */
    const cw = 0.6;
    g.add(box(w + cw * 2, 0.55, cw, M.stoneTrim, cx, 0.275, r.z1 - cw / 2));
    g.add(box(w + cw * 2, 0.55, cw, M.stoneTrim, cx, 0.275, r.z2 + cw / 2));
    g.add(box(cw, 0.55, d, M.stoneTrim, r.x1 - cw / 2, 0.275, cz));
    g.add(box(cw, 0.55, d, M.stoneTrim, r.x2 + cw / 2, 0.275, cz));

    /* mosaic band on the inner face of the long sides — Mughal chowk feel */
    g.add(box(w, 0.3, 0.06, M.mosaic, cx, 0.18, r.z1 + 0.05));
    g.add(box(w, 0.3, 0.06, M.mosaic, cx, 0.18, r.z2 - 0.05));

    /* ---- brass spout on a small stone pedestal --------------------------- */
    const sx = cx, sz = r.z2 + 0.95;
    g.add(box(2.0, 2.3, 1.0, M.stone, sx, 1.15, sz));
    g.add(box(2.4, 0.28, 1.3, M.stoneTrim, sx, 2.4, sz));
    const spout = cyl(0.14, 0.14, 1.5, M.brass, sx, 2.05, sz - 0.75, 12);
    spout.rotation.x = PI / 2;
    g.add(spout);
    const rose = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.08, 8, 16), M.brass);
    rose.position.set(sx, 2.05, sz - 1.42);
    rose.rotation.y = PI / 2;
    rose.rotation.z = PI / 2;
    rose.castShadow = true;
    g.add(rose);
    /* the falling jet */
    const jet = cyl(0.09, 0.07, 2.0, M.water, sx, 1.4, sz - 1.9, 8);
    jet.rotation.x = 0.45;
    jet.castShadow = false;
    g.add(jet);
    /* four lotus-bud finials on the coping corners */
    [[r.x1 - cw / 2, r.z1 - cw / 2], [r.x2 + cw / 2, r.z1 - cw / 2],
     [r.x1 - cw / 2, r.z2 + cw / 2], [r.x2 + cw / 2, r.z2 + cw / 2]].forEach(([fx, fz]) => {
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), M.brass);
      b1.position.set(fx, 0.72, fz);
      b1.castShadow = true;
      g.add(b1);
      g.add(cyl(0.16, 0.2, 0.34, M.stoneTrim, fx, 0.72 - 0.32, fz, 10));
    });

    g.userData.label = 'Reflecting Pool';
    return g;
  }

  /* =========================================================================
     10.  LANDSCAPE LIGHTING — bollards + facade uplighters (no THREE.Light)
     ====================================================================== */
  function bollard(x, z) {
    const M = B.mats(), L = lmats();
    const g = new THREE.Group();
    g.add(cyl(0.5, 0.55, 0.3, M.stone, x, 0.15, z, 12));
    g.add(box(0.42, 2.2, 0.42, M.stoneTrim, x, 1.4, z));
    const lens = box(0.36, 0.42, 0.36, L.lampGlass, x, 2.72, z);
    lens.castShadow = false;
    lens.userData.isLamp = true;
    g.add(lens);
    g.add(box(0.56, 0.14, 0.56, M.brass, x, 3.0, z));
    const capMesh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 4), M.brass);
    capMesh.position.set(x, 3.22, z);
    capMesh.rotation.y = PI / 4;
    capMesh.castShadow = true;
    g.add(capMesh);
    /* soft pool of light on the paving */
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.4, 18), L.glow);
    pool.rotation.x = -PI / 2;
    pool.position.set(x, 0.13, z);
    g.add(pool);
    g.userData.label = 'Bollard Light';
    return g;
  }

  function uplighter(x, z) {
    const M = B.mats(), L = lmats();
    const g = new THREE.Group();
    g.add(cyl(0.42, 0.46, 0.5, M.iron, x, 0.2, z, 14));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), L.lampGlass);
    lens.rotation.x = -PI / 2;
    lens.position.set(x, 0.46, z);
    lens.userData.isLamp = true;
    g.add(lens);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 13.0, 16, 1, true), L.glow);
    beam.position.set(x, 6.9, z);
    beam.castShadow = beam.receiveShadow = false;
    g.add(beam);
    g.userData.label = 'Facade Uplighter';
    return g;
  }

  function buildLights() {
    const g = new THREE.Group();
    g.name = 'lights';

    /* bollards along the driveway and the wicket walk */
    [[13.6, 1.4], [13.6, 4.4], [1.4, 5.6], [19.3, 1.6], [19.3, 4.6]]
      .forEach(([x, z]) => g.add(bollard(x, z)));
    /* two more in the rear service court */
    g.add(bollard(9.6, 55.2));
    g.add(bollard(20.6, 55.2));

    /* two uplighters washing the drawing-room facade at Z = 6 */
    g.add(uplighter(17.2, 6.9));
    g.add(uplighter(28.2, 6.9));

    g.userData.label = 'Landscape Lighting';
    return g;
  }

  /* =========================================================================
     BUILD
     ====================================================================== */
  function build(opts) {
    const o = opts || {};
    const rnd = rngFrom(o.seed === undefined ? 0x4a1e5c3 : o.seed);
    lmats();

    const site = new THREE.Group();
    site.name = 'site';

    const terrain      = buildTerrain();
    const lawn         = buildLawn(rnd);
    const rear         = buildRear(rnd);
    const boundary     = buildBoundary();
    const gate         = buildGate();
    const street       = buildStreet();
    const neighbours   = buildNeighbours(rnd);
    const trees        = buildTrees(rnd);
    const waterFeature = buildWaterFeature();
    const lights       = buildLights();

    [terrain, lawn, rear, boundary, gate, street, neighbours, trees, waterFeature, lights]
      .forEach((grp) => site.add(grp));

    /* shadow flags: solids cast and receive, glow/water do not cast */
    site.traverse((m) => {
      if (!m.isMesh) return;
      if (m.material === LM.glow) { m.castShadow = false; m.receiveShadow = false; return; }
      if (m.userData.isLamp) { m.castShadow = false; m.receiveShadow = false; return; }
      if (m.castShadow === undefined) m.castShadow = true;
    });

    site.terrain = terrain;
    site.lawn = lawn;
    site.rear = rear;
    site.boundary = boundary;
    site.gate = gate;
    site.street = street;
    site.neighbours = neighbours;
    site.trees = trees;
    site.waterFeature = waterFeature;
    site.lights = lights;

    site.userData.label = 'Site — Jinnah Garden (FECHS), Islamabad';
    site.userData.plot = { width: PLAN.PLOT.width, depth: PLAN.PLOT.depth, marla: PLAN.PLOT.marla };
    return site;
  }

  /* swing the gate leaves: t = 0 shut, 1 fully open (~95 degrees) */
  function setGate(gate, t) {
    if (!gate) return;
    const a = Math.max(0, Math.min(1, t)) * (PI * 0.52);
    if (gate.gateLeafL) gate.gateLeafL.rotation.y = a;
    if (gate.gateLeafR) gate.gateLeafR.rotation.y = -a;
    if (gate.pedLeaf) gate.pedLeaf.rotation.y = a * 0.85;
  }

  window.SITE = { build, setGate };
})();
