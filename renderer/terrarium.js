// ============================================================
//  Terrarium – makieta.
//  Świat to pas kafelków zawinięty w pierścień (koniec łączy się z początkiem).
//  Widok płaski: wycinek w pixel arcie, kamera przesuwa się z zawijaniem.
//  Widok planetki: cały pas zwinięty w koło (podgląd widżetu).
//  Pora dnia zależy od miejsca na pierścieniu; w obozie jest twoja godzina.
//  Adres: ?godzina=21.5  ?szybko=20  ?ziarno=7  ?kamera=300 (kolumna)  ?planetka=0
//  Klawisze: ← → przesuwanie, Spacja – wróć do obozu, P – planetka.
// ============================================================
(() => {
  // ---------- ustawienia ----------
  const T = 4;                     // piksele grafiki na kafelek
  const SCALE = 3;                 // powiększenie pikseli na ekranie (12 px ekranu na kafelek)
  const TW = 600, TH = 140;        // rozmiar świata w kafelkach
  const WPX = TW * T, HPX = TH * T;
  const Q = new URLSearchParams(location.search);
  const FORCE_HOUR = Q.has('godzina') ? Number(Q.get('godzina')) : null;
  const SPEED = Number(Q.get('szybko') || 1);
  const SEED = Number(Q.get('ziarno') || 20261202);
  const MODE = Q.get('tryb') || 'okno';                 // tapeta | widzet | widzet-wierzch | okno
  const IS_WALL = MODE === 'tapeta', IS_WIDGET = MODE.startsWith('widzet');
  let showPlanet = MODE === 'okno' && Q.get('planetka') !== '0';
  document.body.classList.add('tryb-' + (IS_WIDGET ? 'widzet' : MODE));
  if (MODE === 'widzet-wierzch') document.body.classList.add('na-wierzchu');
  if (IS_WIDGET) document.documentElement.style.background = 'transparent';

  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  let VW = 0, VH = 0;
  function resize() {
    VW = Math.ceil(innerWidth / SCALE); VH = Math.ceil(innerHeight / SCALE);
    cv.width = VW; cv.height = VH; ctx.imageSmoothingEnabled = false;
  }
  addEventListener('resize', resize); resize();

  // ---------- losowość, szum ----------
  let rs = SEED >>> 0;
  const rnd = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263 + SEED) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  // szum okresowy wzdłuż pierścienia (bez szwu w miejscu połączenia)
  const ringNoise = (x, wave, s) => { const a = 2 * Math.PI * x / TW, R = TW / (2 * Math.PI * wave); return vnoise2(R * Math.cos(a) + s * 37.1, R * Math.sin(a) + s * 19.7); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrapC = (c) => ((c % TW) + TW) % TW;                      // kolumna z zawijaniem
  const wrapX = (x) => ((x % WPX) + WPX) % WPX;                     // piksel z zawijaniem
  const dWrap = (a, b) => { let d = (b - a) % WPX; if (d > WPX / 2) d -= WPX; if (d < -WPX / 2) d += WPX; return d; }; // najkrótsza droga a→b

  // ---------- kafelki ----------
  const GRAVE = 16;
  const AIR = 0, DIRT = 1, GRASS = 2, STONE = 3, WATER = 4, SAND = 5, TRUNK = 6, LEAF = 7, PATH = 8, SNOW = 9, ORE = 10, LADDER = 11, BUSH = 12, TORCH = 13, CACTUS = 14, PINE = 15;
  const SOLID = new Set([DIRT, GRASS, STONE, SAND, PATH, ORE, SNOW]);
  const tile = new Uint8Array(TW * TH);
  const wall = new Uint8Array(TW * TH);
  const surf = new Int16Array(TW);
  const biomeOf = new Uint8Array(TW);
  const traffic = new Float32Array(TW);
  const at = (x, y) => (y < 0 ? AIR : y >= TH ? STONE : tile[y * TW + wrapC(x)]);
  const dirtyTiles = new Set();
  const set = (x, y, v) => { if (y < 0 || y >= TH) return; x = wrapC(x); tile[y * TW + x] = v; dirtyTiles.add(y * TW + x); };

  // ---------- krainy wzdłuż pierścienia ----------
  const B = { LAKA: 0, LAS: 1, GORY: 2, PUSTYNIA: 3, MORZE: 4 };
  const BIOMES = [ // [od kolumny, kraina]
    [0, B.LAKA], [60, B.LAS], [150, B.LAKA], [190, B.GORY], [265, B.LAS], [310, B.PUSTYNIA], [400, B.LAKA], [430, B.MORZE], [530, B.LAS],
  ];
  const biomeAt = (c) => { let b = B.LAKA; for (const [from, k] of BIOMES) if (c >= from) b = k; return b; };
  // płynna wysokość: każda kraina ma swój poziom i falistość, granice się przenikają
  const BASE = { [B.LAKA]: [52, 4], [B.LAS]: [50, 6], [B.GORY]: [28, 14], [B.PUSTYNIA]: [55, 5], [B.MORZE]: [76, 3] };
  const SEA = 58;                  // poziom morza (wiersz)
  const camp = { col: 25 };
  for (let c = 0; c < TW; c++) {
    let h = 0, wsum = 0;
    for (let d = -14; d <= 14; d++) { const k = biomeAt(wrapC(c + d)), w = 1 - Math.abs(d) / 15; const [b, a] = BASE[k]; h += (b + a * (ringNoise(c, 30, 1) - 0.5) * 2) * w; wsum += w; }
    biomeOf[c] = biomeAt(c);
    surf[c] = Math.round(h / wsum + 3 * (ringNoise(c, 7, 2) - 0.5) * 2);
  }
  // płaskie miejsce na obóz
  const campLvl = surf[camp.col];
  for (let d = -14; d <= 26; d++) { const c = wrapC(camp.col + d), k = sm(0, 6, Math.min(d + 14, 26 - d)); surf[c] = Math.round(lerp(surf[c], campLvl, k)); }
  // jezioro na łące
  const lakeA = 160, lakeB = 178;
  for (let c = lakeA; c <= lakeB; c++) surf[c] += Math.round(5 * Math.sin(Math.PI * (c - lakeA) / (lakeB - lakeA)));
  const lakeLevel = Math.min(surf[lakeA - 1], surf[lakeB + 1]) + 1;

  for (let c = 0; c < TW; c++) {
    const s = surf[c], bio = biomeOf[c], dirtDepth = 5 + Math.round(ringNoise(c, 5, 3) * 5);
    for (let y = s; y < TH; y++) {
      wall[y * TW + c] = 1;
      let v = y === s ? GRASS : y < s + dirtDepth ? DIRT : STONE;
      if (bio === B.PUSTYNIA && y < s + dirtDepth + 2) v = SAND;
      if (bio === B.MORZE && y < s + 3) v = SAND;
      if (bio === B.GORY) { if (y < s + 2) v = s < 30 ? SNOW : STONE; else if (y < s + 4 && s < 36) v = STONE; }
      if (Math.abs(surf[c] - SEA) < 3 && y < s + 2 && (biomeAt(wrapC(c + 10)) === B.MORZE || biomeAt(wrapC(c - 10)) === B.MORZE)) v = SAND; // plaże
      if (c > lakeA - 2 && c < lakeB + 2 && y < s + 2 && s >= lakeLevel) v = SAND;
      if (v === STONE && y > s + 9 && y < TH - 3 && vnoise2(c / 8, y / 5) > 0.67) v = AIR;   // jaskinie
      if (v === STONE && hash(c * 3, y * 7) < 0.022) v = ORE;
      tile[y * TW + c] = v;
    }
    for (let y = SEA; y < s; y++) if (bio === B.MORZE || biomeAt(wrapC(c - 6)) === B.MORZE || biomeAt(wrapC(c + 6)) === B.MORZE) tile[y * TW + c] = WATER;
    for (let y = lakeLevel; y < s; y++) if (c > lakeA - 3 && c < lakeB + 3) tile[y * TW + c] = WATER;
  }

  // ---------- rośliny ----------
  const trees = [];
  const plantTree = (c) => {
    const pine = biomeOf[c] === B.GORY || (biomeOf[c] === B.LAS && hash(c, 5) < 0.35);
    const base = surf[c] - 1, h = pine ? rint(6, 11) : rint(5, 9);
    for (let i = 0; i < h; i++) set(c, base - i, TRUNK);
    const top = base - h + 1, r = pine ? 2 : rint(2, 3);
    if (pine) { for (let k = 0; k < h - 1; k++) { const w = Math.min(3, 1 + Math.floor(k / 2)); for (let dx = -w; dx <= w; dx++) if (at(c + dx, top + k) === AIR) set(c + dx, top + k, PINE); } }
    else for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r - 1; dy++) {
      if (dx * dx + dy * dy * 1.4 > r * r + 1) continue;
      if (at(c + dx, top + dy) === AIR) set(c + dx, top + dy, LEAF);
    }
    trees.push({ col: c, base, h, r: pine ? 3 : r, hp: 5, top, pine });
  };
  const camps = [];
  // drzewa nie rosną przy ognisku, szybie ani na miejscach pod chaty
  const nearCamp = (c) => (camps.length ? camps : [camp]).some((k) => { const d = Math.round(dWrap(k.col * T, c * T) / T); return Math.abs(d) < 5 || (d >= -9 && d <= -5) || [7, 15, 23, -16, 31].some((o) => Math.abs(d - o) <= 4) || (d >= 33 && d <= 47); });
  const okTree = (c) => at(c, surf[c]) === GRASS && at(c, surf[c] - 1) === AIR && !nearCamp(c) && !trees.some((t) => Math.abs(dWrap(t.col * T, c * T)) < 4 * T) && surf[c] < SEA;
  for (let c = 0; c < TW; c++) {
    const b = biomeOf[c], p = b === B.LAS ? 0.3 : b === B.LAKA ? 0.06 : b === B.GORY ? 0.12 : 0;
    if (rnd() < p && okTree(c)) plantTree(c);
    if (b === B.PUSTYNIA && rnd() < 0.05 && at(c, surf[c]) === SAND) { const h = rint(2, 4); for (let i = 1; i <= h; i++) set(c, surf[c] - i, CACTUS); }
  }
  const TREES0 = trees.length;
  const bushes = [];
  for (let k = 0; k < 40; k++) { const c = rint(0, TW - 1); if ((biomeOf[c] === B.LAKA || biomeOf[c] === B.LAS) && at(c, surf[c]) === GRASS && at(c, surf[c] - 1) === AIR && !nearCamp(c)) { set(c, surf[c] - 1, BUSH); bushes.push({ col: c, berries: 3 }); } }

  // ---------- gospodarka i życie (tempo dobrane do tygodni obserwacji) ----------
  const HUT_WOOD = 24;              // drewna na chatę
  const HUT_BUILD_S = 1500;         // sekund pracy przy budowie
  const DIG_S = 150;                // sekund kopania jednego kafelka
  const EAT_EVERY_S = 6 * 3600;     // każdy je raz na 6 godzin
  const FIRE_WOOD_S = 2 * 3600;     // ognisko spala 1 drewno na 2 godziny nocy
  const BIRTH_EVERY_S = 12 * 3600;  // w osadzie rodzi się najwyżej jedno dziecko na 12 godzin
  const CHILD_GROW_S = 3 * 86400;   // dzieciństwo: 3 dni
  const LIFE_S = [18 * 86400, 30 * 86400]; // długość życia: 18–30 dni
  const BERRY_REGROW_S = 1800;
  const TREE_REGROW_S = [3600, 7200];
  const FOUND_EVERY_S = 2 * 86400;  // nowa osada najwyżej raz na 2 dni z jednego obozu
  const HUT_OFFSETS = [7, 15, 23, -16, 31];
  const FIELD_OFFSETS = [36, 38, 40, 42, 44];   // poletka na prawo od chat
  const CROP_GROW_S = 8 * 3600;                // zboże dojrzewa 8 godzin
  const TOTEM_OFFSET = 3;
  // kolejne odkrycia (dni od powstania świata) – każde widać na ekranie
  const DEVS = [
    { id: 'farming', day: 3, min: 12, text: 'Ktoś wetknął w ziemię garść nasion i doczekał się plonów. Przy osadach powstają pierwsze pola.' },
    { id: 'stone', day: 6, min: 20, text: 'Mieszkańcy nauczyli się układać kamienie. Nowe domy mają kamienne ściany i czerwone dachy.' },
    { id: 'totem', day: 9, min: 25, text: 'W najstarszej osadzie wzniesiono wielki totem. Wieczorami zbierają się przy nim wszyscy.' },
    { id: 'boats', day: 12, min: 25, text: 'Z wydrążonego pnia powstała pierwsza łódź. Rybacy wypływają na wodę.' },
  ];
  const dev = {};
  let worldBorn = null;          // ustawiane przy starcie świata
  const moments = [];            // [{ t, text, col }]
  let momentQueue = [];
  function moment(text, col) {
    const m = { t: simNow, text, col: col == null ? null : wrapC(col) };
    moments.push(m); if (moments.length > 60) moments.shift();
    if (!catchingUp) momentQueue.push(m);
  }
  let catchingUp = false;
  const GRAVE_OFFSETS = [-10, -11, -12, -13, -19, -20, -21, -22, -23, -24, -25, -26];

  // ---------- pora dnia (zależna od miejsca na pierścieniu) ----------
  // simNow: czas świata w ms (zwykle równy zegarowi komputera; w trybie testowym może biec szybciej)
  const start = Date.now();
  let simNow = Date.now();
  const TEST = FORCE_HOUR != null || SPEED !== 1 || Q.get('zapis') === '0';
  const campHour = () => {
    if (FORCE_HOUR != null) return (FORCE_HOUR + (simNow - start) / 3600000) % 24;
    const d = new Date(simNow); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  };
  const nowS = () => simNow / 1000;
  let H0 = campHour();
  // godzina w pierwszym obozie = godzina na twoim zegarze; dalej na wschód/zachód przesunięta
  const hourAtX = (x) => ((H0 + dWrap(camp.col * T, x) / WPX * 24) % 24 + 24) % 24;
  const sunAt = (h) => sm(5.2, 7.2, h) * (1 - sm(18.3, 20.3, h));

  // ---------- osady ----------
  // plan kopania: szyb i korytarz w stronę lądu (nigdy pod wodę ani przez nią)
  const isWet = (c) => surf[c] >= SEA - 1 || tile[(surf[c] - 1) * TW + c] === WATER;
  const makeDig = (col) => {
    let wetL = 0, wetR = 0;
    for (let k = 1; k <= 40; k++) { if (isWet(wrapC(col - k))) wetL++; if (isWet(wrapC(col + k))) wetR++; }
    const dir = wetL > wetR ? 1 : -1;                       // kopiemy tam, gdzie mniej wody
    const shaftCol = wrapC(col + dir * 7), shaftTop = surf[shaftCol], floorRow = shaftTop + 11, plan = [];
    const ok = (c, r) => !isWet(c) && tile[r * TW + c] !== WATER && r > surf[c] + 1;
    for (let r = shaftTop; r < floorRow; r++) plan.push({ c: shaftCol, r, ladder: true });
    for (let k = 1; k <= 24; k++) { const c = wrapC(shaftCol + dir * k); if (!ok(c, floorRow - 2)) break; plan.push({ c, r: floorRow - 1 }); plan.push({ c, r: floorRow - 2 }); }
    return { shaftCol, shaftTop, floorRow, plan, idx: 0, dir };
  };
  // najbliższy brzeg wody (do łowienia ryb)
  function findShore(col) {
    for (let d = 0; d <= 70; d++) for (const sg of [1, -1]) {
      const c = wrapC(col + sg * d);
      if (tile[(surf[c] - 1) * TW + c] === WATER || tile[SEA * TW + c] === WATER) {
        let land = c; for (let k = 0; k < 20; k++) { land = wrapC(land - sg); if (tile[(surf[land] - 1) * TW + land] !== WATER && surf[land] < SEA) break; }
        let wy = 0; while (wy < TH && tile[wy * TW + c] !== WATER) wy++;
        return { land, water: c, dir: sg, wy };
      }
    }
    return null;
  }
  function makeCamp(col, settled) {
    const c = {
      id: camps.length ? Math.max(...camps.map((x) => x.id)) + 1 : 0, col, settled, founded: nowS(),
      stock: { wood: 0, food: settled ? 4 : 6 }, huts: [], hutSites: HUT_OFFSETS.map((d) => wrapC(col + d)), buildJob: null,
      lastBirth: nowS(), fireAcc: 0, fireLit: settled, lastFound: nowS(), dig: makeDig(col), digBusy: null, graves: 0, empty: 0, abandoned: false,
      fields: [], totem: null, shore: findShore(col), boat: null,
    };
    camps.push(c);
    return c;
  }
  const campById = (id) => camps.find((c) => c.id === id) || camps[0];
  const campOf = (p) => campById(p.home);
  const groundY = (col) => { col = wrapC(col); for (let y = 0; y < TH; y++) { const t = tile[y * TW + col]; if (SOLID.has(t) || (t === LADDER && (y === 0 || tile[(y - 1) * TW + col] !== LADDER))) return y * T; } return HPX; };

  // ---------- istoty ----------
  const SKIN = ['#c98a5e', '#a8714c', '#e0a77a', '#8a5a3c', '#d6955f'];
  const CLOTH = ['#5a7d4a', '#7a4a3a', '#4a5f8a', '#8a7a3a', '#6a4a7a', '#3a6a6a', '#9a5a3a'];
  const people = [];
  const newPerson = (x, child, home, ageS = 0) => {
    const p = {
      x: wrapX(x), y: groundY(Math.floor(wrapX(x) / T)), route: [], state: 'idle', timer: 0, carry: null, face: 1, frame: 0,
      skin: SKIN[rint(0, SKIN.length - 1)], cloth: CLOTH[rint(0, CLOTH.length - 1)], hair: rnd() < 0.5 ? '#2a1a12' : '#5a3a22',
      child: !!child, ate: 0, job: null, sitAng: rnd() * 6.28, speed: 9 + rnd() * 4,
      home, born: nowS() - ageS, life: LIFE_S[0] + rnd() * (LIFE_S[1] - LIFE_S[0]),
    };
    people.push(p);
    return p;
  };
  const ageOf = (p) => nowS() - p.born;
  const isElder = (p) => ageOf(p) > p.life * 0.75;

  makeCamp(camp.col, true);
  for (let i = 0; i < 7; i++) newPerson(camp.col * T + rint(-24, 24), false, 0, CHILD_GROW_S + rnd() * 12 * 86400);
  newPerson(camp.col * T + 6, true, 0, rnd() * 86400);

  const routeTo = (p, tx, ty, under) => {
    const D = campOf(p).dig, shaftX = D.shaftCol * T + 2, route = [];
    if (p.y > groundY(Math.floor(p.x / T)) + 1 || p.y > surf[Math.floor(p.x / T)] * T + 1) { // pod ziemią: najpierw wyjść szybem
      route.push({ x: shaftX, y: p.y, mode: 'free' }); route.push({ x: shaftX, y: D.shaftTop * T, mode: 'free' });
    }
    if (under) { route.push({ x: shaftX, mode: 'surf' }); route.push({ x: shaftX, y: ty, mode: 'free' }); route.push({ x: wrapX(tx), y: ty, mode: 'free' }); }
    else route.push({ x: wrapX(tx), mode: 'surf' });
    p.route = route;
  };

  // ---------- decyzje: praca tylko gdy czegoś brakuje ----------
  const residents = (c) => people.filter((p) => p.home === c.id);
  const beds = (c) => 6 + c.huts.filter((u) => u.progress >= 1).length * 3;
  const needHut = (c, n) => !c.buildJob && c.huts.length < c.hutSites.length && n >= beds(c) - 1;
  function pickJob(p) {
    const c = campOf(p), n = residents(c).length;
    if (p.child) { p.state = 'play'; routeTo(p, (c.col + rint(-8, 10)) * T, 0, false); p.timer = 20 + rnd() * 40; return; }
    if (!c.settled) { p.state = 'migrate'; routeTo(p, c.col * T + rint(-6, 6), 0, false); return; }
    const elder = isElder(p);
    if (needHut(c, n) && c.stock.wood >= HUT_WOOD) {
      const col = c.hutSites[c.huts.length]; c.buildJob = { col, hut: { col, progress: 0 } }; c.huts.push(c.buildJob.hut); c.stock.wood -= HUT_WOOD;
    }
    // kamienne domy: przebudowa drewnianych chat
    if (dev.stone && !c.buildJob && c.stock.wood >= 10) {
      const old = c.huts.find((u) => u.progress >= 1 && !u.stone && !u.ruin);
      if (old) { c.buildJob = { col: old.col, hut: old, rebuild: true }; old.rebuild = 0; c.stock.wood -= 10; }
    }
    // totem w najstarszej osadzie
    if (dev.totem && c === camps[0] && !c.totem && !c.buildJob) { c.totem = { col: wrapC(c.col + TOTEM_OFFSET), progress: 0 }; c.buildJob = { col: c.totem.col, totem: true }; }
    if (!elder && c.buildJob && !c.buildJob.who) { c.buildJob.who = p; p.state = 'build'; routeTo(p, c.buildJob.col * T + (c.buildJob.totem ? 2 : 6), 0, false); return; }
    // pola: zasiać, gdy puste; zebrać, gdy dojrzałe
    if (dev.farming && !elder) {
      if (c.fields.length < FIELD_OFFSETS.length && c.stock.food >= 2 && rnd() < 0.3) c.fields.push({ col: wrapC(c.col + FIELD_OFFSETS[c.fields.length]), planted: 0, worker: null });
      const ripe = c.fields.find((fl) => !fl.worker && fl.planted && nowS() - fl.planted >= CROP_GROW_S);
      const empty = c.fields.find((fl) => !fl.worker && !fl.planted);
      const fl = ripe || empty;
      if (fl && rnd() < 0.6) { fl.worker = p; p.job = fl; p.state = ripe ? 'harvest' : 'sow'; routeTo(p, fl.col * T + 2, 0, false); return; }
    }
    // łowienie ryb z łodzi
    if (dev.boats && c.shore && !c.boat && !elder && rnd() < 0.15) { c.boat = { who: p, phase: 'go' }; p.state = 'fish'; routeTo(p, c.shore.land * T + 2, 0, false); return; }
    const r = rnd() * (elder ? 1.8 : 1);
    const wantFood = c.stock.food < 6 + n * 2, wantWood = c.stock.wood < 8 + (needHut(c, n) ? HUT_WOOD : 0);
    if (wantFood && r < 0.5) {
      const b = bushes.filter((x) => x.berries > 0).map((x) => ({ x, d: Math.abs(dWrap(p.x, x.col * T)) })).sort((a, b2) => a.d - b2.d);
      if (b.length) { const t = b[rint(0, Math.min(3, b.length - 1))].x; p.job = t; p.state = 'gather'; routeTo(p, t.col * T + 2, 0, false); return; }
    }
    if (wantWood && r < 0.75) {
      const live = trees.filter((t) => t.hp > 0).map((t) => ({ t, d: Math.abs(dWrap(p.x, t.col * T)) })).sort((a, b) => a.d - b.d);
      if (live.length) { const t = live[rint(0, Math.min(2, live.length - 1))].t; p.job = t; p.state = 'chop'; routeTo(p, t.col * T - 3 * Math.sign(dWrap(p.x, t.col * T) || 1), 0, false); return; }
    }
    const D = c.dig;
    if (!c.digBusy && D.idx < D.plan.length && r < 0.4) {
      const d = D.plan[D.idx]; c.digBusy = p; p.job = d; p.state = 'dig';
      if (d.ladder) routeTo(p, d.c * T + 2, d.r * T, d.r > D.shaftTop);
      else routeTo(p, (d.c - (D.dir || -1)) * T + 2, D.floorRow * T, true);
      return;
    }
    // odwiedziny w sąsiedniej osadzie
    const others = camps.filter((o) => o !== c && o.settled && !o.abandoned && Math.abs(dWrap(c.col * T, o.col * T)) < 260 * T);
    if (others.length && r < 0.47 && rnd() < 0.15) { const o = others[rint(0, others.length - 1)]; p.state = 'visit'; p.visit = o.id; routeTo(p, o.col * T + rint(-10, 10), 0, false); p.timer = 600 + rnd() * 1200; return; }
    // wolny czas: spacer albo odpoczynek przy obozie
    if (r < 0.7) { p.state = 'wander'; routeTo(p, p.x + rint(-80, 80), 0, false); p.timer = 30 + rnd() * 90; }
    else { p.state = 'wander'; routeTo(p, c.col * T + rint(-20, 20), 0, false); p.timer = 120 + rnd() * 300; }
  }

  function arrive(p) {
    const s = p.state, c = campOf(p);
    if (s === 'chop') { p.state = 'chopping'; p.timer = 60 + rnd() * 60; }
    else if (s === 'gather') { p.state = 'picking'; p.timer = 25 + rnd() * 20; }
    else if (s === 'dig') { p.state = 'digging'; p.timer = DIG_S; }
    else if (s === 'build') { p.state = 'building'; }
    else if (s === 'carry') { if (p.carry === 'wood') c.stock.wood++; if (p.carry === 'food') c.stock.food++; p.carry = null; p.state = 'idle'; }
    else if (s === 'home') p.state = 'rest';
    else if (s === 'migrate') { if (!c.settled) { c.settled = true; c.fireLit = true; c.founded = nowS(); moment(c.id === 1 ? 'Grupa mieszkańców dotarła na nowe ziemie i rozpaliła ognisko. Powstała druga osada.' : 'Wędrowcy rozpalili ognisko w nowym miejscu. Powstała kolejna osada.', c.col); } p.state = 'idle'; }
    else if (s === 'visit') { p.state = 'visiting'; }
    else if (s === 'sow') { p.state = 'sowing'; p.timer = 90 + rnd() * 60; }
    else if (s === 'harvest') { p.state = 'harvesting'; p.timer = 90 + rnd() * 60; }
    else if (s === 'fish') { // wypływa łodzią
      if (c.boat && c.boat.who === p) { c.boat = { who: p, phase: 'sail', x: c.shore.water * T, t: 0, dur: 900 + rnd() * 900, dir: c.shore.dir }; p.hidden = true; p.state = 'fishing'; }
      else p.state = 'idle';
    }
    else p.state = 'idle';
  }

  function workTick(p, dt) {
    p.timer -= dt;
    const c = campOf(p);
    const home = () => routeTo(p, c.col * T + rint(-4, 4), 0, false);
    if (p.state === 'chopping' && p.timer <= 0) {
      const t = p.job;
      if (t.hp > 0) t.hp--;
      if (t.hp <= 0 && !t.felled) {
        t.felled = true;
        for (let y = t.top - t.r; y <= t.base; y++) for (let dx = -t.r; dx <= t.r; dx++) { const v = at(t.col + dx, y); if (v === TRUNK || v === LEAF || v === PINE) set(t.col + dx, y, AIR); }
        t.regrowAt = nowS() + TREE_REGROW_S[0] + rnd() * (TREE_REGROW_S[1] - TREE_REGROW_S[0]);
      }
      p.carry = 'wood'; p.state = 'carry'; home();
    }
    if (p.state === 'picking' && p.timer <= 0) {
      const b = p.job; if (b.berries > 0) b.berries--; if (b.berries <= 0) b.empty = nowS();
      p.carry = 'food'; p.state = 'carry'; home();
    }
    if (p.state === 'digging' && p.timer <= 0) {
      const d = p.job, D = c.dig;
      set(d.c, d.r, d.ladder ? LADDER : AIR); wall[d.r * TW + d.c] = 1;
      if (!d.ladder && d.r === D.floorRow - 2 && Math.round(dWrap(d.c * T, D.shaftCol * T) / T) % 7 === 3) set(d.c, d.r, TORCH);
      D.idx++; c.digBusy = null; p.job = null; p.state = 'idle';
    }
    if (p.state === 'building') {
      const bj = c.buildJob, hut = bj && bj.hut;
      if (bj && bj.totem) { c.totem.progress = Math.min(1, c.totem.progress + dt / HUT_BUILD_S); if (c.totem.progress >= 1) { c.buildJob = null; p.state = 'idle'; } }
      else if (hut && bj.rebuild) { hut.rebuild = Math.min(1, (hut.rebuild || 0) + dt / HUT_BUILD_S); if (hut.rebuild >= 1) { hut.stone = true; delete hut.rebuild; c.buildJob = null; p.state = 'idle'; } }
      else if (hut) { hut.progress = Math.min(1, hut.progress + dt / HUT_BUILD_S); if (hut.progress >= 1) { if (dev.stone) hut.stone = true; c.buildJob = null; p.state = 'idle'; } }
      else p.state = 'idle';
    }
    if (p.state === 'visiting' && p.timer <= 0) { p.state = 'wander'; p.timer = 0; home(); }
    if (p.state === 'sowing' && p.timer <= 0) { const fl = p.job; if (fl) { fl.planted = nowS(); fl.worker = null; if (c.stock.food > 0) c.stock.food--; } p.job = null; p.state = 'idle'; }
    if (p.state === 'harvesting' && p.timer <= 0) { const fl = p.job; if (fl) { fl.planted = 0; fl.worker = null; c.stock.food += 5; } p.job = null; p.carry = 'food'; p.state = 'carry'; home(); }
    if (p.state === 'fishing') {
      const b = c.boat;
      if (!b || b.who !== p) { p.hidden = false; p.state = 'idle'; }
      else { b.t += dt; if (b.t >= b.dur) { c.boat = null; p.hidden = false; p.x = c.shore.land * T + 2; p.y = groundY(c.shore.land); c.stock.food += 3; p.carry = 'food'; p.state = 'carry'; home(); } }
    }
  }

  function move(p, dt) {
    const wp = p.route[0];
    if (!wp) return false;
    const sp = (p.child ? 0.8 : isElder(p) ? 0.65 : 1) * p.speed * dt;
    if (wp.mode === 'surf') {
      const dx = dWrap(p.x, wp.x);
      if (Math.abs(dx) <= sp) { p.x = wp.x; p.route.shift(); } else { p.x = wrapX(p.x + Math.sign(dx) * sp); p.face = Math.sign(dx); }
      const col = Math.floor(p.x / T);
      p.y = groundY(col);
      traffic[col] += dt;
      if (traffic[col] > 400 && at(col, surf[col]) === GRASS) set(col, surf[col], PATH);
    } else {
      const dx = dWrap(p.x, wp.x), dy = wp.y - p.y, d = Math.hypot(dx, dy), s = Math.abs(dy) > Math.abs(dx) ? sp * 0.6 : sp;
      if (d <= s) { p.x = wp.x; p.y = wp.y; p.route.shift(); } else { p.x = wrapX(p.x + dx / d * s); p.y += dy / d * s; if (Math.abs(dx) > 0.1) p.face = Math.sign(dx); }
    }
    p.frame += dt * 6;
    return true;
  }

  // ---------- śmierć i groby ----------
  let firstDeath = false;
  function bury(p) {
    const c = campOf(p);
    people.splice(people.indexOf(p), 1);
    if (c.digBusy === p) c.digBusy = null;
    if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
    for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
    if (c.boat && c.boat.who === p) c.boat = null;
    if (!firstDeath) { firstDeath = true; moment('Zmarł pierwszy z mieszkańców. Pochowano go obok osady, a na grobie położono kamień.', c.col - 10); }
    for (let k = 0; k < GRAVE_OFFSETS.length * 3; k++) {
      const off = GRAVE_OFFSETS[(c.graves + k) % GRAVE_OFFSETS.length] - 12 * Math.floor((c.graves + k) / GRAVE_OFFSETS.length);
      const col = wrapC(c.col + off), y = surf[col] - 1;
      if (at(col, y) === AIR && SOLID.has(at(col, surf[col])) && !c.hutSites.includes(col) && !c.hutSites.includes(wrapC(col - 1))) { set(col, y, GRAVE); c.graves = c.graves + k + 1; return; }
    }
  }

  // ---------- nowe osady ----------
  function foundNewCamp(c, list) {
    const now = nowS();
    if (!c.settled || now - c.lastFound < FOUND_EVERY_S) return;
    if (c.huts.filter((u) => u.progress >= 1).length < c.hutSites.length || list.length < beds(c) - 1) return;
    // miejsce: łąka lub las, z dala od innych osad, płaski teren nad poziomem morza
    let best = null, bestS = -1;
    for (let k = 0; k < 200; k++) {
      const col = wrapC(c.col + (rnd() < 0.5 ? -1 : 1) * rint(90, 240));
      const b = biomeOf[col];
      if (b !== B.LAKA && b !== B.LAS) continue;
      if (camps.some((o) => Math.abs(dWrap(o.col * T, col * T)) < 80 * T)) continue;
      let flat = 0; for (let d = -10; d <= 28; d++) flat += Math.abs(surf[wrapC(col + d)] - surf[col]);
      if (surf[col] >= SEA - 1) continue;
      const score = 100 - flat - Math.abs(dWrap(c.col * T, col * T)) / T * 0.1;
      if (score > bestS) { bestS = score; best = col; }
    }
    if (best == null) { c.lastFound = now; return; }
    const nc = makeCamp(best, false);
    const adults = list.filter((p) => !p.child && !isElder(p));
    const n = Math.min(adults.length - 3, rint(4, 6));
    if (n < 3) { camps.pop(); c.lastFound = now; return; }
    for (let i = 0; i < n; i++) {
      const p = adults.splice(rint(0, adults.length - 1), 1)[0];
      if (c.digBusy === p) c.digBusy = null;
      if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
      p.home = nc.id; p.state = 'migrate'; p.carry = i % 2 ? 'wood' : 'food'; routeTo(p, nc.col * T + rint(-6, 6), 0, false);
    }
    const kid = list.find((p) => p.child);
    if (kid) { kid.home = nc.id; kid.state = 'migrate'; routeTo(kid, nc.col * T, 0, false); }
    c.lastFound = now;
  }

  let seedAcc = 0, pathAcc = 0;
  function simulate(dt) {
    const h = H0, night = h >= 21 || h < 5.5, evening = h >= 19 && h < 21, now = nowS();
    for (const p of people.slice()) {
      if (p.child && ageOf(p) >= CHILD_GROW_S) p.child = false;
      if (ageOf(p) >= p.life) { bury(p); continue; }
      const c = campOf(p);
      if ((night || evening) && p.state !== 'migrate') {
        if (!['home', 'rest'].includes(p.state)) {
          if (c.digBusy === p) c.digBusy = null;
          if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
          for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
          if (p.state === 'fishing') { if (c.boat && c.boat.who === p) c.boat.dur = Math.min(c.boat.dur, c.boat.t + 60); } // rybak wraca przed nocą
          else { p.state = 'home'; p.carry = null; routeTo(p, c.col * T + 2 + Math.round(Math.cos(p.sitAng) * 14), 0, false); }
        }
      } else if (p.state === 'rest' || p.state === 'home') p.state = 'idle';
      if (!move(p, dt)) {
        if (['chop', 'gather', 'dig', 'build', 'carry', 'home', 'migrate', 'visit'].includes(p.state) || ((p.state === 'wander' || p.state === 'play') && p.timer <= 0)) arrive(p);
        else if (p.state === 'idle') pickJob(p);
        workTick(p, dt);
      }
    }
    for (const t of trees) if (t.felled && now > t.regrowAt) {
      // las odrasta w pobliżu wyciętego drzewa
      let col = wrapC(t.col + rint(-6, 6)), k = 0; while (!okTree(col) && k++ < 60) col = wrapC(t.col + rint(-12, 12));
      trees.splice(trees.indexOf(t), 1); if (okTree(col)) plantTree(col); break;
    }
    for (const b of bushes) if (b.berries <= 0 && now - b.empty > BERRY_REGROW_S) b.berries = 3;
    // ścieżki, po których nikt nie chodzi, zarastają trawą
    pathAcc += dt;
    if (pathAcc > 60) {
      for (let col = 0; col < TW; col++) {
        traffic[col] = Math.max(0, traffic[col] - pathAcc * 0.01);
        if (traffic[col] < 150 && at(col, surf[col]) === PATH && rnd() < 0.05) set(col, surf[col], GRASS);
      }
      pathAcc = 0;
    }
    // las sam się odnawia: gdy drzew jest mniej niż na początku, co jakiś czas wyrasta nowe w lesie lub na łące
    seedAcc += dt;
    if (seedAcc > 900) {
      seedAcc = 0;
      if (trees.filter((t) => !t.felled).length < TREES0) {
        for (let k = 0; k < 40; k++) { const col = rint(0, TW - 1), b = biomeOf[col]; if ((b === B.LAS || (b === B.LAKA && rnd() < 0.3) || b === B.GORY) && okTree(col)) { plantTree(col); break; } }
      }
    }
    if (worldBorn == null) worldBorn = now;
    for (const d of DEVS) if (!dev[d.id] && now - worldBorn >= d.day * 86400 && (people.length >= d.min || now - worldBorn >= d.day * 2 * 86400)) {
      dev[d.id] = now; moment(d.text, d.id === 'totem' ? camps[0].col : d.id === 'boats' ? (camps.find((c) => c.shore) || camps[0]).shore?.water : camps[0].col + 40);
    }
    for (const c of camps) {
      const list = residents(c);
      if (c.settled && list.length < beds(c) && c.stock.food >= 10 && now - c.lastBirth > BIRTH_EVERY_S && list.some((p) => !p.child && !isElder(p))) {
        c.stock.food -= 6; c.lastBirth = now; newPerson(c.col * T + rint(-6, 6), true, c.id);
      }
      for (const p of list) { p.ate += dt; if (p.ate >= EAT_EVERY_S) { p.ate = 0; if (c.stock.food > 0) c.stock.food--; } }
      if (c.settled && (night || evening)) { c.fireAcc += dt; if (c.fireAcc >= FIRE_WOOD_S) { c.fireAcc = 0; if (c.stock.wood > 0) c.stock.wood--; } }
      c.fireLit = c.settled && !c.abandoned && (c.stock.wood > 0 || !(night || evening));
      // opuszczona osada: chaty niszczeją w ruiny
      if (!list.length && c.settled) { c.empty += dt; if (c.empty > 86400 && !c.abandoned) { c.abandoned = true; for (const u of c.huts) u.ruin = true; moment('Ostatni mieszkańcy odeszli. Opuszczona osada powoli zamienia się w ruiny.', c.col); } } else c.empty = 0;
      foundNewCamp(c, list);
    }
  }

  // ---------- zapis świata ----------
  const SAVE_KEY = 'terrarium-swiat-v1';
  const b64 = { enc: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }, dec: (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0)) };
  function saveWorld() {
    if (TEST) return;
    const data = {
      v: 2, seed: SEED, savedAt: simNow,
      tile: b64.enc(tile), wall: b64.enc(wall), traffic: Array.from(traffic, (v) => Math.round(v)),
      trees: trees.map((t) => ({ col: t.col, base: t.base, h: t.h, r: t.r, hp: t.hp, top: t.top, pine: t.pine, felled: !!t.felled, regrowAt: t.regrowAt || 0 })),
      bushes, dev, worldBorn, moments, firstDeath,
      camps: camps.map((c) => ({ ...c, buildJob: c.buildJob ? { col: c.buildJob.col, rebuild: !!c.buildJob.rebuild, totem: !!c.buildJob.totem } : null, digBusy: null, boat: null, fields: c.fields.map((fl) => ({ col: fl.col, planted: fl.planted })) })),
      people: people.map((p) => ({ hidden: false, x: p.x, skin: p.skin, cloth: p.cloth, hair: p.hair, child: p.child, ate: p.ate, sitAng: p.sitAng, speed: p.speed, home: p.home, born: p.born, life: p.life, migrating: p.state === 'migrate' })),
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.error('zapis', e); }
  }
  function loadWorld() {
    if (TEST) return null;
    let d; try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { d = null; }
    if (!d || (d.v !== 1 && d.v !== 2) || d.seed !== SEED) return null;
    const off = Q.has('nieobecnosc') ? Number(Q.get('nieobecnosc')) * 3600 : 0; // test: udawana nieobecność (godziny)
    tile.set(b64.dec(d.tile)); wall.set(b64.dec(d.wall)); d.traffic.forEach((v, i) => { traffic[i] = v; });
    trees.length = 0; trees.push(...d.trees.map((t) => ({ ...t, regrowAt: t.regrowAt ? t.regrowAt - off : 0 })));
    bushes.length = 0; bushes.push(...d.bushes.map((b) => ({ ...b, empty: b.empty ? b.empty - off : b.empty })));
    camps.length = 0; people.length = 0;
    if (d.v === 1) { // zapis z etapu 2: jedna osada, wiek mieszkańców losowany
      const c = makeCamp(camp.col, true);
      c.stock = d.stock; c.huts = d.huts; c.dig.idx = d.digIdx; c.lastBirth = d.lastBirth - off; c.fireAcc = d.fireAcc || 0; c.lastFound = d.savedAt / 1000 - off;
      c.buildJob = d.buildJob ? { col: d.buildJob.col, hut: c.huts.find((u) => u.col === d.buildJob.col) } : null;
      for (const q of d.people) { const p = newPerson(q.x, q.child, 0, q.child ? rnd() * CHILD_GROW_S : CHILD_GROW_S + rnd() * 12 * 86400); Object.assign(p, { skin: q.skin, cloth: q.cloth, hair: q.hair, sitAng: q.sitAng, speed: q.speed, ate: q.ate || 0 }); }
    } else {
      for (const q of d.camps) {
        const c = { ...q, lastBirth: q.lastBirth - off, founded: q.founded - off, lastFound: q.lastFound - off, digBusy: null };
        c.buildJob = q.buildJob ? { col: q.buildJob.col, hut: c.huts.find((u) => u.col === q.buildJob.col), rebuild: q.buildJob.rebuild, totem: q.buildJob.totem } : null;
        c.fields = (q.fields || []).map((fl) => ({ col: fl.col, planted: fl.planted ? fl.planted - off : 0, worker: null }));
        if (c.shore === undefined) c.shore = findShore(c.col);
        c.totem = q.totem || null; c.boat = null;
        camps.push(c);
      }
      for (const q of d.people) {
        const p = newPerson(q.x, q.child, q.home);
        Object.assign(p, q, { y: groundY(Math.floor(q.x / T)), born: q.born - off });
        delete p.migrating;
        if (q.migrating) p.state = 'idle';
      }
    }
    Object.assign(dev, d.dev || {}); for (const k in dev) dev[k] -= off;
    worldBorn = d.worldBorn != null ? d.worldBorn - off : (camps[0] ? camps[0].founded : null);
    moments.push(...(d.moments || [])); firstDeath = !!d.firstDeath;
    return d.savedAt - off * 1000;
  }

  // ---------- grafika kafelków (cały świat w jednym buforze) ----------
  const tileCv = document.createElement('canvas'); tileCv.width = WPX; tileCv.height = HPX;
  const tctx = tileCv.getContext('2d', { willReadFrequently: true });
  const PAL = {
    [DIRT]: [[122, 82, 52], [104, 68, 42], [138, 94, 60]], [GRASS]: [[86, 160, 58], [70, 140, 48], [104, 178, 66]],
    [STONE]: [[110, 110, 118], [92, 92, 102], [128, 128, 136]], [SAND]: [[214, 192, 132], [198, 176, 118], [228, 206, 148]],
    [TRUNK]: [[112, 76, 44], [92, 62, 36], [130, 90, 54]], [LEAF]: [[60, 132, 52], [44, 110, 42], [82, 156, 62]],
    [PINE]: [[38, 96, 58], [28, 78, 48], [52, 116, 70]], [PATH]: [[156, 118, 76], [140, 104, 66], [170, 132, 88]],
    [SNOW]: [[236, 242, 250], [214, 224, 238], [250, 252, 255]], [ORE]: [[110, 110, 118], [92, 92, 102], [230, 196, 90]],
    [CACTUS]: [[70, 140, 70], [52, 116, 56], [92, 164, 86]],
  };
  const WALLC = [[52, 36, 26], [44, 30, 22]], WALLS = [[48, 48, 56], [40, 40, 48]];
  function tilePixels(tx, ty, out) { // wypełnia out (T*T*4) pikselami kafelka
    const v = tile[ty * TW + tx];
    for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
      const X = tx * T + px, Y = ty * T + py, o = (py * T + px) * 4, hv = hash(X, Y);
      let c = null;
      if (PAL[v]) {
        const p = PAL[v];
        c = hv < 0.2 ? p[1] : hv > 0.85 ? p[2] : p[0];
        if (v === GRASS && py >= 2) c = hv < 0.5 ? PAL[DIRT][0] : PAL[DIRT][1];
        if (v === GRASS && py === 0 && hash(X, 9) > 0.6) c = PAL[GRASS][2];
        if (v === TRUNK) c = px === 0 || px === 3 ? p[1] : (py + tx) % 3 === 0 ? p[2] : p[0];
        if ((v === LEAF || v === PINE) && hv < 0.12) c = null;
        if (v === CACTUS && (px === 0 || px === 3) && hv < 0.5) c = null;
        if (v === PATH && py >= 2) c = PAL[DIRT][0];
        if (v === SNOW && py >= 2 && hv < 0.4) c = PAL[STONE][0];
        if (c && SOLID.has(v)) {
          const edgeT = py === 0 && !SOLID.has(at(tx, ty - 1)), edgeL = px === 0 && !SOLID.has(at(tx - 1, ty)), edgeR = px === 3 && !SOLID.has(at(tx + 1, ty));
          if (edgeT && v !== GRASS && v !== PATH && v !== SNOW) c = c.map((k) => k * 1.15);
          if (edgeL || edgeR) c = c.map((k) => k * 0.8);
        }
      } else if (wall[ty * TW + tx] && v !== WATER) {
        const p = ty > surf[tx] + 8 ? WALLS : WALLC;
        c = hv < 0.5 ? p[0] : p[1];
        if (v === LADDER && (px === 0 || px === 3 || py === 1)) c = [150, 108, 62];
      }
      if (v === BUSH && Math.hypot(px - 1.5, py - 2) < 2.3) c = hv < 0.25 ? [196, 48, 70] : hv < 0.5 ? [52, 120, 48] : [66, 138, 56];
      if (v === TORCH) { if (px === 1 && py >= 1) c = [110, 76, 40]; if (px === 1 && py === 0) c = [255, 200, 90]; }
      if (v === GRAVE) { // kamień nagrobny z kopczykiem ziemi
        if ((px === 1 || px === 2) && py >= 0 && py <= 2) c = hv < 0.5 ? [150, 150, 156] : [128, 128, 136];
        if (py === 3) c = [104, 72, 46];
        if (py === 0 && (px === 1 || px === 2) && hash(tx, 77) < 0.5) c = [170, 170, 176];
        if (py === 2 && px === 0 && hash(tx, 31) < 0.4) c = [220, 200, 90]; // kwiatek
      }
      if (c) { out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255; } else { out[o + 3] = 0; }
    }
  }
  function paintAll() {
    const img = tctx.createImageData(WPX, HPX), d = img.data, buf = new Uint8ClampedArray(T * T * 4);
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
      tilePixels(tx, ty, buf);
      for (let py = 0; py < T; py++) d.set(buf.subarray(py * T * 4, (py + 1) * T * 4), ((ty * T + py) * WPX + tx * T) * 4);
    }
    tctx.putImageData(img, 0, 0);
    dirtyTiles.clear();
    planetDirty = true;
  }
  const one = tctx.createImageData(T, T);
  function paintDirty() {
    if (!dirtyTiles.size) return;
    const around = new Set();
    for (const i of dirtyTiles) { const x = i % TW, y = (i / TW) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (y + dy >= 0 && y + dy < TH) around.add((y + dy) * TW + wrapC(x + dx)); }
    for (const i of around) { const x = i % TW, y = (i / TW) | 0; tilePixels(x, y, one.data); tctx.putImageData(one, x * T, y * T); }
    dirtyTiles.clear();
    planetDirty = true;
  }

  // ---------- niebo ----------
  const SKY = [[0, '#070b1c', '#141b38'], [5, '#0c1230', '#1d2650'], [6.3, '#f2a06a', '#5a6fa8'], [8, '#7fb6ee', '#cfe6ff'], [17, '#76aee8', '#d6e8f8'], [19.2, '#e17a55', '#5d4a8c'], [20.6, '#141a3a', '#2a2552'], [24, '#070b1c', '#141b38']];
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const SKYC = SKY.map(([h, a, b]) => [h, hex(a), hex(b)]);
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  function skyColors(h) {
    for (let i = 1; i < SKYC.length; i++) if (h <= SKYC[i][0]) { const t = (h - SKYC[i - 1][0]) / (SKYC[i][0] - SKYC[i - 1][0]); return [mixc(SKYC[i - 1][1], SKYC[i][1], t), mixc(SKYC[i - 1][2], SKYC[i][2], t)]; }
    return [SKYC[0][1], SKYC[0][2]];
  }
  const stars = Array.from({ length: 900 }, () => [rnd() * WPX, rnd() * 260, rnd()]);
  const clouds = Array.from({ length: 22 }, () => ({ x: rnd() * WPX, y: rint(40, 150), w: rint(16, 44), s: 1 + rnd() * 2.5 }));
  const hillAt = (x, k) => 30 * ringNoise(x / T, 45, 11 + k) + 10 * ringNoise(x / T, 12, 12 + k);

  function drawSky(camX, camY, t) {
    const BAND = 3;
    for (let bx = 0; bx < VW; bx += BAND) {
      const h = hourAtX(camX + bx), [top, bot] = skyColors(h);
      const g = ctx.createLinearGradient(0, -camY, 0, -camY + 300);
      g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bot));
      ctx.fillStyle = g; ctx.fillRect(bx, 0, BAND, VH);
    }
    // gwiazdy (tylko tam, gdzie noc)
    for (const [sx, sy, k] of stars) {
      const x = wrapX(sx - camX); if (x >= VW) continue;
      const dark = 1 - sunAt(hourAtX(camX + x)); if (dark < 0.05) continue;
      const tw = 0.6 + 0.4 * Math.sin(t * (1 + k * 3) + k * 40);
      ctx.fillStyle = `rgba(255,255,240,${dark * tw * (0.3 + 0.7 * k)})`; ctx.fillRect(x | 0, (sy - camY) | 0, 1, 1);
    }
    // słońce i księżyc: położenie według godziny w środku widoku
    const hc = hourAtX(camX + VW / 2), cx = VW / 2, horizon = surf[wrapC(Math.floor((camX + VW / 2) / T))] * T - camY;
    const R = Math.min(VW * 0.55, 420);
    const ang = (hc - 12) / 24 * 2 * Math.PI;
    const sx = cx + Math.sin(ang) * R, sy = horizon - Math.cos(ang) * R * 0.85;
    if (sy < horizon + 10) { ctx.fillStyle = 'rgba(255,230,150,0.22)'; disc(sx, sy, 12); ctx.fillStyle = '#fff4c2'; disc(sx, sy, 7); }
    const mx = cx - Math.sin(ang) * R, my = horizon + Math.cos(ang) * R * 0.85;
    if (my < horizon + 10) { ctx.fillStyle = '#e8ecf4'; disc(mx, my, 5); ctx.fillStyle = rgb(skyColors(hc)[0], 0.9); disc(mx + 2, my - 1, 4); }
    // wzgórza w tle (paralaksa, z zawijaniem)
    const hb = horizon;
    for (const [k, par, base, col] of [[0, 0.35, hb - 60, [52, 74, 96]], [1, 0.6, hb - 30, [36, 60, 52]]]) {
      for (let x = 0; x < VW; x++) {
        const wx = wrapX(camX * par + x), h = hourAtX(camX + x), [, bot] = skyColors(h), dark = 1 - sunAt(h);
        const y = Math.round(base + hillAt(wx, k) * 1.4);
        ctx.fillStyle = rgb(mixc(bot, col, 0.5 + 0.35 * dark)); ctx.fillRect(x, y, 1, VH);
      }
    }
    // chmury
    for (const c of clouds) {
      c.x = wrapX(c.x + c.s * 0.02);
      const x = wrapX(c.x - camX); if (x > VW + 50 && x < WPX - 50) continue;
      const xx = x > WPX - 50 ? x - WPX : x, h = hourAtX(camX + xx), dark = 1 - sunAt(h);
      ctx.fillStyle = rgb(mixc([255, 255, 255], skyColors(h)[0], 0.25 + 0.55 * dark), 0.85);
      const y = c.y - camY; ctx.fillRect(xx | 0, y, c.w, 4); ctx.fillRect((xx + 4) | 0, y - 3, c.w - 10, 3); ctx.fillRect((xx + 8) | 0, y - 5, Math.max(4, c.w - 22), 2);
    }
  }
  function disc(x, y, r) { for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); ctx.fillRect(Math.round(x - w), Math.round(y + dy), w * 2 + 1, 1); } }

  // ---------- rysowanie obiektów ----------
  const sxOf = (x, camX) => { let s = wrapX(x - camX); if (s > WPX - 40) s -= WPX; return s; };
  function drawWater(camX, camY, t) {
    const c0 = Math.floor(camX / T) - 1, n = Math.ceil(VW / T) + 2;
    for (let k = 0; k < n; k++) {
      const c = wrapC(c0 + k), sx = (c0 + k) * T - camX;
      for (let y = 0; y < TH; y++) if (tile[y * TW + c] === WATER) {
        const top = y === 0 || tile[(y - 1) * TW + c] !== WATER, depth = y - SEA;
        ctx.fillStyle = top ? 'rgba(150,200,240,0.75)' : `rgba(${Math.max(10, 40 - depth * 2)},${Math.max(40, 96 - depth * 3)},${Math.max(90, 160 - depth * 3)},0.7)`;
        ctx.fillRect(sx, y * T - camY, T, T);
        if (top && Math.sin(t * 2 + c * 0.9) > 0.7) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(sx + 1, y * T - camY, 2, 1); }
      }
    }
  }
  function drawHut(u, camX, camY, night) {
    const x0 = sxOf(u.col * T - 6, camX), y0 = groundY(u.col) - camY;
    if (x0 < -20 || x0 > VW + 20) return;
    if (u.stone && !u.ruin) { // kamienny dom z czerwonym dachem i kominem
      for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { const hv = hash(u.col * 31 + x, y); ctx.fillStyle = (x + (y % 2) * 2) % 4 === 0 ? '#6e6e74' : hv < 0.5 ? '#9a9aa2' : '#8a8a92'; ctx.fillRect(x0 + x, y0 - 1 - y, 1, 1); }
      ctx.fillStyle = '#3a2618'; ctx.fillRect(x0 + 6, y0 - 6, 4, 5);
      ctx.fillStyle = night ? '#ffd47a' : '#2a2a38'; ctx.fillRect(x0 + 12, y0 - 6, 2, 2); ctx.fillRect(x0 + 2, y0 - 6, 2, 2);
      for (let k = 0; k < 6; k++) { const w = 20 - k * 3; ctx.fillStyle = k % 2 ? '#a0402c' : '#b84a32'; ctx.fillRect(x0 + 8 - w / 2, y0 - 9 - k, w, 1); }
      ctx.fillStyle = '#7a7a80'; ctx.fillRect(x0 + 12, y0 - 15, 2, 4);
      return;
    }
    if (u.rebuild != null) { // przebudowa: rusztowanie
      ctx.fillStyle = '#9a9aa2'; ctx.fillRect(x0, y0 - 1 - Math.round(7 * u.rebuild), 16, Math.round(7 * u.rebuild));
    }
    if (u.ruin) { // opuszczona chata: resztki ścian i belek
      for (let y = 0; y < 4; y++) { ctx.fillStyle = y % 2 ? '#5a4a3a' : '#6a5440'; ctx.fillRect(x0 + (y % 2), y0 - 1 - y, 16 - y * 3 - (y % 2), 1); }
      ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x0 + 2, y0 - 7, 1, 6); ctx.fillRect(x0 + 13, y0 - 5, 1, 4);
      return;
    }
    const h = Math.round(13 * u.progress);
    for (let y = 0; y < h; y++) {
      const yy = y0 - 1 - y;
      if (y < 7) {
        ctx.fillStyle = y % 2 ? '#8a5a32' : '#a06a3c'; ctx.fillRect(x0, yy, 16, 1);
        if (y < 5) { ctx.fillStyle = '#2a1a10'; ctx.fillRect(x0 + 6, yy, 4, 1); }
        if (y >= 3 && y < 5) { ctx.fillStyle = night ? '#ffcf6a' : '#3a2a20'; ctx.fillRect(x0 + 12, yy, 2, 1); }
      } else { const k = y - 7, w = 20 - k * 3; ctx.fillStyle = (k + u.col) % 2 ? '#c8a050' : '#b48a40'; ctx.fillRect(x0 + 8 - w / 2, yy, w, 1); }
    }
    if (u.progress < 1) { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x0 - 1, y0 - 14, 1, 14); ctx.fillRect(x0 + 16, y0 - 14, 1, 14); }
  }
  function drawTotem(c, camX, camY) {
    if (!c.totem) return;
    const x = sxOf(c.totem.col * T, camX), y = groundY(c.totem.col) - camY, h = Math.round(16 * c.totem.progress);
    if (x < -10 || x > VW + 10) return;
    const cols = ['#8a5a32', '#c84a3a', '#e0b040', '#4a7ab0', '#2a2a2a'];
    for (let k = 0; k < h; k++) { ctx.fillStyle = cols[Math.floor(k / 3) % cols.length]; ctx.fillRect(x, y - 1 - k, 3, 1); if (k % 3 === 1) { ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x + 1, y - 1 - k, 1, 1); } }
    if (h >= 14) { ctx.fillStyle = '#c84a3a'; ctx.fillRect(x - 2, y - 13, 7, 1); ctx.fillStyle = '#e0b040'; ctx.fillRect(x - 1, y - 17, 5, 1); }
  }
  function drawFields(c, camX, camY, t) {
    for (const fl of c.fields) {
      const x = sxOf(fl.col * T - 3, camX), y = groundY(fl.col) - camY;
      if (x < -12 || x > VW + 12) continue;
      ctx.fillStyle = '#6a4a2c'; ctx.fillRect(x, y - 1, 9, 1);              // zaorana ziemia
      if (!fl.planted) continue;
      const k = Math.min(1, (nowS() - fl.planted) / CROP_GROW_S), hgt = 1 + Math.round(k * 3);
      ctx.fillStyle = k < 0.7 ? '#5aa040' : k < 1 ? '#a8b040' : '#e0c050';
      for (let i = 0; i < 9; i += 2) { const sw = Math.sin(t * 1.5 + i + fl.col) > 0.6 ? 1 : 0; ctx.fillRect(x + i + (hgt > 2 ? sw : 0), y - 1 - hgt, 1, hgt); }
    }
  }
  function drawBoat(c, camX, camY, t) {
    const b = c.boat; if (!b || b.phase !== 'sail') return;
    // łódź odpływa od brzegu, chwilę stoi i wraca
    const out = Math.min(1, b.t / 200, (b.dur - b.t) / 200), bx = b.x + b.dir * out * 120;
    const x = Math.round(sxOf(bx, camX)), y = c.shore.wy * T - camY + Math.round(Math.sin(t * 2) * 0.6);
    if (x < -20 || x > VW + 20) return;
    ctx.fillStyle = '#6a4424'; ctx.fillRect(x - 5, y - 1, 11, 2); ctx.fillRect(x - 6, y - 2, 1, 1); ctx.fillRect(x + 6, y - 2, 1, 1);
    const p = b.who; ctx.fillStyle = p.cloth; ctx.fillRect(x - 1, y - 5, 3, 3); ctx.fillStyle = p.skin; ctx.fillRect(x - 1, y - 7, 3, 2);
    ctx.fillStyle = '#8a6a4a'; ctx.fillRect(x + 2, y - 9, 1, 8); ctx.fillStyle = 'rgba(220,220,220,0.6)'; ctx.fillRect(x + 3, y - 9 + (Math.floor(t) % 2), 1, 1);
  }
  function drawFire(c, camX, camY, t, night) {
    const x = sxOf(c.col * T + 2, camX), y = groundY(c.col) - camY;
    if (x < -20 || x > VW + 20) return;
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 4, y - 1, 9, 1); ctx.fillStyle = '#7a5030'; ctx.fillRect(x - 3, y - 2, 7, 1);
    const f = Math.floor(t * 8) % 3, hg = night ? 6 : 4, fl = [[0, 1, 2, 1, 0], [1, 2, 1, 2, 0], [0, 2, 2, 1, 1]][f];
    for (let i = 0; i < 5; i++) for (let k = 0; k < fl[i] + hg - 3; k++) { ctx.fillStyle = k < 1 ? '#fff0a0' : k < 3 ? '#ffb040' : '#e05a20'; ctx.fillRect(x - 2 + i, y - 3 - k, 1, 1); }
  }
  function drawPerson(p, camX, camY, t) {
    if (p.hidden) return;
    const x = Math.round(sxOf(p.x, camX)), y = Math.round(p.y - camY);
    if (x < -10 || x > VW + 10) return;
    const H = p.child ? 5 : 7, walking = p.route.length > 0, f = Math.floor(p.frame) % 2;
    const sleeping = p.state === 'rest' && (H0 >= 22 || H0 < 5.5);
    if (sleeping) {
      ctx.fillStyle = p.cloth; ctx.fillRect(x - 2, y - 2, 5, 2); ctx.fillStyle = p.skin; ctx.fillRect(x + 3 * p.face, y - 2, 2, 2);
      if (Math.floor(t + p.sitAng) % 4 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x + 2, y - 6 - Math.floor(t * 2) % 3, 1, 1); }
      return;
    }
    ctx.fillStyle = '#3a2a1e';
    if (walking) { ctx.fillRect(x - 1 + (f ? 0 : -1), y - 2, 1, 2); ctx.fillRect(x + 1 + (f ? 1 : 0), y - 2, 1, 2); } else { ctx.fillRect(x - 1, y - 2, 1, 2); ctx.fillRect(x + 1, y - 2, 1, 2); }
    ctx.fillStyle = p.cloth; ctx.fillRect(x - 1, y - H + 2, 3, H - 4);
    ctx.fillStyle = p.skin; ctx.fillRect(x - 1, y - H, 3, 2);
    const old = isElder(p);
    ctx.fillStyle = old ? '#c8c8c8' : p.hair; ctx.fillRect(x - 1, y - H, 3, 1);
    if (old && !p.carry) { ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x + p.face * 2, y - 4, 1, 4); }
    const act = ['chopping', 'digging', 'building', 'picking'].includes(p.state), swing = act && Math.floor(t * 4) % 2;
    ctx.fillStyle = p.skin; ctx.fillRect(x + p.face * 2, y - H + 3 - (swing ? 1 : 0), 1, 1);
    if (p.state === 'chopping' || p.state === 'digging' || p.state === 'building') { ctx.fillStyle = '#9a9aa2'; ctx.fillRect(x + p.face * (swing ? 3 : 2), y - H + (swing ? 0 : 2), 1, 2); }
    if (p.carry === 'wood') { ctx.fillStyle = '#8a5a32'; ctx.fillRect(x - 2, y - H - 1, 5, 1); }
    if (p.carry === 'food') { ctx.fillStyle = '#c43a52'; ctx.fillRect(x, y - H - 1, 2, 1); }
  }

  // ---------- światło (świat w siatce kafelków) ----------
  const light = new Float32Array(TW * TH);
  const lightCv = document.createElement('canvas'); lightCv.width = TW; lightCv.height = TH;
  const lctx = lightCv.getContext('2d'), lImg = lctx.createImageData(TW, TH);
  function computeLight() {
    light.fill(0);
    const q = [];
    for (let c = 0; c < TW; c++) {
      const sun = Math.max(sunAt(hourAtX(c * T)), 0.1);
      for (let y = 0; y < TH; y++) { const i = y * TW + c, v = tile[i]; if (!wall[i] || (y < surf[c] && v !== WATER)) { light[i] = sun; q.push(i); } else if (v === WATER) { light[i] = sun * 0.8; q.push(i); } }
    }
    const src = (c, y, l) => { const i = y * TW + wrapC(c); if (y >= 0 && y < TH && l > light[i]) { light[i] = l; q.push(i); } };
    for (let i = 0; i < tile.length; i++) if (tile[i] === TORCH) src(i % TW, (i / TW) | 0, 1);
    for (const c of camps) { if (c.fireLit) src(c.col, surf[c.col] - 1, 1); for (const u of c.huts) if (u.progress >= 1 && !u.ruin) src(u.col + 1, surf[u.col] - 2, 0.6); }
    while (q.length) {
      const i = q.pop(), x = i % TW, y = (i / TW) | 0, nl = light[i] - (SOLID.has(tile[i]) ? 0.22 : 0.075);
      if (nl <= 0.02) continue;
      const nb = [y * TW + wrapC(x - 1), y * TW + wrapC(x + 1), y > 0 ? i - TW : -1, y < TH - 1 ? i + TW : -1];
      for (const n of nb) if (n >= 0 && light[n] < nl) { light[n] = nl; q.push(n); }
    }
    const d = lImg.data;
    for (let c = 0; c < TW; c++) {
      const amb = 0.3 + 0.28 * sunAt(hourAtX(c * T));
      for (let y = surf[c]; y < TH; y++) { const i = y * TW + c; if (light[i] < amb) light[i] = amb * (1 - 0.25 * Math.min(1, (y - surf[c]) / 80)); }
    }
    for (let i = 0; i < light.length; i++) { const a = clamp(1 - light[i], 0, 1); d[i * 4] = 6; d[i * 4 + 1] = 8; d[i * 4 + 2] = 20; d[i * 4 + 3] = Math.round(a * 232); }
    lctx.putImageData(lImg, 0, 0);
    planetDirty = true;
  }

  // rysowanie fragmentu świata z zawijaniem (źródło: bufor o szerokości sw, skala k)
  function blitWrapped(src, sw, k, camX, camY) {
    const sx = wrapX(camX) / k, w = VW / k, sy = camY / k;
    const first = Math.min(w, sw - sx);
    ctx.drawImage(src, sx, sy, first, VH / k, 0, 0, first * k, VH);
    if (first < w) ctx.drawImage(src, 0, sy, w - first, VH / k, first * k, 0, (w - first) * k, VH);
  }

  // ---------- planetka (cały pierścień zwinięty w koło) ----------
  const pcv = document.getElementById('planet'), pctx = pcv.getContext('2d');
  const PS = IS_WIDGET ? 200 : 220; pcv.width = PS; pcv.height = PS;
  const pImg = pctx.createImageData(PS, PS);
  let planetDirty = true, tileData = null, planetTimer = 0;
  let minSurf = TH; for (let c = 0; c < TW; c++) minSurf = Math.min(minSurf, surf[c]);
  const ROW_TOP = Math.max(0, minSurf - 3);   // koło zaczyna się tuż nad najwyższą górą
  function drawPlanet(camX) {
    if (!tileData || planetDirty) { tileData = tctx.getImageData(0, 0, WPX, HPX).data /* odczyt do planetki */; planetDirty = false; }
    const d = pImg.data, R = PS / 2 - (IS_WIDGET ? 9 : 6), Rin = R * 0.2, cx = PS / 2, cy = PS / 2;
    const camCenter = camX + VW / 2;
    for (let py = 0; py < PS; py++) for (let px = 0; px < PS; px++) {
      const dx = px - cx + 0.5, dy = py - cy + 0.5, r = Math.hypot(dx, dy), o = (py * PS + px) * 4;
      if (r > R + (IS_WIDGET ? 8 : 4)) { d[o + 3] = 0; continue; }
      const ang = Math.atan2(dx, -dy);                      // 0 = góra, zgodnie z ruchem wskazówek
      const wx = wrapX(camCenter + ang / (2 * Math.PI) * WPX);
      const col = Math.floor(wx / T), h = hourAtX(wx), sun = sunAt(h);
      if (r > R) { // poświata atmosfery
        const k = 1 - (r - R) / (IS_WIDGET ? 8 : 4); const c = mixc([30, 40, 90], [120, 180, 255], sun);
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = Math.round(140 * k * (0.3 + 0.7 * sun)); continue;
      }
      let cr, cg, cb;
      if (r < Rin) { const k = r / Rin; cr = 200 + 55 * (1 - k); cg = 90 + 60 * (1 - k); cb = 30; }
      else {
        const row = Math.floor(ROW_TOP + Math.pow((R - r) / (R - Rin), 0.75) * (TH - 1 - ROW_TOP)), ti = row * TW + col;
        const so = (row * T + 2) * WPX * 4 + (col * T + 2) * 4;
        if (tile[ti] === WATER) { cr = 40; cg = 100; cb = 170; }
        else if (tileData[so + 3] > 0) { cr = tileData[so]; cg = tileData[so + 1]; cb = tileData[so + 2]; }
        else if (wall[ti]) { cr = 40; cg = 28; cb = 20; }
        else { // powietrze nad lądem: cienka, półprzezroczysta atmosfera
          const [top, bot] = skyColors(h); const c = mixc(top, bot, 0.6);
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = Math.round(255 * (0.18 + 0.32 * sun)); continue;
        }
        const l = Math.max(light[ti], 0.06);
        cr *= l; cg *= l; cb *= l;
      }
      d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = 255;
    }
    pctx.putImageData(pImg, 0, 0);
    if (IS_WIDGET) return;
    // znacznik: co pokazuje tapeta (wycinek u góry)
    const half = (VW / WPX) * Math.PI;
    pctx.strokeStyle = 'rgba(255,207,138,0.9)'; pctx.lineWidth = 2;
    pctx.beginPath(); pctx.arc(cx, cy, R + 3, -Math.PI / 2 - half, -Math.PI / 2 + half); pctx.stroke();
  }

  // ---------- kamera i sterowanie ----------
  let camX = wrapX((Q.has('kamera') ? Number(Q.get('kamera')) : camp.col) * T - VW / 2), camTarget = null;
  const keys = new Set();
  addEventListener('keydown', (e) => { keys.add(e.key); if (e.key === ' ') camTarget = camp.col * T - VW / 2; if (e.key === 'p' || e.key === 'P') { showPlanet = !showPlanet; pcv.style.display = showPlanet ? '' : 'none'; } });
  addEventListener('keyup', (e) => keys.delete(e.key));
  let drag = null;
  cv.addEventListener('mousedown', (e) => { drag = e.clientX; });
  addEventListener('mouseup', () => { drag = null; });
  addEventListener('mousemove', (e) => { if (drag != null) { camX = wrapX(camX - (e.clientX - drag) / SCALE); drag = e.clientX; camTarget = null; } });
  if (!showPlanet && !IS_WIDGET) pcv.style.display = 'none';

  // ---------- pętla ----------
  const savedAt = loadWorld();
  if (savedAt) {
    // nadrabianie czasu, gdy aplikacja była zamknięta (maks. 3 doby, krok 2 s)
    const away = Math.min(3 * 86400, Math.max(0, (Date.now() - savedAt) / 1000));
    simNow = Date.now() - away * 1000;
    const t0 = performance.now();
    catchingUp = true;
    for (let k = 0; k < away; k += 2) { simNow += 2000; H0 = campHour(); simulate(2); }
    catchingUp = false;
    const missed = moments.filter((m) => m.t > savedAt);
    if (missed.length) momentQueue.push({ ...missed[missed.length - 1], recap: missed.length });
    simNow = Date.now();
    console.log('nadrobiono', Math.round(away / 60), 'min w', Math.round(performance.now() - t0), 'ms');
  }
  paintAll(); computeLight();
  setInterval(saveWorld, 30000);
  addEventListener('beforeunload', saveWorld);
  let last = performance.now(), lightTimer = 0, renderPaused = false, lastDraw = 0;
  const FPS = IS_WALL ? 30 : IS_WIDGET ? 12 : 60;
  if (window.terra) window.terra.onRender((m) => { renderPaused = m.paused; });
  // liczenie świata (także gdy nic nie jest rysowane)
  function step(now) {
    const dt = Math.min(IS_WALL || IS_WIDGET ? 1 : 0.1, (now - last) / 1000) * SPEED; last = now;
    simNow += dt * 1000;
    if (!TEST && Math.abs(simNow - Date.now()) > 5000) simNow = Date.now(); // np. po uśpieniu komputera
    H0 = campHour();
    simulate(dt);
    return dt;
  }
  setInterval(() => { if (renderPaused || performance.now() - lastDraw > 800) step(performance.now()); }, 250);
  // kamera tapety: zwykle nad obozem, czasem powoli płynie do kogoś, kto pracuje dalej
  let autoTarget = null, autoCamp = null, autoUntil = 0;
  function autoCamera(dt) {
    const now = performance.now() / 1000;
    if (now > autoUntil) {
      const busy = people.filter((p) => ['chopping', 'picking', 'digging', 'building', 'migrate'].includes(p.state));
      const live = camps.filter((c) => c.settled && !c.abandoned);
      const r = Math.random();
      autoTarget = busy.length && r < 0.4 ? busy[Math.floor(Math.random() * busy.length)] : null;
      autoCamp = !autoTarget && live.length > 1 && r < 0.7 ? live[Math.floor(Math.random() * live.length)] : camps[0];
      autoUntil = now + (autoTarget ? 90 : 180);
    }
    const want = (autoTarget ? autoTarget.x : (autoCamp || camps[0]).col * T) - VW * (autoTarget ? 0.5 : 0.55);
    const d = dWrap(camX, wrapX(want));
    camX = wrapX(camX + d * Math.min(1, dt * 0.15));
  }
  // podpis wielkiej chwili: pojawia się na ~25 s, kamera tapety płynie w to miejsce
  let shown = null, shownUntil = 0;
  const momEl = document.getElementById('moment');
  function updateMoment(nowMs) {
    if (shown && nowMs > shownUntil) { momEl.classList.remove('on'); shown = null; }
    if (!shown && momentQueue.length && nowMs > shownUntil + 4000) {
      shown = momentQueue.shift(); shownUntil = nowMs + 25000;
      const d = new Date(shown.t);
      momEl.querySelector('.when').textContent = (shown.recap > 1 ? `Gdy cię nie było (${shown.recap} wydarzeń) · ` : '') + `Dzień ${Math.max(1, Math.floor((shown.t / 1000 - (worldBorn || shown.t / 1000)) / 86400) + 1)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      momEl.querySelector('.text').textContent = shown.text;
      momEl.classList.add('on');
      if (shown.col != null && (IS_WALL || MODE === 'okno')) { autoTarget = null; autoCamp = { col: shown.col }; autoUntil = performance.now() / 1000 + 60; if (MODE === 'okno') camTarget = wrapX(shown.col * T - VW / 2); }
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (renderPaused) { return; }
    if (now - lastDraw < 1000 / FPS - 2) return;
    lastDraw = now;
    const dt = step(now) / SPEED;
    const t = now / 1000;
    paintDirty();
    if (IS_WIDGET) {
      planetTimer -= dt;
      if (planetTimer <= 0) { lightTimer -= 1; if (lightTimer <= 0) { computeLight(); lightTimer = 4; } drawPlanet(camp.col * T - VW / 2); planetTimer = 0.25; }
      return;
    }
    updateMoment(performance.now());
    if (IS_WALL) autoCamera(dt);
    if (keys.has('ArrowLeft')) { camX = wrapX(camX - 120 * Math.min(0.1, dt)); camTarget = null; }
    if (keys.has('ArrowRight')) { camX = wrapX(camX + 120 * Math.min(0.1, dt)); camTarget = null; }
    if (camTarget != null) { const d = dWrap(camX, camTarget); camX = wrapX(camX + d * Math.min(1, dt * 3)); if (Math.abs(d) < 1) camTarget = null; }
    const centerCol = wrapC(Math.floor((camX + VW / 2) / T));
    const camY = clamp(Math.min(surf[centerCol], surf[camp.col]) * T - VH * 0.56, -VH * 0.4, HPX - VH);

    drawSky(camX, camY, t);
    blitWrapped(tileCv, WPX, 1, camX, camY);
    drawWater(camX, camY, t);
    const campNight = H0 >= 19.5 || H0 < 6;
    for (const c of camps) { drawFields(c, camX, camY, t); for (const u of c.huts) drawHut(u, camX, camY, campNight); drawTotem(c, camX, camY); if (c.fireLit) drawFire(c, camX, camY, t, campNight); drawBoat(c, camX, camY, t); }
    for (const p of people) drawPerson(p, camX, camY, t);
    lightTimer -= dt;
    if (lightTimer <= 0) { computeLight(); lightTimer = 0.5; }
    ctx.imageSmoothingEnabled = false;
    blitWrapped(lightCv, TW, T, camX, camY);
    if (camY < 0) { // nad górną krawędzią świata: ta sama ciemność co w najwyższym wierszu
      const sx = wrapX(camX) / T, w = VW / T, first = Math.min(w, TW - sx);
      ctx.drawImage(lightCv, sx, 0, first, 1, 0, 0, first * T, Math.ceil(-camY) + 1);
      if (first < w) ctx.drawImage(lightCv, 0, 0, w - first, 1, first * T, 0, (w - first) * T, Math.ceil(-camY) + 1);
    }
    // poświata ogniska
    const sunCamp = sunAt(H0);
    if (sunCamp < 0.9) for (const c of camps) {
      if (!c.fireLit) continue;
      const fx = sxOf(c.col * T + 2, camX), fy = groundY(c.col) - 3 - camY;
      if (fx > -40 && fx < VW + 40) {
        ctx.globalCompositeOperation = 'lighter';
        const k = (1 - sunCamp) * (0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.1)), g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 34);
        g.addColorStop(0, `rgba(255,150,60,${0.35 * k})`); g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g; ctx.fillRect(fx - 34, fy - 34, 68, 68);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    planetTimer -= dt;
    if (showPlanet && planetTimer <= 0) { drawPlanet(camX); planetTimer = 0.25; }
    const hh = Math.floor(H0), mm = Math.floor((H0 - hh) * 60);
    if (IS_WALL) { const el = document.getElementById('cap'); const nc = camps.filter((c) => c.settled && !c.abandoned).length; el.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · mieszkańców: ${people.length}${nc > 1 ? ' · osad: ' + nc : ''}`; return; }
    document.getElementById('hud').innerHTML = `Terrarium <span>(makieta)</span> · w obozie ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · mieszkańców: <span>${people.length}</span> (starszych: ${people.filter(isElder).length}, dzieci: ${people.filter((p) => p.child).length}) · osad: <span>${camps.filter((c) => c.settled && !c.abandoned).length}</span> · chat: <span>${camps.reduce((n, c) => n + c.huts.filter((u) => u.progress >= 1 && !u.ruin).length, 0)}</span> · grobów: <span>${camps.reduce((n, c) => n + c.graves, 0)}</span> · dzień <span>${Math.floor((nowS() - (worldBorn || nowS())) / 86400) + 1}</span><br><small>← → lub przeciąganie: przesuwanie · Spacja: obóz · P: planetka</small>`;
  }
  document.querySelectorAll('#wbtn button').forEach((b) => b.addEventListener('click', () => window.terra && window.terra.widgetAction(b.dataset.a)));
  requestAnimationFrame(frame);
  window.__ter = { save: saveWorld, people, camps, dev, moments, moment, setCam: (c) => { camX = wrapX(c * T - VW / 2); } };
})();
