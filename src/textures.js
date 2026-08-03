/* ============================================================================
   textures.js — procedural canvas textures. No external image files, so the
   whole model opens straight from disk with zero network access.
   ========================================================================== */
(function () {
  const cache = {};

  function canvas(size = 512) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }

  function tex(c, repeat = 1, aniso = 8) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = aniso;
    return t;
  }

  /* fractal value noise, drawn as translucent blobs */
  function grain(ctx, size, amount, alpha, hue) {
    for (let i = 0; i < amount; i++) {
      const r = Math.random() * size * 0.06 + 1;
      ctx.fillStyle = hue(Math.random());
      ctx.globalAlpha = alpha * Math.random();
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- lime plaster / stucco ---------------------------------------- */
  function plaster(base = '#efe7db', dark = '#d9cfc0') {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = base;
    x.fillRect(0, 0, S, S);
    grain(x, S, 2600, 0.16, (v) => (v > 0.5 ? dark : '#ffffff'));
    for (let i = 0; i < 300; i++) {
      x.strokeStyle = 'rgba(0,0,0,0.025)';
      x.lineWidth = Math.random() * 2;
      x.beginPath();
      const px = Math.random() * S, py = Math.random() * S;
      x.moveTo(px, py);
      x.lineTo(px + (Math.random() - 0.5) * 60, py + (Math.random() - 0.5) * 60);
      x.stroke();
    }
    return c;
  }

  /* ---------- coursed sandstone (Taxila / Margalla stone feel) -------------- */
  function sandstone() {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = '#c9ab84';
    x.fillRect(0, 0, S, S);
    const rows = 6, h = S / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (S / 8);
      const cols = 4;
      for (let i = -1; i < cols + 1; i++) {
        const w = S / cols;
        const px = i * w + off, py = r * h;
        const tone = 0.82 + Math.random() * 0.28;
        const R = Math.floor(201 * tone), G = Math.floor(171 * tone), B = Math.floor(132 * tone);
        x.fillStyle = `rgb(${R},${G},${B})`;
        x.fillRect(px + 1.5, py + 1.5, w - 3, h - 3);
        x.strokeStyle = 'rgba(120,96,68,0.55)';
        x.lineWidth = 2;
        x.strokeRect(px + 1.5, py + 1.5, w - 3, h - 3);
      }
    }
    grain(x, S, 2200, 0.2, (v) => (v > 0.5 ? '#8d7355' : '#ffffff'));
    return c;
  }

  /* ---------- polished marble / travertine floor --------------------------- */
  function marble(base = '#f2efe9', vein = '#b9b2a4') {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = base;
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = vein;
      x.globalAlpha = 0.05 + Math.random() * 0.14;
      x.lineWidth = 0.6 + Math.random() * 3.5;
      x.beginPath();
      let px = Math.random() * S, py = -10;
      x.moveTo(px, py);
      while (py < S + 10) {
        px += (Math.random() - 0.5) * 70;
        py += 14 + Math.random() * 26;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    x.globalAlpha = 1;
    grain(x, S, 900, 0.05, () => '#ffffff');
    return c;
  }

  /* ---------- marble laid in slabs with grout lines ------------------------ */
  function marbleTiles(base, vein, tiles = 2) {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.drawImage(marble(base, vein), 0, 0);
    x.strokeStyle = 'rgba(140,132,120,0.5)';
    x.lineWidth = 2;
    const step = S / tiles;
    for (let i = 0; i <= tiles; i++) {
      x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, S); x.stroke();
      x.beginPath(); x.moveTo(0, i * step); x.lineTo(S, i * step); x.stroke();
    }
    return c;
  }

  /* ---------- teak / walnut timber ----------------------------------------- */
  function wood(base = '#7a4a26', dark = '#4a2b14') {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = base;
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 190; i++) {
      x.strokeStyle = i % 3 === 0 ? dark : '#8d5c33';
      x.globalAlpha = 0.08 + Math.random() * 0.3;
      x.lineWidth = 0.5 + Math.random() * 2.6;
      x.beginPath();
      const y0 = Math.random() * S;
      x.moveTo(0, y0);
      for (let px = 0; px <= S; px += 32) x.lineTo(px, y0 + Math.sin(px * 0.03 + i) * 5 + (Math.random() - 0.5) * 3);
      x.stroke();
    }
    x.globalAlpha = 1;
    return c;
  }

  /* ---------- lawn --------------------------------------------------------- */
  function grass() {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = '#4d7a3a';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const g = Math.random();
      x.strokeStyle = g > 0.6 ? '#68954b' : g > 0.3 ? '#3f6a2f' : '#5a8a41';
      x.lineWidth = 1;
      const px = Math.random() * S, py = Math.random() * S;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 3, py - 3 - Math.random() * 4); x.stroke();
    }
    return c;
  }

  /* ---------- driveway pavers ---------------------------------------------- */
  function pavers() {
    const S = 512, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = '#6d6a64';
    x.fillRect(0, 0, S, S);
    const w = S / 4, h = S / 8;
    for (let r = 0; r < 8; r++) {
      for (let i = -1; i < 5; i++) {
        const px = i * w + (r % 2) * (w / 2), py = r * h;
        const t = 0.85 + Math.random() * 0.3;
        x.fillStyle = `rgb(${Math.floor(126 * t)},${Math.floor(121 * t)},${Math.floor(112 * t)})`;
        x.fillRect(px + 2, py + 2, w - 4, h - 4);
      }
    }
    grain(x, S, 1400, 0.12, (v) => (v > 0.5 ? '#3a3833' : '#a9a49a'));
    return c;
  }

  /* ---------- terracotta / mosaic accent band ------------------------------ */
  function mosaic() {
    const S = 256, c = canvas(S), x = c.getContext('2d');
    const pal = ['#1f5d6b', '#0f3f4d', '#c9a24a', '#8c3b2e', '#e8dcc0'];
    const n = 8, s = S / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        x.fillStyle = pal[(i * 3 + j * 5 + Math.floor(Math.random() * 2)) % pal.length];
        x.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
      }
    return c;
  }

  /* ---------- jali screen (alpha map) -------------------------------------- */
  function jaliAlpha() {
    const S = 256, c = canvas(S), x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, S, S);
    x.fillStyle = '#fff';
    const n = 4, s = S / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const cx = i * s + s / 2, cy = j * s + s / 2;
        // eight-pointed star, the classic Mughal jali motif
        x.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const rr = k % 2 === 0 ? s * 0.42 : s * 0.19;
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
          k === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
        }
        x.closePath();
        x.fill();
      }
    return c;
  }

  /* ---------- roughness helper: derive a map from a colour canvas ---------- */
  function toRough(c, lo = 0.35, hi = 0.95) {
    const S = c.width, out = canvas(S), x = out.getContext('2d');
    x.drawImage(c, 0, 0);
    const img = x.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
      const v = Math.floor((lo + (1 - l) * (hi - lo)) * 255);
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    x.putImageData(img, 0, 0);
    return out;
  }

  function get(name, builder, repeat) {
    if (!cache[name]) cache[name] = tex(builder(), repeat);
    return cache[name];
  }

  window.TEX = {
    plaster: (r = 0.25) => get('plaster', () => plaster(), r),
    plasterWarm: (r = 0.25) => get('plasterWarm', () => plaster('#e6d8c2', '#cdbca0'), r),
    plasterCool: (r = 0.25) => get('plasterCool', () => plaster('#f5f3ef', '#dedad2'), r),
    sandstone: (r = 0.25) => get('sandstone', sandstone, r),
    marble: (r = 0.25) => get('marble', () => marbleTiles('#f4f1ea', '#b5aa97', 2), r),
    marbleDark: (r = 0.25) => get('marbleDark', () => marbleTiles('#2f2c2a', '#6b6157', 2), r),
    marbleWarm: (r = 0.25) => get('marbleWarm', () => marbleTiles('#e9dcc6', '#b39a72', 2), r),
    wood: (r = 0.25) => get('wood', () => wood(), r),
    woodDark: (r = 0.25) => get('woodDark', () => wood('#4e2f18', '#2c1a0c'), r),
    woodFloor: (r = 0.2) => get('woodFloor', () => wood('#8a5a30', '#5a3517'), r),
    grass: (r = 0.5) => get('grass', grass, r),
    pavers: (r = 0.25) => get('pavers', pavers, r),
    mosaic: (r = 1) => get('mosaic', mosaic, r),
    jali: () => {
      if (!cache.jali) cache.jali = tex(jaliAlpha(), 1);
      return cache.jali;
    },
    rough: (name, src, lo, hi) => {
      if (!cache['r_' + name]) cache['r_' + name] = tex(toRough(src(), lo, hi), 1);
      return cache['r_' + name];
    },
  };
})();
