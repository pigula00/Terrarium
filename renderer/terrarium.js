// ============================================================
//  Akwarium â€“ prototyp: dolina w przekroju (pixel art, widok z boku).
//  Istoty chodzÄ…, rÄ…biÄ… drzewa, zbierajÄ… jagody, kopiÄ… korytarze,
//  budujÄ… chaty i wydeptujÄ… Ĺ›cieĹĽki. DzieĹ„ i noc wedĹ‚ug zegara.
//  Parametry adresu: ?godzina=21.5 (wymuĹ› porÄ™), ?szybko=20 (przyspiesz), ?ziarno=7
// ============================================================
(() => {
  const PW = 640, PH = 360, T = 4, TW = PW / T, TH = PH / T;
  const Q = new URLSearchParams(location.search);
  const FORCE_HOUR = Q.has('godzina') ? Number(Q.get('godzina')) : null;
  const SPEED = Number(Q.get('szybko') || 1);
  const SEED = Number(Q.get('ziarno') || 20261202);

  const cv = document.getElementById('c');
  cv.width = PW; cv.height = PH;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // ---------- losowoĹ›Ä‡ i szum ----------
  let rs = SEED >>> 0;
  const rnd = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263 + SEED) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; };
  const vnoise2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- kafelki ----------
  const AIR = 0, DIRT = 1, GRASS = 2, STONE = 3, WATER = 4, SAND = 5, TRUNK = 6, LEAF = 7, PATH = 8, ORE = 10, LADDER = 11, BUSH = 12, TORCH = 13;
  const tile = new Uint8Array(TW * TH);
  const wall = new Uint8Array(TW * TH);       // tĹ‚o podziemia (Ĺ›ciana jaskini)
  const surf = new Int16Array(TW);            // pierwszy wiersz gruntu w kolumnie
  const traffic = new Float32Array(TW);       // wydeptywanie Ĺ›cieĹĽek
  const at = (x, y) => (x < 0 || x >= TW || y < 0 || y >= TH ? STONE : tile[y * TW + x]);
  const set = (x, y, v) => { if (x >= 0 && x < TW && y >= 0 && y < TH) { tile[y * TW + x] = v; dirty = true; } };
  const SOLID = new Set([DIRT, GRASS, STONE, SAND, PATH, ORE]);
  let dirty = true;

  // ---------- generowanie doliny ----------
  const camp = { col: 52 };
  for (let x = 0; x < TW; x++) surf[x] = Math.round(40 + 9 * (vnoise(x / 34, 1) - 0.5) * 2 + 3 * (vnoise(x / 9, 2) - 0.5) * 2);
  // pĹ‚askie miejsce na obozowisko
  const campLvl = surf[camp.col];
  for (let x = camp.col - 12; x <= camp.col + 30; x++) { const k = sm(0, 6, Math.min(x - (camp.col - 12), camp.col + 30 - x)); surf[x] = Math.round(lerp(surf[x], campLvl, k)); }
  // jeziorko
  const lakeA = 104, lakeB = 128;
  for (let x = lakeA; x <= lakeB; x++) surf[x] += Math.round(6 * Math.sin(Math.PI * (x - lakeA) / (lakeB - lakeA)));
  const lakeLevel = Math.min(surf[lakeA - 1], surf[lakeB + 1]) + 1;
  for (let x = 0; x < TW; x++) {
    const s = surf[x], dirtDepth = 6 + Math.round(vnoise(x / 7, 3) * 5);
    for (let y = s; y < TH; y++) {
      wall[y * TW + x] = 1;
      let v = y === s ? GRASS : y < s + dirtDepth ? DIRT : STONE;
      if (x >= lakeA - 1 && x <= lakeB + 1 && y < s + 2 && s >= lakeLevel) v = SAND;
      if (v === STONE && y > s + 10 && y < TH - 3 && vnoise2(x / 8, y / 5) > 0.66) v = AIR;   // jaskinie
      if (v === STONE && hash(x * 3, y * 7) < 0.025) v = ORE;
      tile[y * TW + x] = v;
    }
    for (let y = lakeLevel; y < s; y++) if (x > lakeA - 3 && x < lakeB + 3) tile[y * TW + x] = WATER;
  }
  // drzewa i krzewy
  const trees = [];
  const plantTree = (c) => {
    const base = surf[c] - 1, h = rint(5, 9);
    for (let i = 0; i < h; i++) set(c, base - i, TRUNK);
    const top = base - h + 1, r = rint(2, 3);
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r - 1; dy++) {
      if (dx * dx + dy * dy * 1.4 > r * r + 1) continue;
      if (at(c + dx, top + dy) === AIR) set(c + dx, top + dy, LEAF);
    }
    trees.push({ col: c, base, h, r, hp: 5, top });
  };
  const freeForTree = (c) => c > 3 && c < TW - 4 && !(c > lakeA - 4 && c < lakeB + 4) && Math.abs(c - camp.col) > 14 && !(c > camp.col && c < camp.col + 32) && at(c, surf[c]) === GRASS && !trees.some((t) => Math.abs(t.col - c) < 4);
  for (let c = 4; c < TW - 4; c += rint(4, 8)) if (freeForTree(c)) plantTree(c);
  const bushes = [];
  for (let k = 0; k < 14; k++) { const c = rint(5, TW - 6); if (at(c, surf[c]) === GRASS && at(c, surf[c] - 1) === AIR) { set(c, surf[c] - 1, BUSH); bushes.push({ col: c, berries: 3 }); } }

  // ---------- plan kopania: szyb, korytarz, komora ----------
  const shaftCol = camp.col - 6;
  const shaftTop = surf[shaftCol];
  const floorRow = shaftTop + 11;
  const digPlan = [];
  for (let r = shaftTop; r < floorRow; r++) digPlan.push({ c: shaftCol, r, ladder: true });
  for (let c = shaftCol - 1; c >= shaftCol - 22; c--) { digPlan.push({ c, r: floorRow - 1 }); digPlan.push({ c, r: floorRow - 2 }); }
  for (let c = shaftCol - 22; c >= shaftCol - 28; c--) for (let r = floorRow - 1; r >= floorRow - 4; r--) digPlan.push({ c, r });
  for (let c = shaftCol + 1; c <= shaftCol + 4; c++) { digPlan.push({ c, r: floorRow - 1 }); digPlan.push({ c, r: floorRow - 2 }); }
  let digIdx = 0, digBusy = null;

  // ---------- obĂłz, chaty, zapasy ----------
  const stock = { wood: 0, food: 4 };
  const huts = [];                                         // { col, progress 0..1 }
  const hutSites = [camp.col + 7, camp.col + 15, camp.col + 23, camp.col - 15, camp.col + 31];
  let buildJob = null;

  // ---------- istoty ----------
  const SKIN = ['#c98a5e', '#a8714c', '#e0a77a', '#8a5a3c', '#d6955f'];
  const CLOTH = ['#5a7d4a', '#7a4a3a', '#4a5f8a', '#8a7a3a', '#6a4a7a', '#3a6a6a', '#9a5a3a'];
  const groundY = (col) => {
    col = clamp(col, 0, TW - 1);
    for (let y = 0; y < TH; y++) { const t = at(col, y); if (SOLID.has(t) || (t === LADDER && y === shaftTop)) return y * T; }
    return PH;
  };
  const people = [];
  const newPerson = (x, child) => people.push({
    x, y: groundY(Math.floor(x / T)), route: [], state: 'idle', timer: 0, carry: null, face: 1, frame: 0,
    skin: SKIN[rint(0, SKIN.length - 1)], cloth: CLOTH[rint(0, CLOTH.length - 1)], hair: rnd() < 0.5 ? '#2a1a12' : '#5a3a22',
    child: !!child, grow: child ? 360 : 0, job: null, sitAng: rnd() * 6.28, speed: 9 + rnd() * 4,
  });
  for (let i = 0; i < 7; i++) newPerson((camp.col + rint(-6, 6)) * T + 2, false);
  newPerson(camp.col * T + 6, true);

  // ---------- pora dnia ----------
  const startReal = Date.now();
  const hourNow = () => {
    if (FORCE_HOUR != null) return (FORCE_HOUR + (Date.now() - startReal) / 3600000 * SPEED) % 24;
    const d = new Date(); return (d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + (Date.now() - startReal) / 3600000 * (SPEED - 1)) % 24;
  };
  const sunlightAt = (h) => sm(5.2, 7.2, h) * (1 - sm(18.3, 20.3, h));

  // ---------- trasy ----------
  // punkt { x, y?, mode: 'surf' | 'free' } â€“ po powierzchni y wynika z gruntu
  const routeTo = (p, tx, ty, under) => {
    const route = [];
    const inShaftArea = p.y > shaftTop * T + 1;
    if (inShaftArea) { // najpierw wyjĹ›Ä‡ z podziemi
      route.push({ x: shaftCol * T + 2, y: p.y, mode: 'free' });
      route.push({ x: shaftCol * T + 2, y: shaftTop * T, mode: 'free' });
    }
    if (under) {
      route.push({ x: shaftCol * T + 2, mode: 'surf' });
      route.push({ x: shaftCol * T + 2, y: ty, mode: 'free' });
      route.push({ x: tx, y: ty, mode: 'free' });
    } else route.push({ x: tx, mode: 'surf' });
    p.route = route;
  };

  // ---------- zadania ----------
  function pickJob(p, h) {
    if (p.child) { p.state = 'play'; routeTo(p, (camp.col + rint(-8, 10)) * T, 0, false); p.timer = 6 + rnd() * 6; return; }
    // budowa chaty, gdy jest drewno
    if (!buildJob && stock.wood >= 6 && huts.length < hutSites.length && huts.filter((u) => u.progress < 1).length === 0) {
      const col = hutSites[huts.length];
      buildJob = { col, hut: { col, progress: 0 } }; huts.push(buildJob.hut); stock.wood -= 6;
    }
    if (buildJob && !buildJob.who) { buildJob.who = p; p.state = 'build'; routeTo(p, buildJob.col * T + 6, 0, false); return; }
    const r = rnd();
    if (!digBusy && digIdx < digPlan.length && r < 0.32) {
      const d = digPlan[digIdx]; digBusy = p; p.job = d;
      if (d.ladder) routeTo(p, d.c * T + 2, d.r * T, d.r > shaftTop);
      else { const side = d.c < shaftCol ? 1 : -1; routeTo(p, (d.c + side) * T + 2, floorRow * T, true); }
      p.state = 'dig'; return;
    }
    const liveTrees = trees.filter((t) => t.hp > 0);
    if (r < 0.62 && liveTrees.length) {
      const t = liveTrees.sort((a, b) => Math.abs(a.col * T - p.x) - Math.abs(b.col * T - p.x))[rint(0, Math.min(2, liveTrees.length - 1))];
      p.job = t; p.state = 'chop'; routeTo(p, t.col * T - 3 * (t.col * T > p.x ? 1 : -1), 0, false); return;
    }
    const b = bushes.filter((x) => x.berries > 0);
    if (r < 0.85 && b.length) { const t = b[rint(0, b.length - 1)]; p.job = t; p.state = 'gather'; routeTo(p, t.col * T + 2, 0, false); return; }
    p.state = 'wander'; routeTo(p, clamp(p.x + rint(-60, 60), 8, PW - 8), 0, false); p.timer = 2 + rnd() * 4;
  }

  function arrive(p, h) {
    const s = p.state;
    if (s === 'chop') { p.state = 'chopping'; p.timer = 5; }
    else if (s === 'gather') { p.state = 'picking'; p.timer = 3; }
    else if (s === 'dig') { p.state = 'digging'; p.timer = 4; }
    else if (s === 'build') { p.state = 'building'; p.timer = 1; }
    else if (s === 'carry') { if (p.carry === 'wood') stock.wood++; if (p.carry === 'food') stock.food++; p.carry = null; p.state = 'idle'; }
    else if (s === 'home') { p.state = 'rest'; }
    else p.state = 'idle';
  }

  function workTick(p, dt) {
    p.timer -= dt;
    if (p.state === 'chopping' && p.timer <= 0) {
      const t = p.job;
      if (t.hp > 0) t.hp--;
      if (t.hp <= 0 && !t.felled) {
        t.felled = true;
        for (let y = t.top - t.r; y <= t.base; y++) for (let x = t.col - t.r; x <= t.col + t.r; x++) { const v = at(x, y); if (v === TRUNK || v === LEAF) set(x, y, AIR); }
        t.regrowAt = performance.now() / 1000 + 300 + rnd() * 300;
      }
      p.carry = 'wood'; p.state = 'carry'; routeTo(p, camp.col * T + rint(-4, 4), 0, false);
    }
    if (p.state === 'picking' && p.timer <= 0) {
      const b = p.job; if (b.berries > 0) b.berries--;
      if (b.berries <= 0) b.empty = performance.now() / 1000;
      p.carry = 'food'; p.state = 'carry'; routeTo(p, camp.col * T + rint(-4, 4), 0, false);
    }
    if (p.state === 'digging' && p.timer <= 0) {
      const d = p.job;
      set(d.c, d.r, d.ladder ? LADDER : AIR);
      wall[d.r * TW + d.c] = 1;
      if (!d.ladder && d.r === floorRow - 2 && (shaftCol - d.c) % 7 === 3) set(d.c, d.r, TORCH);
      digIdx++; digBusy = null; p.job = null; p.state = 'idle';
    }
    if (p.state === 'building') {
      const hut = buildJob && buildJob.hut;
      if (hut) { hut.progress = Math.min(1, hut.progress + dt / 40); if (hut.progress >= 1) { buildJob = null; p.state = 'idle'; } }
      else p.state = 'idle';
    }
    if (p.state === 'wander' || p.state === 'play') { if (!p.route.length && p.timer <= 0) p.state = 'idle'; }
  }

  function move(p, dt) {
    const wp = p.route[0];
    if (!wp) return false;
    const sp = (p.child ? 0.8 : 1) * p.speed * dt;
    if (wp.mode === 'surf') {
      const dx = wp.x - p.x;
      if (Math.abs(dx) <= sp) { p.x = wp.x; p.route.shift(); }
      else { p.x += Math.sign(dx) * sp; p.face = Math.sign(dx); }
      const col = Math.floor(p.x / T);
      p.y = groundY(col);
      traffic[col] += dt;
      if (traffic[col] > 90 && at(col, surf[col]) === GRASS) { set(col, surf[col], PATH); }
    } else {
      const dx = wp.x - p.x, dy = wp.y - p.y, d = Math.hypot(dx, dy), s = Math.abs(dy) > Math.abs(dx) ? sp * 0.6 : sp;
      if (d <= s) { p.x = wp.x; p.y = wp.y; p.route.shift(); }
      else { p.x += dx / d * s; p.y += dy / d * s; if (Math.abs(dx) > 0.1) p.face = Math.sign(dx); }
    }
    p.frame += dt * 6;
    return true;
  }

  // ---------- symulacja ----------
  let lastBirth = performance.now() / 1000;
  function simulate(dt, h) {
    const night = h >= 21 || h < 5.5, evening = h >= 19 && h < 21;
    const now = performance.now() / 1000;
    for (const p of people) {
      if (p.child) { p.grow -= dt; if (p.grow <= 0) p.child = false; }
      if (night || evening) {
        if (!['home', 'rest'].includes(p.state)) {
          if (digBusy === p) digBusy = null;
          if (buildJob && buildJob.who === p) buildJob.who = null;
          p.state = 'home'; p.carry = null;
          const off = Math.round(Math.cos(p.sitAng) * 14);
          routeTo(p, camp.col * T + 2 + off, 0, false);
        }
      } else if (p.state === 'rest' || p.state === 'home') { p.state = 'idle'; }
      const moving = move(p, dt);
      if (!moving) {
        if (['chop', 'gather', 'dig', 'build', 'carry', 'home', 'wander', 'play'].includes(p.state) && !p.route.length && (p.state !== 'wander' && p.state !== 'play' || p.timer <= 0)) arrive(p, h);
        else if (p.state === 'idle') pickJob(p, h);
        workTick(p, dt);
        if (p.state === 'wander' || p.state === 'play') p.timer -= dt;
      }
    }
    // odrastanie drzew i jagĂłd
    for (const t of trees) if (t.felled && now > t.regrowAt) {
      let c = rint(5, TW - 6), k = 0; while (!freeForTree(c) && k++ < 40) c = rint(5, TW - 6);
      if (freeForTree(c)) { trees.splice(trees.indexOf(t), 1); plantTree(c); }
      break;
    }
    for (const b of bushes) if (b.berries <= 0 && now - b.empty > 120) b.berries = 3;
    // narodziny
    const cap = 7 + huts.filter((u) => u.progress >= 1).length * 3;
    if (people.length < cap && stock.food >= 4 && now - lastBirth > 240 / SPEED) { stock.food -= 4; lastBirth = now; newPerson(camp.col * T + rint(-6, 6), true); }
  }

  // ---------- rysowanie kafelkĂłw (bufor) ----------
  const tileCv = document.createElement('canvas'); tileCv.width = PW; tileCv.height = PH;
  const tctx = tileCv.getContext('2d');
  const img = tctx.createImageData(PW, PH);
  const PAL = {
    [DIRT]: [[122, 82, 52], [104, 68, 42], [138, 94, 60]],
    [GRASS]: [[86, 160, 58], [70, 140, 48], [104, 178, 66]],
    [STONE]: [[110, 110, 118], [92, 92, 102], [128, 128, 136]],
    [SAND]: [[214, 192, 132], [198, 176, 118], [228, 206, 148]],
    [TRUNK]: [[112, 76, 44], [92, 62, 36], [130, 90, 54]],
    [LEAF]: [[60, 132, 52], [44, 110, 42], [82, 156, 62]],
    [PATH]: [[156, 118, 76], [140, 104, 66], [170, 132, 88]],
    [ORE]: [[110, 110, 118], [92, 92, 102], [230, 196, 90]],
  };
  const WALLC = [[52, 36, 26], [44, 30, 22]], WALLS = [[48, 48, 56], [40, 40, 48]];
  function paintTiles() {
    const d = img.data; d.fill(0);
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
      const v = tile[ty * TW + tx];
      for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
        const X = tx * T + px, Y = ty * T + py, o = (Y * PW + X) * 4, hv = hash(X, Y);
        let c = null;
        if (PAL[v]) {
          const p = PAL[v];
          c = hv < 0.2 ? p[1] : hv > 0.85 ? p[2] : p[0];
          if (v === GRASS && py >= 2) c = hv < 0.5 ? PAL[DIRT][0] : PAL[DIRT][1];
          if (v === GRASS && py === 0 && hash(X, 9) > 0.6) c = PAL[GRASS][2];
          if (v === ORE) c = hv > 0.82 ? p[2] : hv < 0.2 ? p[1] : p[0];
          if (v === TRUNK) c = px === 0 || px === 3 ? p[1] : (py + tx) % 3 === 0 ? p[2] : p[0];
          if (v === LEAF && hv < 0.12) c = null;
          if (v === PATH && py >= 2) c = PAL[DIRT][0];
          // krawÄ™dzie: wyraĹşniejszy kontur blokĂłw przy powietrzu
          if (c && v !== LEAF && v !== TRUNK && SOLID.has(v)) {
            const edgeTop = py === 0 && !SOLID.has(at(tx, ty - 1)), edgeL = px === 0 && !SOLID.has(at(tx - 1, ty)), edgeR = px === 3 && !SOLID.has(at(tx + 1, ty));
            if (edgeTop && v !== GRASS && v !== PATH) c = c.map((k) => k * 1.15);
            if (edgeL || edgeR) c = c.map((k) => k * 0.8);
          }
        } else if (wall[ty * TW + tx] && v !== WATER) {
          const deep = ty > surf[tx] + 8;
          const p = deep ? WALLS : WALLC;
          c = hv < 0.5 ? p[0] : p[1];
          if (v === LADDER && (px === 0 || px === 3 || py === 1)) c = [150, 108, 62];
          if (v === BUSH) c = null;
        }
        if (v === BUSH) {
          const r = Math.hypot(px - 1.5, py - 2) < 2.3;
          if (r) c = hv < 0.25 ? [196, 48, 70] : hv < 0.5 ? [52, 120, 48] : [66, 138, 56];
        }
        if (v === TORCH) {
          if (px === 1 && py >= 1) c = [110, 76, 40];
          if (px === 1 && py === 0) c = [255, 200, 90];
        }
        if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
      }
    }
    tctx.putImageData(img, 0, 0);
    dirty = false;
  }

  // ---------- tĹ‚o: niebo, wzgĂłrza, chmury, gwiazdy ----------
  const SKY = [
    [0, ['#070b1c', '#141b38']], [5, ['#0c1230', '#1d2650']], [6.3, ['#f2a06a', '#5a6fa8']], [8, ['#7fb6ee', '#cfe6ff']],
    [17, ['#76aee8', '#d6e8f8']], [19.2, ['#e17a55', '#5d4a8c']], [20.6, ['#141a3a', '#2a2552']], [24, ['#070b1c', '#141b38']],
  ];
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixc = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  function skyColors(h) {
    for (let i = 1; i < SKY.length; i++) if (h <= SKY[i][0]) {
      const [h0, a] = SKY[i - 1], [h1, b] = SKY[i], t = (h - h0) / (h1 - h0);
      return [mixc(hex(a[0]), hex(b[0]), t), mixc(hex(a[1]), hex(b[1]), t)];
    }
    return [hex(SKY[0][1][0]), hex(SKY[0][1][1])];
  }
  const stars = Array.from({ length: 140 }, () => [rint(0, PW - 1), rint(0, 150), rnd()]);
  const clouds = Array.from({ length: 7 }, () => ({ x: rnd() * PW, y: rint(14, 70), w: rint(16, 40), s: 1 + rnd() * 2.5 }));
  const hillsFar = Array.from({ length: PW }, (_, x) => 112 + 30 * vnoise(x / 70, 11) + 8 * vnoise(x / 18, 12));
  const hillsNear = Array.from({ length: PW }, (_, x) => 132 + 26 * vnoise(x / 50, 13) + 6 * vnoise(x / 12, 14));

  function drawSky(h, t) {
    const [top, bot] = skyColors(h);
    const g = ctx.createLinearGradient(0, 0, 0, 170);
    g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bot));
    ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
    const sun = sunlightAt(h), dark = 1 - sun;
    // gwiazdy
    if (dark > 0.05) for (const [x, y, k] of stars) {
      const tw = 0.6 + 0.4 * Math.sin(t * (1 + k * 3) + k * 40);
      ctx.fillStyle = `rgba(255,255,240,${dark * tw * (0.35 + k * 0.65)})`; ctx.fillRect(x, y, 1, 1);
    }
    // sĹ‚oĹ„ce i ksiÄ™ĹĽyc po Ĺ‚uku
    const arc = (frac) => [lerp(-20, PW + 20, frac), 150 - Math.sin(Math.PI * frac) * 125];
    if (h > 5 && h < 20.5) { const [x, y] = arc((h - 5.5) / 14.5); ctx.fillStyle = '#fff4c2'; disc(x, y, 7); ctx.fillStyle = 'rgba(255,230,150,0.25)'; disc(x, y, 11); }
    const mh = (h + 12) % 24;
    if (mh > 5 && mh < 20.5) { const [x, y] = arc((mh - 5.5) / 14.5); ctx.fillStyle = '#e8ecf4'; disc(x, y, 5); ctx.fillStyle = 'rgba(0,0,0,0.25)'; disc(x + 2, y - 1, 4); }
    // wzgĂłrza w tle (dwa plany)
    const far = mixc(bot, [40, 60, 80], 0.45 + 0.3 * dark), near = mixc(bot, [30, 52, 44], 0.6 + 0.25 * dark);
    ctx.fillStyle = rgb(far); for (let x = 0; x < PW; x++) ctx.fillRect(x, Math.round(hillsFar[x]), 1, 200);
    ctx.fillStyle = rgb(near); for (let x = 0; x < PW; x++) ctx.fillRect(x, Math.round(hillsNear[x]), 1, 200);
    // chmury
    const cc = mixc([255, 255, 255], top, 0.3 + 0.5 * dark);
    for (const c of clouds) {
      c.x += c.s * 0.02; if (c.x > PW + 50) c.x = -50;
      ctx.fillStyle = `rgba(${cc[0]},${cc[1]},${cc[2]},0.85)`;
      ctx.fillRect(Math.round(c.x), c.y, c.w, 4); ctx.fillRect(Math.round(c.x + 4), c.y - 3, c.w - 10, 3); ctx.fillRect(Math.round(c.x + 8), c.y - 5, Math.max(4, c.w - 22), 2);
    }
  }
  function disc(x, y, r) { for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); ctx.fillRect(Math.round(x - w), Math.round(y + dy), w * 2 + 1, 1); } }

  // ---------- woda, chaty, ognisko, istoty ----------
  function drawWater(t) {
    for (let x = lakeA - 3; x < lakeB + 3; x++) for (let y = 0; y < TH; y++) if (tile[y * TW + x] === WATER) {
      const top = tile[(y - 1) * TW + x] !== WATER;
      ctx.fillStyle = top ? 'rgba(150,200,240,0.75)' : 'rgba(40,96,160,0.62)';
      ctx.fillRect(x * T, y * T, T, T);
      if (top && Math.sin(t * 2 + x * 0.9) > 0.7) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x * T + 1, y * T, 2, 1); }
    }
  }
  function drawHut(u, night) {
    const x0 = u.col * T - 6, y0 = groundY(u.col) ;
    const h = Math.round(13 * u.progress);
    for (let y = 0; y < h; y++) {
      const yy = y0 - 1 - y;
      if (y < 7) { // Ĺ›ciany z bali
        ctx.fillStyle = y % 2 ? '#8a5a32' : '#a06a3c'; ctx.fillRect(x0, yy, 16, 1);
        if (y < 5) { ctx.fillStyle = '#2a1a10'; ctx.fillRect(x0 + 6, yy, 4, 1); }                 // drzwi
        if (y >= 3 && y < 5) { ctx.fillStyle = night ? '#ffcf6a' : '#3a2a20'; ctx.fillRect(x0 + 12, yy, 2, 1); }
      } else { // dach ze strzechy
        const k = y - 7, w = 20 - k * 3;
        ctx.fillStyle = (k + u.col) % 2 ? '#c8a050' : '#b48a40'; ctx.fillRect(x0 + 8 - w / 2, yy, w, 1);
      }
    }
    if (u.progress < 1) { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x0 - 1, y0 - 14, 1, 14); ctx.fillRect(x0 + 16, y0 - 14, 1, 14); }
  }
  function drawFire(t, night) {
    const x = camp.col * T + 2, y = groundY(camp.col);
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 4, y - 1, 9, 1); ctx.fillStyle = '#7a5030'; ctx.fillRect(x - 3, y - 2, 7, 1);
    const f = Math.floor(t * 8) % 3, hgt = night ? 6 : 4;
    const fl = [[0, 1, 2, 1, 0], [1, 2, 1, 2, 0], [0, 2, 2, 1, 1]][f];
    for (let i = 0; i < 5; i++) for (let k = 0; k < fl[i] + hgt - 3; k++) {
      ctx.fillStyle = k < 1 ? '#fff0a0' : k < 3 ? '#ffb040' : '#e05a20';
      ctx.fillRect(x - 2 + i, y - 3 - k, 1, 1);
    }
    if (night && Math.floor(t * 3) % 2) { ctx.fillStyle = 'rgba(200,200,200,0.35)'; ctx.fillRect(x + Math.round(Math.sin(t) * 2), y - 12 - (t * 6) % 10, 1, 1); }
  }
  function drawPerson(p, t, h) {
    const x = Math.round(p.x), y = Math.round(p.y);
    const s = p.child ? 0.7 : 1, H = p.child ? 5 : 7;
    const walking = p.route.length > 0, f = Math.floor(p.frame) % 2;
    const sleeping = p.state === 'rest' && (h >= 22 || h < 5.5);
    if (sleeping) { // leĹĽy przy ognisku
      ctx.fillStyle = p.cloth; ctx.fillRect(x - 2, y - 2, 5, 2); ctx.fillStyle = p.skin; ctx.fillRect(x + 3 * p.face, y - 2, 2, 2);
      if (Math.floor(t + p.sitAng) % 4 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x + 2, y - 6 - Math.floor(t * 2) % 3, 1, 1); }
      return;
    }
    // nogi
    ctx.fillStyle = '#3a2a1e';
    if (walking) { ctx.fillRect(x - 1 + (f ? 0 : -1), y - 2, 1, 2); ctx.fillRect(x + 1 + (f ? 1 : 0), y - 2, 1, 2); }
    else { ctx.fillRect(x - 1, y - 2, 1, 2); ctx.fillRect(x + 1, y - 2, 1, 2); }
    // tuĹ‚Ăłw
    ctx.fillStyle = p.cloth; ctx.fillRect(x - 1, y - H + 2, 3, H - 4);
    // gĹ‚owa i wĹ‚osy
    ctx.fillStyle = p.skin; ctx.fillRect(x - 1, y - H, 3, 2);
    ctx.fillStyle = p.hair; ctx.fillRect(x - 1, y - H, 3, 1);
    // rÄ™ce / narzÄ™dzia / Ĺ‚adunek
    const act = ['chopping', 'digging', 'building', 'picking'].includes(p.state);
    const swing = act && Math.floor(t * 4) % 2;
    ctx.fillStyle = p.skin; ctx.fillRect(x + p.face * 2, y - H + 3 - (swing ? 1 : 0), 1, 1);
    if (p.state === 'chopping' || p.state === 'digging' || p.state === 'building') { ctx.fillStyle = '#9a9aa2'; ctx.fillRect(x + p.face * (swing ? 3 : 2), y - H + (swing ? 0 : 2), 1, 2); }
    if (p.carry === 'wood') { ctx.fillStyle = '#8a5a32'; ctx.fillRect(x - 2, y - H - 1, 5, 1); }
    if (p.carry === 'food') { ctx.fillStyle = '#c43a52'; ctx.fillRect(x, y - H - 1, 2, 1); }
  }

  // ---------- Ĺ›wiatĹ‚o ----------
  const lightCv = document.createElement('canvas'); lightCv.width = TW; lightCv.height = TH;
  const lctx = lightCv.getContext('2d'); const lImg = lctx.createImageData(TW, TH);
  const light = new Float32Array(TW * TH);
  let lightTimer = 0;
  function computeLight(sun, night) {
    light.fill(0);
    const q = [];
    for (let x = 0; x < TW; x++) for (let y = 0; y < TH; y++) {
      const v = tile[y * TW + x];
      if (!wall[y * TW + x] || (y < surf[x] && v !== WATER)) { light[y * TW + x] = Math.max(sun, 0.12); q.push(y * TW + x); }
      else if (v === WATER) { light[y * TW + x] = Math.max(sun * 0.8, 0.1); q.push(y * TW + x); }
    }
    const src = (cx, cy, l) => { const i = cy * TW + cx; if (i >= 0 && i < light.length && l > light[i]) { light[i] = l; q.push(i); } };
    for (let x = 0; x < TW; x++) for (let y = 0; y < TH; y++) if (tile[y * TW + x] === TORCH) src(x, y, 1);
    src(camp.col, surf[camp.col] - 1, night ? 1.0 : 0.9);
    for (const u of huts) if (u.progress >= 1 && night) src(u.col + 1, surf[u.col] - 2, 0.6);
    while (q.length) {
      const i = q.pop(), x = i % TW, y = (i / TW) | 0, l = light[i];
      const solid = SOLID.has(tile[i]);
      const nl = l - (solid ? 0.22 : 0.075);
      if (nl <= 0.02) continue;
      if (x > 0 && light[i - 1] < nl) { light[i - 1] = nl; q.push(i - 1); }
      if (x < TW - 1 && light[i + 1] < nl) { light[i + 1] = nl; q.push(i + 1); }
      if (y > 0 && light[i - TW] < nl) { light[i - TW] = nl; q.push(i - TW); }
      if (y < TH - 1 && light[i + TW] < nl) { light[i + TW] = nl; q.push(i + TW); }
    }
    const d = lImg.data;
    for (let i = 0; i < light.length; i++) {
      const a = clamp(1 - light[i], 0, 1);
      d[i * 4] = 6; d[i * 4 + 1] = 8; d[i * 4 + 2] = 20; d[i * 4 + 3] = Math.round(a * 235);
    }
    lctx.putImageData(lImg, 0, 0);
  }

  // ---------- pÄ™tla ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000) * SPEED; last = now;
    const t = now / 1000;
    const h = hourNow(), sun = sunlightAt(h), night = h >= 19.5 || h < 6;
    simulate(dt, h);
    if (dirty) paintTiles();
    drawSky(h, t);
    ctx.drawImage(tileCv, 0, 0);
    drawWater(t);
    for (const u of huts) drawHut(u, night);
    drawFire(t, night);
    for (const p of people) drawPerson(p, t, h);
    lightTimer -= dt / SPEED;
    if (lightTimer <= 0) { computeLight(sun, night); lightTimer = 0.4; }
    ctx.drawImage(lightCv, 0, 0, PW, PH);
    // ciepĹ‚a poĹ›wiata ogniska i okien nocÄ…
    if (sun < 0.9) {
      ctx.globalCompositeOperation = 'lighter';
      const fx = camp.col * T + 2, fy = groundY(camp.col) - 3, k = (1 - sun) * (0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.1));
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 34);
      g.addColorStop(0, `rgba(255,150,60,${0.35 * k})`); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g; ctx.fillRect(fx - 34, fy - 34, 68, 68);
      ctx.globalCompositeOperation = 'source-over';
    }
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    document.getElementById('hud').innerHTML = `Terrarium <span>(prototyp)</span> Â· ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} Â· mieszkaĹ„cĂłw: <span>${people.length}</span> Â· chat: <span>${huts.filter((u) => u.progress >= 1).length}</span> Â· drewno: <span>${stock.wood}</span> Â· jedzenie: <span>${stock.food}</span> Â· korytarz: <span>${Math.round(100 * digIdx / digPlan.length)}%</span>`;
  }
  requestAnimationFrame(frame);
  window.__akw = { people, stock, huts, get digIdx() { return digIdx; } };
})();

