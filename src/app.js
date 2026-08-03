/* ============================================================================
   app.js — the viewer application for the Jinnah Garden Residence.

   Classic script, no modules. THREE, TEX, PLAN, B are globals.
   Optional globals consumed defensively (they may or may not be present):
       window.HOUSE  .build()  -> the building
       window.SITE   .build()  -> ground, boundary wall, neighbours, planting
       window.FURN   .build()  -> loose furniture
   Everything this file needs beyond those is generated here so the scene is
   never empty and never throws on a missing collaborator.

   Public API:  window.APP
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- timing */
  var T0 = (window.performance && performance.now) ? performance.now() : Date.now();
  var TIMINGS = [];
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function mark(label) {
    var t = now() - T0;
    TIMINGS.push({ label: label, ms: +t.toFixed(1) });
    if (window.console && console.log) console.log('[JGR] ' + label + ' — ' + t.toFixed(1) + ' ms');
  }

  /* ---------------------------------------------------------------- errors */
  function fail(err) {
    try {
      var box = document.getElementById('err');
      var pre = document.getElementById('errTxt');
      var msg = (err && err.message) ? err.message : String(err);
      var stack = (err && err.stack) ? err.stack : '(no stack)';
      pre.textContent =
        msg + '\n\n' + stack +
        '\n\n--- boot timeline ---\n' +
        TIMINGS.map(function (t) { return t.ms.toFixed(1).padStart(9) + ' ms   ' + t.label; }).join('\n') +
        '\n\n--- globals ---\n' +
        ['THREE', 'THREE.OrbitControls', 'THREE.RoomEnvironment', 'TEX', 'PLAN', 'B', 'HOUSE', 'SITE', 'FURN']
          .map(function (g) {
            var parts = g.split('.'), o = window, ok = true;
            for (var i = 0; i < parts.length; i++) { if (o && o[parts[i]] !== undefined) o = o[parts[i]]; else { ok = false; break; } }
            return (ok ? '  ok      ' : '  MISSING ') + g;
          }).join('\n');
      box.classList.add('show');
      var ld = document.getElementById('loader');
      if (ld) ld.classList.add('gone');
    } catch (e2) {
      alert('Fatal: ' + err);
    }
    if (window.console && console.error) console.error(err);
  }

  /* ------------------------------------------------------------- shorthand */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined) n.textContent = txt;
    return n;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function fmt(n, d) { return (+n).toFixed(d === undefined ? 0 : d).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  var RAD = Math.PI / 180, DEG = 180 / Math.PI;

  /* ======================================================================= */
  function boot() {

    if (!window.THREE) throw new Error('three.js did not load. Expected lib/three.min.js to define window.THREE.');
    if (!THREE.OrbitControls) throw new Error('OrbitControls did not load. Expected lib/OrbitControls.js.');
    if (!window.PLAN) throw new Error('src/plan.js did not load (window.PLAN missing).');
    if (!window.B) throw new Error('src/builders.js did not load (window.B missing).');
    mark('globals verified');

    var P = window.PLAN;
    var Y = P.Y, PLOT = P.PLOT, ENV = P.ENV, AREAS = P.AREAS;
    var MAT = B.mats();
    mark('material bank ready');

    /* =====================================================================
       1.  RENDERER / SCENE / CAMERA
       ===================================================================== */
    var canvas = $('view');
    var renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    renderer.setClearColor(0x0b0c0e, 1);

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x9fb6c8, 190, 900);

    var camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.35, 3000);
    camera.position.set(46, 27, -27);

    var controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.screenSpacePanning = true;
    controls.minDistance = 6;
    controls.maxDistance = 330;
    controls.maxPolarAngle = Math.PI * 0.497;
    controls.minPolarAngle = 0.03;
    controls.autoRotateSpeed = 0.45;
    controls.target.set(15, 9, 24);
    controls.update();
    mark('renderer + camera');

    /* ---- environment map (PMREM / RoomEnvironment) ---------------------- */
    try {
      if (THREE.RoomEnvironment && THREE.PMREMGenerator) {
        var pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        var roomScene = new THREE.RoomEnvironment();
        var envRT = pmrem.fromScene(roomScene, 0.04);
        scene.environment = envRT.texture;
        roomScene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        pmrem.dispose();
        mark('PMREM environment');
      } else {
        mark('PMREM skipped (RoomEnvironment unavailable)');
      }
    } catch (e) {
      if (console && console.warn) console.warn('[JGR] environment map failed, continuing without it', e);
    }

    /* =====================================================================
       2.  SKY DOME  (canvas gradient on an inverted sphere)
       ===================================================================== */
    var skyCanvas = document.createElement('canvas');
    skyCanvas.width = 8; skyCanvas.height = 256;
    var skyCtx = skyCanvas.getContext('2d');
    var skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.encoding = THREE.sRGBEncoding;
    skyTex.minFilter = THREE.LinearFilter;
    skyTex.magFilter = THREE.LinearFilter;
    skyTex.wrapS = THREE.ClampToEdgeWrapping;
    skyTex.wrapT = THREE.ClampToEdgeWrapping;

    var skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false });
    var skyDome = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 24), skyMat);
    skyDome.frustumCulled = false;
    skyDome.renderOrder = -1000;
    scene.add(skyDome);

    /* colour anchors */
    var C = {
      nightZ: new THREE.Color(0x050710), nightH: new THREE.Color(0x101a2c),
      dayZ: new THREE.Color(0x2b6ba6), dayH: new THREE.Color(0xc3d9e8),
      warmZ: new THREE.Color(0x4a3f70), warmH: new THREE.Color(0xe8894a)
    };
    var _z = new THREE.Color(), _h = new THREE.Color(), _m = new THREE.Color();

    function paintSky(elDeg) {
      var k = clamp((elDeg + 6) / 14, 0, 1);
      var warm = clamp(1 - Math.abs(elDeg - 3) / 15, 0, 1);
      _z.copy(C.nightZ).lerp(C.dayZ, k).lerp(C.warmZ, warm * 0.5);
      _h.copy(C.nightH).lerp(C.dayH, k).lerp(C.warmH, warm * 0.82);
      _m.copy(_z).lerp(_h, 0.55);
      var g = skyCtx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.00, '#' + _z.getHexString());
      g.addColorStop(0.42, '#' + _m.getHexString());
      g.addColorStop(0.80, '#' + _h.getHexString());
      g.addColorStop(1.00, '#' + _h.clone().multiplyScalar(0.72).getHexString());
      skyCtx.fillStyle = g;
      skyCtx.fillRect(0, 0, 8, 256);
      skyTex.needsUpdate = true;
      scene.fog.color.copy(_h).multiplyScalar(0.92);
      renderer.setClearColor(scene.fog.color, 1);
      return { zen: _z.clone(), hor: _h.clone(), warm: warm, day: k };
    }

    /* =====================================================================
       3.  LIGHTING
       ===================================================================== */
    var sun = new THREE.DirectionalLight(0xfff2df, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.06;
    sun.shadow.radius = 1.6;
    var sc = sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 460;
    sc.updateProjectionMatrix();
    sun.target.position.set(15, 8, 30);
    scene.add(sun);
    scene.add(sun.target);

    var hemi = new THREE.HemisphereLight(0xa8c8e4, 0x51452f, 0.55);
    hemi.position.set(15, 60, 30);
    scene.add(hemi);

    var amb = new THREE.AmbientLight(0x3d4a63, 0.16);
    scene.add(amb);

    /* warm interior lamps for night */
    var LAMP_SPOTS = [
      { x: 22, z: 14, y: Y.plinth + 8.5 },   // drawing room
      { x: 10, z: 36, y: Y.plinth + 9.5 },   // TV lounge / atrium
      { x: 25, z: 48, y: Y.plinth + 8.5 },   // kitchen
      { x: 7, z: 48, y: Y.plinth + 8.5 },   // bedroom 1
      { x: 22, z: 12, y: Y.ffFloor + 8.0 },  // master bedroom
      { x: 7, z: 24, y: Y.ffFloor + 8.0 },  // bedroom 2
      { x: 7, z: 14, y: Y.plinth + 9.0 }    // porch
    ];
    var nightLights = LAMP_SPOTS.map(function (s) {
      var pl = new THREE.PointLight(0xffb877, 0, 34, 1.7);
      pl.position.set(s.x, s.y, s.z);
      scene.add(pl);
      return pl;
    });
    mark('lighting rig');

    /* =====================================================================
       4.  CONTEXT GROUND  (always present, independent of site.js)
       ===================================================================== */
    var world = new THREE.Group(); world.name = 'world';
    scene.add(world);

    var groundMat = new THREE.MeshStandardMaterial({ color: 0x4a4a3c, roughness: 1, metalness: 0 });
    var groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), groundMat);
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = -0.06;
    groundPlane.receiveShadow = true;
    world.add(groundPlane);

    /* street strip in front of the plot (Z < 0) */
    var street = new THREE.Mesh(new THREE.PlaneGeometry(140, 26), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.95 }));
    street.rotation.x = -Math.PI / 2;
    street.position.set(15, -0.03, -13);
    street.receiveShadow = true;
    world.add(street);

    /* =====================================================================
       5.  BUILD THE MODEL (house / site / furniture, all optional)
       ===================================================================== */
    function callBuilder(ns, label) {
      if (!ns) { if (console.warn) console.warn('[JGR] ' + label + ' not present — skipped'); return null; }
      var fn = null, names = ['build', 'create', 'make', 'all', 'assemble'];
      for (var i = 0; i < names.length; i++) { if (typeof ns[names[i]] === 'function') { fn = ns[names[i]]; break; } }
      if (!fn) { if (console.warn) console.warn('[JGR] ' + label + ' exposes no build() — skipped'); return null; }
      var res;
      try { res = fn.call(ns); }
      catch (e1) {
        try { res = fn.call(ns, {}); }
        catch (e2) { if (console.warn) console.warn('[JGR] ' + label + '.build() threw', e1); return null; }
      }
      return res || null;
    }

    function asObject3D(res) {
      if (!res) return null;
      if (res.isObject3D) return res;
      var keys = ['group', 'root', 'object', 'obj', 'model', 'scene', 'g'];
      for (var i = 0; i < keys.length; i++) if (res[keys[i]] && res[keys[i]].isObject3D) return res[keys[i]];
      /* an object whose values are Object3Ds */
      var g = new THREE.Group(), found = 0;
      for (var k in res) if (res[k] && res[k].isObject3D) { g.add(res[k]); found++; }
      return found ? g : null;
    }

    var builtHouse = callBuilder(window.HOUSE, 'HOUSE');
    var houseRoot = asObject3D(builtHouse) || new THREE.Group();
    mark('HOUSE.build()');

    var builtSite = callBuilder(window.SITE, 'SITE');
    var siteRoot = asObject3D(builtSite) || new THREE.Group();
    mark('SITE.build()');

    var builtFurn = callBuilder(window.FURN || window.FURNITURE, 'FURN');
    var furnRoot = asObject3D(builtFurn) || new THREE.Group();
    mark('FURN.build()');

    /* --------- level buckets ------------------------------------------- */
    var LVL = { ground: new THREE.Group(), first: new THREE.Group(), roof: new THREE.Group() };
    LVL.ground.name = 'level-ground'; LVL.first.name = 'level-first'; LVL.roof.name = 'level-roof';
    world.add(LVL.ground); world.add(LVL.first); world.add(LVL.roof);

    var SITE_G = new THREE.Group(); SITE_G.name = 'site-landscape';
    var BOUND_G = new THREE.Group(); BOUND_G.name = 'site-boundary';
    var NEIGH_G = new THREE.Group(); NEIGH_G.name = 'site-neighbours';
    var GROUND_G = new THREE.Group(); GROUND_G.name = 'site-ground';   /* never toggled off */
    world.add(SITE_G); world.add(BOUND_G); world.add(NEIGH_G); world.add(GROUND_G);

    function levelOfY(y) { return y < 13.4 ? 'ground' : (y < 25.4 ? 'first' : 'roof'); }

    var _bb = new THREE.Box3();
    var furnitureNodes = [];
    var roofNodes = [];          /* roof decks — parented to the first floor */

    function isIdentity(o) {
      return o.position.lengthSq() < 1e-8 &&
        Math.abs(o.rotation.x) < 1e-8 && Math.abs(o.rotation.y) < 1e-8 && Math.abs(o.rotation.z) < 1e-8 &&
        Math.abs(o.scale.x - 1) < 1e-8 && Math.abs(o.scale.y - 1) < 1e-8 && Math.abs(o.scale.z - 1) < 1e-8;
    }

    /* If a builder returned a transformed root, bake that transform down into
       its children so re-parenting cannot move anything. */
    function bakeRoot(root) {
      root.updateMatrix();
      if (isIdentity(root)) return;
      root.children.forEach(function (c) { c.applyMatrix4(root.matrix); });
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.set(1, 1, 1);
      root.updateMatrix();
    }

    /* Split whatever the builders returned into ground / first / roof buckets
       by the vertical extent of each node. Nodes that straddle the whole
       building (i.e. a container) are opened up one level first, but only when
       their own transform is identity so nothing shifts. */
    function distribute(root, collectInto, depth) {
      var kids = root.children.slice();
      for (var i = 0; i < kids.length; i++) {
        var ch = kids[i];
        _bb.setFromObject(ch);
        if (_bb.isEmpty()) { LVL.ground.add(ch); if (collectInto) collectInto.push(ch); continue; }
        var span = _bb.max.y - _bb.min.y;
        if (span > 19 && ch.children.length > 1 && isIdentity(ch) && (depth || 0) < 3) {
          distribute(ch, collectInto, (depth || 0) + 1);
          root.remove(ch);
          continue;
        }
        var cY = (_bb.max.y + _bb.min.y) * 0.5;
        LVL[levelOfY(cY)].add(ch);
        if (collectInto) collectInto.push(ch);
      }
    }

    /* Fast path: house.js already hands back level containers, so trust them
       rather than inferring levels from bounding boxes. */
    bakeRoot(houseRoot);
    houseRoot.updateMatrixWorld(true);
    if (builtHouse && builtHouse.levels) {
      ['ground', 'first', 'roof'].forEach(function (k) {
        var src = builtHouse.levels[k] || builtHouse.levels[k === 'roof' ? 'mumty' : k];
        if (src && src.isObject3D) LVL[k].add(src);
      });
    }
    distribute(houseRoot, null, 0);

    /* Furniture: house.js parents it inside its own levels, so we only need
       handles for the toggle. Anything FURN built standalone gets bucketed. */
    if (builtHouse && builtHouse.furniture) {
      ['ground', 'first', 'roof'].forEach(function (k) {
        var f = builtHouse.furniture[k];
        if (f && f.isObject3D) furnitureNodes.push(f);
      });
    }
    /* the roof decks hang off the first-floor level so the storey views clip
       them correctly — grab a handle so the Roof toggle can lift the lid */
    if (builtHouse && builtHouse.roofDeck && builtHouse.roofDeck.isObject3D) {
      roofNodes.push(builtHouse.roofDeck);
    }
    bakeRoot(furnRoot);
    furnRoot.updateMatrixWorld(true);
    distribute(furnRoot, furnitureNodes, 0);
    mark('levels distributed  (G ' + LVL.ground.children.length + ' / F ' + LVL.first.children.length + ' / R ' + LVL.roof.children.length + ')');

    /* --------- site sorting --------------------------------------------- */
    function sortSite(root) {
      var kids = root.children.slice();
      for (var i = 0; i < kids.length; i++) {
        var ch = kids[i];
        var nm = ((ch.name || '') + ' ' + (ch.userData && ch.userData.kind ? ch.userData.kind : '')).toLowerCase();
        if (/boundar|compound|gate|fence|pillar|perimeter/.test(nm)) BOUND_G.add(ch);
        else if (/neighbour|neighbor|context|adjacent|massing/.test(nm)) NEIGH_G.add(ch);
        else if (/terrain|ground|street|road|footpath|kerb|curb/.test(nm)) GROUND_G.add(ch);
        else SITE_G.add(ch);
      }
    }
    if (builtSite && builtSite.boundary && builtSite.boundary.isObject3D) BOUND_G.add(builtSite.boundary);
    if (builtSite && builtSite.neighbours && builtSite.neighbours.isObject3D) NEIGH_G.add(builtSite.neighbours);
    if (builtSite && builtSite.neighbors && builtSite.neighbors.isObject3D) NEIGH_G.add(builtSite.neighbors);
    bakeRoot(siteRoot);
    siteRoot.updateMatrixWorld(true);
    sortSite(siteRoot);

    /* site.js lays its own terrain and street. Drop ours out of the way so the
       two ground planes cannot z-fight, and keep only the far context. */
    if (GROUND_G.children.length || SITE_G.children.length) {
      groundPlane.position.y = -0.6;
      groundPlane.receiveShadow = false;
      world.remove(street);
    }

    /* Does the site already carry something wall-like on the front or rear
       boundary?  (anything taller than 3.5 ft sitting on Z≈0 or Z≈60) */
    var siteHasWall = false;
    (function () {
      var b = new THREE.Box3();
      SITE_G.traverse(function (o) {
        if (siteHasWall || !o.isMesh) return;
        b.setFromObject(o);
        if (b.isEmpty()) return;
        if (b.max.y > 3.5 && (b.min.z < 1.5 || b.max.z > 58.5)) siteHasWall = true;
      });
    })();

    /* If site.js gave us no boundary wall, build a modest one so the plot reads. */
    if (BOUND_G.children.length === 0 && !siteHasWall) {
      /* front wall in segments, leaving a 13'-6" car gate and a 4'-0" wicket */
      [[[0, 0], [1.2, 0]], [[14.8, 0], [24.6, 0]], [[28.6, 0], [30, 0]]].forEach(function (seg) {
        BOUND_G.add(B.parapet(seg, 0, 5.6, 0.6, {}));
      });
      /* side returns only in the open front and rear yards — the party walls
         of the house already occupy X=0 and X=30 between Z=6 and Z=54 */
      [[[0, 0], [0, 6]], [[0, 54], [0, 60]], [[30, 0], [30, 6]], [[30, 54], [30, 60]], [[0, 60], [30, 60]]]
        .forEach(function (seg) { BOUND_G.add(B.parapet(seg, 0, 6.5, 0.6, {})); });
      /* gate piers */
      [1.2, 14.8, 24.6, 28.6].forEach(function (px) {
        var pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.4, 1.5), MAT.stone);
        pier.position.set(px, 3.7, 0);
        pier.castShadow = pier.receiveShadow = true;
        BOUND_G.add(pier);
        var cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 1.9), MAT.stoneTrim);
        cap.position.set(px, 7.55, 0);
        cap.castShadow = true;
        BOUND_G.add(cap);
      });
      BOUND_G.add(B.railing([[1.95, 0], [14.05, 0]], 0, 6.4, 'iron'));
      BOUND_G.add(B.railing([[25.35, 0], [27.85, 0]], 0, 6.4, 'iron'));
    }

    /* If nothing sits beyond the party lines, drop in neighbour massing.
       Measured over the built content only — the context ground plane is
       deliberately excluded. */
    var siteBox = new THREE.Box3();
    [LVL.ground, LVL.first, LVL.roof, SITE_G, BOUND_G].forEach(function (g) {
      if (!g.children.length) return;
      var b = new THREE.Box3().setFromObject(g);
      if (!b.isEmpty()) siteBox.union(b);
    });
    if (NEIGH_G.children.length === 0 && (siteBox.isEmpty() || (siteBox.min.x > -3 && siteBox.max.x < 33))) {
      var nMat = new THREE.MeshStandardMaterial({ color: 0xb9ac97, roughness: 0.96, metalness: 0 });
      [-30.75, 30.75].forEach(function (ox, idx) {
        var g = new THREE.Group();
        var body = new THREE.Mesh(new THREE.BoxGeometry(30, 24, 48), nMat);
        body.position.set(ox, 12, 30);
        body.castShadow = body.receiveShadow = true;
        g.add(body);
        var par = new THREE.Mesh(new THREE.BoxGeometry(30.6, 3.2, 48.6), nMat);
        par.position.set(ox, 25.6, 30);
        par.castShadow = par.receiveShadow = true;
        g.add(par);
        var mum = new THREE.Mesh(new THREE.BoxGeometry(11, 10, 13), nMat);
        mum.position.set(ox + (idx === 0 ? -6 : 6), 29, 28);
        mum.castShadow = mum.receiveShadow = true;
        g.add(mum);
        NEIGH_G.add(g);
      });
    }
    mark('site sorted (boundary ' + BOUND_G.children.length + ', neighbours ' + NEIGH_G.children.length + ')');

    /* =====================================================================
       6.  MATERIAL BOOK-KEEPING  (clipping variants, x-ray, ghost)
       ===================================================================== */
    /* persistent clipping-plane arrays, one per level; mutated in place.
       three r128 recompiles automatically when the plane count changes. */
    var LP = { ground: [], first: [], roof: [] };

    var variantCache = {};   /* uuid|level|state -> cloned material */
    var houseMeshes = [];    /* {mesh, lvl, mat, skip} */
    var lampRecords = [];
    var texSeen = [];

    function noteTexture(t) {
      if (!t || texSeen.indexOf(t) !== -1) return;
      texSeen.push(t);
      t.encoding = THREE.sRGBEncoding;
      t.needsUpdate = true;
    }

    function variant(mat, lvl, state) {
      var key = mat.uuid + '|' + lvl + '|' + state;
      var c = variantCache[key];
      if (c) return c;
      c = mat.clone();
      c.clippingPlanes = LP[lvl];
      c.clipShadows = true;
      c.side = THREE.DoubleSide;
      if (state === 'x') { c.transparent = true; c.opacity = 0.22; c.depthWrite = false; }
      else if (state === 'g') { c.transparent = true; c.opacity = 0.11; c.depthWrite = false; }
      variantCache[key] = c;
      return c;
    }

    /* A lamp gets its own material clone so night glow never leaks into the
       shared bank. Standard materials are driven through emissiveIntensity,
       unlit "glow" materials through their colour. */
    var WARM = new THREE.Color(0xffb877);
    function makeLamp(o) {
      if (!o.material || Array.isArray(o.material)) return;
      var m = o.material.clone();
      o.material = m;
      var rec = { mesh: o, mat: m };
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
        if (!m.emissive || (m.emissive.r + m.emissive.g + m.emissive.b) < 0.03) m.emissive = WARM.clone();
        m.emissiveIntensity = 0;
        rec.kind = 'std';
      } else {
        rec.kind = 'basic';
        rec.base = m.color ? m.color.clone() : WARM.clone();
      }
      lampRecords.push(rec);
      return rec;
    }

    function registerLevel(lvl) {
      LVL[lvl].traverse(function (o) {
        if (!o.isMesh) return;
        if (o.material && !Array.isArray(o.material)) {
          noteTexture(o.material.map);
          noteTexture(o.material.emissiveMap);
        }
        var isLamp = !!(o.userData && o.userData.isLamp);
        if (isLamp) makeLamp(o);
        /* Lamps are NOT skipped: they still need clipping-plane variants or
           their crystals and flames float free in the cutaway modes. They are
           only kept out of the glow/material re-read pass below. */
        houseMeshes.push({ mesh: o, lvl: lvl, mat: o.material, skip: Array.isArray(o.material), lamp: isLamp });
      });
    }
    registerLevel('ground'); registerLevel('first'); registerLevel('roof');

    /* Additively-blended "glow" cones and light pools belong to the night.
       One clone per source material, dimmed right down in daylight. */
    var glowClones = {}, glowList = [];
    function noteGlow(o) {
      var src = o.material;
      if (!src || src.blending !== THREE.AdditiveBlending) return;
      var c = glowClones[src.uuid];
      if (!c) {
        c = { mat: src.clone(), base: (src.opacity === undefined ? 1 : src.opacity) };
        glowClones[src.uuid] = c;
        glowList.push(c);
      }
      o.material = c.mat;
    }

    /* site meshes: colour-space fix, lamps and glows, but no clipping variants */
    [SITE_G, BOUND_G, NEIGH_G, GROUND_G, world].forEach(function (g) {
      g.traverse(function (o) {
        if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
        noteTexture(o.material.map);
        noteGlow(o);
        if (o.userData && o.userData.isLamp) makeLamp(o);
      });
    });
    for (var hm = 0; hm < houseMeshes.length; hm++) {
      if (!houseMeshes[hm].skip && !houseMeshes[hm].lamp && houseMeshes[hm].mesh.material) {
        noteGlow(houseMeshes[hm].mesh);
        houseMeshes[hm].mat = houseMeshes[hm].mesh.material;
      }
    }

    /* If nobody flagged a lamp, hang a few brass fixtures ourselves. */
    if (lampRecords.length === 0) {
      var lampGeo = new THREE.SphereGeometry(0.42, 14, 10);
      var lampPts = [
        { x: 5.4, y: Y.plinth + 8.6, z: 12, lvl: 'ground' },
        { x: 12.4, y: Y.plinth + 8.6, z: 12, lvl: 'ground' },
        { x: 1.6, y: 7.2, z: 1.0, lvl: 'ground' },
        { x: 28.4, y: 7.2, z: 1.0, lvl: 'ground' },
        { x: 15, y: Y.roof + 6.5, z: 44, lvl: 'roof' }
      ];
      lampPts.forEach(function (p) {
        var m = new THREE.MeshStandardMaterial({ color: 0xfff0d2, roughness: 0.4, emissive: WARM.clone(), emissiveIntensity: 0 });
        var mesh = new THREE.Mesh(lampGeo, m);
        mesh.position.set(p.x, p.y, p.z);
        mesh.userData.isLamp = true;
        LVL[p.lvl].add(mesh);
        lampRecords.push({ mesh: mesh, mat: m, kind: 'std' });
        houseMeshes.push({ mesh: mesh, lvl: p.lvl, mat: m, skip: false, lamp: true });
      });
    }
    mark('materials registered (' + houseMeshes.length + ' meshes, ' + lampRecords.length + ' lamps)');

    /* Lamp glow is driven on whatever material the mesh is CURRENTLY wearing —
       applyMaterials() may have swapped in a clipping variant clone, and the
       clone froze emissiveIntensity at the moment it was made. */
    var lampNight = 0;
    function applyLampGlow() {
      var lampI = lampNight * 2.6;
      for (var li = 0; li < lampRecords.length; li++) {
        var lr = lampRecords[li];
        var lm = lr.mesh.material;
        if (!lm || Array.isArray(lm)) continue;
        if (lr.kind === 'std') lm.emissiveIntensity = lampI;
        else if (lr.base && lm.color) lm.color.copy(lr.base).multiplyScalar(lerp(0.18, 1, lampNight));
      }
    }

    /* =====================================================================
       7.  ROOM MODEL  (schedule, plates, labels, outline)
       ===================================================================== */
    var LEVEL_Y = { ground: Y.plinth, first: Y.ffFloor, roof: Y.roof };
    var LEVEL_TITLE = { ground: 'Ground Floor', first: 'First Floor', roof: 'Roof & Mumty' };

    function planRoomList() {
      var out = [];
      P.ROOMS.ground.forEach(function (r) { out.push({ r: r, lvl: 'ground' }); });
      P.ROOMS.first.forEach(function (r) { out.push({ r: r, lvl: 'first' }); });
      P.ROOMS.mumty.forEach(function (r) { out.push({ r: r, lvl: 'roof' }); });
      (P.ROOF_OPEN || []).forEach(function (r) { out.push({ r: r, lvl: 'roof' }); });
      return out;
    }
    var planList = planRoomList();
    var planIndex = {};
    planList.forEach(function (e) { planIndex[e.r.n + '|' + e.r.x1 + '|' + e.r.z1] = e.lvl; });

    /* HOUSE.build().rooms is the source of truth when it is there. It may hand
       the rectangle back as {x1..} or nested as {rect:{x1..}}, and the name as
       .n or .name — both shapes are accepted. */
    function rectOf(r) { return (r && r.rect && r.rect.x1 !== undefined) ? r.rect : r; }

    function normalizeRooms() {
      var src = (builtHouse && Array.isArray(builtHouse.rooms) && builtHouse.rooms.length) ? builtHouse.rooms : null;
      var list = [], i;
      if (src) {
        for (i = 0; i < src.length; i++) {
          var r = src[i];
          var q = rectOf(r);
          if (!q || q.x1 === undefined || q.x2 === undefined) { src = null; break; }
          var nm = r.n || r.name;
          var lvl = r.level || r.lvl || planIndex[nm + '|' + q.x1 + '|' + q.z1];
          if (!lvl && typeof r.y === 'number') lvl = levelOfY(r.y);
          if (!lvl) lvl = 'ground';
          if (lvl === 'mumty') lvl = 'roof';
          if (!LEVEL_Y[lvl]) lvl = 'ground';
          list.push(mkRoom(r, lvl));
        }
      }
      if (!src || !list.length) {
        list = planList.map(function (e) { return mkRoom(e.r, e.lvl); });
      }
      return list;
    }
    function mkRoom(r, lvl) {
      var q = rectOf(r);
      var x1 = Math.min(q.x1, q.x2), x2 = Math.max(q.x1, q.x2);
      var z1 = Math.min(q.z1, q.z2), z2 = Math.max(q.z1, q.z2);
      var w = x2 - x1, d = z2 - z1;
      return {
        n: r.n || r.name || 'Room',
        x1: x1, x2: x2, z1: z1, z2: z2,
        cx: (x1 + x2) / 2, cz: (z1 + z2) / 2,
        w: w, d: d,
        area: (typeof r.area === 'number' && r.area > 0) ? r.area : w * d,
        kind: r.kind || 'room',
        note: r.note || '',
        lvl: lvl,
        y: (typeof r.y === 'number') ? r.y : LEVEL_Y[lvl]
      };
    }
    var rooms = normalizeRooms();
    mark('room schedule (' + rooms.length + ' spaces)');

    /* ---- pick plates ---------------------------------------------------- */
    var pickGroup = new THREE.Group(); pickGroup.name = 'pick-plates';
    world.add(pickGroup);
    rooms.forEach(function (rm) {
      var m = new THREE.MeshBasicMaterial({
        color: 0xc9a24a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide
      });
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(rm.w - 0.3, 0.6), 0.06, Math.max(rm.d - 0.3, 0.6)), m);
      mesh.position.set(rm.cx, rm.y + 0.16, rm.cz);
      mesh.renderOrder = 6;
      mesh.userData.room = rm;
      pickGroup.add(mesh);
      rm.plate = mesh;
      rm.plateMat = m;
    });

    /* ---- selection outline ---------------------------------------------- */
    var outlineMat = new THREE.LineBasicMaterial({ color: 0xffd479, transparent: true, opacity: 0.95, depthTest: false });
    var outlineGeo = new THREE.BufferGeometry();
    outlineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 3), 3));
    var outline = new THREE.LineLoop(outlineGeo, outlineMat);
    outline.frustumCulled = false;
    outline.renderOrder = 999;
    outline.visible = false;
    world.add(outline);

    function setOutline(rm) {
      if (!rm) { outline.visible = false; return; }
      var a = outlineGeo.attributes.position.array;
      var y = rm.y + 0.25 + explodeOffset(rm.lvl);
      var pts = [[rm.x1, rm.z1], [rm.x2, rm.z1], [rm.x2, rm.z2], [rm.x1, rm.z2], [rm.x1, rm.z1]];
      for (var i = 0; i < 5; i++) { a[i * 3] = pts[i][0]; a[i * 3 + 1] = y; a[i * 3 + 2] = pts[i][1]; }
      outlineGeo.attributes.position.needsUpdate = true;
      outlineGeo.computeBoundingSphere();
      outline.visible = true;
    }

    /* ---- room labels ---------------------------------------------------- */
    var labelHost = $('labels');
    rooms.forEach(function (rm) {
      var d = el('div', 'rlabel');
      d.appendChild(document.createTextNode(rm.n));
      var i = el('i', null, fmt(rm.area) + ' sf');
      d.appendChild(i);
      d.style.display = 'none';
      labelHost.appendChild(d);
      rm.label = d;
    });

    /* =====================================================================
       8.  DIMENSION OVERLAY
       ===================================================================== */
    var dimGroup = new THREE.Group(); dimGroup.name = 'dimensions';
    dimGroup.visible = false;
    world.add(dimGroup);
    var dimLabelHost = $('dimlabels');
    var dimLabels = [];

    (function buildDims() {
      var pos = [];
      var yy = 0.14;
      function seg(x1, z1, x2, z2) { pos.push(x1, yy, z1, x2, yy, z2); }
      function tick(x, z, dx, dz) { seg(x - dx, z - dz, x + dx, z + dz); }

      /* plot outline */
      seg(0, 0, 30, 0); seg(30, 0, 30, 60); seg(30, 60, 0, 60); seg(0, 60, 0, 0);
      /* setback lines */
      seg(0, 6, 30, 6); seg(0, 54, 30, 54);

      /* width dimension, offset in front of the plot */
      seg(0, -6, 30, -6); tick(0, -6, 0, 1.1); tick(30, -6, 0, 1.1);
      seg(0, 0, 0, -7.2); seg(30, 0, 30, -7.2);
      /* depth dimension, offset to the left */
      seg(-6, 0, -6, 60); tick(-6, 0, 1.1, 0); tick(-6, 60, 1.1, 0);
      seg(0, 0, -7.2, 0); seg(0, 60, -7.2, 60);
      /* setbacks + buildable depth, offset to the right */
      seg(34, 0, 34, 6); tick(34, 0, 1.1, 0); tick(34, 6, 1.1, 0);
      seg(34, 54, 34, 60); tick(34, 54, 1.1, 0); tick(34, 60, 1.1, 0);
      seg(39, 6, 39, 54); tick(39, 6, 1.1, 0); tick(39, 54, 1.1, 0);
      seg(30, 0, 40, 0); seg(30, 6, 40, 6); seg(30, 54, 40, 54); seg(30, 60, 40, 60);

      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      var m = new THREE.LineBasicMaterial({ color: 0xc9a24a, transparent: true, opacity: 0.75 });
      dimGroup.add(new THREE.LineSegments(g, m));

      [
        { t: "30'-0\"  PLOT WIDTH", x: 15, z: -8.6 },
        { t: "60'-0\"  PLOT DEPTH", x: -8.6, z: 30 },
        { t: "6'-0\" FRONT", x: 36.4, z: 3 },
        { t: "6'-0\" REAR", x: 36.4, z: 57 },
        { t: "48'-0\" BUILDABLE DEPTH", x: 41.5, z: 30 },
        { t: '1,800 SQ FT · 6.62 MARLA', x: 15, z: 66 }
      ].forEach(function (d) {
        var n = el('div', 'dlabel', d.t);
        n.style.display = 'none';
        dimLabelHost.appendChild(n);
        dimLabels.push({ node: n, v: new THREE.Vector3(d.x, 0.3, d.z) });
      });
    })();

    /* =====================================================================
       9.  EXPLODED-VIEW GUIDE LINES
       ===================================================================== */
    var guideLines = (function () {
      var pos = [];
      [[ENV.x1 + 0.4, ENV.z1 + 0.4], [ENV.x2 - 0.4, ENV.z1 + 0.4], [ENV.x2 - 0.4, ENV.z2 - 0.4], [ENV.x1 + 0.4, ENV.z2 - 0.4]]
        .forEach(function (p) { pos.push(p[0], Y.grade, p[1], p[0], Y.roof + 30, p[1]); });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      var m = new THREE.LineBasicMaterial({ color: 0xc9a24a, transparent: true, opacity: 0.32 });
      var l = new THREE.LineSegments(g, m);
      l.visible = false;
      world.add(l);
      return l;
    })();

    /* =====================================================================
       10.  STATE
       ===================================================================== */
    var S = {
      mode: 'exterior',
      time: 12.5,
      street: 135,          /* compass bearing the Z=0 edge faces */
      zcut: 30,
      explode: 0,
      explodeTarget: 0,
      selected: null,
      hovered: null,
      walk: false,
      tg: {
        roof: true, furniture: true, landscape: true, boundary: true, neighbours: true,
        labels: true, dims: false, shadows: true, sky: true, autorotate: false
      }
    };
    var LAT = 33.6 * RAD;               /* Islamabad */
    /* Day of the year the sun path is computed for. Late October sits close to
       the shadow-study sun architects use at this latitude: a 42° noon
       altitude that models the facades instead of flattening them, sunrise
       ~06:40 and sunset ~17:20, so both ends of the slider fall into night. */
    var DAY_OF_YEAR = 300;

    /* =====================================================================
       11.  SUN MODEL
       ===================================================================== */
    var sunInfo = { el: 0, az: 180 };

    function solar(hour) {
      var decl = 23.45 * Math.sin(2 * Math.PI * (284 + DAY_OF_YEAR) / 365) * RAD;
      var H = (hour - 12) * 15 * RAD;
      var sinEl = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H);
      sinEl = clamp(sinEl, -1, 1);
      var elv = Math.asin(sinEl);
      var cosAz = (Math.sin(decl) - sinEl * Math.sin(LAT)) / Math.max(1e-6, Math.cos(elv) * Math.cos(LAT));
      var az = Math.acos(clamp(cosAz, -1, 1)) * DEG;
      if (H > 0) az = 360 - az;
      return { el: elv * DEG, az: az };
    }

    /* world direction for a compass bearing (degrees) */
    function bearingDir(bearingDeg, out) {
      var d = (bearingDeg - S.street) * RAD;
      out = out || new THREE.Vector3();
      return out.set(Math.sin(d), 0, -Math.cos(d));
    }

    var _sd = new THREE.Vector3();
    function updateSun() {
      var s = solar(S.time);
      sunInfo = s;
      var elR = s.el * RAD;
      bearingDir(s.az, _sd);
      var R = 200;
      sun.position.set(
        sun.target.position.x + _sd.x * Math.cos(elR) * R,
        sun.target.position.y + Math.sin(elR) * R,
        sun.target.position.z + _sd.z * Math.cos(elR) * R
      );

      var sky = paintSky(s.el);
      var up = clamp(s.el / 16, 0, 1);
      var night = clamp(1 - (s.el + 3) / 9, 0, 1);

      sun.intensity = clamp(s.el / 9, 0, 1) * 2.7;
      sun.color.setHex(0xffffff).lerp(new THREE.Color(0xff9d54), clamp(1 - s.el / 16, 0, 1) * 0.85);
      sun.visible = s.el > -0.5;
      sun.castShadow = !!S.tg.shadows && s.el > 1.5;

      hemi.color.copy(sky.zen).lerp(new THREE.Color(0xffffff), 0.25);
      hemi.groundColor.setHex(0x4a4030).lerp(new THREE.Color(0x101828), night * 0.8);
      hemi.intensity = lerp(0.13, 0.62, up);

      amb.color.setHex(0x3d4a63).lerp(new THREE.Color(0x2a3f78), night);
      amb.intensity = lerp(0.12, 0.42, night);

      renderer.toneMappingExposure = lerp(1.18, 1.0, up);

      /* lamps + interior point lights */
      lampNight = night;
      applyLampGlow();
      for (var j = 0; j < nightLights.length; j++) nightLights[j].intensity = night * 1.15;
      for (var gi = 0; gi < glowList.length; gi++) glowList[gi].mat.opacity = glowList[gi].base * lerp(0.05, 1, night);

      /* readouts */
      var hh = Math.floor(S.time), mm2 = Math.round((S.time - hh) * 60);
      if (mm2 === 60) { mm2 = 0; hh += 1; }
      $('timeTxt').textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm2 < 10 ? '0' : '') + mm2;
      $('sunTxt').textContent = s.el > 0
        ? 'Altitude ' + s.el.toFixed(0) + '° · Azimuth ' + s.az.toFixed(0) + '° ' + compassName(s.az)
        : 'Below horizon · civil dusk';
      drawCompass();
    }

    function compassName(b) {
      var names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
      return names[Math.round(((b % 360) + 360) % 360 / 22.5) % 16];
    }
    var LONG_NAME = {
      N: 'North', NNE: 'North-North-East', NE: 'North-East', ENE: 'East-North-East',
      E: 'East', ESE: 'East-South-East', SE: 'South-East', SSE: 'South-South-East',
      S: 'South', SSW: 'South-South-West', SW: 'South-West', WSW: 'West-South-West',
      W: 'West', WNW: 'West-North-West', NW: 'North-West', NNW: 'North-North-West'
    };

    /* =====================================================================
       12.  COMPASS DIAL
       ===================================================================== */
    var cmp = $('compass');
    var cctx = cmp.getContext('2d');

    function drawCompass() {
      var W = cmp.width, H = cmp.height, cx = W / 2, cy = H / 2, R = W * 0.32;
      cctx.clearRect(0, 0, W, H);
      cctx.save();

      /* dial */
      cctx.beginPath(); cctx.arc(cx, cy, R + 12, 0, 6.2832);
      cctx.fillStyle = 'rgba(10,11,13,0.55)'; cctx.fill();
      cctx.lineWidth = 2; cctx.strokeStyle = 'rgba(255,255,255,0.10)'; cctx.stroke();

      function ptAt(bear, rad) {
        var d = (bear - S.street) * RAD;
        return [cx + Math.sin(d) * rad, cy - Math.cos(d) * rad];
      }

      /* ticks */
      for (var b = 0; b < 360; b += 15) {
        var major = (b % 45 === 0);
        var p1 = ptAt(b, R + 10), p2 = ptAt(b, R + (major ? 2 : 6));
        cctx.beginPath(); cctx.moveTo(p1[0], p1[1]); cctx.lineTo(p2[0], p2[1]);
        cctx.strokeStyle = major ? 'rgba(201,162,74,0.55)' : 'rgba(255,255,255,0.18)';
        cctx.lineWidth = major ? 2.4 : 1.4;
        cctx.stroke();
      }

      /* the plot: street edge is always toward the top of the dial */
      var pw = R * 0.46, pd = R * 0.92;
      cctx.fillStyle = 'rgba(201,162,74,0.10)';
      cctx.strokeStyle = 'rgba(201,162,74,0.75)';
      cctx.lineWidth = 2;
      cctx.beginPath(); cctx.rect(cx - pw / 2, cy - pd / 2, pw, pd); cctx.fill(); cctx.stroke();
      cctx.fillStyle = 'rgba(201,162,74,0.85)';
      cctx.fillRect(cx - pw / 2, cy - pd / 2 - 5, pw, 3.5);   /* street edge marker */

      /* cardinal letters */
      cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
      ['N', 'E', 'S', 'W'].forEach(function (L, i) {
        var p = ptAt(i * 90, R + 24);
        cctx.font = (L === 'N' ? 'bold ' : '') + '22px -apple-system,Segoe UI,Roboto,sans-serif';
        cctx.fillStyle = L === 'N' ? '#c9a24a' : 'rgba(255,255,255,0.42)';
        cctx.fillText(L, p[0], p[1]);
      });

      /* north needle */
      var n1 = ptAt(0, R - 4), n0 = ptAt(180, R * 0.28);
      cctx.beginPath(); cctx.moveTo(n0[0], n0[1]); cctx.lineTo(n1[0], n1[1]);
      cctx.strokeStyle = '#c9a24a'; cctx.lineWidth = 2.6; cctx.stroke();
      cctx.beginPath(); cctx.arc(n1[0], n1[1], 4.5, 0, 6.2832); cctx.fillStyle = '#c9a24a'; cctx.fill();

      /* sun marker */
      if (sunInfo.el > -2) {
        var sp = ptAt(sunInfo.az, R * 0.70);
        cctx.beginPath(); cctx.arc(sp[0], sp[1], 6.5, 0, 6.2832);
        cctx.fillStyle = sunInfo.el > 6 ? '#ffe9b8' : '#ff9d54';
        cctx.fill();
        cctx.beginPath(); cctx.arc(sp[0], sp[1], 11, 0, 6.2832);
        cctx.strokeStyle = 'rgba(255,220,150,0.35)'; cctx.lineWidth = 2; cctx.stroke();
      }
      cctx.restore();

      var nm = compassName(S.street);
      $('bearingTxt').textContent = Math.round(S.street) + '°';
      $('bearingSub').innerHTML = (LONG_NAME[nm] || nm) + '<br><span style="color:#57544e">Drag dial to match site</span>';
    }

    (function compassDrag() {
      var dragging = false, startBear = 0, startStreet = 0;
      function angAt(ev) {
        var r = cmp.getBoundingClientRect();
        var x = (ev.clientX - r.left) / r.width - 0.5;
        var y = (ev.clientY - r.top) / r.height - 0.5;
        return Math.atan2(x, -y) * DEG;
      }
      cmp.addEventListener('pointerdown', function (ev) {
        dragging = true; startBear = angAt(ev); startStreet = S.street;
        cmp.setPointerCapture(ev.pointerId); ev.preventDefault();
      });
      cmp.addEventListener('pointermove', function (ev) {
        if (!dragging) return;
        var d = angAt(ev) - startBear;
        S.street = ((startStreet - d) % 360 + 360) % 360;
        updateSun();
      });
      function end(ev) { if (dragging) { dragging = false; try { cmp.releasePointerCapture(ev.pointerId); } catch (e) { } } }
      cmp.addEventListener('pointerup', end);
      cmp.addEventListener('pointercancel', end);
    })();

    /* =====================================================================
       13.  VIEW MODES
       ===================================================================== */
    var planeCache = {
      gy: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
      fy: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
      /* +Z normal with a negated constant keeps z >= zcut, so the cut face
         opens toward the street camera the section preset flies to. */
      z: new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
    };

    var STATEOF = { ground: 'n', first: 'n', roof: 'n' };

    var MODE_CAM = {
      ground: { p: [40, 40, -18], t: [15, 3, 26] },
      first: { p: [40, 50, -14], t: [15, 15, 26] },
      roof: { p: [34, 62, -6], t: [15, 26, 30] },
      exploded: { p: [64, 56, -34], t: [15, 26, 30] },
      section: { p: [4, 20, -44], t: [15, 11, 26] },
      xray: { p: [48, 28, -26], t: [15, 12, 26] }
    };

    function setMode(mode, fly) {
      S.mode = mode;
      var btns = $('modes').children;
      for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-mode') === mode);

      /* reset planes */
      LP.ground.length = 0; LP.first.length = 0; LP.roof.length = 0;
      STATEOF.ground = STATEOF.first = STATEOF.roof = 'n';
      var vis = { ground: true, first: true, roof: true };

      if (mode === 'ground') {
        planeCache.gy.constant = Y.plinth + 4.5;
        LP.ground.push(planeCache.gy);
        vis.first = false; vis.roof = false;
      } else if (mode === 'first') {
        planeCache.gy.constant = Y.plinth + 2.5;
        planeCache.fy.constant = Y.ffFloor + 4.5;
        LP.ground.push(planeCache.gy);
        LP.first.push(planeCache.fy);
        vis.roof = false;
      } else if (mode === 'roof') {
        STATEOF.ground = 'g'; STATEOF.first = 'g';
      } else if (mode === 'xray') {
        STATEOF.ground = STATEOF.first = STATEOF.roof = 'x';
      } else if (mode === 'section') {
        planeCache.z.constant = -S.zcut;
        LP.ground.push(planeCache.z); LP.first.push(planeCache.z); LP.roof.push(planeCache.z);
      }

      S.explodeTarget = (mode === 'exploded') ? 1 : 0;
      guideLines.visible = (mode === 'exploded');
      $('sectionbar').classList.toggle('show', mode === 'section');

      MODE_VIS = vis;
      applyVisibility();
      applyMaterials();

      if (fly !== false && MODE_CAM[mode]) flyTo(MODE_CAM[mode].p, MODE_CAM[mode].t, 1100);
      countMeshes();
    }

    var MODE_VIS = { ground: true, first: true, roof: true };

    function applyVisibility() {
      LVL.ground.visible = MODE_VIS.ground;
      LVL.first.visible = MODE_VIS.first;
      LVL.roof.visible = MODE_VIS.roof && S.tg.roof;
      for (var rn = 0; rn < roofNodes.length; rn++) roofNodes[rn].visible = MODE_VIS.roof && S.tg.roof;
      SITE_G.visible = S.tg.landscape;
      BOUND_G.visible = S.tg.boundary;
      NEIGH_G.visible = S.tg.neighbours;
      for (var i = 0; i < furnitureNodes.length; i++) furnitureNodes[i].visible = S.tg.furniture;
      skyDome.visible = S.tg.sky;
      scene.background = S.tg.sky ? null : new THREE.Color(0x0d0f12);
      dimGroup.visible = S.tg.dims;
      /* pick plates follow their level */
      for (var j = 0; j < rooms.length; j++) {
        var rm = rooms[j];
        rm.plate.visible = levelVisible(rm.lvl);
      }
    }
    function levelVisible(lvl) {
      if (lvl === 'roof') return MODE_VIS.roof && S.tg.roof;
      return MODE_VIS[lvl];
    }

    function applyMaterials() {
      for (var i = 0; i < houseMeshes.length; i++) {
        var rec = houseMeshes[i];
        if (rec.skip) continue;
        var st = STATEOF[rec.lvl];
        if (st === 'n' && LP[rec.lvl].length === 0) rec.mesh.material = rec.mat;
        else rec.mesh.material = variant(rec.mat, rec.lvl, st);
      }
      /* variant clones carry a stale glow value — re-drive it */
      applyLampGlow();
    }

    /* =====================================================================
       14.  CAMERA TWEEN + PRESETS
       ===================================================================== */
    var tween = null;
    function flyTo(p, t, dur) {
      tween = {
        p0: camera.position.clone(), t0: controls.target.clone(),
        p1: new THREE.Vector3(p[0], p[1], p[2]), t1: new THREE.Vector3(t[0], t[1], t[2]),
        s: now(), d: dur || 1100
      };
    }
    function easeInOutCubic(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
    function stepTween() {
      if (!tween) return;
      var k = clamp((now() - tween.s) / tween.d, 0, 1);
      var e = easeInOutCubic(k);
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.t0, tween.t1, e);
      if (k >= 1) tween = null;
    }

    var CAMS = {
      hero: { p: [46, 27, -27], t: [15, 9, 24] },
      front: { p: [15, 15, -52], t: [15, 14, 22] },
      aerial: { p: [46, 92, -22], t: [15, 8, 30] },
      rear: { p: [12, 24, 112], t: [15, 11, 42] },
      porch: { p: [7.5, 7, -14], t: [11, 6, 16] },
      roof: { p: [-16, 46, -8], t: [16, 28, 28] }
    };

    controls.addEventListener('start', function () { tween = null; });

    /* =====================================================================
       15.  PICKING
       ===================================================================== */
    var ray = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    var tipEl = $('tip');
    var activePlates = [];

    function refreshPlateList() {
      activePlates.length = 0;
      for (var i = 0; i < rooms.length; i++) if (rooms[i].plate.visible) activePlates.push(rooms[i].plate);
    }

    function pickAt(cx, cy) {
      refreshPlateList();
      if (!activePlates.length) return null;
      ndc.x = (cx / window.innerWidth) * 2 - 1;
      ndc.y = -(cy / window.innerHeight) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      var hits = ray.intersectObjects(activePlates, false);
      return hits.length ? hits[0].object.userData.room : null;
    }

    function setHover(rm, cx, cy) {
      if (S.hovered !== rm) {
        if (S.hovered && S.hovered !== S.selected) S.hovered.plateMat.opacity = 0;
        S.hovered = rm;
        if (rm && rm !== S.selected) rm.plateMat.opacity = 0.20;
      }
      if (rm) {
        tipEl.innerHTML = '<b>' + rm.n + '</b><span>' + fmt(rm.area) + ' sq ft · ' + rm.w + '×' + rm.d + '</span>';
        var w = tipEl.offsetWidth || 160, h = tipEl.offsetHeight || 28;
        tipEl.style.left = clamp(cx + 16, 6, window.innerWidth - w - 6) + 'px';
        tipEl.style.top = clamp(cy - h - 12, 6, window.innerHeight - h - 6) + 'px';
        tipEl.style.opacity = 1;
        canvas.style.cursor = 'pointer';
      } else {
        tipEl.style.opacity = 0;
        canvas.style.cursor = '';
      }
    }

    function selectRoom(rm, fly) {
      if (S.selected && S.selected !== rm) S.selected.plateMat.opacity = 0;
      S.selected = rm || null;
      setOutline(rm);
      var rowsN = document.querySelectorAll('#sched .row');
      for (var i = 0; i < rowsN.length; i++) rowsN[i].classList.remove('sel');
      if (!rm) { $('card').classList.remove('show'); return; }
      rm.plateMat.opacity = 0.30;
      if (rm.row) rm.row.classList.add('sel');

      $('cardName').textContent = rm.n;
      $('cardMeta').textContent = LEVEL_TITLE[rm.lvl].toUpperCase() + ' · ' + rm.w + "'-0\" × " + rm.d + "'-0\"  ·  " + fmt(rm.area) + ' SQ FT · ' + rm.kind.toUpperCase();
      $('cardNote').textContent = rm.note || 'No design note recorded for this space.';
      $('card').classList.add('show');

      if (fly !== false) {
        /* make sure the room's level is legible */
        var want = rm.lvl === 'ground' ? 'ground' : (rm.lvl === 'first' ? 'first' : 'roof');
        if (S.mode !== want && S.mode !== 'xray' && S.mode !== 'section' && S.mode !== 'exploded') setMode(want, false);
        else if (S.mode === 'exterior') setMode(want, false);
        var h = rm.lvl === 'ground' ? 30 : (rm.lvl === 'first' ? 40 : 50);
        var dist = clamp(Math.max(rm.w, rm.d) * 1.7 + 14, 20, 46);
        var ry = rm.y + explodeOffset(rm.lvl);
        flyTo(
          [rm.cx + dist * 0.62, ry + h * 0.5, rm.cz - dist * 0.86],
          [rm.cx, ry + 4, rm.cz], 1000
        );
      }
    }

    canvas.addEventListener('pointermove', function (ev) {
      if (S.walk) return;
      var rm = pickAt(ev.clientX, ev.clientY);
      setHover(rm, ev.clientX, ev.clientY);
    });
    canvas.addEventListener('pointerleave', function () { setHover(null); });

    var downXY = null;
    canvas.addEventListener('pointerdown', function (ev) { downXY = [ev.clientX, ev.clientY]; });
    canvas.addEventListener('pointerup', function (ev) {
      if (S.walk || !downXY) return;
      var moved = Math.abs(ev.clientX - downXY[0]) + Math.abs(ev.clientY - downXY[1]);
      downXY = null;
      if (moved > 5 || ev.button !== 0) return;
      var rm = pickAt(ev.clientX, ev.clientY);
      selectRoom(rm, !!rm);
    });

    /* =====================================================================
       16.  RIGHT PANEL — area statement, bylaws, schedule
       ===================================================================== */
    (function buildStats() {
      var host = $('stats');
      var cells = [
        { u: 'Plot Area', v: fmt(AREAS.plot), s: 'sq ft' },
        { u: 'Plot Size', v: AREAS.marla.toFixed(2), s: 'marla' },
        { u: 'Max Footprint', v: fmt(AREAS.footprint), s: 'sq ft' },
        { u: 'Ground Floor', v: fmt(AREAS.ground), s: 'sq ft' },
        { u: 'First Floor', v: fmt(AREAS.first), s: 'sq ft' },
        { u: 'Mumty', v: fmt(AREAS.mumty), s: 'sq ft' },
        { u: 'Total Covered', v: fmt(AREAS.total), s: 'sq ft' },
        { u: 'Ground Coverage', v: AREAS.coverage.toFixed(1), s: '%' },
        { u: 'Open Space', v: fmt(AREAS.porch + AREAS.terrace + AREAS.balcony + AREAS.rearCourt), s: 'sq ft' }
      ];
      cells.forEach(function (c) {
        var d = el('div', 'stat');
        d.appendChild(el('u', null, c.u));
        var b = el('b', null, c.v);
        b.appendChild(el('small', null, ' ' + c.s));
        d.appendChild(b);
        host.appendChild(d);
      });

      var by = $('bylaw');
      [
        '6 ft mandatory front open space',
        '6 ft mandatory rear open space',
        'Party walls on both side lines (non-corner plot)',
        'Height limited to Ground + First + Mumty',
        '3 ft cantilever projection at first floor',
        'Rainwater harvesting recharge well provided'
      ].forEach(function (t) {
        var li = el('li');
        li.appendChild(el('i', null, '✓'));
        li.appendChild(el('span', null, t));
        by.appendChild(li);
      });
    })();

    (function buildSchedule() {
      var host = $('sched');
      ['ground', 'first', 'roof'].forEach(function (lvl) {
        var list = rooms.filter(function (r) { return r.lvl === lvl; });
        if (!list.length) return;
        var covered = list.reduce(function (s, r) { return s + (r.kind === 'open' ? 0 : r.area); }, 0);
        var h = el('div', 'lvlhead');
        h.appendChild(el('u', null, LEVEL_TITLE[lvl]));
        h.appendChild(el('span', null, fmt(covered) + ' sf covered'));
        host.appendChild(h);

        list.forEach(function (rm) {
          var row = el('div', 'row' + (rm.kind === 'open' ? ' open' : ''));
          var left = el('em', null, rm.n);
          if (rm.kind !== 'room') left.appendChild(el('span', 'k', rm.kind));
          row.appendChild(left);
          row.appendChild(el('b', null, fmt(rm.area)));
          row.addEventListener('mouseenter', function () {
            if (S.selected !== rm) rm.plateMat.opacity = 0.22;
          });
          row.addEventListener('mouseleave', function () {
            if (S.selected !== rm) rm.plateMat.opacity = 0;
          });
          row.addEventListener('click', function () { selectRoom(rm, true); });
          host.appendChild(row);
          rm.row = row;
        });
      });
    })();
    mark('UI panels built');

    /* =====================================================================
       17.  ROOM LABELS + DIM LABELS (projected each frame)
       ===================================================================== */
    var _pv = new THREE.Vector3();
    var _cw = new THREE.Vector3();
    var occRay = new THREE.Raycaster();
    var occIndex = 0;
    var houseMeshList = [];
    function rebuildOccluders() {
      houseMeshList.length = 0;
      for (var i = 0; i < houseMeshes.length; i++) {
        var r = houseMeshes[i];
        if (levelVisible(r.lvl)) houseMeshList.push(r.mesh);
      }
    }

    function project(x, y, z) {
      _pv.set(x, y, z).project(camera);
      return {
        x: (_pv.x * 0.5 + 0.5) * window.innerWidth,
        y: (-_pv.y * 0.5 + 0.5) * window.innerHeight,
        behind: _pv.z > 1 || _pv.z < -1
      };
    }

    var labelTick = 0;
    function updateLabels() {
      var show = S.tg.labels && !S.walk;
      labelTick++;
      if (labelTick % 2 === 0) return;

      if (!show) {
        for (var q = 0; q < rooms.length; q++) if (rooms[q].label.style.display !== 'none') rooms[q].label.style.display = 'none';
        return;
      }
      if (labelTick % 16 === 1) rebuildOccluders();

      camera.getWorldPosition(_cw);
      var occBudget = 3;
      for (var i = 0; i < rooms.length; i++) {
        var rm = rooms[i];
        var lbl = rm.label;
        if (!levelVisible(rm.lvl)) { lbl.style.display = 'none'; continue; }

        var ly = rm.y + (rm.kind === 'open' ? 2.4 : 4.6) + explodeOffset(rm.lvl);
        var p = project(rm.cx, ly, rm.cz);
        if (p.behind || p.x < -80 || p.x > window.innerWidth + 80 || p.y < -40 || p.y > window.innerHeight + 40) {
          lbl.style.display = 'none';
          continue;
        }
        var dist = _cw.distanceTo(_pv.set(rm.cx, ly, rm.cz));

        /* round-robin occlusion test so we never blow the frame budget */
        if (occBudget > 0 && (i % 5) === (occIndex % 5)) {
          occBudget--;
          var dir = _pv.set(rm.cx, ly, rm.cz).sub(_cw);
          var len = dir.length();
          dir.normalize();
          occRay.set(_cw, dir);
          occRay.near = 0.1;
          occRay.far = Math.max(0.2, len - 1.2);
          var hit = occRay.intersectObjects(houseMeshList, false);
          rm.occluded = hit.length > 0;
        }

        if (rm.occluded && S.mode !== 'xray') { lbl.style.display = 'none'; continue; }

        var op = clamp(1 - (dist - 45) / 105, 0.16, 1);
        lbl.style.display = '';
        lbl.style.opacity = op;
        lbl.style.transform = 'translate(-50%,-50%) translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
        lbl.classList.toggle('sel', S.selected === rm);
      }
      occIndex++;
    }

    function updateDimLabels() {
      var show = S.tg.dims && !S.walk;
      for (var i = 0; i < dimLabels.length; i++) {
        var d = dimLabels[i];
        if (!show) { d.node.style.display = 'none'; continue; }
        var p = project(d.v.x, d.v.y, d.v.z);
        if (p.behind) { d.node.style.display = 'none'; continue; }
        d.node.style.display = '';
        d.node.style.transform = 'translate(-50%,-50%) translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
      }
    }

    function explodeOffset(lvl) {
      if (lvl === 'first') return LVL.first.position.y;
      if (lvl === 'roof') return LVL.roof.position.y;
      return 0;
    }

    /* north arrow overlay */
    var northArr = $('northArr');
    var _n0 = new THREE.Vector3(), _n1 = new THREE.Vector3(), _nd = new THREE.Vector3();
    function updateNorthArrow() {
      bearingDir(0, _nd);
      _n0.set(15, 0, 30);
      _n1.copy(_n0).addScaledVector(_nd, 12);
      var a = project(_n0.x, _n0.y, _n0.z);
      var b = project(_n1.x, _n1.y, _n1.z);
      var ang = Math.atan2(b.y - a.y, b.x - a.x) * DEG + 90;
      northArr.style.transform = 'rotate(' + ang.toFixed(1) + 'deg)';
    }

    /* =====================================================================
       18.  WALKTHROUGH
       ===================================================================== */
    var WALK = {
      on: false, yaw: 0, pitch: 0, level: 0,
      keys: {}, vel: new THREE.Vector3(),
      floors: [Y.plinth, Y.ffFloor, Y.roof], eye: 5.5
    };
    var _euler = new THREE.Euler(0, 0, 0, 'YXZ');

    function walkStart() {
      if (WALK.on) return;
      WALK.on = S.walk = true;
      controls.enabled = false;
      tween = null;
      var dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      WALK.yaw = Math.atan2(-dir.x, -dir.z);
      WALK.pitch = Math.asin(clamp(dir.y, -1, 1));
      WALK.level = 0;
      camera.position.set(15, WALK.floors[0] + WALK.eye, 2.5);
      $('walkhud').classList.add('show');
      $('crosshair').classList.add('show');
      $('btnWalk').classList.add('on');
      setHover(null);
      if (canvas.requestPointerLock) canvas.requestPointerLock();
    }
    function walkStop() {
      if (!WALK.on) return;
      WALK.on = S.walk = false;
      WALK.keys = {};
      controls.enabled = true;
      var d = new THREE.Vector3();
      camera.getWorldDirection(d);
      controls.target.copy(camera.position).addScaledVector(d, 16);
      controls.update();
      $('walkhud').classList.remove('show');
      $('crosshair').classList.remove('show');
      $('btnWalk').classList.remove('on');
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    }
    document.addEventListener('pointerlockchange', function () {
      if (!document.pointerLockElement && WALK.on) walkStop();
    });
    document.addEventListener('mousemove', function (ev) {
      if (!WALK.on || !document.pointerLockElement) return;
      WALK.yaw -= (ev.movementX || 0) * 0.0022;
      WALK.pitch -= (ev.movementY || 0) * 0.0022;
      WALK.pitch = clamp(WALK.pitch, -1.35, 1.35);
    });

    function walkStep(dt) {
      _euler.set(WALK.pitch, WALK.yaw, 0);
      camera.quaternion.setFromEuler(_euler);

      var speed = (WALK.keys['shift'] ? 17 : 7) * dt;
      var fwd = (WALK.keys['w'] ? 1 : 0) - (WALK.keys['s'] ? 1 : 0);
      var str = (WALK.keys['d'] ? 1 : 0) - (WALK.keys['a'] ? 1 : 0);
      if (fwd || str) {
        var sinY = Math.sin(WALK.yaw), cosY = Math.cos(WALK.yaw);
        var dx = (-sinY * fwd + cosY * str) * speed;
        var dz = (-cosY * fwd - sinY * str) * speed;
        camera.position.x += dx;
        camera.position.z += dz;
      }
      camera.position.x = clamp(camera.position.x, 0.6, PLOT.width - 0.6);
      camera.position.z = clamp(camera.position.z, 0.6, PLOT.depth - 0.6);
      var targetY = WALK.floors[WALK.level] + WALK.eye;
      camera.position.y += (targetY - camera.position.y) * clamp(dt * 7, 0, 1);
    }

    /* =====================================================================
       19.  UI WIRING
       ===================================================================== */
    var modeKeys = ['exterior', 'ground', 'first', 'roof', 'xray', 'exploded', 'section'];

    (function wire() {
      /* view modes */
      var mb = $('modes').children;
      for (var i = 0; i < mb.length; i++) {
        (function (btn) {
          btn.addEventListener('click', function () { setMode(btn.getAttribute('data-mode'), true); });
        })(mb[i]);
      }

      /* camera presets */
      var cb = $('cams').children;
      for (var j = 0; j < cb.length; j++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var c = CAMS[btn.getAttribute('data-cam')];
            if (c) flyTo(c.p, c.t, 1200);
          });
        })(cb[j]);
      }

      /* time */
      $('time').addEventListener('input', function () { S.time = +this.value; updateSun(); });

      /* bearing presets */
      var rb = document.querySelectorAll('[data-bear]');
      for (var k = 0; k < rb.length; k++) {
        (function (btn) {
          btn.addEventListener('click', function () { S.street = +btn.getAttribute('data-bear'); updateSun(); });
        })(rb[k]);
      }

      /* toggles */
      var tgs = document.querySelectorAll('[data-tg]');
      for (var m = 0; m < tgs.length; m++) {
        (function (inp) {
          var key = inp.getAttribute('data-tg');
          inp.addEventListener('change', function () { setToggle(key, inp.checked); });
        })(tgs[m]);
      }

      /* section slider */
      $('zcut').addEventListener('input', function () {
        S.zcut = +this.value;
        planeCache.z.constant = -S.zcut;
        $('zcutTxt').textContent = S.zcut.toFixed(1) + ' ft';
      });

      /* icon buttons */
      $('btnWalk').addEventListener('click', function () { WALK.on ? walkStop() : walkStart(); });
      $('btnShot').addEventListener('click', screenshot);
      $('btnFull').addEventListener('click', toggleFullscreen);
      $('btnHelp').addEventListener('click', function () { $('help').classList.toggle('show'); });
      $('helpClose').addEventListener('click', function () { $('help').classList.remove('show'); });
      $('help').addEventListener('click', function (ev) { if (ev.target === $('help')) $('help').classList.remove('show'); });
      $('cardX').addEventListener('click', function () { selectRoom(null); });

      /* mobile sheets */
      $('tabL').addEventListener('click', function () {
        $('right').classList.remove('open');
        $('left').classList.toggle('open');
        $('tabL').classList.toggle('on', $('left').classList.contains('open'));
        $('tabR').classList.remove('on');
      });
      $('tabR').addEventListener('click', function () {
        $('left').classList.remove('open');
        $('right').classList.toggle('open');
        $('tabR').classList.toggle('on', $('right').classList.contains('open'));
        $('tabL').classList.remove('on');
      });
    })();

    function setToggle(key, val) {
      S.tg[key] = val;
      var inp = document.querySelector('[data-tg="' + key + '"]');
      if (inp) inp.checked = val;
      if (key === 'autorotate') controls.autoRotate = val;
      if (key === 'shadows') { renderer.shadowMap.enabled = true; updateSun(); }
      applyVisibility();
      if (key === 'roof' || key === 'furniture') countMeshes();
    }

    function screenshot() {
      try {
        renderer.render(scene, camera);
        var url = renderer.domElement.toDataURL('image/png');
        var a = document.createElement('a');
        a.href = url;
        a.download = 'jinnah-garden-residence-' + S.mode + '-' + Date.now() + '.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (e) {
        if (console.warn) console.warn('[JGR] screenshot failed', e);
      }
    }

    function toggleFullscreen() {
      var d = document;
      if (!d.fullscreenElement && !d.webkitFullscreenElement) {
        var e2 = d.documentElement;
        (e2.requestFullscreen || e2.webkitRequestFullscreen || function () { }).call(e2);
      } else {
        (d.exitFullscreen || d.webkitExitFullscreen || function () { }).call(d);
      }
    }

    /* keyboard ------------------------------------------------------------ */
    window.addEventListener('keydown', function (ev) {
      var tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = ev.key.toLowerCase();

      if (WALK.on) {
        WALK.keys['shift'] = !!ev.shiftKey;
        if (k === 'w' || k === 'a' || k === 's' || k === 'd') { WALK.keys[k] = true; ev.preventDefault(); return; }
        if (k === ' ') { WALK.level = Math.min(2, WALK.level + 1); ev.preventDefault(); return; }
        if (k === 'control') { WALK.level = Math.max(0, WALK.level - 1); ev.preventDefault(); return; }
        if (k === 'escape') { walkStop(); return; }
        return;
      }

      if (k >= '1' && k <= '7') { setMode(modeKeys[+k - 1], true); return; }
      if (k === 'r') { setToggle('autorotate', !S.tg.autorotate); return; }
      if (k === 'l') { setToggle('labels', !S.tg.labels); return; }
      if (k === 'd') { setToggle('dims', !S.tg.dims); return; }
      if (k === 'f') { toggleFullscreen(); return; }
      if (k === 'p') { screenshot(); return; }
      if (k === 'w') { walkStart(); return; }
      if (k === '?' || (k === '/' && ev.shiftKey)) { $('help').classList.toggle('show'); return; }
      if (k === 'escape') { selectRoom(null); $('help').classList.remove('show'); return; }
    });
    window.addEventListener('keyup', function (ev) {
      var k = ev.key.toLowerCase();
      if (k === 'shift') WALK.keys['shift'] = false;
      if (WALK.keys[k] !== undefined) WALK.keys[k] = false;
    });
    window.addEventListener('blur', function () { WALK.keys = {}; });

    /* resize -------------------------------------------------------------- */
    function resize() {
      var w = window.innerWidth, h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

    /* =====================================================================
       20.  HUD / STATS
       ===================================================================== */
    function countVisible(node) {
      if (!node.visible) return 0;
      var n = node.isMesh ? 1 : 0;
      for (var i = 0; i < node.children.length; i++) n += countVisible(node.children[i]);
      return n;
    }
    function countMeshes() {
      $('meshes').textContent = fmt(countVisible(scene));
    }

    var fpsAcc = 0, fpsFrames = 0, fpsLast = now();
    function updateHud() {
      fpsFrames++;
      var t = now();
      if (t - fpsLast > 500) {
        $('fps').textContent = (fpsFrames * 1000 / (t - fpsLast)).toFixed(0);
        $('tris').textContent = fmt(renderer.info.render.triangles);
        fpsLast = t; fpsFrames = 0;
      }
    }

    /* =====================================================================
       21.  MAIN LOOP
       ===================================================================== */
    var clock = new THREE.Clock();
    var firstFrame = true;

    function frame() {
      requestAnimationFrame(frame);
      var dt = Math.min(clock.getDelta(), 0.1);

      /* explode tween */
      if (Math.abs(S.explode - S.explodeTarget) > 0.0008) {
        S.explode += (S.explodeTarget - S.explode) * clamp(dt * 4.2, 0, 1);
        if (Math.abs(S.explode - S.explodeTarget) <= 0.0008) S.explode = S.explodeTarget;
        LVL.first.position.y = S.explode * 13;
        LVL.roof.position.y = S.explode * 26;
        for (var i = 0; i < rooms.length; i++) {
          var rm = rooms[i];
          if (rm.lvl === 'first') rm.plate.position.y = rm.y + 0.16 + S.explode * 13;
          else if (rm.lvl === 'roof') rm.plate.position.y = rm.y + 0.16 + S.explode * 26;
        }
        if (S.selected) setOutline(S.selected);
      }

      if (WALK.on) {
        walkStep(dt);
      } else {
        stepTween();
        controls.autoRotate = S.tg.autorotate && !tween;
        controls.update();
      }

      renderer.render(scene, camera);

      updateLabels();
      updateDimLabels();
      updateNorthArrow();
      updateHud();

      if (firstFrame) {
        firstFrame = false;
        mark('first frame rendered');
        var ld = $('loader');
        setTimeout(function () { ld.classList.add('gone'); }, 220);
        setTimeout(function () { if (ld.parentNode) ld.parentNode.removeChild(ld); }, 1200);
        /* first-run help */
        var seen = false;
        try { seen = window.localStorage && localStorage.getItem('jgr.seen') === '1'; } catch (e) { seen = false; }
        if (!seen) {
          setTimeout(function () { $('help').classList.add('show'); }, 700);
          try { if (window.localStorage) localStorage.setItem('jgr.seen', '1'); } catch (e2) { }
        }
      }
    }

    /* =====================================================================
       22.  GO
       ===================================================================== */
    $('zcutTxt').textContent = S.zcut.toFixed(1) + ' ft';
    updateSun();
    setMode('exterior', false);
    countMeshes();
    resize();
    frame();
    mark('boot complete');

    /* public API ---------------------------------------------------------- */
    window.APP = {
      THREE: THREE,
      scene: scene, camera: camera, renderer: renderer, controls: controls,
      levels: LVL, site: SITE_G, boundary: BOUND_G, neighbours: NEIGH_G,
      rooms: rooms, state: S, timings: TIMINGS,
      setMode: function (m) { setMode(m, true); },
      setTime: function (h) { S.time = clamp(+h, 5, 21); $('time').value = S.time; updateSun(); },
      setBearing: function (b) { S.street = ((+b % 360) + 360) % 360; updateSun(); },
      setToggle: setToggle,
      select: function (name) {
        for (var i = 0; i < rooms.length; i++) if (rooms[i].n === name) { selectRoom(rooms[i], true); return rooms[i]; }
        return null;
      },
      flyTo: flyTo, camPresets: CAMS,
      walkStart: walkStart, walkStop: walkStop,
      screenshot: screenshot
    };
  }

  /* ---------------------------------------------------------------- start */
  function start() {
    try { boot(); } catch (e) { fail(e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
