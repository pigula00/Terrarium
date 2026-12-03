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
  let SCALE = 3;                   // powiększenie pikseli na ekranie (12 px ekranu na kafelek); zmienia je przybliżanie
  const ZOOMS = [2, 3, 4, 5, 6, 8];
  const TW = 600, TH = 140;        // rozmiar świata w kafelkach
  const WPX = TW * T, HPX = TH * T;
  const Q = new URLSearchParams(location.search);
  if (ZOOMS.includes(Number(Q.get('zoom')))) SCALE = Number(Q.get('zoom'));
  const FORCE_HOUR = Q.has('godzina') ? Number(Q.get('godzina')) : null;
  const SPEED = Number(Q.get('szybko') || 1);
  // ziarno świata: w testach stałe (albo ?ziarno=), naprawdę losowe przy każdym nowym świecie
  const IS_TESTRUN = Q.get('test') === '1';
  const SEED = (() => {
    if (Q.has('ziarno')) return Number(Q.get('ziarno'));
    if (IS_TESTRUN && !Q.has('nieobecnosc')) return 20261202;
    let s = Number(localStorage.getItem('terrarium-ziarno'));
    if (!s) { s = IS_TESTRUN ? 20261202 : 1 + Math.floor(Math.random() * 2e9); localStorage.setItem('terrarium-ziarno', String(s)); }
    return s;
  })();
  const MODE = Q.get('tryb') || 'okno';                 // tapeta | widzet | widzet-wierzch | okno
  const IS_WALL = MODE === 'tapeta', IS_WIDGET = MODE.startsWith('widzet');
  let showPlanet = MODE === 'okno' && Q.get('planetka') !== '0';
  document.body.classList.add('tryb-' + (IS_WIDGET ? 'widzet' : MODE));
  if (MODE === 'widzet-wierzch') document.body.classList.add('na-wierzchu');
  if (IS_WIDGET) document.documentElement.style.background = 'transparent';

  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  let VW = 0, VH = 0;
  // kilka monitorów: świat rysowany jest na jednym szerokim pasie, a każdy ekran pokazuje swój kawałek
  // na tej samej wysokości (różnica położenia monitorów w ustawieniach Windows jest pomijana)
  const MONS = Q.has('ekrany') ? Q.get('ekrany').split(';').map((m) => m.split(',').map(Number)) : null;
  const MINX = MONS ? Math.min(...MONS.map((m) => m[0])) : 0;
  const monCvs = MONS ? MONS.map((m) => {
    const w = document.createElement('div'); Object.assign(w.style, { position: 'fixed', left: m[0] + 'px', top: m[1] + 'px', width: m[2] + 'px', height: m[3] + 'px', overflow: 'hidden' });
    const c = document.createElement('canvas'); Object.assign(c.style, { position: 'absolute', top: '0', imageRendering: 'pixelated' });
    w.appendChild(c); document.body.insertBefore(w, document.body.firstChild);
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return { m, c, x, w, sx: 0 };
  }) : null;
  if (MONS) cv.style.display = 'none';
  const toLogical = (x, y) => { if (!MONS) return [x, y]; const m = MONS.find((k) => x >= k[0] && x < k[0] + k[2]) || MONS[0]; return [x - MINX, y - m[1]]; };
  function resize() {
    VW = Math.ceil((MONS ? Math.max(...MONS.map((m) => m[0] + m[2])) - MINX : innerWidth) / SCALE) + 2; VH = Math.ceil((MONS ? Math.max(...MONS.map((m) => m[3])) : innerHeight) / SCALE) + 1;
    cv.width = VW; cv.height = VH; ctx.imageSmoothingEnabled = false;
    if (monCvs) for (const k of monCvs) { // kawałek pasa od pełnego piksela, reszta wyrównana położeniem w ramce
      const c = k.c, ox = k.m[0] - MINX; k.sx = Math.floor(ox / SCALE);
      c.width = Math.ceil(k.m[2] / SCALE) + 3; c.height = Math.ceil(k.m[3] / SCALE) + 1; c.style.width = c.width * SCALE + 'px'; c.style.height = c.height * SCALE + 'px'; c.style.left = (k.sx * SCALE - ox) + 'px';
      k.x.imageSmoothingEnabled = false;
    }
  }
  addEventListener('resize', resize); resize();
  // tapeta na kilku monitorach: kamera, podpisy i karta trzymają się głównego ekranu (ekran=x,y,szer,wys w pikselach okna)
  const EKRAN = Q.has('ekran') ? Q.get('ekran').split(',').map(Number) : null;
  const EL = EKRAN && MONS ? [EKRAN[0] - MINX, 0, EKRAN[2], EKRAN[3]] : EKRAN;   // główny ekran we współrzędnych pasa
  const FX = () => (EL ? (EL[0] + EL[2] / 2) / SCALE : VW / 2), FY = (k) => (EL ? (EL[1] + EL[3] * k) / SCALE : VH * k), FW = () => (EL ? EL[2] / SCALE : VW);
  if (EKRAN) {
    const st = document.createElement('style');
    st.textContent = `#moment { left: ${EKRAN[0] + EKRAN[2] / 2}px !important; bottom: ${innerHeight - EKRAN[1] - EKRAN[3] * 0.88}px !important; } #card { right: ${innerWidth - EKRAN[0] - EKRAN[2] * 0.97}px !important; top: ${EKRAN[1] + EKRAN[3] * 0.09}px !important; }`;
    document.head.appendChild(st);
  }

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
  const GRAVE = 16, BRIDGE = 17;
  const AIR = 0, DIRT = 1, GRASS = 2, STONE = 3, WATER = 4, SAND = 5, TRUNK = 6, LEAF = 7, PATH = 8, SNOW = 9, ORE = 10, LADDER = 11, BUSH = 12, TORCH = 13, CACTUS = 14, PINE = 15;
  const COAL = 18, GOLD = 19, CRYSTAL = 20, RAIL = 21;
  const SOLID = new Set([DIRT, GRASS, STONE, SAND, PATH, ORE, SNOW, BRIDGE, COAL, GOLD, CRYSTAL]);
  const YIELD = { [ORE]: 'ore', [COAL]: 'coal', [GOLD]: 'gold', [CRYSTAL]: 'crystal' };   // co górnik wynosi z danego złoża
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
  // układ krain losowany z ziarna: łąka z obozem na początku, las na końcu, w środku pomieszane krainy
  // (łąka z jeziorem zawsze tuż przed górami: z gór spływa do jeziora potok)
  const { BIOMES, LAKE_AT } = (() => {
    const units = [[B.LAS, 60, 100], ['jezioro'], [B.PUSTYNIA, 60, 100], [B.LAKA, 30, 60], [B.MORZE, 80, 110]];
    for (let i = units.length - 1; i > 0; i--) { const j = rint(0, i); [units[i], units[j]] = [units[j], units[i]]; }
    if (units[0][0] === B.MORZE) units.push(units.shift());   // tuż za obozem nie ma morza
    const parts = [];
    for (const u of units) { if (u[0] === 'jezioro') { parts.push([B.LAKA, 40, 40, true]); parts.push([B.GORY, rint(60, 90), 0]); } else parts.push([u[0], rint(u[1], u[2]), 0]); }
    const free = TW - 70 - 50, sum = parts.reduce((n, p) => n + p[1], 0);
    const out = [[0, B.LAKA]]; let col = 70, lake = 0;
    for (const p of parts) { if (p[3]) lake = col; out.push([col, p[0]]); col += p[3] ? 40 : Math.round(p[1] * (free - 40) / (sum - 40)); }
    out.push([TW - 50, B.LAS]);
    return { BIOMES: out, LAKE_AT: lake };
  })();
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
  const lakeA = LAKE_AT + 10, lakeB = LAKE_AT + 28;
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
      if (v === STONE && y > s + 8 && y < s + 48 && vnoise2(c / 3, y / 1.5 + 50) > 0.8) v = COAL;   // pokłady węgla
      if (v === STONE && y > 88 && hash(c * 7, y * 3) < 0.012) v = GOLD;                            // głęboko: złoto
      if (v === STONE && y > 104 && hash(c * 11, y * 5) < 0.014) v = CRYSTAL;                       // najgłębiej: świecące kryształy
      tile[y * TW + c] = v;
    }
    for (let y = SEA; y < s; y++) if (bio === B.MORZE || biomeAt(wrapC(c - 6)) === B.MORZE || biomeAt(wrapC(c + 6)) === B.MORZE) tile[y * TW + c] = WATER;
    for (let y = lakeLevel; y < s; y++) if (c > lakeA - 3 && c < lakeB + 3) tile[y * TW + c] = WATER;
  }

  // ---------- potok z gór do jeziora i wąskie wody, nad którymi można przerzucić most ----------
  const creek = (() => {
    let a = lakeB + 1; while (a < lakeB + 12 && surf[a] >= lakeLevel) a++;
    let b = a; while (b < a + 34 && surf[b + 1] <= surf[b]) b++;
    if (b - a < 10) return null;
    let mill = a + 4, best = -1;
    for (let c = a + 4; c <= b - 5; c++) { const drop = surf[c] - surf[c + 2]; if (drop > best) { best = drop; mill = c; } }
    return { a, b, mill };
  })();
  const creekMidX = creek ? ((creek.a + creek.b) / 2) * T : 0;
  function waterSpans() {
    const wet = (c) => tile[(surf[c] - 1) * TW + c] === WATER, out = [];
    let s0 = 0; while (s0 < TW && wet(s0)) s0++;
    for (let k = 0; k < TW; k++) {
      if (!wet(wrapC(s0 + k))) continue;
      let e = k; while (e + 1 < TW && wet(wrapC(s0 + e + 1))) e++;
      if (e - k + 1 <= 30) {
        const a = wrapC(s0 + k - 1), b = wrapC(s0 + e + 1);
        let top = TH; for (let j = k; j <= e; j++) { const c = wrapC(s0 + j); let y = 0; while (y < TH && tile[y * TW + c] !== WATER) y++; top = Math.min(top, y); }
        out.push({ a, b, row: Math.min(surf[a], surf[b], top - 1) });
      }
      k = e;
    }
    return out;
  }
  const spans = waterSpans();
  // budowle: { kind, col, owner, progress 0–1, ... }
  const builds = [];
  const BUILD = {
    mine: { s: 1200, cost: { wood: 12 }, w: 3 },
    forge: { s: 1800, cost: { wood: 10, stone: 12 }, w: 2 },
    windmill: { s: 2400, cost: { wood: 20, stone: 8 }, w: 2 },
    watermill: { s: 2400, cost: { wood: 18, stone: 6 }, w: 4 },
    turbine: { s: 3000, cost: { metal: 4, stone: 4 }, w: 1 },
    hydro: { s: 3600, cost: { stone: 16, metal: 6 }, w: 4 },
    lamp: { s: 300, cost: { metal: 1 }, w: 0 },
    bridge: { s: 200, cost: {}, w: 0 },            // s: sekundy pracy na jedno przęsło (1 drewno)
    metro: { s: 60000, cost: { metal: 4, wood: 10 }, w: 1 },
    rocket: { s: 40000, cost: { metal: 10, gold: 4, crystal: 4 }, w: 3 },
    // rzemiosło w wolnym czasie: drobne rzeczy, które zostają w osadzie
    bench: { s: 300, cost: { wood: 2 }, w: 0 },
    flowers: { s: 240, cost: {}, w: 0 },
    garden: { s: 600, cost: { wood: 1 }, w: 0 },
    well: { s: 1500, cost: { wood: 3, stone: 2 }, w: 0 },
    shed: { s: 1200, cost: { wood: 6 }, w: 1 },
    fence: { s: 900, cost: { wood: 4 }, w: 0 },
    scarecrow: { s: 300, cost: { wood: 1 }, w: 0 },
    sign: { s: 300, cost: { wood: 1 }, w: 0 },
    pier: { s: 1200, cost: { wood: 5 }, w: 0 },
    lookout: { s: 2400, cost: { wood: 10 }, w: 1 },
    statue: { s: 3000, cost: { stone: 8 }, w: 1 },
    pen: { s: 1500, cost: { wood: 8 }, w: 2 },
    harbor: { s: 4000, cost: { wood: 20, stone: 10 }, w: 0 },
  };
  const CRAFT_NAME = { pen: 'zagrodę dla owiec i kur', harbor: 'port nad morzem', bench: 'ławkę', flowers: 'klomb z kwiatami', garden: 'ogródek warzywny', well: 'studnię', shed: 'drewutnię', fence: 'płot przy polach', scarecrow: 'stracha na wróble', sign: 'drogowskaz', pier: 'pomost', lookout: 'wieżę widokową', statue: 'pomnik' };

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
  const nearCamp = (c) => (camps.length ? camps : [camp]).some((k) => { const d = Math.round(dWrap(k.col * T, c * T) / T); return Math.abs(d) < 6 || (k.dig && Math.abs(dWrap(k.dig.shaftCol * T, c * T)) < 3 * T) || (!k.dig && d >= -9 && d <= -5) || [7, 15, 23, -16, 31].some((o) => Math.abs(d - o) <= 3) || (d >= 34 && d <= 46); })
    || builds.some((s) => s.kind !== 'bridge' && s.kind !== 'lamp' && Math.abs(dWrap(s.col * T, c * T)) / T <= BUILD[s.kind].w + 2)
    || (creek && c >= creek.mill - 7 && c <= creek.mill + 9);
  const okTree = (c) => at(c, surf[c]) === GRASS && at(c, surf[c] - 1) === AIR && !nearCamp(c) && !trees.some((t) => !t.felled && Math.abs(dWrap(t.col * T, c * T)) < 3 * T) && surf[c] < SEA;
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
  const CHILD_GROW_S = 5 * 86400;   // dzieciństwo: 5 dni świata (15 lat)
  const LIFE_S = [20 * 86400, 30 * 86400]; // długość życia: 20–30 dni (60–90 lat)
  const YEARS_PER_DAY = 3;          // wiek pokazywany w latach
  const KID_GAP_S = 1.1 * 86400;    // najmniejszy odstęp między dziećmi jednej matki
  const MAX_PEOPLE = 180;
  const BERRY_REGROW_S = 1800;
  const TREE_REGROW_S = [3600, 7200];
  const FOUND_EVERY_S = 2 * 86400;  // nowa osada najwyżej raz na 2 dni z jednego obozu
  const HUT_OFFSETS = [7, 15, 23, -16, 31];
  const FIELD_OFFSETS = [36, 38, 40, 42, 44];   // poletka na prawo od chat
  const CROP_GROW_S = 8 * 3600;                // zboże dojrzewa 8 godzin
  const TOTEM_OFFSET = 3;
  // kolejne odkrycia (dni od powstania świata) – każde widać na ekranie
  const DEVS = [
    { id: 'farming', day: 3, min: 4, era: 'rolników', text: 'Ktoś wetknął w ziemię garść nasion i doczekał się plonów. Przy osadach powstają pierwsze pola.' },
    { id: 'mining', day: 5, min: 6, era: 'górników', at: () => camps[0].dig.shaftCol, text: 'Pod ziemią znaleziono twardy kamień i błyszczącą rudę. Nad szybem stanęła drewniana wieża, a górnicy schodzą coraz głębiej.' },
    { id: 'stone', day: 7, min: 10, era: 'kamieniarzy', at: () => camps[0].col + 15, text: 'Mieszkańcy nauczyli się układać kamienie wydobyte z kopalni. Nowe domy mają kamienne ściany i czerwone dachy.' },
    { id: 'totem', day: 9, min: 12, at: () => camps[0].col, text: 'W najstarszej osadzie wzniesiono wielki totem. Wieczorami zbierają się przy nim wszyscy.' },
    { id: 'mills', day: 11, min: 15, era: 'młynarzy', at: () => camps[0].col + 55, text: 'Ktoś zauważył, że wiatr i woda mogą pracować za ludzi. Przy polach staje wiatrak, a na górskim potoku koło wodne.' },
    { id: 'boats', day: 12, min: 15, at: () => { const c = camps.find((k) => k.shore); return c ? c.shore.water : camps[0].col; }, text: 'Z wydrążonego pnia powstała pierwsza łódź. Rybacy wypływają na wodę.' },
    { id: 'metal', day: 14, min: 20, era: 'kowali', at: () => camps[0].col + 55, text: 'W ogniu kuźni ruda zamieniła się w metal. Mocniejsze narzędzia przyspieszają pracę.' },
    { id: 'bridges', day: 16, min: 20, era: 'budowniczych', at: () => (spans.length ? spans[0].a + 8 : camps[0].col), text: 'Mieszkańcy zaczęli przerzucać mosty nad wodą. Wędrowcy nie muszą już brodzić przez jezioro.' },
    { id: 'storey', day: 19, min: 30, era: 'miasteczek', at: () => camps[0].col + 15, text: 'Domy rosną w górę. Na kamiennych ścianach stawiane są piętra.' },
    { id: 'power', day: 23, min: 40, era: 'elektryczności', at: () => camps[0].col + 20, text: 'Wiatr i spadająca woda dały pierwszy prąd. Nocą w osadach zapalają się latarnie.' },
    { id: 'metro', day: 27, min: 60, era: 'metra', at: () => camps[0].dig.shaftCol, text: 'Inżynierowie wymyślili kolej podziemną. Górnicy zaczynają drążyć tunel do sąsiedniej osady.' },
  ];
  DEVS.push(
    { id: 'flight', day: 30, min: 70, era: 'lotników', at: () => camps[0].col + 10, text: 'Nad osadą uniósł się pierwszy balon. Mieszkańcy oglądają swój świat z góry, a niedługo po niebie przeleci samolot.' },
    { id: 'rocket', day: 33, min: 60, only: 'odlot', era: 'gwiazd', at: () => camps[0].col + 30, text: 'Mieszkańcy coraz częściej patrzą w gwiazdy. Zaczynają budować rakietę, potrzebują metalu, złota i kryształów.' },
  );
  const eraName = () => { let e = 'ognia'; for (const d of DEVS) if (d.era && dev[d.id]) e = d.era; return 'epoka ' + e; };
  // ---------- koniec cyklu: każdy świat kończy się inaczej (losowane z ziarna) ----------
  const ENDING = Q.get('koniec') || ['odlot', 'katastrofa', 'wygasniecie'][Math.floor(hash(777, 13) * 3)];
  const CATA = Q.get('katastrofa') || (hash(91, 7) < 0.5 ? 'powodz' : 'zima');
  const END_DAY = Q.has('dzienkonca') ? Number(Q.get('dzienkonca')) : 38 + Math.floor(hash(5, 55) * 4);
  let endState = null, worldOver = false, resetAt = 0;
  const LAMP_OFFSETS = [11, 19, 27, 34];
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
  // simNow: czas świata w ms od jego początku; świat biegnie TIME_SCALE razy szybciej niż zegar (doba = 4 godziny)
  const TIME_SCALE = Number(Q.get('tempo') || 6);
  let simNow = (FORCE_HOUR != null ? FORCE_HOUR : 6) * 3600000;   // świat zaczyna się o świcie
  const TEST = FORCE_HOUR != null || SPEED !== 1 || Q.get('zapis') === '0' || Q.has('demo');
  const campHour = () => ((simNow / 3600000) % 24 + 24) % 24;
  const nowS = () => simNow / 1000;
  let H0 = campHour();
  // godzina w pierwszym obozie = zegar świata; dalej na wschód/zachód przesunięta
  const hourAtX = () => H0;   // jeden świat, jedna pora dnia
  const sunCurve = (h) => sm(5.2, 7.2, h) * (1 - sm(18.3, 20.3, h));

  // ---------- pory roku: rok świata trwa 28 dni (po 7 dni na porę) ----------
  const YEAR_DAYS = 16;            // rok świata: 16 dni (ok. 2,7 dnia naprawdę)
  const SEASONS = ['wiosna', 'lato', 'jesień', 'zima'];
  const FORCE_YEAR = Q.has('rok') ? Number(Q.get('rok')) : null;   // test: stała chwila roku (0–1)
  const mix3 = (a, b, t) => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
  const kf = (K, d) => { for (let i = 1; i < K.length; i++) if (d <= K[i][0]) return mix3(K[i - 1][1], K[i][1], (d - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K[K.length - 1][1]; };
  const GRASS_K = [[0, [112, 168, 72]], [3, [96, 184, 62]], [10, [84, 160, 56]], [14, [122, 158, 58]], [18, [150, 140, 64]], [21, [128, 122, 72]], [28, [112, 168, 72]]];
  const LEAF_K = [[0, [130, 186, 96]], [4, [70, 148, 58]], [12, [60, 132, 52]], [15, [120, 140, 50]], [17, [200, 150, 50]], [19.5, [190, 96, 44]], [21, [150, 96, 56]], [28, [130, 186, 96]]];
  const FLOWERS = [[232, 84, 96], [240, 220, 92], [196, 140, 232], [250, 250, 250]];
  // wygląd świata w danej chwili roku: kolor trawy i liści, kwiaty, śnieg, lód
  function seasonLook(y) {
    const d = (y % 1) * 28;   // klatki kluczowe opisane w skali 28
    return {
      grass: kf(GRASS_K, d), leaf: kf(LEAF_K, d),
      leafKeep: d < 3 ? lerp(0.08, 1, d / 3) : d < 18.5 ? 1 : d < 21 ? lerp(1, 0.08, (d - 18.5) / 2.5) : 0.08,
      fall: sm(15, 18, d) * (1 - sm(20.5, 21.5, d)),
      blossom: Math.max(0, 1 - Math.abs(d - 3) / 2),
      flowers: sm(2, 4, d) * (1 - sm(12, 15, d)),
      snow: d >= 21 ? sm(21, 22.5, d) : 1 - sm(0, 1.5, d),
      ice: d >= 21 ? sm(22, 23.5, d) : 1 - sm(0, 1, d),
      berries: d < 20,
    };
  }
  let yearPos = 0, season = 0, dayLen = 13.1, look = seasonLook(0), lookKey = -1, needRepaint = false;
  // godzina „słoneczna”: latem dzień jest dłuższy, zimą krótszy (zegar zostaje ten sam)
  const solar = (h) => { const sr = 12.75 - dayLen / 2, ss = 12.75 + dayLen / 2; if (h >= sr && h <= ss) return 6.2 + (h - sr) / (ss - sr) * 13.1; return (19.3 + ((h - ss + 24) % 24) / (24 - dayLen) * 10.9) % 24; };
  const sunAt = (h) => sunCurve(solar(h));
  const SEASON_TEXT = [
    'Wiosna. Topnieje śnieg, na drzewach pojawiają się pąki, a na łąkach pierwsze kwiaty.',
    'Lato. Długie dni, ciepłe noce i gwałtowne burze.',
    'Jesień. Liście żółkną, a mieszkańcy zbierają plony i gromadzą drewno na zimę.',
    'Zima. Spadł śnieg, jezioro skuwa lód, a ogniska palą się dłużej.',
  ];
  function updateSeason(now) {
    const y = FORCE_YEAR != null ? FORCE_YEAR : endState && endState.kind === 'zima' ? 0.9 : worldBorn == null ? 0 : (((now - worldBorn) / 86400 / YEAR_DAYS) % 1 + 1) % 1;
    yearPos = y;
    const ns = Math.floor(y * 4) % 4;
    if (ns !== season && lookKey >= 0 && FORCE_YEAR == null) moment(SEASON_TEXT[ns], null);
    season = ns;
    dayLen = 13.1 + 3.2 * Math.cos(2 * Math.PI * (y - 0.375));
    const key = Math.floor(y * YEAR_DAYS * 4);
    if (key !== lookKey) { lookKey = key; look = seasonLook(y); needRepaint = true; }
  }

  // ---------- pogoda: wiatr i chmury deszczowe wędrujące dookoła świata ----------
  const weather = { wind: 0.3, windT: 0.3, dir: 1, nextWind: 0, cells: [], nextCell: 0, flow: 0.5 };
  const cellEnv = (k) => sm(0, 1500, k.age) * (1 - sm(k.life - 1500, k.life, k.age));
  function cellAt(x) { // [natężenie 0–1, chmura]
    let best = 0, bc = null;
    for (const k of weather.cells) { const v = k.str * cellEnv(k); if (v > best) { best = v; bc = k; } }   // pogoda wspólna dla całego świata
    return [best, bc];
  }
  const colAtX = (x) => wrapC(Math.floor(wrapX(x) / T));
  const precipAt = (x) => cellAt(x)[0];
  const snowsAt = (x) => season === 3 || (season === 0 && yearPos * 28 < 1.5) || surf[colAtX(x)] < 32;
  function weatherTick(dt, now) {
    const W = weather;
    if (now > W.nextWind) { W.windT = clamp(Math.pow(rnd(), 1.4) * (season >= 2 ? 1.1 : 0.85), 0.03, 1); if (rnd() < 0.25) W.dir = -W.dir; W.nextWind = now + 3600 * (2 + rnd() * 6); }
    W.wind += (W.windT - W.wind) * Math.min(1, dt / 1800);
    if (now > W.nextCell) {
      if (W.cells.length < 1) {   // jedno zachmurzenie naraz, nad całym światem
        const storm = season === 1 ? rnd() < 0.5 : season === 0 ? rnd() < 0.15 : false;
        W.cells.push({ x: rnd() * WPX, w: rint(50, 130) * T, str: storm ? 0.85 + rnd() * 0.15 : 0.35 + rnd() * 0.45, storm, age: 0, life: 3600 * (2 + rnd() * 6) });
      }
      W.nextCell = now + 3600 * (3 + rnd() * 9) / [1.2, 0.8, 1.5, 1][season];
    }
    for (const k of W.cells) { k.age += dt; k.x = wrapX(k.x + W.dir * (0.004 + 0.02 * W.wind) * dt * T); }
    if (W.cells.some((k) => k.age >= k.life)) W.cells = W.cells.filter((k) => k.age < k.life);
    // potok: roztopy wiosną, mało wody zimą, więcej po deszczu
    W.flow += (clamp([0.9, 0.45, 0.6, 0.2][season] + 0.6 * precipAt(creekMidX), 0, 1.2) - W.flow) * Math.min(1, dt / 3600);
  }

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
    for (let k = 1; k <= 24; k++) { const c = wrapC(shaftCol + dir * k); if (!ok(c, floorRow - 2)) break; plan.push({ c, r: floorRow - 1, floor: floorRow, dir }); plan.push({ c, r: floorRow - 2, floor: floorRow, dir }); }
    return { shaftCol, shaftTop, floorRow, plan, idx: 0, dir, levels: 1, bottom: floorRow };
  };
  // kopalnia: kolejny, głębszy poziom (co drugi w przeciwną stronę) i odnogi do złóż rudy
  function extendDig(c) {
    const D = c.dig, top = D.bottom || D.floorRow, floor = top + 10;
    if (floor > TH - 5) return false;
    const dir = (D.levels || 1) % 2 ? -D.dir : D.dir, gal = [];
    for (let r = top; r < floor; r++) D.plan.push({ c: D.shaftCol, r, ladder: true });
    for (let k = 1; k <= 20; k++) {
      const cc = wrapC(D.shaftCol + dir * k); if (isWet(cc) || floor - 2 <= surf[cc] + 1) break;
      D.plan.push({ c: cc, r: floor - 1, floor, dir }); D.plan.push({ c: cc, r: floor - 2, floor, dir }); gal.push(cc);
    }
    for (const cc of gal) for (let r = floor - 3; r >= floor - 7; r--) if (YIELD[tile[r * TW + cc]]) { for (let rr = floor - 3; rr >= r; rr--) D.plan.push({ c: cc, r: rr, floor, dir, up: true }); break; }
    D.levels = (D.levels || 1) + 1; D.bottom = floor;
    return true;
  }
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
  const CAMP_NAMES = ['Dębowo', 'Zalesie', 'Brzozówka', 'Kamionka', 'Wierzbno', 'Olszyny', 'Lipowo', 'Jaworze', 'Grabina', 'Sosnówka', 'Modrzew', 'Jarzębina'];
  function makeCamp(col, settled) {
    const c = {
      id: camps.length ? Math.max(...camps.map((x) => x.id)) + 1 : 0, col, settled, founded: nowS(), name: CAMP_NAMES.filter((n) => !camps.some((k) => k.name === n))[rint(0, 3)] || 'Osada',
      stock: { wood: 0, food: settled ? 4 : 6, stone: 0, ore: 0, metal: 0, coal: 0, gold: 0, crystal: 0 }, snowman: null, metalMade: 0, huts: [], hutSites: HUT_OFFSETS.map((d) => wrapC(col + d)), buildJob: null,
      lastBirth: nowS(), fireAcc: 0, fireLit: settled, lastFound: nowS(), dig: makeDig(col), digBusy: null, graves: 0, empty: 0, abandoned: false,
      fields: [], totem: null, shore: findShore(col), boat: null,
    };
    camps.push(c);
    return c;
  }
  const campById = (id) => camps.find((c) => c.id === id) || camps[0];
  const campOf = (p) => campById(p.home);
  // ---------- budowle: wybór miejsca, koszty, plan rozwoju osady ----------
  const done = (s) => s.progress >= 1;
  const buildsOf = (c, kind) => builds.filter((s) => s.owner === c.id && (!kind || s.kind === kind));
  const canPay = (c, cost) => Object.entries(cost).every(([k, v]) => (c.stock[k] || 0) >= v);
  const pay = (c, cost) => { for (const [k, v] of Object.entries(cost)) c.stock[k] -= v; };
  const toolBoost = (c) => ((c.metalMade || 0) >= 3 ? 1.5 : 1);
  const powerOn = () => builds.some((s) => done(s) && ((s.kind === 'turbine' && weather.wind > 0.08) || (s.kind === 'hydro' && weather.flow > 0.15)));
  const millBonus = (c) => (buildsOf(c, 'windmill').some(done) && weather.wind > 0.12 ? 3 : 0) + (builds.some((s) => s.owner === c.id && (s.kind === 'watermill' || s.kind === 'hydro') && done(s)) ? 2 : 0);
  const nearestCamp = (col) => { let best = null, bd = 1e9; for (const k of camps) { if (!k.settled || k.abandoned) continue; const d = Math.abs(dWrap(k.col * T, col * T)); if (d < bd) { bd = d; best = k; } } return best; };
  const spanLen = (s) => wrapC(s.b - s.a) - 1;
  function siteOk(col, w) {
    const h0 = surf[col];
    for (let k = -w; k <= w; k++) { const cc = wrapC(col + k); if (isWet(cc) || Math.abs(surf[cc] - h0) > 1 || at(cc, surf[cc] - 1) === GRAVE || at(cc, surf[cc] - 1) === LADDER) return false; }
    for (const k of camps) {
      const d = Math.round(dWrap(k.col * T, col * T) / T);
      if (Math.abs(d) < 10 + w || (d >= 33 - w && d <= 47 + w) || (d <= -9 && d >= -42)) return false;   // ognisko, chaty, pola, cmentarz
      if (k.hutSites.some((h) => Math.abs(dWrap(h * T, col * T)) / T < w + 4)) return false;
      if (Math.abs(dWrap(k.dig.shaftCol * T, col * T)) / T < w + 5) return false;
    }
    if (builds.some((s) => s.kind !== 'bridge' && Math.abs(dWrap(s.col * T, col * T)) / T < w + BUILD[s.kind].w + 3)) return false;
    if (spans.some((sp) => { const d = wrapC(col - sp.a); return d <= spanLen(sp) + 1 + w || wrapC(sp.a - col) <= w + 2; })) return false;
    if (creek && col >= creek.a - 6 - w && col <= creek.b + w + 2) return false;
    return true;
  }
  function freeSite(c, w, from, to) {
    for (let d = from; d <= to; d++) for (const sg of [1, -1]) { const col = wrapC(c.col + sg * d); if (siteOk(col, w)) return col; }
    return null;
  }
  function clearTrees(col, w) { // wycinka pod budowę
    for (const t of trees.slice()) if (Math.abs(dWrap(t.col * T, col * T)) / T <= w + t.r + 1) {
      for (let y = t.top - t.r - 1; y <= t.base; y++) for (let dx = -t.r; dx <= t.r; dx++) { const v = at(t.col + dx, y); if (v === TRUNK || v === LEAF || v === PINE) set(t.col + dx, y, AIR); }
      trees.splice(trees.indexOf(t), 1);
    }
    for (const b of bushes.slice()) if (Math.abs(dWrap(b.col * T, col * T)) / T <= w + 1) { set(b.col, surf[b.col] - 1, AIR); bushes.splice(bushes.indexOf(b), 1); }
  }
  // kolejna budowa osady (gdy są surowce); kolejność = rozwój cywilizacji
  function planBuild(c) {
    const mk = (kind, col, extra) => ({ kind, col, owner: c.id, progress: 0, ...extra });
    const start = (s, cost) => { pay(c, cost); builds.push(s); c.buildJob = { struct: s, col: s.col }; return true; };
    const site = (kind, from, to) => { const col = freeSite(c, BUILD[kind].w, from, to); if (col == null) return false; clearTrees(col, BUILD[kind].w); return start(mk(kind, col), BUILD[kind].cost); };
    const unfinished = builds.find((s) => s.owner === c.id && s.kind === 'bridge' && !done(s));
    if (unfinished) { if (c.stock.wood >= 4) c.buildJob = { struct: unfinished, col: unfinished.a }; return; }
    if (dev.mining && !buildsOf(c, 'mine').length && canPay(c, BUILD.mine.cost)) { clearTrees(c.dig.shaftCol, 2); start(mk('mine', c.dig.shaftCol), BUILD.mine.cost); return; }
    if (dev.stone && c.stock.stone >= 8 && c.stock.wood >= 4) {
      const old = c.huts.find((u) => u.progress >= 1 && !u.stone && !u.ruin);
      if (old) { c.buildJob = { col: old.col, hut: old, rebuild: true }; old.rebuild = 0; c.stock.stone -= 8; c.stock.wood -= 4; return; }
    }
    if (dev.metal && !buildsOf(c, 'forge').length && canPay(c, BUILD.forge.cost) && site('forge', 48, 110)) return;
    if (dev.mills && c.fields.length >= 3 && !buildsOf(c, 'windmill').length && canPay(c, BUILD.windmill.cost) && site('windmill', 50, 110)) return;
    if (dev.mills && creek && !builds.some((s) => s.kind === 'watermill' || s.kind === 'hydro') && nearestCamp(creek.mill) === c && canPay(c, BUILD.watermill.cost)) { clearTrees(creek.mill, 4); start(mk('watermill', creek.mill), BUILD.watermill.cost); return; }
    if (dev.bridges && c.stock.wood >= 8) {
      const sp = spans.find((x) => !builds.some((s) => s.kind === 'bridge' && s.a === x.a) && nearestCamp(x.a) === c && Math.abs(dWrap(c.col * T, x.a * T)) < 240 * T);
      if (sp) { const s = mk('bridge', sp.a, { a: sp.a, b: sp.b, row: sp.row, L: 0, R: 0, acc: 0 }); builds.push(s); c.buildJob = { struct: s, col: sp.a }; return; }
    }
    if (dev.storey && canPay(c, { stone: 10, metal: 1, wood: 6 })) {
      const u = c.huts.find((x) => x.stone && !x.big && !x.ruin && x.rebuild == null);
      if (u) { pay(c, { stone: 10, metal: 1, wood: 6 }); c.buildJob = { col: u.col, hut: u, storey: true }; u.rebuild = 0; return; }
    }
    if (dev.power && !buildsOf(c, 'turbine').length && canPay(c, BUILD.turbine.cost) && site('turbine', 56, 130)) return;
    if (dev.power) {
      const wm = builds.find((s) => s.kind === 'watermill' && done(s) && s.owner === c.id);
      if (wm && canPay(c, BUILD.hydro.cost)) { pay(c, BUILD.hydro.cost); wm.kind = 'hydro'; wm.progress = 0; c.buildJob = { struct: wm, col: wm.col }; return; }
    }
    // metro: tunel od szybu tej osady do szybu najbliższej sąsiedniej
    if (dev.metro && !builds.some((s) => s.kind === 'metro') && buildsOf(c, 'mine').some(done) && canPay(c, BUILD.metro.cost)) {
      const o = camps.filter((k) => k !== c && k.settled && !k.abandoned && builds.some((s) => s.kind === 'mine' && s.owner === k.id && done(s))).sort((a, b) => Math.abs(dWrap(c.col * T, a.col * T)) - Math.abs(dWrap(c.col * T, b.col * T)))[0];
      if (o && Math.abs(dWrap(c.col * T, o.col * T)) < 300 * T) {
        const a = c.dig.shaftCol, b = o.dig.shaftCol, dir = Math.sign(dWrap(a * T, b * T)) || 1, len = Math.abs(Math.round(dWrap(a * T, b * T) / T));
        let row = 0; for (let k = 0; k <= len; k++) row = Math.max(row, surf[wrapC(a + dir * k)] + 8);
        row = Math.min(row, TH - 6);
        for (const sc of [a, b]) for (let r = surf[sc]; r < row; r++) if (at(sc, r) !== LADDER) { set(sc, r, LADDER); wall[r * TW + sc] = 1; }
        const s = { kind: 'metro', col: a, a, b, dir, len, row, owner: c.id, other: o.id, progress: 0, cut: 0 };
        pay(c, BUILD.metro.cost); builds.push(s); c.buildJob = { struct: s, col: a }; return;
      }
    }
    // rakieta (tylko w świecie, który kończy się odlotem)
    if (dev.rocket && !builds.some((s) => s.kind === 'rocket') && c === camps.find((k) => k.settled && !k.abandoned)) {
      const late = (nowS() - worldBorn) / 86400 > END_DAY - 3;   // pod koniec wspólnym wysiłkiem, nawet bez pełnych zapasów
      if (canPay(c, BUILD.rocket.cost) || late) {
        const col = freeSite(c, BUILD.rocket.w, 30, 160);
        if (col != null) { clearTrees(col, BUILD.rocket.w); if (canPay(c, BUILD.rocket.cost)) pay(c, BUILD.rocket.cost); const s = mk('rocket', col); builds.push(s); c.buildJob = { struct: s, col }; return; }
      }
    }
    const lamps = buildsOf(c, 'lamp').length;
    if (dev.power && powerOn() && lamps < LAMP_OFFSETS.length && canPay(c, BUILD.lamp.cost)) start(mk('lamp', wrapC(c.col + LAMP_OFFSETS[lamps])), BUILD.lamp.cost);
  }
  const bridgeFront = (s) => (s.L <= s.R ? wrapC(s.a + s.L) : wrapC(s.b - s.R));
  const buildSpot = (bj) => {
    const s = bj.struct;
    if (!s) return bj.col * T + (bj.totem ? 2 : 6);
    if (s.kind === 'bridge') return bridgeFront(s) * T + 2;
    if (s.kind === 'metro') return wrapC(s.a + s.dir * s.cut) * T + 2;
    return (s.col - BUILD[s.kind].w - 1) * T + 2;
  };
  function buildStruct(c, p, bj, k) {
    const s = bj.struct;
    if (s.kind !== 'bridge') {
      s.progress = Math.min(1, s.progress + k / BUILD[s.kind].s);
      if (s.kind === 'metro') { // drążenie tunelu postępuje razem z pracą
        const want = Math.floor(s.progress * s.len);
        while (s.cut < want) { s.cut++; const cc = wrapC(s.a + s.dir * s.cut); for (const r of [s.row - 1, s.row - 2]) { if (at(cc, r) !== LADDER) set(cc, r, AIR); wall[r * TW + cc] = 1; } if (at(cc, s.row) === AIR || at(cc, s.row) === LADDER) { /* jaskinia: tor na moście */ } }
        if (s.progress >= 1) { moment('Tunel połączył dwie osady. Pod ziemią kursuje kolejka – pierwsze metro tego świata.', s.a + s.dir * Math.round(s.len / 2)); rec('event', { text: 'Otwarto metro.' }); }
      }
      if (s.progress >= 1 && s.kind === 'rocket' && !s.launchAt) { s.launchAt = Math.max(nowS() + 5 * 3600, worldBorn + (END_DAY - 1) * 86400); moment('Rakieta stoi gotowa na wyrzutni. Załoga żegna się z rodzinami i czeka na dzień startu.', s.col); }
      if (s.progress >= 1) { c.buildJob = null; p.state = 'idle'; bump(p, 'built'); if (s.kind === 'hydro') moment('Na górskim potoku stanęła tama z elektrownią wodną. Spadająca woda daje prąd całej okolicy.', s.col); }
      return;
    }
    s.acc += k;
    if (s.acc < BUILD.bridge.s) return;
    s.acc = 0;
    if (c.stock.wood < 1) { c.buildJob = null; p.state = 'idle'; return; }
    c.stock.wood--;
    const left = s.L <= s.R, col = left ? wrapC(s.a + 1 + s.L) : wrapC(s.b - 1 - s.R);
    set(col, s.row, BRIDGE); if (left) s.L++; else s.R++;
    s.progress = Math.min(1, (s.L + s.R) / spanLen(s));
    if (s.L + s.R >= spanLen(s)) { s.progress = 1; c.buildJob = null; p.state = 'idle'; moment('Nad wodą przerzucono drewniany most. Wędrowcy przechodzą suchą stopą.', s.a + Math.round(spanLen(s) / 2)); }
    else { p.state = 'build'; routeTo(p, buildSpot(bj), 0, false); }
  }
  const groundY = (col) => { col = wrapC(col); for (let y = 0; y < TH; y++) { const t = tile[y * TW + col]; if (SOLID.has(t) || (t === LADDER && (y === 0 || tile[(y - 1) * TW + col] !== LADDER))) return y * T; } return HPX; };

  // ---------- istoty: imiona, rodziny, zawody ----------
  const SKIN = ['#c98a5e', '#a8714c', '#e0a77a', '#8a5a3c', '#d6955f'];
  const CLOTH = ['#5a7d4a', '#7a4a3a', '#4a5f8a', '#8a7a3a', '#6a4a7a', '#3a6a6a', '#9a5a3a'];
  const HAIR = ['#2a1a12', '#5a3a22', '#8a5a2a', '#c8a050', '#3a2a1a'];
  const NAMES_M = ['Adam', 'Bartek', 'Czesław', 'Daniel', 'Edward', 'Feliks', 'Grzegorz', 'Henryk', 'Igor', 'Jan', 'Kacper', 'Leon', 'Marek', 'Nikodem', 'Olek', 'Piotr', 'Roman', 'Stefan', 'Tadeusz', 'Wiktor', 'Zenon', 'Antoni', 'Bogdan', 'Filip', 'Jakub', 'Kazimierz', 'Ludwik', 'Michał', 'Paweł', 'Szymon', 'Tomasz', 'Witold', 'Józef', 'Franciszek'];
  const NAMES_F = ['Anna', 'Barbara', 'Celina', 'Danuta', 'Ewa', 'Felicja', 'Grażyna', 'Halina', 'Irena', 'Jadwiga', 'Kasia', 'Lena', 'Maria', 'Natalia', 'Ola', 'Paulina', 'Róża', 'Stefania', 'Teresa', 'Wanda', 'Zofia', 'Agata', 'Bożena', 'Helena', 'Julia', 'Kinga', 'Łucja', 'Marta', 'Nina', 'Olga', 'Weronika', 'Zuzanna', 'Janina', 'Alicja'];
  const SURNAMES = ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski', 'Krawczyk', 'Piotrowski', 'Grabowski', 'Nowakowski', 'Pawłowski', 'Michalski', 'Król', 'Wieczorek', 'Jabłoński', 'Wróbel', 'Majewski', 'Olszewski', 'Stępień', 'Malinowski', 'Jaworski', 'Adamczyk', 'Dudek', 'Nowicki', 'Pawlak', 'Górski', 'Sikora', 'Walczak', 'Baran', 'Rutkowski', 'Michalak', 'Szewczyk', 'Ostrowski', 'Tomaszewski', 'Zalewski', 'Wróblewski', 'Jasiński', 'Bąk', 'Zając', 'Sowa'];
  const femSur = (s) => s.replace(/ski$/, 'ska').replace(/cki$/, 'cka').replace(/dzki$/, 'dzka');
  const mascSur = (s) => s.replace(/ska$/, 'ski').replace(/cka$/, 'cki').replace(/dzka$/, 'dzki');
  const TRAITS = [['pracowity', 'pracowita'], ['wesoły', 'wesoła'], ['spokojny', 'spokojna'], ['ciekawski', 'ciekawska'], ['uparty', 'uparta'], ['troskliwy', 'troskliwa'], ['marzyciel', 'marzycielka'], ['odważny', 'odważna'], ['gadatliwy', 'gadatliwa'], ['nieśmiały', 'nieśmiała']];
  const PROF = {
    zbieracz: ['zbieracz', 'zbieraczka'], drwal: ['drwal', 'drwalka'], budowniczy: ['budowniczy', 'budowniczka'], rolnik: ['rolnik', 'rolniczka'],
    gornik: ['górnik', 'górniczka'], rybak: ['rybak', 'rybaczka'], kowal: ['kowal', 'kowalka'], inzynier: ['inżynier', 'inżynierka'],
  };
  const PROF_JOB = { zbieracz: 'food', drwal: 'wood', budowniczy: 'build', rolnik: 'farm', gornik: 'dig', rybak: 'fish', kowal: 'smelt', inzynier: 'build' };
  const people = [];
  let nextId = 1, bornCount = 0;
  // kolejka zapisów do bazy (wysyłana do procesu głównego)
  const dbq = [];
  const rec = (kind, data) => { if (dbq.length < 200000) dbq.push({ kind, t: Math.round(nowS()), ...data }); };
  const fullName = (p) => p.name + ' ' + p.surname;
  const profName = (p) => (p.child ? (p.sex === 'K' ? 'dziewczynka' : 'chłopiec') : p.prof ? PROF[p.prof][p.sex === 'K' ? 1 : 0] : 'bez zajęcia');
  const newPerson = (x, child, home, ageS = 0) => {
    const sex = rnd() < 0.5 ? 'M' : 'K', sur = SURNAMES[rint(0, SURNAMES.length - 1)];
    const p = {
      id: nextId++, sex, name: (sex === 'M' ? NAMES_M : NAMES_F)[rint(0, (sex === 'M' ? NAMES_M : NAMES_F).length - 1)], surname: sex === 'K' ? femSur(sur) : sur, maiden: null,
      father: null, mother: null, fatherName: null, motherName: null, partner: null, partnerName: null, widowed: false, kids: [], lastKid: 0,
      prof: null, profs: [], gen: 1, trait: rint(0, TRAITS.length - 1), origin: 'przybysz', stat: {},
      x: wrapX(x), y: groundY(Math.floor(wrapX(x) / T)), route: [], state: 'idle', timer: 0, carry: null, face: 1, frame: 0,
      skin: SKIN[rint(0, SKIN.length - 1)], cloth: CLOTH[rint(0, CLOTH.length - 1)], hair: HAIR[rint(0, HAIR.length - 1)],
      child: !!child, ate: 0, job: null, sitAng: rnd() * 6.28, speed: 4 + rnd() * 2,
      home, born: nowS() - ageS, life: LIFE_S[0] + rnd() * (LIFE_S[1] - LIFE_S[0]),
    };
    people.push(p);
    return p;
  };
  const ageOf = (p) => nowS() - p.born;
  const isElder = (p) => ageOf(p) > p.life * 0.75;
  const yearsOf = (p) => Math.floor(ageOf(p) / 86400 * YEARS_PER_DAY);
  const personById = (id) => (id == null ? null : people.find((q) => q.id === id) || null);
  const bump = (p, k, n = 1) => { p.stat[k] = (p.stat[k] || 0) + n; };
  // spokrewnieni: rodzic i dziecko albo rodzeństwo (choćby przyrodnie)
  const related = (a, b) => a.id === b.father || a.id === b.mother || b.id === a.father || b.id === a.mother ||
    (a.father != null && a.father === b.father) || (a.mother != null && a.mother === b.mother);
  const recPerson = (p) => rec('person', { id: p.id, name: p.name, surname: p.surname, maiden: p.maiden, sex: p.sex, born: Math.round(p.born), father: p.father, mother: p.mother, partner: p.partner, prof: p.prof, camp: p.home, trait: TRAITS[p.trait][0], gen: p.gen, origin: p.origin, life: Math.round(p.life) });
  function setPartners(a, b) {
    const w = a.sex === 'K' ? a : b, m = w === a ? b : a;
    if (!w.maiden) w.maiden = w.surname;
    w.surname = femSur(mascSur(m.surname));
    a.partner = b.id; b.partner = a.id; a.widowed = b.widowed = false;
    w.partnerName = fullName(m); m.partnerName = fullName(w);
    recPerson(a); recPerson(b); rec('pair', { a: a.id, b: b.id });
  }
  function bornChild(mother, father, c) {
    const p = newPerson(mother.x, true, c.id, 0);
    p.father = father.id; p.mother = mother.id; p.fatherName = fullName(father); p.motherName = fullName(mother);
    p.surname = p.sex === 'K' ? femSur(mascSur(father.surname)) : mascSur(father.surname);
    p.gen = Math.max(father.gen, mother.gen) + 1; p.origin = 'urodzony';
    const sib = new Set(people.filter((q) => q !== p && (q.mother === mother.id || q.father === father.id)).map((q) => q.name));
    for (let k = 0; k < 10 && sib.has(p.name); k++) p.name = p.sex === 'M' ? NAMES_M[rint(0, NAMES_M.length - 1)] : NAMES_F[rint(0, NAMES_F.length - 1)];   // rodzeństwo ma różne imiona
    p.skin = rnd() < 0.5 ? father.skin : mother.skin; p.hair = rnd() < 0.5 ? father.hair : mother.hair;
    mother.kids.push(p.id); father.kids.push(p.id); mother.lastKid = nowS();
    bornCount++; recPerson(p);
    return p;
  }
  // zawody: każdy dorosły dostaje zajęcie, którego osadzie najbardziej brakuje
  const profWeights = (c) => ({ zbieracz: dev.farming ? 1 : 3, drwal: 3, budowniczy: 2, rolnik: dev.farming ? 3 : 0, gornik: dev.mining ? 3 : 0, rybak: dev.boats && c.shore ? 1 : 0, kowal: dev.metal ? 1 : 0, inzynier: dev.power ? 1 : 0 });
  function assignProfs(c, list) {
    const w = profWeights(c), tot = Object.values(w).reduce((a, b) => a + b, 0), adults = list.filter((p) => !p.child && !isElder(p));
    const cnt = {}; for (const p of adults) if (p.prof && w[p.prof]) cnt[p.prof] = (cnt[p.prof] || 0) + 1;
    for (const p of adults) {
      if (p.prof && w[p.prof]) continue;
      let best = 'drwal', bd = -1e9;
      for (const [k, v] of Object.entries(w)) { if (!v) continue; const d = v / tot * adults.length - (cnt[k] || 0) + rnd() * 0.3; if (d > bd) { bd = d; best = k; } }
      p.prof = best; cnt[best] = (cnt[best] || 0) + 1; p.profs.push([best, Math.round(nowS())]);
      rec('prof', { id: p.id, prof: best });
    }
  }

  makeCamp(camp.col, true);
  // początek świata: dwoje ludzi przy ognisku
  {
    const a = newPerson(camp.col * T - 6, false, 0, CHILD_GROW_S + 86400 * (1 + rnd())), b = newPerson(camp.col * T + 8, false, 0, CHILD_GROW_S + 86400 * (1 + rnd()));
    a.sex = 'M'; a.name = NAMES_M[rint(0, NAMES_M.length - 1)]; a.surname = mascSur(a.surname);
    b.sex = 'K'; b.name = NAMES_F[rint(0, NAMES_F.length - 1)]; b.surname = femSur(b.surname);
    a.origin = b.origin = 'założyciel'; a.life = b.life = LIFE_S[1];
    setPartners(a, b);
  }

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
  const beds = (c) => 4 + c.huts.reduce((n, u) => n + (u.progress >= 1 && !u.ruin ? (u.big ? 8 : u.stone ? 4 : 3) : 0), 0);
  const needHut = (c, n) => !c.buildJob && c.huts.length < c.hutSites.length && n >= beds(c) - 3;
  // ---------- wolny czas: coś tworzą, dbają o osadę, odpoczywają razem ----------
  function planCraft(c) {
    const n = residents(c).length, day = (nowS() - worldBorn) / 86400, has = (k) => buildsOf(c, k);
    const mk = (kind, col, extra) => ({ kind, col: wrapC(col), owner: c.id, progress: 0, craft: true, ...extra });
    const free = (col) => !isWet(wrapC(col)) && !builds.some((x) => x.kind !== 'bridge' && Math.abs(dWrap(x.col * T, wrapC(col) * T)) / T < 2) && at(wrapC(col), surf[wrapC(col)] - 1) !== GRAVE && Math.abs(dWrap(c.dig.shaftCol * T, wrapC(col) * T)) / T > 4;
    const spare = (cost, keep) => Object.entries(cost).every(([k, v]) => (c.stock[k] || 0) >= v + keep);
    const huts = c.huts.filter((u) => u.progress >= 1 && !u.ruin).length;
    const opts = [];
    if (!has('bench').length && free(c.col + 12)) opts.push(mk('bench', c.col + 12));
    if (huts >= 1 && has('flowers').length < 3 && season < 2) { const o = [10, 18, 26].find((d) => free(c.col + d)); if (o != null) opts.push(mk('flowers', c.col + o)); }
    if (huts >= 2 && has('garden').length < 1) { const o = [20].find((d) => free(c.col + d)); if (o != null) opts.push(mk('garden', c.col + o)); }
    if (day > 2 && !has('well').length && free(c.col + 28)) opts.push(mk('well', c.col + 28));
    if (day > 3 && !has('shed').length) { const col = freeSite(c, 1, 48, 90); if (col != null) opts.push(mk('shed', col)); }
    if (c.fields.length >= 3 && !has('fence').length) opts.push(mk('fence', c.col + 40, { a: c.col + 35, b: c.col + 46 }));
    if (c.fields.length >= 2 && !has('scarecrow').length) opts.push(mk('scarecrow', c.col + 39));
    if (camps.filter((k) => k.settled && !k.abandoned).length > 1 && !has('sign').length) { const col = freeSite(c, 0, 50, 80); if (col != null) opts.push(mk('sign', col)); }
    if (c.shore && !has('pier').length && Math.abs(dWrap(c.col * T, c.shore.land * T)) < 70 * T) opts.push(mk('pier', c.shore.land, { dir: c.shore.dir, wy: c.shore.wy }));
    if (day > 6 && n >= 8 && !has('lookout').length) { const col = freeSite(c, 1, 48, 140); if (col != null) opts.push(mk('lookout', col)); }
    if (dev.stone && firstDeath && !has('statue').length) {
      const col = freeSite(c, 1, 48, 140), hero = 'założycieli osady';
      if (col != null) opts.push(mk('statue', col, { honor: hero }));
    }
    if (dev.metal && c.shore && seaRun(c.shore) >= 40 && !has('harbor').length && Math.abs(dWrap(c.col * T, c.shore.land * T)) < 70 * T) opts.push(mk('harbor', c.shore.land, { dir: c.shore.dir, wy: c.shore.wy }));
    if (dev.farming && day > 4 && c.fields.length >= 2 && !has('pen').length) { const col = freeSite(c, 2, 48, 110); if (col != null) opts.push(mk('pen', col, { sheep: 2, hens: 2 })); }
    const ok = opts.filter((x) => spare(BUILD[x.kind].cost, x.kind === 'flowers' ? 0 : 8));
    return ok.length ? ok[rint(0, ok.length - 1)] : null;
  }
  function freeTime(p, c, n, elder) {
    const r = rnd();
    // dokończyć rozpoczętą rzecz
    const todo = !elder && builds.find((x) => x.craft && x.owner === c.id && x.progress < 1 && !x.who);
    if (todo && r < 0.8) { todo.who = p; p.job = todo; p.state = 'craft'; routeTo(p, craftSpot(todo), 0, false); return true; }
    if (!elder && r < 0.45 && !needHut(c, n) && !c.buildJob) {   // najpierw dach nad głową i wspólne budowy
      const nw = planCraft(c);
      if (nw) { pay(c, BUILD[nw.kind].cost); builds.push(nw); nw.who = p; p.job = nw; p.state = 'craft'; routeTo(p, craftSpot(nw), 0, false); return true; }
    }
    // zapasy na zapas: drewno na zimę, jagody
    if (!elder && r < 0.6 && c.stock.wood < 30 + n * 2 + (hardWinter ? 25 : 0)) {
      const live = trees.filter((t) => t.hp > 0).map((t) => ({ t, d: Math.abs(dWrap(p.x, t.col * T)) })).filter((x) => x.d < 120 * T).sort((a, b) => a.d - b.d);
      if (live.length) { const t = live[rint(0, Math.min(3, live.length - 1))].t; p.job = t; p.state = 'chop'; routeTo(p, t.col * T - 3 * Math.sign(dWrap(p.x, t.col * T) || 1), 0, false); return true; }
    }
    if (!elder && drought() && r < 0.7) {
      const fl = c.fields.find((x) => x.planted && (x.g || 0) < 1 && !(x.wet > nowS()) && !people.some((q) => q.wjob && q.wjob.fl === x && WATER_ST.includes(q.state)));
      if (fl) { goFetch(p, c, { x: fl.col * T + 2, fl }); return true; }
    }
    const gardens = buildsOf(c, 'garden').filter((x) => done(x) && !x.tender);
    if (gardens.length && season < 3 && r < 0.72) { const g = gardens[rint(0, gardens.length - 1)]; g.tender = p; p.job = g; p.state = 'garden'; routeTo(p, g.col * T + 1, 0, false); return true; }
    const pen = buildsOf(c, 'pen').find((x) => done(x) && !x.who && x.sheep > 0);
    if (pen && season !== 3 && r < 0.78) { pen.who = p; p.job = pen; p.state = 'herd'; routeTo(p, pen.col * T + 2, 0, false); return true; }
    const pier = buildsOf(c, 'pier').find((x) => done(x) && !x.who);
    if (pier && season !== 3 && r < 0.8) { pier.who = p; p.job = pier; p.state = 'rodfish'; routeTo(p, pier.col * T + 2, 0, false); return true; }
    if (r < 0.9 || elder) { // przy ognisku albo na ławce: siedzą i rozmawiają
      const bench = buildsOf(c, 'bench').find(done), spot = bench && rnd() < 0.4 ? bench.col * T + rint(0, 3) : c.col * T + 2 + Math.round(Math.cos(p.sitAng + rnd()) * 14);
      p.state = 'sit'; routeTo(p, spot, 0, false); p.timer = 150 + rnd() * 300; return true;
    }
    // spacer w ładne miejsce i rozglądanie się
    p.state = 'stroll'; routeTo(p, p.x + (rnd() < 0.5 ? -1 : 1) * rint(30, 110) * T, 0, false); p.timer = 30 + rnd() * 60; return true;
  }
  const craftSpot = (x) => (x.kind === 'fence' ? x.a * T : x.kind === 'pier' || x.kind === 'harbor' ? x.col * T + 2 : (x.col - BUILD[x.kind].w - 1) * T + 2);
  function pickJob(p) {
    const c = campOf(p), n = residents(c).length;
    if (endState && endState.kind === 'powodz') { // powódź: wszyscy uciekają na najwyższe miejsce w okolicy
      let best = c.col; for (let d = -160; d <= 160; d += 2) { const cc = wrapC(c.col + d); if (surf[cc] < surf[best]) best = cc; }
      p.state = 'wander'; p.timer = 3600; routeTo(p, best * T + rint(-6, 6), 0, false); return;
    }
    const fu = c.funeral;
    if (fu && nowS() < fu.until && fu.kin.includes(p.id) && p.mourned !== fu.id && c.settled) {
      p.mourned = fu.id; p.state = 'mourn'; routeTo(p, fu.col * T + 2 + (p.id % 2 ? 1 : -1) * rint(3, 9), 0, false); return;
    }
    if (p.child) { p.state = 'play'; routeTo(p, (c.col + rint(-8, 10)) * T, 0, false); p.timer = 20 + rnd() * 40; return; }
    if (!c.settled) { p.state = 'migrate'; routeTo(p, c.col * T + rint(-6, 6), 0, false); return; }
    const elder = isElder(p);
    if (needHut(c, n) && c.stock.wood >= HUT_WOOD) {
      const col = c.hutSites[c.huts.length]; c.buildJob = { col, hut: { col, progress: 0 } }; c.huts.push(c.buildJob.hut); c.stock.wood -= HUT_WOOD;
    }
    if (!c.buildJob) planBuild(c);
    // totem w najstarszej osadzie
    if (dev.totem && c === camps[0] && !c.totem && !c.buildJob) { c.totem = { col: wrapC(c.col + TOTEM_OFFSET), progress: 0 }; c.buildJob = { col: c.totem.col, totem: true }; }
    const r = rnd() * (elder ? 1.8 : 1), pref = !elder && p.prof && rnd() < 0.7 ? PROF_JOB[p.prof] : null;
    const hasBuilders = residents(c).some((q) => q !== p && (q.prof === 'budowniczy' || q.prof === 'inzynier') && !isElder(q));
    const J = {
      build: (pr) => {
        if (elder || !c.buildJob || c.buildJob.who || (!pr && hasBuilders && rnd() < 0.6)) return false;
        c.buildJob.who = p; p.state = 'build';
        const st = c.buildJob.struct;
        if (st && st.kind === 'metro') routeTo(p, buildSpot(c.buildJob), st.row * T, true); else routeTo(p, buildSpot(c.buildJob), 0, false);
        return true;
      },
      // pola: zasiać, gdy puste; zebrać, gdy dojrzałe
      farm: (pr) => {
        if (!dev.farming || elder) return false;
        const fullBarn = c.stock.food > 40 + n * 3;   // pełne spiżarnie: nie sieją więcej
        if (c.fields.length < FIELD_OFFSETS.length && c.stock.food >= 2 && rnd() < 0.3) c.fields.push({ col: wrapC(c.col + FIELD_OFFSETS[c.fields.length]), planted: 0, worker: null });
        const ripe = c.fields.find((fl) => !fl.worker && fl.planted && fl.g >= 1);
        const empty = yearPos < 0.68 && !fullBarn ? c.fields.find((fl) => !fl.worker && !fl.planted) : null;   // późną jesienią i zimą nie sieją
        const fl = ripe || empty;
        if (!fl || (!pr && rnd() >= 0.6)) return false;
        fl.worker = p; p.job = fl; p.state = ripe ? 'harvest' : 'sow'; routeTo(p, fl.col * T + 2, 0, false); return true;
      },
      // łowienie ryb z łodzi
      fish: (pr) => {
        if (!dev.boats || season === 3 || c.stock.food >= 40 + n * 3 || !c.shore || c.boat || elder || (!pr && rnd() >= 0.15)) return false;
        c.boat = { who: p, phase: 'go' }; p.state = 'fish'; routeTo(p, c.shore.land * T + 2, 0, false); return true;
      },
      food: (pr, rr) => {
        const wantFood = c.stock.food < 6 + n * 2 + (season === 2 ? n : 0);
        if (!wantFood || rr >= 0.5) return false;
        const b = bushes.filter((x) => x.berries > 0).map((x) => ({ x, d: Math.abs(dWrap(p.x, x.col * T)) })).sort((a, b2) => a.d - b2.d);
        if (!b.length) return false;
        const t = b[rint(0, Math.min(3, b.length - 1))].x; p.job = t; p.state = 'gather'; routeTo(p, t.col * T + 2, 0, false); return true;
      },
      wood: (pr, rr) => {
        const wantWood = c.stock.wood < 8 + (needHut(c, n) ? HUT_WOOD : 0) + (season === 2 ? 12 : 0) + (dev.mining ? 8 : 0) + (pr ? 10 : 0);
        if (!wantWood || rr >= 0.75) return false;
        const live = trees.filter((t) => t.hp > 0).map((t) => ({ t, d: Math.abs(dWrap(p.x, t.col * T)) })).sort((a, b) => a.d - b.d);
        if (!live.length) return false;
        const t = live[rint(0, Math.min(2, live.length - 1))].t; p.job = t; p.state = 'chop'; routeTo(p, t.col * T - 3 * Math.sign(dWrap(p.x, t.col * T) || 1), 0, false); return true;
      },
      // kuźnia: z rudy i drewna powstaje metal
      smelt: (pr, rr) => {
        const forge = buildsOf(c, 'forge').find(done);
        if (!forge || elder || forge.who || c.stock.ore < 1 || (c.stock.wood < 2 && !(c.stock.coal >= 1)) || c.stock.metal >= 10 || rr >= 0.8) return false;
        forge.who = p; p.job = forge; c.stock.ore--; if (c.stock.coal >= 1) c.stock.coal--; else c.stock.wood -= 2; p.state = 'smelt'; routeTo(p, (forge.col - 3) * T + 2, 0, false); return true;
      },
      // kopalnia: kamień na domy, ruda na metal
      dig: (pr, rr) => {
        const D = c.dig, wantStone = (dev.mining || dev.stone) && c.stock.stone < 16 + (dev.metal ? 12 : 0), wantOre = (dev.metal && c.stock.ore < 6) || (dev.power && ((c.stock.gold || 0) < 8 || (c.stock.crystal || 0) < 8));
        if (!c.digBusy && D.idx >= D.plan.length && dev.mining && (wantStone || wantOre)) extendDig(c);
        if (c.digBusy || elder || D.idx >= D.plan.length || rr >= (wantStone || wantOre ? 0.75 : 0.4)) return false;
        const d = D.plan[D.idx]; c.digBusy = p; p.job = d; p.state = 'dig';
        if (d.ladder) routeTo(p, d.c * T + 2, d.r * T, d.r > D.shaftTop);
        else if (d.up) routeTo(p, d.c * T + 2, d.floor * T, true);
        else routeTo(p, (d.c - (d.dir || D.dir || -1)) * T + 2, (d.floor || D.floorRow) * T, true);
        return true;
      },
    };
    if (pref && J[pref](true, 0)) return;
    for (const k of ['build', 'farm', 'fish', 'food', 'wood', 'smelt', 'dig']) if (J[k](false, r)) return;
    if (!elder && rnd() < 0.2 && startTrade(p, c)) return;
    // odwiedziny w sąsiedniej osadzie
    const others = camps.filter((o) => o !== c && o.settled && !o.abandoned && Math.abs(dWrap(c.col * T, o.col * T)) < 260 * T);
    if (others.length && r < 0.47 && rnd() < 0.15) {
      const o = others[rint(0, others.length - 1)]; p.state = 'visit'; p.visit = o.id; p.timer = 600 + rnd() * 1200;
      const m = builds.find((s) => s.kind === 'metro' && done(s) && ((s.owner === c.id && s.other === o.id) || (s.owner === o.id && s.other === c.id)));
      if (m && !elder) { // jazda metrem: w dół szybem, kolejką pod ziemią, w górę szybem
        const fromC = m.owner === c.id ? m.a : m.b, toC = m.owner === c.id ? m.b : m.a, ry = m.row * T;
        routeTo(p, fromC * T + 2, 0, false);
        p.route.push({ x: fromC * T + 2, y: ry, mode: 'free' }, { x: toC * T + 2, y: ry, mode: 'free', fast: true }, { x: toC * T + 2, y: surf[toC] * T, mode: 'free' }, { x: wrapX(o.col * T + rint(-10, 10)), mode: 'surf' });
      } else routeTo(p, o.col * T + rint(-10, 10), 0, false);
      return;
    }
    // wolny czas: coś tworzą albo odpoczywają razem
    if (freeTime(p, c, n, elder)) return;
    if (r < 0.7) { p.state = 'wander'; routeTo(p, p.x + rint(-80, 80), 0, false); p.timer = 30 + rnd() * 90; }
    else { p.state = 'wander'; routeTo(p, c.col * T + rint(-20, 20), 0, false); p.timer = 120 + rnd() * 300; }
  }

  function arrive(p) {
    const s = p.state, c = campOf(p);
    if (s === 'chop') { p.state = 'chopping'; p.timer = (60 + rnd() * 60) / toolBoost(c); }
    else if (s === 'gather') { p.state = 'picking'; p.timer = 25 + rnd() * 20; }
    else if (s === 'dig') { p.state = 'digging'; p.timer = DIG_S / (buildsOf(c, 'mine').some(done) ? 1.6 : 1) / toolBoost(c); }
    else if (s === 'build') { p.state = 'building'; }
    else if (s === 'smelt') { p.state = 'smelting'; p.timer = 400; }
    else if (s === 'carry') { if (p.carry) { c.stock[p.carry] = (c.stock[p.carry] || 0) + 1; bump(p, p.carry); } p.carry = null; p.state = 'idle'; }
    else if (s === 'home') p.state = 'rest';
    else if (s === 'migrate') { if (!c.settled) { c.settled = true; c.fireLit = true; c.founded = nowS(); moment(c.id === 1 ? 'Grupa mieszkańców dotarła na nowe ziemie i rozpaliła ognisko. Powstała druga osada.' : 'Wędrowcy rozpalili ognisko w nowym miejscu. Powstała kolejna osada.', c.col); } p.state = 'idle'; }
    else if (s === 'visit') { p.state = 'visiting'; }
    else if (s === 'craft') { if (p.job && p.job.who === p) p.state = 'crafting'; else p.state = 'idle'; }
    else if (s === 'garden') { p.state = 'gardening'; p.timer = 120 + rnd() * 140; }
    else if (s === 'rodfish') { p.state = 'rodfishing'; p.timer = 300 + rnd() * 400; if (p.job) p.face = p.job.dir || 1; }
    else if (s === 'sit') { p.state = 'sitting'; p.face = Math.sign(dWrap(p.x, c.col * T)) || 1; }
    else if (s === 'stroll') { p.state = 'looking'; }
    else if (s === 'dance') { p.state = 'dancing'; }
    else if (s === 'trade') tradeArrive(p, c);
    else if (s === 'fetch') { p.water = true; p.state = 'tohut'; if (p.wjob) routeTo(p, p.wjob.x + (p.wjob.fire ? rint(-9, 9) : rint(-3, 3)), 0, false); }
    else if (s === 'tohut') { p.state = 'pour'; p.timer = 5 + rnd() * 3; if (p.wjob) p.face = Math.sign(dWrap(p.x, p.wjob.x)) || 1; }
    else if (s === 'mourn') { p.state = 'mourning'; p.timer = 200 + rnd() * 200; if (c.funeral) p.face = Math.sign(dWrap(p.x, c.funeral.col * T + 2)) || 1; }
    else if (s === 'herd') { if (p.job && p.job.who === p) { p.state = 'herding'; p.timer = 400 + rnd() * 400; } else p.state = 'idle'; }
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
      const d = p.job, D = c.dig, was = at(d.c, d.r);
      set(d.c, d.r, d.ladder ? LADDER : AIR); wall[d.r * TW + d.c] = 1;
      if (!d.ladder && !d.up && d.r === (d.floor || D.floorRow) - 2 && Math.round(dWrap(d.c * T, D.shaftCol * T) / T) % 7 === 3) set(d.c, d.r, TORCH);
      D.idx++; c.digBusy = null; p.job = null; p.state = 'idle';
      // urobek: głębiej częściej trafia się ruda
      if (YIELD[was] && YIELD[was] !== 'ore') {
        const k = YIELD[was]; p.carry = k; p.state = 'carry'; home();
        if (!dev[k]) { dev[k] = nowS(); const txt = { coal: 'Górnicy natrafili na czarny, palny kamień. Węgiel grzeje lepiej niż drewno, więc kuźnia pali teraz węglem.', gold: 'Głęboko pod ziemią zabłysło złoto. Górnicy wynoszą je z dumą, choć nikt jeszcze nie wie, do czego posłuży.', crystal: 'Na dnie kopalni znaleziono kryształy, które świecą w ciemności. Mieszkańcy schodzą na dół, żeby je zobaczyć.' }[k]; moment(txt, d.c); rec('event', { text: txt }); }
      }
      else if (was === ORE || (was === STONE && dev.mining && rnd() < clamp(0.03 + (d.r - surf[d.c]) * 0.004, 0, 0.3))) { p.carry = 'ore'; p.state = 'carry'; home(); }
      else if (was === STONE) { p.carry = 'stone'; p.state = 'carry'; home(); }
    }
    if (p.state === 'smelting' && p.timer <= 0) { c.stock.metal++; bump(p, 'metal'); c.metalMade = (c.metalMade || 0) + 1; if (p.job) p.job.who = null; p.job = null; p.state = 'idle'; }
    if (p.state === 'building') {
      const bj = c.buildJob, hut = bj && bj.hut, k = dt * toolBoost(c);
      if (bj && bj.struct) buildStruct(c, p, bj, k);
      else if (bj && bj.totem) { c.totem.progress = Math.min(1, c.totem.progress + k / HUT_BUILD_S); if (c.totem.progress >= 1) { c.buildJob = null; p.state = 'idle'; } }
      else if (hut && bj.storey) { hut.rebuild = Math.min(1, (hut.rebuild || 0) + k / (HUT_BUILD_S * 1.5)); if (hut.rebuild >= 1) { hut.big = true; delete hut.rebuild; c.buildJob = null; p.state = 'idle'; } }
      else if (hut && bj.rebuild) { hut.rebuild = Math.min(1, (hut.rebuild || 0) + k / HUT_BUILD_S); if (hut.rebuild >= 1) { hut.stone = true; delete hut.rebuild; c.buildJob = null; p.state = 'idle'; } }
      else if (hut) { hut.progress = Math.min(1, hut.progress + k / HUT_BUILD_S); if (hut.progress >= 1) { if (dev.stone) hut.stone = true; c.buildJob = null; p.state = 'idle'; bump(p, 'built'); } }
      else p.state = 'idle';
    }
    if (p.state === 'crafting') {
      const x = p.job;
      if (!x || x.who !== p || !builds.includes(x)) { p.job = null; p.state = 'idle'; }
      else {
        x.progress = Math.min(1, x.progress + dt * toolBoost(c) / BUILD[x.kind].s);
        if (x.progress >= 1) {
          x.who = null; p.job = null; p.state = 'idle'; bump(p, 'built');
          const txt = x.kind === 'statue' ? `Mieszkańcy postawili kamienny pomnik${x.honor ? ' ku pamięci ' + x.honor : ''}. Dzieci słuchają opowieści o pierwszych dniach świata.` : x.kind === 'harbor' ? 'Nad morzem stanął port z drewnianym nabrzeżem i dźwigiem. Mieszkańcy wypatrują pierwszych statków.' : x.kind === 'lookout' ? 'Na wzgórzu stanęła drewniana wieża widokowa. Wieczorami mieszkańcy wspinają się na nią, żeby popatrzeć na swój świat.' : null;
          if (txt) moment(txt, x.col);
          rec('event', { text: `${fullName(p)} ${p.sex === 'K' ? 'zbudowała' : 'zbudował'} ${CRAFT_NAME[x.kind]}.`, who: p.id });
        }
      }
    }
    if (p.state === 'gardening' && p.timer <= 0) { if (p.job) p.job.tender = null; p.job = null; if (rnd() < 0.5 && c.stock.food < 40 + residents(c).length * 3) { p.carry = 'food'; p.state = 'carry'; home(); } else p.state = 'idle'; }
    if (p.state === 'rodfishing' && p.timer <= 0) { if (p.job) p.job.who = null; p.job = null; if (rnd() < 0.6 && c.stock.food < 40 + residents(c).length * 3) { bump(p, 'fish'); p.carry = 'food'; p.state = 'carry'; home(); } else p.state = 'idle'; }
    if (p.state === 'dancing' && rnd() < dt / 3) p.face = -(p.face || 1);
    if (p.state === 'mourning' && p.timer <= 0) p.state = 'idle';
    if (p.state === 'pour' && p.timer <= 0) { // woda wylana: na ogień albo na pole
      const w = p.wjob; p.water = false;
      if (w && w.fire && c.blaze) { c.blaze.hp -= 0.012; goFetch(p, c, w); }
      else { if (w && w.fl) w.fl.wet = nowS() + 4 * 3600; p.wjob = null; p.state = 'idle'; }
    }
    if (p.state === 'herding') { // pasie owce: prowadzi stado po łące, wraca z mlekiem
      const pen = p.job;
      if (!pen || pen.who !== p || !builds.includes(pen)) { p.job = null; p.state = 'idle'; }
      else if (p.timer <= 0) { pen.who = null; p.job = null; if (rnd() < 0.6 && c.stock.food < 40 + residents(c).length * 3) { p.carry = 'food'; p.state = 'carry'; home(); } else p.state = 'idle'; }
      else if (rnd() < dt / 40) { let col = wrapC(pen.col + rint(-28, 28)); if (isWet(col)) col = pen.col; routeTo(p, col * T + 2, 0, false); }
    }
    if (p.state === 'looking') { if (Math.floor(p.timer / 6) % 2) p.face = -Math.abs(p.face || 1); else p.face = Math.abs(p.face || 1); if (p.timer <= 0) p.state = 'idle'; }
    if (p.state === 'sitting' && p.timer <= 0) p.state = 'idle';
    if (p.state === 'visiting' && p.timer <= 0) { p.state = 'wander'; p.timer = 0; home(); }
    if (p.state === 'sowing' && p.timer <= 0) { const fl = p.job; if (fl) { fl.planted = nowS(); fl.g = 0; fl.worker = null; if (c.stock.food > 0) c.stock.food--; } p.job = null; p.state = 'idle'; }
    if (p.state === 'harvesting' && p.timer <= 0) { const fl = p.job; if (fl) { fl.planted = 0; fl.g = 0; fl.worker = null; c.stock.food += 5 + millBonus(c); } p.job = null; p.carry = 'food'; p.state = 'carry'; home(); }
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
      p.riding = false;
      const dx = dWrap(p.x, wp.x);
      if (Math.abs(dx) <= sp) { p.x = wp.x; p.route.shift(); } else { p.x = wrapX(p.x + Math.sign(dx) * sp); p.face = Math.sign(dx); }
      const col = Math.floor(p.x / T);
      p.y = groundY(col);
      traffic[col] += dt;
      if (traffic[col] > 400 && at(col, surf[col]) === GRASS) set(col, surf[col], PATH);
    } else {
      const dx = dWrap(p.x, wp.x), dy = wp.y - p.y, d = Math.hypot(dx, dy), s = wp.fast ? sp * 4 : Math.abs(dy) > Math.abs(dx) ? sp * 0.6 : sp;
      p.riding = !!wp.fast;
      if (d <= s) { p.x = wp.x; p.y = wp.y; p.route.shift(); } else { p.x = wrapX(p.x + dx / d * s); p.y += dy / d * s; if (Math.abs(dx) > 0.1) p.face = Math.sign(dx); }
    }
    p.frame += dt * 6 / TIME_SCALE;
    return true;
  }

  // ---------- śmierć i groby ----------
  let firstDeath = false;
  function bury(p, cause = 'starość') {
    const c = campOf(p);
    people.splice(people.indexOf(p), 1);
    const mate = personById(p.partner);
    if (mate) { mate.partner = null; mate.widowed = true; }
    rec('death', { id: p.id, cause, prof: p.prof, camp: p.home, stat: p.stat });
    if (c.digBusy === p) c.digBusy = null;
    if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
    for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
    for (const s of builds) if (s.who === p) s.who = null;
    if (c.boat && c.boat.who === p) c.boat = null;
    if (!firstDeath) { firstDeath = true; moment(`${p.sex === 'K' ? 'Zmarła' : 'Zmarł'} ${fullName(p)}, ${p.sex === 'K' ? 'pierwsza' : 'pierwszy'} z mieszkańców tego świata. Na grobie położono kamień.`, c.col - 10); }
    if (c.graves >= GRAVE_OFFSETS.length * 2) { c.graves++; funeral(c, p, wrapC(c.col + GRAVE_OFFSETS[c.graves % GRAVE_OFFSETS.length])); return; }   // cmentarz pełny: nowe pochówki w starych grobach
    for (let k = 0; k < GRAVE_OFFSETS.length * 3; k++) {
      const off = GRAVE_OFFSETS[(c.graves + k) % GRAVE_OFFSETS.length] - 12 * Math.min(1, Math.floor((c.graves + k) / GRAVE_OFFSETS.length));
      const col = wrapC(c.col + off), y = surf[col] - 1;
      if (at(col, y) === AIR && SOLID.has(at(col, surf[col])) && !c.hutSites.includes(col) && !c.hutSites.includes(wrapC(col - 1))) { set(col, y, GRAVE); c.graves = c.graves + k + 1; funeral(c, p, col); return; }
    }
  }

  // ---------- nowe osady ----------
  function foundNewCamp(c, list) {
    const now = nowS();
    if (!c.settled || now - c.lastFound < FOUND_EVERY_S || camps.filter((k) => !k.abandoned).length >= 4) return;   // najwyżej 4 osady: reszta świata zostaje dzika
    if (c.huts.filter((u) => u.progress >= 1).length < Math.min(4, c.hutSites.length) || list.length < Math.min(beds(c) - 1, 26)) return;   // osada pełna: część rodzin rusza dalej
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
    // wyruszają całe rodziny: para z dziećmi
    const adults = list.filter((p) => !p.child && !isElder(p));
    const want = Math.min(adults.length - 3, rint(4, 6));
    if (want < 3) { c.lastFound = now; return; }
    const nc = makeCamp(best, false), group = new Set();
    for (const a of adults.slice().sort(() => rnd() - 0.5)) {
      if (group.size >= want) break;
      if (group.has(a)) continue;
      group.add(a);
      const m = list.find((q) => q.id === a.partner); if (m && !isElder(m)) group.add(m);
      for (const k of list) if (k.child && (k.father === a.id || k.mother === a.id)) group.add(k);
    }
    let i = 0;
    for (const p of group) {
      if (c.digBusy === p) c.digBusy = null;
      if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
      for (const s of builds) if (s.who === p) s.who = null;
      for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
      if (c.boat && c.boat.who === p) { c.boat = null; p.hidden = false; }
      p.home = nc.id; p.state = 'migrate'; p.job = null; p.carry = p.child ? null : i++ % 2 ? 'wood' : 'food'; routeTo(p, nc.col * T + rint(-6, 6), 0, false);
    }
    c.lastFound = now;
  }

  // ---------- rodziny: pary, narodziny, przybysze, zawody ----------
  let nextWanderer = 0, firstBirth = false, firstPair = false, firstWanderer = false;
  const fertile = (p) => !p.child && ageOf(p) >= CHILD_GROW_S + 43200 && ageOf(p) < p.life * 0.6;
  function society(c, list, k, now) {
    assignProfs(c, list);
    // pary: samotni dorośli, niespokrewnieni
    const single = list.filter((p) => !p.child && !isElder(p) && p.partner == null && p.state !== 'migrate');
    for (const a of single) {
      if (a.partner != null || a.sex !== 'K' || rnd() > k / 21600) continue;   // średnio po ok. 6 godzinach
      const m = single.find((b) => b.sex === 'M' && b.partner == null && !related(a, b));
      if (m) {
        setPartners(a, m);
        if (!c.party && !endState) { planParty(c, 'wesele', a, m); rec('event', { text: `${fullName(a)} i ${fullName(m)} wzięli ślub. Wieczorem było wesele przy ognisku.`, who: a.id, other: m.id }); }
        if (!firstPair) { firstPair = true; moment(`${a.name} i ${m.name} zostali parą. Rodzina się powiększa.`, c.col); }
      }
    }
    // narodziny: gdy jest miejsce w chatach i jedzenie
    const room = endState ? 0 : clamp((beds(c) + 3 - list.length) / 6, 0, 1);   // ciasno: dzieci rodzi się mniej (pod koniec świata wcale)
    for (const w of list) {
      if (w.sex !== 'K' || !fertile(w) || now - w.lastKid < KID_GAP_S || people.length >= MAX_PEOPLE || c.stock.food < 4) continue;
      const m = list.find((q) => q.id === w.partner);
      if (!m || rnd() > k / 86400 * 2 * room) continue;
      c.stock.food -= 3;
      const kid = bornChild(w, m, c);
      if (!firstBirth) { firstBirth = true; moment(`Urodził${kid.sex === 'K' ? 'a' : ''} się ${kid.name}, pierwsze dziecko tego świata. Rodzice: ${w.name} i ${m.name}.`, c.col); }
    }
    // przybysz z dalekich stron: gdy ktoś samotny nie ma z kim założyć rodziny (albo świat prawie opustoszał)
    if (!endState && now > nextWanderer && people.length < 60 && camps.filter((x) => x.settled && !x.abandoned).length) {
      const lonely = list.find((p) => !p.child && !isElder(p) && p.partner == null && !list.some((q) => q.sex !== p.sex && !q.child && !isElder(q) && q.partner == null && !related(p, q)));
      if (lonely || people.length < 2) {
        nextWanderer = now + 86400 * (0.7 + rnd() * 0.8);
        const side = rnd() < 0.5 ? -1 : 1, w = newPerson((c.col + side * rint(70, 110)) * T, false, c.id, CHILD_GROW_S + 86400 * (0.3 + rnd() * 2));
        if (lonely) { w.sex = lonely.sex === 'K' ? 'M' : 'K'; w.name = w.sex === 'M' ? NAMES_M[rint(0, NAMES_M.length - 1)] : NAMES_F[rint(0, NAMES_F.length - 1)]; w.surname = w.sex === 'K' ? femSur(mascSur(w.surname)) : mascSur(w.surname); }
        w.state = 'migrate'; routeTo(w, c.col * T + rint(-6, 6), 0, false);
        recPerson(w);
        if (!firstWanderer) { firstWanderer = true; moment(`Z dalekich stron ${w.sex === 'K' ? 'przyszła wędrowczyni' : 'przyszedł wędrowiec'}, ${fullName(w)}. ${w.sex === 'K' ? 'Została' : 'Został'} w osadzie.`, c.col + side * 40); }
      }
    }
  }

  // odejście bez grobu (odlot rakietą)
  function leaveWorld(p, cause) {
    const c = campOf(p);
    people.splice(people.indexOf(p), 1);
    const mate = personById(p.partner); if (mate && !mate.leaving) { mate.partner = null; mate.widowed = false; }
    if (c.digBusy === p) c.digBusy = null;
    if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
    for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
    for (const s of builds) if (s.who === p) s.who = null;
    if (c.boat && c.boat.who === p) c.boat = null;
    rec('death', { id: p.id, cause, prof: p.prof, camp: p.home, stat: p.stat });
  }
  const CATA_TXT = {
    powodz: 'Od wielu dni pada bez przerwy, a morze zaczyna się podnosić. Mieszkańcy uciekają na wzgórza.',
    zima: 'Słońce przygasło. Nadeszła zima, która nie chce się skończyć. Pola zamarzają, a ogniska ledwo grzeją.',
  };
  const ROCKET_A = 0.03;   // przyspieszenie rakiety (piksele świata na s²)
  function endingTick(dt, now) {
    if (worldOver || worldBorn == null) return;
    const day = (now - worldBorn) / 86400;
    const rk = builds.find((s) => s.kind === 'rocket' && s.launchAt && !s.launched);
    if (rk && now >= rk.launchAt) { // start: załoga odlatuje ku gwiazdom
      rk.launched = now;
      const crew = people.filter((p) => !p.child && !isElder(p)).sort(() => rnd() - 0.5).slice(0, 8);
      for (const p of crew) p.leaving = true;
      for (const p of crew) leaveWorld(p, p.sex === 'K' ? 'odleciała rakietą ku gwiazdom' : 'odleciał rakietą ku gwiazdom');
      const names = crew.slice(0, 3).map((p) => p.name).join(', ');
      const txt = `Rakieta wystartowała! Na pokładzie ${crew.length} osób: ${names}${crew.length > 3 ? ' i inni' : ''}. Lecą tam, gdzie nikt jeszcze nie był.`;
      moment(txt, rk.col); rec('event', { text: txt });
      endState = { kind: 'odlot', t0: now };
    }
    if (!endState && ENDING === 'katastrofa' && day >= END_DAY) {
      endState = { kind: CATA, t0: now, level: SEA, acc: 0 };
      moment(CATA_TXT[CATA], camps[0].col); rec('event', { text: CATA_TXT[CATA] });
      for (const p of people) if (!p.child && p.state !== 'migrate') { p.route = []; p.state = 'idle'; }
      if (CATA === 'powodz') weather.cells = [0, 0.5].map((k) => ({ x: wrapX(camps[0].col * T + k * WPX), w: WPX * 0.3, str: 0.95, storm: true, age: 2000, life: 86400 * 4 }));   // ulewa nad całym światem
    }
    if (!endState && ENDING === 'wygasniecie' && day >= END_DAY - 6) {
      endState = { kind: 'wygasniecie', t0: now };
      const txt = 'Dzieci rodzi się coraz mniej. Starsi mówią, że ten świat zmęczył się życiem i powoli zasypia.';
      moment(txt, camps[0].col); rec('event', { text: txt });
      for (const p of people) p.life = Math.min(p.life, ageOf(p) + 86400 * (0.5 + rnd() * 5.5));
    }
    if (endState && endState.kind === 'powodz') { // woda podnosi się co ok. półtorej godziny o jeden wiersz
      endState.acc += dt;
      if (endState.acc >= 5000 && endState.level > 18) {
        endState.acc = 0; const row = --endState.level;
        for (let c = 0; c < TW; c++) if (surf[c] > row && (tile[row * TW + c] === AIR || tile[row * TW + c] === LEAF || tile[row * TW + c] === TRUNK || tile[row * TW + c] === BUSH)) set(c, row, WATER);
        for (const p of people.slice()) if (p.y > row * T + 3 && !p.hidden) bury(p, 'utonął w powodzi');
        for (const c of camps) if (surf[c.col] > row && !c.abandoned) { c.abandoned = true; c.fireLit = false; for (const u of c.huts) u.ruin = true; }   // osada pod wodą
      }
    }
    if (endState && endState.kind === 'zima') for (const p of people.slice()) if (rnd() < dt / (86400 * (p.child || isElder(p) ? 0.8 : 1.5))) bury(p, 'zamarzł');
    if (people.length === 0 || (endState && endState.kind === 'odlot' && now - endState.t0 > 86400) || day > END_DAY + 10) finishWorld();
  }
  const END_TXT = {
    odlot: 'Rakieta zniknęła wśród gwiazd. Ci, którzy zostali, długo patrzą w niebo. Ten świat dobiega końca, a gdzieś daleko rodzi się nowy.',
    powodz: 'Woda zakryła cały świat. Zostały tylko szczyty gór i pamięć o ludziach, którzy tu żyli. Gdzieś daleko rodzi się nowy świat.',
    zima: 'Ostatnie ognisko zgasło pod śniegiem. Świat zamarzł w ciszy. Gdzieś daleko rodzi się nowy.',
    wygasniecie: 'Odszedł ostatni mieszkaniec. Las powoli zarasta ścieżki i ruiny. Gdzieś daleko rodzi się nowy świat.',
    wymarcie: 'Nie został nikt. Ten świat zasypia, a gdzieś daleko rodzi się nowy.',
  };
  function finishWorld() {
    if (worldOver) return;
    worldOver = true;
    const how = endState ? endState.kind : people.length ? 'czas' : 'wymarcie', days = Math.floor((nowS() - worldBorn) / 86400) + 1;
    moment(END_TXT[how] || END_TXT.wymarcie, camps[0].col);
    rec('end', { how, days });
    resetAt = performance.now() + (Q.has('reset') ? Number(Q.get('reset')) * 1000 : 50000);   // podpis końca wisi chwilę, potem nowy świat
    console.log('KONIEC', how, 'dzien', days, 'ludzi', people.length, 'urodzonych', bornCount);
  }

  // ---------- zwierzęta: dzikie według krainy, stado w zagrodzie, wilki nocą ----------
  // (dzikich nie zapisujemy: rodzą się na nowo z krainy; liczba owiec i kur jest zapisana w zagrodzie)
  const animals = [];
  const ANI = { rabbit: { sp: 5, run: 15 }, deer: { sp: 3, run: 13 }, goat: { sp: 2.5, run: 8, climb: true }, sheep: { sp: 2 }, hen: { sp: 1.5 }, dog: { sp: 5 }, wolf: { sp: 5, run: 11 } };
  let wildDone = false, penAcc = 99, wolfVisits = 0;
  // dzikie zwierzęta przychodzą co jakiś czas małymi grupkami (poza widokiem), pobędą kilka godzin świata i odchodzą
  const MAX_HERDS = 3;
  let nextHerd = 0;
  function spawnHerd(now) {
    for (let k = 0; k < 200; k++) {
      const col = rint(0, TW - 1), b = biomeOf[col], kind = b === B.LAKA ? 'rabbit' : b === B.LAS ? 'deer' : b === B.GORY ? 'goat' : null;
      if (!kind || isWet(col) || camps.some((c) => Math.abs(dWrap(c.col * T, col * T)) < 40 * T)) continue;
      if (!catchingUp && Math.abs(dWrap(camX + VW / 2, col * T)) < VW * 0.75) continue;   // nie pojawiają się na oczach
      const herd = rnd(), leave = now + 3600 * (2 + rnd() * 4);
      for (let i = kind === 'rabbit' ? rint(1, 2) : rint(1, 3); i > 0; i--) {
        const cc = wrapC(col + rint(-3, 3)); if (isWet(cc)) continue;
        animals.push({ kind, herd, leave, x: cc * T + rint(0, 3), y: groundY(cc), home: col, face: rnd() < 0.5 ? -1 : 1, tx: null, timer: rnd() * 30, frame: 0, flee: 0, id: rnd() });
      }
      return;
    }
  }
  function wildTick(now) {
    const herds = new Set(animals.filter((a) => a.herd != null).map((a) => a.herd)).size;
    if (now >= nextHerd) { nextHerd = now + 3600 * (1 + rnd() * 3); if (herds < MAX_HERDS) spawnHerd(now); }
    for (let i = animals.length - 1; i >= 0; i--) { // odchodzą: uciekają w jedną stronę i znikają poza widokiem
      const a = animals[i]; if (a.leave == null || now < a.leave) continue;
      const off = Math.abs(dWrap(camX + VW / 2, a.x)) > VW * 0.6;
      if (catchingUp || (off && now > a.leave + 30) || now > a.leave + 400) { animals.splice(i, 1); continue; }
      if (a.flee <= 0) { a.flee = 60; a.face = a.face || 1; }
    }
  }
  function syncPens(now) { // owce, kury i pies przy każdej zagrodzie
    for (let i = animals.length - 1; i >= 0; i--) if (animals[i].pen && !builds.includes(animals[i].pen)) animals.splice(i, 1);
    for (const s of builds) {
      if (s.kind !== 'pen' || !done(s)) continue;
      if (!s.announced) { s.announced = true; moment('Za osadą stanęła zagroda. Pasą się w niej pierwsze owce, a obok grzebią kury.', s.col); }
      s.sheep = Math.min(s.sheep || 0, 4); s.hens = Math.min(s.hens || 0, 3);
      if (season === 0 && rnd() < 0.02) { if (s.sheep < 4) s.sheep++; if (s.hens < 3) s.hens++; }   // wiosną rodzą się jagnięta i kurczęta
      for (const [kind, n] of [['sheep', s.sheep || 0], ['hen', s.hens || 0], ['dog', s.dog ? 1 : 0]]) {
        const have = animals.filter((a) => a.pen === s && a.kind === kind);
        for (let i = have.length; i < n; i++) animals.push({ kind, pen: s, x: s.col * T + 2 + rint(-6, 6), y: groundY(s.col), face: 1, tx: null, timer: rnd() * 10, frame: 0, flee: 0, id: rnd() });
        for (let i = n; i < have.length; i++) animals.splice(animals.indexOf(have[i]), 1);
      }
    }
  }
  function aniTarget(a, night) {
    if (a.pen) {
      const s = a.pen, sh = s.who && s.who.state === 'herding' ? s.who : null;
      if (a.kind === 'hen') return night ? (s.col + 3) * T + 2 : s.col * T + 2 + rint(-40, 40);
      if (a.kind === 'dog') return sh && !night ? sh.x + rint(-10, 10) : s.col * T + 2 + rint(-12, 12);
      return sh && !night && a.kind === 'sheep' ? sh.x + rint(-14, 14) : s.col * T + 2 + rint(-7, 7);
    }
    const R = a.kind === 'rabbit' ? 25 : a.kind === 'goat' ? 30 : 40;
    return (a.home + rint(-R, R)) * T + rint(0, 3);
  }
  function animalTick(dt, night, now) {
    if (!wildDone) { wildDone = true; nextHerd = now + 600; }
    wildTick(now);
    penAcc += dt; if (penAcc > 30) { penAcc = 0; syncPens(now); }
    // wilki: nocą (zwłaszcza zimą) podchodzą pod zagrodę; pies je przepędza
    if (night && !animals.some((a) => a.kind === 'wolf') && rnd() < dt / (86400 * (season === 3 ? 1.2 : 4) / (hardWinter ? 2 : 1))) {
      const pens = builds.filter((x) => x.kind === 'pen' && done(x));
      if (pens.length) {
        const pen = pens[rint(0, pens.length - 1)], side = rnd() < 0.5 ? -1 : 1; wolfVisits++;
        for (let i = rint(1, 3); i > 0; i--) animals.push({ kind: 'wolf', pen: null, target: pen, side, x: wrapX((pen.col + side * rint(70, 90)) * T + i * 7), y: 0, face: -side, tx: null, timer: 0, frame: 0, flee: 0, phase: 'come', id: rnd() });
        for (const a of animals) if (a.kind === 'wolf') a.y = groundY(Math.floor(a.x / T));
      }
    }
    for (let i = animals.length - 1; i >= 0; i--) {
      const a = animals[i], S = ANI[a.kind];
      if (catchingUp && !a.pen && a.kind !== 'wolf') continue;   // dzikie zwierzęta przy nadrabianiu czasu stoją (i tak nikt nie patrzy)
      a.timer -= dt; if (a.bark > 0) a.bark -= dt;
      let sp = 0, dir = 0;
      if (a.kind === 'wolf') {
        const pen = a.target, d = pen ? dWrap(a.x, pen.col * T + 2 + a.side * 14) : 0;
        if (a.phase === 'come' && (!night || !pen || !builds.includes(pen))) a.phase = 'leave';
        if (a.phase === 'come') { if (Math.abs(d) < 2) { a.phase = 'howl'; a.timer = 40 + rnd() * 40; } else { sp = S.sp; dir = Math.sign(d); } }
        else if (a.phase === 'howl') {
          a.face = Math.sign(dWrap(a.x, pen.col * T)) || 1;
          const dog = animals.find((q) => q.kind === 'dog' && q.pen === pen);
          if (dog) { dog.bark = 30; dog.tx = wrapX(pen.col * T + a.side * 10); a.phase = 'leave'; if (!dev.pies) { dev.pies = now; rec('event', { text: 'Pies pasterski przepędził wilki spod zagrody.' }); } }
          else if (a.timer <= 0) {
            a.phase = 'leave';
            if (pen.sheep > 1 && rnd() < 0.5 && !animals.some((q) => q.kind === 'wolf' && q.prey)) {
              pen.sheep--; a.prey = true;
              const txt = 'Nocą pod zagrodę podeszły wilki i porwały owcę. Pasterze postanowili sprawić sobie psa.';
              if (!dev.wilki) { dev.wilki = now; moment(txt, pen.col); } rec('event', { text: txt });
              pen.dog = true;
            }
          }
        }
        if (a.phase === 'leave') { sp = S.run; dir = a.side; a.gone = (a.gone || 0) + dt; if (a.gone > 140) { animals.splice(i, 1); continue; } }
      } else {
        if (!a.pen && a.flee <= 0 && (a.chk = (a.chk || 0) - dt) <= 0) { // dzikie uciekają przed ludźmi
          a.chk = 2;
          const q = people.find((q) => !q.hidden && Math.abs(dWrap(q.x, a.x)) < (a.kind === 'rabbit' ? 18 : 30) && Math.abs(q.y - a.y) < 14);
          if (q) { a.flee = 5 + rnd() * 3; a.face = Math.sign(dWrap(q.x, a.x)) || 1; a.tx = null; }
        }
        if (a.flee > 0) { a.flee -= dt; sp = S.run || S.sp * 2; dir = a.face; }
        else if (a.tx != null) { const d = dWrap(a.x, a.tx); if (Math.abs(d) < 1) { a.tx = null; a.timer = (a.pen ? 4 : 6) + rnd() * 25; } else { sp = S.sp * (a.kind === 'dog' && Math.abs(d) > 20 ? 2 : 1); dir = Math.sign(d); } }
        else if (a.timer <= 0) a.tx = wrapX(aniTarget(a, night));
      }
      if (sp) {
        const nx = wrapX(a.x + dir * sp * dt), nc = Math.floor(nx / T), ny = groundY(nc);
        if (nc !== Math.floor(a.x / T) && (isWet(nc) || (!S.climb && Math.abs(ny - a.y) > 2 * T + 1))) { // woda albo urwisko: zawraca
          a.tx = null; a.flee = 0; a.timer = 2 + rnd() * 5; a.face = -dir;
          if (a.kind === 'wolf') { a.side = -a.side; if (a.phase === 'come') a.phase = 'leave'; }
        } else { a.x = nx; a.y = ny; a.face = dir; }
        a.frame += dt * 4 / TIME_SCALE;
      }
    }
  }
  let hardWinter = false;

  // ---------- port i statki ----------
  const seaCol = (c) => tile[SEA * TW + c] === WATER && surf[c] >= SEA;
  function seaRun(sh) { // ile kolumn otwartego morza za brzegiem
    if (!sh || sh.wy < SEA - 1) return 0;
    let n = 0; while (n < 300 && seaCol(wrapC(sh.water + sh.dir * n))) n++;
    return n;
  }
  const ships = [];   // statki zawijające do portów (nie zapisywane)
  function shipTick(dt, now) {
    const sh = solar(H0);
    for (const hb of builds) {
      if (hb.kind !== 'harbor' || !done(hb) || ships.some((x) => x.harbor === hb)) continue;
      if (sh < 7 || sh > 16 || rnd() > dt / (3600 * 4)) continue;
      const c = campById(hb.owner), run = seaRun(c.shore); if (run < 40) continue;
      const dock = hb.col * T + 2 + hb.dir * 40, far = hb.col * T + 2 + hb.dir * Math.min(run - 4, 160) * T;
      ships.push({ harbor: hb, x: wrapX(far), far: wrapX(far), dock: wrapX(dock), dir: -hb.dir, phase: 'in', t: 0, steam: !!dev.power });
    }
    for (let i = ships.length - 1; i >= 0; i--) {
      const S = ships[i], sp = (S.steam ? 7 : 4) * dt;
      if (!builds.includes(S.harbor)) { ships.splice(i, 1); continue; }
      if (S.phase === 'in' || S.phase === 'out') {
        const tgt = S.phase === 'in' ? S.dock : S.far, d = dWrap(S.x, tgt);
        S.dir = Math.sign(d) || S.dir;
        if (Math.abs(d) <= sp) {
          S.x = tgt;
          if (S.phase === 'out') { ships.splice(i, 1); continue; }
          S.phase = 'dock'; S.t = 0;
          const c = campById(S.harbor.owner);   // handel z marynarzami
          c.stock.metal = (c.stock.metal || 0) + 2; c.stock.food += 6; if (c.stock.wood > 40) c.stock.wood -= 6;
          const txt = S.steam ? 'Do portu zawinął parowiec. Marynarze wyładowują metal i jedzenie, a zabierają drewno.' : 'Do portu zawinął żaglowiec z dalekich krain. Marynarze wymieniają metal i przyprawy na drewno i zboże.';
          if (!dev.statek) { dev.statek = now; moment(txt, S.harbor.col); } else rec('event', { text: txt });
        } else S.x = wrapX(S.x + Math.sign(d) * sp);
      } else if (S.phase === 'dock') { S.t += dt; if (S.t > 900) { S.phase = 'out'; S.dir = Math.sign(dWrap(S.x, S.far)) || 1; } }
    }
  }
  let seaRuns = null;
  function drawShip(x, wy, dir, t, steam) {
    const y = wy + Math.round(Math.sin(t * 1.6 + x * 0.05) * 0.6);
    const P = (c, dx, dy, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(dir > 0 ? x + dx : x - dx - w + 1, y + dy, w, h); };
    if (steam) {
      P('#2a2a34', -9, -2, 19, 2); P('#8a2a2a', -8, 0, 17, 1); P('#2a2a34', 10, -3, 1, 2);
      P('#e8e8ec', -6, -5, 10, 3); for (let k = -5; k < 4; k += 2) P('#3a4a6a', k, -4);
      P('#c03a2a', 0, -9, 2, 4); P('#1a1a1a', 0, -9, 2, 1);
      for (let i = 0; i < 4; i++) { const ph = (t * 0.5 + i / 4) % 1; ctx.fillStyle = `rgba(70,70,76,${(0.55 * (1 - ph)).toFixed(2)})`; const sx = (dir > 0 ? x : x - 1) - dir * Math.round(ph * 10); ctx.fillRect(sx, y - 11 - Math.round(ph * 9), 2 + Math.round(ph * 2), 2); }
    } else {
      P('#5a3a20', -8, -2, 17, 2); P('#4a2e18', -7, 0, 15, 1); P('#7a5030', -8, -3, 17, 1); P('#5a3a20', 9, -4, 1, 2);
      P('#6a4428', -8, -6, 4, 3);
      P('#4a3018', 0, -17, 1, 14);
      const bil = Math.sin(t * 0.8 + x * 0.1) > 0 ? 1 : 0;
      for (let k = 0; k < 10; k++) P(k % 3 ? '#f0ece0' : '#e2ddd0', 1, -15 + k, 3 + Math.floor(k / 2) + (k > 3 && k < 8 ? bil : 0), 1);
      for (let k = 0; k < 6; k++) P('#e8e4d8', -1 - Math.floor(k / 2), -12 + k, 1 + Math.floor(k / 2), 1);
      P('#c03a2a', 1, -18 + (Math.floor(t * 3) % 2), 3, 1);
    }
  }
  function drawShips(camX, camY, t) {
    const wy = SEA * T - camY;
    for (const S of ships) { const x = Math.round(sxOf(S.x, camX)); if (x > -30 && x < VW + 30) drawShip(x, wy, S.dir, t, S.steam); }
    if (!dev.boats) return;
    if (!seaRuns) { // dalekie statki płyną wzdłuż szerokich mórz
      seaRuns = [];
      let c0 = 0; while (c0 < TW && seaCol(c0)) c0++;
      for (let k = 0, run = 0, start = 0; k <= TW; k++) {
        const c = wrapC(c0 + k), w = k < TW && seaCol(c);
        if (w) { if (!run) start = c; run++; } else { if (run >= 90) seaRuns.push({ a: start, len: run }); run = 0; }
      }
    }
    seaRuns.forEach((r, i) => {
      const L = (r.len - 20) * T, u = (t * (dev.power ? 4 : 2.5) + hash(i, 9) * L * 2) % (2 * L), fw = u < L, pos = fw ? u : 2 * L - u;
      const x = Math.round(sxOf((r.a + 10) * T + pos, camX));
      if (x > -30 && x < VW + 30) drawShip(x, wy, fw ? 1 : -1, t, !!dev.power && i % 2 === 0);
    });
  }

  // ---------- święta: wesela, dożynki, pogrzeby ----------
  // zabawa trwa wieczorem (od zmierzchu do późnej nocy) w dniu, w którym ją zaplanowano
  function planParty(c, kind, a, b) { c.party = { kind, from: nowS(), a: a ? a.id : null, b: b ? b.id : null, names: a ? [a.name, b.name] : null }; }
  function partyOn(c) {
    const P = c.party; if (!P) return false;
    const sh = solar(H0), win = sh >= 18.7 && sh < 23.6, now = nowS();
    if (win && now - P.from < 30 * 3600) {
      if (!P.on) {
        P.on = true;
        const fw = !!dev.power;
        if (P.kind === 'wesele' && !dev.wesele && P.names) { dev.wesele = now; moment(`Wesele! ${P.names[0]} i ${P.names[1]} biorą ślub. Cała osada tańczy przy ognisku do późna.`, c.col); }
        else if (P.kind === 'dozynki' && !dev.dozynki) { dev.dozynki = now; moment('Dożynki! Plony zebrane, nad ogniskiem zawisł wieniec z kłosów, a mieszkańcy świętują do późnej nocy.', c.col); }
        else if (fw && !dev.fajerwerki) { dev.fajerwerki = now; moment('Nad osadą rozbłysły pierwsze fajerwerki. Dzieci nie mogą oderwać od nich oczu.', c.col); }
      }
      return true;
    }
    if (P.on || now - P.from > 30 * 3600) c.party = null;   // po zabawie albo gdy się nie odbyła
    return false;
  }
  function funeral(c, p, col) { // bliscy idą nad grób pożegnać zmarłą osobę
    if (endState || !c.settled) return;
    const kin = new Set([p.partner, p.father, p.mother]);
    for (const q of people) if (q.father === p.id || q.mother === p.id || (p.mother != null && q.mother === p.mother)) kin.add(q.id);
    const rest = residents(c).filter((q) => !kin.has(q.id)).sort(() => rnd() - 0.5).slice(0, 3);
    for (const q of rest) kin.add(q.id);
    c.funeral = { col, until: nowS() + 5 * 3600, kin: [...kin].filter((x) => x != null), name: p.name, id: p.id };
  }
  // ---------- handel: wóz z nadwyżką jedzie do osady, której tego brakuje, i wraca z czymś innym ----------
  const GOODS = { food: 'jedzeniem', wood: 'drewnem', stone: 'kamieniem', metal: 'metalem', coal: 'węglem', ore: 'rudą' };
  function tradeGood(from, to) {
    let best = null, bestD = 0;
    for (const k in GOODS) {
      const a = from.stock[k] || 0, b = to.stock[k] || 0, min = k === 'metal' ? 6 : k === 'ore' || k === 'coal' ? 10 : 20;
      if (a > min && a >= b * 2 + 6 && a - b > bestD) { best = k; bestD = a - b; }
    }
    return best ? { k: best, n: Math.min(8, Math.max(2, Math.floor(bestD / 3))) } : null;
  }
  function startTrade(p, c) {
    if (!c.settled || p.child || people.some((q) => q.home === c.id && q.state === 'trade')) return false;
    const others = camps.filter((o) => o !== c && o.settled && !o.abandoned && Math.abs(dWrap(c.col * T, o.col * T)) < 260 * T);
    for (const o of others.sort(() => rnd() - 0.5)) {
      const g = tradeGood(c, o); if (!g) continue;
      c.stock[g.k] -= g.n; p.cargo = { k: g.k, n: g.n, to: o.id, back: false }; p.state = 'trade';
      routeTo(p, o.col * T + rint(-10, 10), 0, false);
      return true;
    }
    return false;
  }
  function tradeArrive(p, c) {
    const g = p.cargo; if (!g) { p.state = 'idle'; return; }
    const o = campById(g.to);
    if (g.k) o.stock[g.k] = (o.stock[g.k] || 0) + g.n;
    if (g.back) { p.cargo = null; p.state = 'idle'; return; }
    const txt = `${fullName(p)} ${p.sex === 'K' ? 'przywiozła' : 'przywiózł'} wóz z ${GOODS[g.k]} do sąsiedniej osady.`;
    if (!dev.handel) { dev.handel = nowS(); moment(txt + ' Odtąd osady wymieniają się tym, czego im brakuje.', o.col); }
    rec('event', { text: txt, who: p.id });
    const r = tradeGood(o, c);   // w drodze powrotnej wiezie to, czego tam jest za dużo
    if (r) o.stock[r.k] -= r.n;
    p.cargo = { k: r ? r.k : null, n: r ? r.n : 0, to: c.id, back: true };
    routeTo(p, c.col * T + rint(-6, 6), 0, false);
  }
  // ---------- kłopoty: pożar chaty, susza, sroga zima ----------
  const WATER_ST = ['fetch', 'tohut', 'pour'];
  const drought = () => !!(weather.drought && nowS() < weather.drought);
  function waterSource(p, c) { // studnia w osadzie albo najbliższa woda
    const well = buildsOf(c, 'well').find(done);
    if (well) return well.col * T + 6;
    for (let d = 0; d < 70; d++) for (const sg of [1, -1]) { const col = wrapC(Math.floor(p.x / T) + sg * d); if (isWet(col)) return (col - sg * 2) * T + 2; }
    return null;
  }
  function goFetch(p, c, target) { // po wodę: do studni, potem z wiadrem do celu
    const src = waterSource(p, c);
    p.wjob = target; p.water = false;
    if (src == null) { p.water = true; p.state = 'tohut'; routeTo(p, target.x + rint(-6, 6), 0, false); return; }
    p.state = 'fetch'; routeTo(p, src + rint(-2, 2), 0, false);
  }
  function troubleTick(c, list, dt, now, sh) {
    if (!c.settled || c.abandoned || endState) { c.blaze = null; return; }
    // pożar: najczęściej w suche lato, tylko za dnia
    if (!c.blaze && sh >= 8 && sh < 15 && precipAt(c.col * T) < 0.2 && list.length >= 4 && rnd() < dt / (86400 * (drought() ? 1 : season === 1 ? 3 : 8))) {
      const hs = c.huts.filter((u) => u.progress >= 1 && !u.ruin && !u.burnt);
      if (hs.length) {
        const u = hs[rint(0, hs.length - 1)];
        c.blaze = { col: u.col, hp: 1 };
        const txt = 'W osadzie zapaliła się chata! Mieszkańcy biegną z wiadrami po wodę.';
        if (!dev.pozar) { dev.pozar = now; moment(txt, u.col); } else rec('event', { text: txt });
      }
    }
    if (c.blaze) {
      const B0 = c.blaze, u = c.huts.find((h) => h.col === B0.col);
      B0.hp += dt / 1100 - precipAt(c.col * T) * dt / 150;
      const end = (ok) => {
        c.blaze = null;
        for (const p of list) if (WATER_ST.includes(p.state) && p.wjob && p.wjob.fire) { p.state = 'idle'; p.route = []; p.water = false; p.wjob = null; }
        if (!u) return;
        if (ok) { u.soot = now; rec('event', { text: 'Pożar chaty ugaszono. Zostały tylko osmalone ściany.' }); if (!dev.ugaszony) { dev.ugaszony = now; moment('Pożar ugaszony! Wiadro za wiadrem mieszkańcy uratowali chatę. Na dachu zostały tylko czarne ślady.', u.col); } }
        else { u.progress = 0.3; u.burnt = true; u.soot = now; const txt = 'Chata spłonęła. Sąsiedzi przyjęli pogorzelców pod swój dach, a budowniczowie już zbierają drewno na nową.'; moment(txt, u.col); rec('event', { text: txt }); }
      };
      if (!u || B0.hp <= 0) end(true); else if (B0.hp >= 2.2) end(false);
    }
    // spalona chata: odbudowa
    for (const u of c.huts) {
      if (u.burnt && u.progress >= 1) delete u.burnt;
      if (u.burnt && !c.blaze && !c.buildJob && c.stock.wood >= 6) { c.stock.wood -= 6; c.buildJob = { col: u.col, hut: u }; }
    }
  }
  function worldTrouble(dt, now) {
    const yearNo = Math.floor((now - worldBorn) / 86400 / YEAR_DAYS);
    // susza latem (nie co roku)
    if (season === 1 && weather.droughtYear !== yearNo && yearPos > 0.3 && !endState) {
      weather.droughtYear = yearNo;
      if (rnd() < 0.4) {
        weather.drought = now + 86400 * (1.5 + rnd() * 2);
        const txt = 'Susza. Od wielu dni nie spadła ani kropla deszczu. Zboże więdnie, a mieszkańcy noszą wodę na pola.';
        if (!dev.susza) { dev.susza = now; moment(txt, camps[0].col + 30); } else rec('event', { text: txt });
      }
    }
    if (weather.drought && now >= weather.drought) { weather.drought = 0; rec('event', { text: 'Spadł deszcz. Susza minęła.' }); }
    // sroga zima
    if (season === 3 && weather.hardYear !== yearNo && !endState) {
      weather.hardYear = yearNo;
      if (rnd() < 0.35) {
        weather.hard = yearNo;
        const txt = 'Nadeszła sroga zima. Mróz ściska mocniej niż zwykle, ogniska pożerają drewno, a nocą słychać wilki.';
        if (!dev.srogazima) { dev.srogazima = now; moment(txt, camps[0].col); } else rec('event', { text: txt });
      }
    }
    hardWinter = season === 3 && weather.hard === yearNo;
  }
  function release(p, c) { // zostawia bieżącą pracę
    if (c.digBusy === p) c.digBusy = null;
    if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
    for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
    for (const s of builds) { if (s.who === p) s.who = null; if (s.tender === p) s.tender = null; }
  }

  let seedAcc = 0, pathAcc = 0;
  function simulate(dt) {
    if (worldOver) return;
    updateSeason(nowS()); weatherTick(dt, nowS());
    const h = solar(H0), night = h >= 21 || h < 5.5, evening = h >= 19 && h < 21, now = nowS();
    for (const p of people.slice()) {
      if (p.child && ageOf(p) >= CHILD_GROW_S) { p.child = false; rec('adult', { id: p.id }); }
      if (ageOf(p) >= p.life) { bury(p); continue; }
      const c = campOf(p);
      const storm = p.y <= surf[Math.floor(p.x / T)] * T + 2 && precipAt(c.col * T) > 0.6; // w ulewie chowają się (górnicy pod ziemią pracują dalej)
      if (p.state === 'trade') { /* wóz jedzie dalej */ }
      else if (c.blaze && !p.child && !isElder(p) && !p.hidden && p.state !== 'migrate' && p.y <= surf[Math.floor(p.x / T)] * T + 2) {
        if (!WATER_ST.includes(p.state) || !p.wjob || !p.wjob.fire) { release(p, c); p.carry = null; goFetch(p, c, { x: c.blaze.col * T + 2, fire: true }); }
      }
      else if (WATER_ST.includes(p.state) && p.wjob && !p.wjob.fl) { p.state = 'idle'; p.route = []; p.water = false; p.wjob = null; }
      else if (!storm && p.state !== 'migrate' && !p.hidden && c.settled && partyOn(c)) { // święto: tańczą przy ognisku, starsi patrzą
        if (!['dance', 'dancing', 'sit', 'sitting'].includes(p.state)) {
          release(p, c); p.carry = null;
          const el = isElder(p); p.state = el ? 'sit' : 'dance';
          routeTo(p, c.col * T + 2 + Math.round(Math.cos(p.sitAng) * (el ? 15 : 4 + (p.id % 4) * 2.5)), 0, false);
        }
        if (p.state === 'sitting') p.timer = 60;
      } else if ((night || evening || storm) && p.state !== 'migrate' && !(endState && endState.kind === 'powodz')) {
        if (!['home', 'rest'].includes(p.state)) {
          if (c.digBusy === p) c.digBusy = null;
          if (c.buildJob && c.buildJob.who === p) c.buildJob.who = null;
          for (const fl of c.fields) if (fl.worker === p) fl.worker = null;
          for (const s of builds) { if (s.who === p) s.who = null; if (s.tender === p) s.tender = null; }
          if (p.state === 'fishing') { if (c.boat && c.boat.who === p) c.boat.dur = Math.min(c.boat.dur, c.boat.t + 60); } // rybak wraca przed nocą
          else { p.state = 'home'; p.carry = null; routeTo(p, c.col * T + 2 + Math.round(Math.cos(p.sitAng) * 14), 0, false); }
        }
      } else if (p.state === 'rest' || p.state === 'home') p.state = 'idle';
      if (!move(p, dt)) {
        if (['chop', 'gather', 'dig', 'build', 'carry', 'home', 'migrate', 'visit', 'sow', 'harvest', 'fish', 'smelt', 'craft', 'garden', 'rodfish', 'sit', 'stroll', 'herd', 'dance', 'mourn', 'trade', 'fetch', 'tohut'].includes(p.state) || ((p.state === 'wander' || p.state === 'play') && p.timer <= 0)) arrive(p);
        else if (p.state === 'idle') pickJob(p);
        workTick(p, dt);
      }
    }
    animalTick(dt, night, now);
    shipTick(dt, now);
    if (worldBorn != null) worldTrouble(dt, now);
    for (const t of trees) if (t.felled && now > t.regrowAt) {
      // las odrasta w pobliżu wyciętego drzewa
      trees.splice(trees.indexOf(t), 1);
      if (at(t.col, surf[t.col]) === PATH && !nearCamp(t.col)) set(t.col, surf[t.col], GRASS);   // wydeptana ścieżka pod drzewem znów zarasta
      let col = t.col, k = 0; while (!okTree(col) && k++ < 60) col = wrapC(t.col + rint(-12, 12));
      if (okTree(col)) plantTree(col); break;
    }
    for (const b of bushes) if (b.berries <= 0 && now - b.empty > BERRY_REGROW_S && season !== 3 && !drought()) b.berries = 3;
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
      const alive = trees.filter((t) => !t.felled).length;
      for (let n = alive < TREES0 * 0.7 ? 3 : 1; n > 0 && alive < TREES0; n--) {
        for (let k = 0; k < 80; k++) { const col = rint(0, TW - 1), b = biomeOf[col]; if (!(b === B.LAS || (b === B.LAKA && rnd() < 0.3) || b === B.GORY)) continue;
          if (at(col, surf[col]) === PATH && traffic[col] < 150 && !nearCamp(col)) set(col, surf[col], GRASS);
          if (okTree(col)) { plantTree(col); break; } }
      }
    }
    if (worldBorn == null) worldBorn = now;
    endingTick(dt, now);
    for (const d of DEVS) if (!dev[d.id] && (!d.only || d.only === ENDING) && now - worldBorn >= d.day * 86400 && (people.length >= d.min || now - worldBorn >= d.day * 1.25 * 86400)) {
      dev[d.id] = now; moment(d.text, d.at ? d.at() : camps[0].col + 40); rec('event', { text: d.text });
      for (const p of people) if (!p.child && !isElder(p) && rnd() < 0.25) p.prof = null;   // część ludzi zmienia zajęcie
    }
    for (const c of camps) {
      const list = residents(c);
      c.socAcc = (c.socAcc || 0) + dt;
      if (c.settled && c.socAcc >= 600) { const k = c.socAcc; c.socAcc = 0; society(c, list, k, now); }
      for (const p of list) { p.ate += dt; if (p.ate >= EAT_EVERY_S) { p.ate = 0; if (c.stock.food > 0) c.stock.food--; } }
      if (c.settled && (night || evening)) { c.fireAcc += dt; if (c.fireAcc >= FIRE_WOOD_S / (season === 3 ? (hardWinter ? 3 : 2) : 1)) { c.fireAcc = 0; if (c.stock.wood > 0) c.stock.wood--; } }
      // zboże rośnie latem najszybciej, zimą wcale; deszcz pomaga
      for (const fl of c.fields) if (fl.planted && (fl.g || 0) < 1) fl.g = Math.min(1, (fl.g || 0) + dt / CROP_GROW_S * [1, 1.3, 0.8, 0][season] * (1 + precipAt(fl.col * T)) * (drought() && !(fl.wet > now) ? 0.3 : 1));
      troubleTick(c, list, dt, now, h);
      const yearNo = Math.floor((now - worldBorn) / 86400 / YEAR_DAYS);
      if (c.settled && !c.abandoned && season === 2 && yearPos > 0.56 && c.fields.length >= 2 && !c.party && c.harvestYear !== yearNo && !endState) { c.harvestYear = yearNo; planParty(c, 'dozynki'); rec('event', { text: 'W osadzie świętowano dożynki.' }); }
      if (c.funeral && now > c.funeral.until) c.funeral = null;
      if (look.snow > 0.6 && !c.snowman && c.settled && list.some((p) => p.child) && rnd() < dt / 7200) c.snowman = { col: wrapC(c.col + 12) };
      if (c.snowman && look.snow < 0.3) c.snowman = null;
      c.fireLit = c.settled && !c.abandoned && (c.stock.wood > 0 || !(night || evening));
      // opuszczona osada: chaty niszczeją w ruiny
      if (!list.length && c.settled) { c.empty += dt; if (c.empty > 86400 && !c.abandoned) { c.abandoned = true; for (const u of c.huts) u.ruin = true; moment('Ostatni mieszkańcy odeszli. Opuszczona osada powoli zamienia się w ruiny.', c.col); } } else c.empty = 0;
      foundNewCamp(c, list);
    }
  }

  // ---------- zapis świata ----------
  const SAVE_KEY = 'terrarium-swiat-v3';
  const b64 = { enc: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }, dec: (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0)) };
  function saveWorld() {
    if (TEST || worldOver) return;
    const data = {
      v: 3, seed: SEED, savedAt: simNow, real: Date.now(),
      tile: b64.enc(tile), wall: b64.enc(wall), traffic: Array.from(traffic, (v) => Math.round(v)),
      trees: trees.map((t) => ({ col: t.col, base: t.base, h: t.h, r: t.r, hp: t.hp, top: t.top, pine: t.pine, felled: !!t.felled, regrowAt: t.regrowAt || 0 })),
      bushes, dev, worldBorn, moments, firstDeath, weather, builds: builds.map(({ who, tender, ...s }) => s),
      camps: camps.map((c) => ({ ...c, buildJob: c.buildJob ? { col: c.buildJob.col, rebuild: !!c.buildJob.rebuild, totem: !!c.buildJob.totem, storey: !!c.buildJob.storey, bi: c.buildJob.struct ? builds.indexOf(c.buildJob.struct) : -1 } : null, digBusy: null, boat: null, fields: c.fields.map((fl) => ({ col: fl.col, planted: fl.planted, g: fl.g || 0 })) })),
      nextId, bornCount, nextWanderer, firsts: [firstBirth, firstPair, firstWanderer], endState,
      people: people.map((p) => ({ hidden: false, x: p.x, skin: p.skin, cloth: p.cloth, hair: p.hair, child: p.child, ate: p.ate, sitAng: p.sitAng, speed: p.speed, home: p.home, born: p.born, life: p.life, migrating: p.state === 'migrate',
        id: p.id, sex: p.sex, name: p.name, surname: p.surname, maiden: p.maiden, father: p.father, mother: p.mother, fatherName: p.fatherName, motherName: p.motherName, partner: p.partner, partnerName: p.partnerName, widowed: p.widowed, kids: p.kids, lastKid: p.lastKid, prof: p.prof, profs: p.profs, gen: p.gen, trait: p.trait, origin: p.origin, stat: p.stat })),
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.error('zapis', e); }
  }
  function loadWorld() {
    if (TEST) return null;
    let d; try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { d = null; }
    if (!d || d.v !== 3 || d.seed !== SEED) return null;
    const off = 0;
    tile.set(b64.dec(d.tile)); wall.set(b64.dec(d.wall)); d.traffic.forEach((v, i) => { traffic[i] = v; });
    trees.length = 0; trees.push(...d.trees);
    bushes.length = 0; bushes.push(...d.bushes);
    camps.length = 0; people.length = 0;
    {
    builds.length = 0; builds.push(...(d.builds || []));
      for (const q of d.camps) {
        const c = { ...q, lastBirth: q.lastBirth - off, founded: q.founded - off, lastFound: q.lastFound - off, digBusy: null };
        c.stock = { wood: 0, food: 0, stone: 0, ore: 0, metal: 0, coal: 0, gold: 0, crystal: 0, ...q.stock };
        const qb = q.buildJob;
        c.buildJob = !qb ? null : qb.bi >= 0 && builds[qb.bi] ? { struct: builds[qb.bi], col: qb.col } : { col: qb.col, hut: c.huts.find((u) => u.col === qb.col), rebuild: qb.rebuild, totem: qb.totem, storey: qb.storey };
        c.fields = (q.fields || []).map((fl) => ({ col: fl.col, planted: fl.planted ? fl.planted - off : 0, g: fl.g != null ? fl.g : fl.planted ? clamp((d.savedAt / 1000 - fl.planted) / CROP_GROW_S, 0, 1) : 0, worker: null }));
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
    nextId = d.nextId || nextId; bornCount = d.bornCount || 0; nextWanderer = d.nextWanderer || 0; endState = d.endState || null;
    [firstBirth, firstPair, firstWanderer] = d.firsts || [false, false, false];
    Object.assign(dev, d.dev || {}); for (const k in dev) dev[k] -= off;
    worldBorn = d.worldBorn != null ? d.worldBorn - off : (camps[0] ? camps[0].founded : null);
    moments.push(...(d.moments || [])); firstDeath = !!d.firstDeath;
    if (d.weather) { Object.assign(weather, d.weather); weather.nextWind -= off; weather.nextCell -= off; }
    simNow = d.savedAt;
    return d;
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
    [CACTUS]: [[70, 140, 70], [52, 116, 56], [92, 164, 86]], [BRIDGE]: [[150, 104, 60], [128, 88, 50], [168, 120, 72]],
    [COAL]: [[74, 72, 78], [52, 50, 56], [24, 22, 26]], [GOLD]: [[118, 108, 92], [96, 88, 76], [255, 214, 70]], [CRYSTAL]: [[70, 96, 126], [56, 80, 112], [150, 240, 255]],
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
        if (v === GRASS && py < 2) {
          const g = look.grass; c = hv < 0.2 ? g.map((k) => k * 0.86) : hv > 0.85 || (py === 0 && hash(X, 9) > 0.6) ? g.map((k) => Math.min(255, k * 1.14)) : g;
          if (py === 0 && hash(X, 13) < look.flowers * 0.1) c = FLOWERS[Math.floor(hash(X, 14) * 4)];
        }
        if (v === GRASS && py >= 2) c = hv < 0.5 ? PAL[DIRT][0] : PAL[DIRT][1];
        if (v === TRUNK) c = px === 0 || px === 3 ? p[1] : (py + tx) % 3 === 0 ? p[2] : p[0];
        if (v === LEAF) {
          const L = look.leaf; c = hv < 0.3 ? L.map((k) => k * 0.82) : hv > 0.8 ? L.map((k) => Math.min(255, k * 1.12)) : L;
          const hf = hash(X, 22); if (hf < look.fall * 0.45) c = hf < look.fall * 0.2 ? [196, 74, 40] : [224, 176, 52];
          if (hash(X, 23) < look.blossom * 0.3) c = [246, 206, 220];
          if (hv < 0.12 || hv > 0.12 + 0.88 * look.leafKeep) c = null;
        }
        if (v === PINE && hv < 0.12) c = null;
        if (v === BRIDGE) c = py === 3 ? [92, 62, 36] : px === 3 ? p[1] : p[0];
        if (v === CACTUS && (px === 0 || px === 3) && hv < 0.5) c = null;
        if (v === PATH && py >= 2) c = PAL[DIRT][0];
        if (v === SNOW && py >= 2 && hv < 0.4) c = PAL[STONE][0];
        if (c && SOLID.has(v)) {
          const edgeT = py === 0 && !SOLID.has(at(tx, ty - 1)), edgeL = px === 0 && !SOLID.has(at(tx - 1, ty)), edgeR = px === 3 && !SOLID.has(at(tx + 1, ty));
          if (edgeT && v !== GRASS && v !== PATH && v !== SNOW) c = c.map((k) => k * 1.15);
          if (edgeL || edgeR) c = c.map((k) => k * 0.8);
        }
        // śnieg na powierzchni (bez pustyni) i na koronach drzew
        if (c && look.snow > 0.02 && SOLID.has(v) && ty <= surf[tx] && !SOLID.has(at(tx, ty - 1)) && at(tx, ty - 1) !== WATER && biomeOf[tx] !== B.PUSTYNIA) {
          if ((py === 0 && hash(X, 41) < look.snow * 1.3) || (py === 1 && hash(X, 42) < (look.snow - 0.55) * 1.6)) c = hv < 0.3 ? [214, 224, 238] : [238, 243, 250];
        }
        if (c && (v === LEAF || v === PINE) && look.snow > 0.3 && py === 0 && at(tx, ty - 1) !== v && hash(X, 43) < look.snow * 0.8) c = [232, 238, 248];
      } else if (wall[ty * TW + tx] && v !== WATER) {
        const p = ty > surf[tx] + 8 ? WALLS : WALLC;
        c = hv < 0.5 ? p[0] : p[1];
        if (v === LADDER && (px === 0 || px === 3 || py === 1)) c = [150, 108, 62];
      }
      if (v === BUSH && Math.hypot(px - 1.5, py - 2) < 2.3) { c = hv < 0.25 ? (look.berries ? [196, 48, 70] : [92, 110, 52]) : hv < 0.5 ? [52, 120, 48] : [66, 138, 56]; if (py <= 1 && look.snow > 0.4) c = [234, 240, 248]; }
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
  function skyColors(h0) {
    const h = solar(h0);
    for (let i = 1; i < SKYC.length; i++) if (h <= SKYC[i][0]) { const t = (h - SKYC[i - 1][0]) / (SKYC[i][0] - SKYC[i - 1][0]); return [mixc(SKYC[i - 1][1], SKYC[i][1], t), mixc(SKYC[i - 1][2], SKYC[i][2], t)]; }
    return [SKYC[0][1], SKYC[0][2]];
  }
  const stars = Array.from({ length: 900 }, () => [rnd() * WPX, rnd() * 260, rnd()]);
  const clouds = Array.from({ length: 22 }, () => ({ x: rnd() * WPX, y: rint(40, 150), w: rint(16, 44), s: 1 + rnd() * 2.5 }));
  // ---------- tło: dalsze części krainy, na którą patrzysz ----------
  // udział każdej krainy w kolumnie (rozmyty, żeby tło przechodziło łagodnie między krainami)
  const BGW = (() => {
    const R = 22, raw = new Float32Array(5 * TW), out = new Float32Array(5 * TW);
    for (let c = 0; c < TW; c++) raw[biomeAt(c) * TW + c] = 1;
    for (let b = 0; b < 5; b++) for (let c = 0; c < TW; c++) { let n = 0; for (let d = -R; d <= R; d++) n += raw[b * TW + wrapC(c + d)]; out[b * TW + c] = n / (2 * R + 1); }
    return out;
  })();
  const n1 = (u, sd) => vnoise2(u, sd * 17.3);                     // gładki szum wzdłuż tła
  const tri = (u) => 1 - Math.abs(2 * (u - Math.floor(u)) - 1);   // ząbki (czubki drzew)
  const rid = (u, sd) => 1 - Math.abs(2 * n1(u, sd) - 1);          // grzbiety gór
  // warstwy tła: paralaksa, ile koloru nieba (oddalenie), linia śniegu; dla każdej krainy: wysokość nad horyzontem i kolor
  // (u = położenie w pikselach ekranu tej warstwy)
  const BG_LAYERS = [
    { par: 0.2, air: 0.42, snow: 92, b: [
      (u) => 36 + 18 * n1(u / 140, 1) + 6 * n1(u / 40, 2),                                   // łąka: łagodne wzgórza
      (u) => 38 + 18 * n1(u / 130, 3) + 4 * n1(u / 30, 4) + 2.5 * tri(u / 3),               // las: wzgórza porośnięte lasem
      (u) => 44 + 95 * rid(u / 170, 5) + 14 * n1(u / 45, 6),                                // góry: wysokie szczyty
      (u) => 22 + 20 * Math.pow(n1(u / 160, 7), 1.5) + 4 * n1(u / 50, 8),                                  // pustynia: płaskie wydmy
      (u) => Math.max(0, 46 * (n1(u / 150, 9) - 0.74)),                                     // morze: horyzont, czasem daleka wyspa
    ], col: [[66, 98, 106], [36, 66, 62], [80, 90, 110], [196, 150, 96], [72, 106, 140]] },
    { par: 0.45, air: 0.62, snow: 62, b: [
      (u) => 14 + 14 * n1(u / 80, 11) + 4 * n1(u / 22, 12),
      (u) => 14 + 9 * n1(u / 80, 13) + 4 + (2 + 4 * n1(Math.floor(u / 4), 14)) * tri(u / 4),   // las: korony drzew
      (u) => 24 + 62 * rid(u / 95, 15) + 8 * n1(u / 24, 16),
      (u) => 8 + 22 * Math.pow(n1(u / 70, 17), 1.6),                                          // pustynia: wydmy
      (u) => -14,
    ], col: [[58, 100, 60], [26, 62, 42], [94, 98, 108], [214, 170, 108], [72, 106, 140]] },
  ];
  let camFracX = 0, bgAcc = null, bgLastCam = 0, horW = null;   // tło płynie z nieobciętą kamerą

  function drawSky(camX, camY, t) {
    const BAND = 3;
    for (let bx = 0; bx < VW; bx += BAND) {
      const h = hourAtX(camX + bx); let [top, bot] = skyColors(h);
      const cl = cellAt(camX + bx)[0];
      if (cl > 0.02) { const gr = mixc([40, 44, 54], [140, 146, 158], sunAt(h)); top = mixc(top, gr, cl * 0.75); bot = mixc(bot, gr, cl * 0.6); }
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
    const camXf = camX + camFracX, ccol = wrapC(Math.floor((camXf + VW / 2) / T));
    const horT = Math.min(surf[ccol], SEA) * T;   // linia horyzontu: powierzchnia lądu albo wody w środku widoku, wygładzona
    horW = horW == null || Math.abs(horT - horW) > 300 ? horT : horW + (horT - horW) * 0.04;
    const hc = hourAtX(camX + VW / 2), cx = VW / 2, horizon = horW - camY;
    const R = Math.min(VW * 0.55, 420);
    const ang = (solar(hc) - 12) / 24 * 2 * Math.PI, overcast = cellAt(camX + VW / 2)[0] > 0.55;
    const sx = cx + Math.sin(ang) * R, sy = horizon - Math.cos(ang) * R * 0.85;
    if (sy < horizon + 10 && !overcast) { ctx.fillStyle = 'rgba(255,230,150,0.22)'; disc(sx, sy, 12); ctx.fillStyle = '#fff4c2'; disc(sx, sy, 7); }
    const mx = cx - Math.sin(ang) * R, my = horizon + Math.cos(ang) * R * 0.85;
    if (my < horizon + 10 && !overcast) { ctx.fillStyle = '#e8ecf4'; disc(mx, my, 5); ctx.fillStyle = rgb(skyColors(hc)[0], 0.9); disc(mx + 2, my - 1, 4); }
    // wzgórza w tle (paralaksa, z zawijaniem)
    if (bgAcc == null) bgAcc = camXf; else bgAcc += dWrap(bgLastCam, camXf);
    bgLastCam = camXf;
    const skyBot = skyColors(hc)[1], dark = 1 - sunAt(hc), wv = [0, 0, 0, 0, 0];
    for (const L of BG_LAYERS) {
      const mixA = L.air + 0.3 * dark * (1 - L.air), cols = L.col.map((c) => mixc(skyBot, c, mixA)), snowC = mixc(skyBot, [236, 240, 246], mixA);
      for (let x = 0; x < VW; x++) {
        const c = wrapC(Math.floor((camX + x) / T)), u = bgAcc * L.par + x - VW / 2;   // kraina z przodu, kształt z paralaksą
        let H = 0, r = 0, g = 0, bl = 0;
        for (let b = 0; b < 5; b++) { const w = BGW[b * TW + c]; wv[b] = w; if (w < 0.005) continue; H += w * L.b[b](u); const k = cols[b]; r += w * k[0]; g += w * k[1]; bl += w * k[2]; }
        const y = horizon - H, yi = Math.floor(y), cover = 1 - (y - yi);
        let snowRows = 0;
        if (wv[B.GORY] > 0.3 && H > L.snow) snowRows = Math.min(9, (H - L.snow) * 0.5) * wv[B.GORY];
        const base = `rgb(${r | 0},${g | 0},${bl | 0})`;
        ctx.fillStyle = base; ctx.fillRect(x, yi + 1, 1, VH);
        if (snowRows > 0.3) { ctx.fillStyle = rgb(snowC); ctx.fillRect(x, yi + 1, 1, Math.round(snowRows)); }
        ctx.fillStyle = snowRows > 0.3 ? rgb(snowC, cover) : `rgba(${r | 0},${g | 0},${bl | 0},${cover.toFixed(2)})`; ctx.fillRect(x, yi, 1, 1);   // górny piksel półprzezroczysty: płynny ruch
      }
    }
    // chmury
    for (const c of clouds) {
      c.x = wrapX(c.x + c.s * 0.02 * (0.4 + weather.wind * 3) * weather.dir);
      const x = wrapX(c.x - camX); if (x > VW + 50 && x < WPX - 50) continue;
      const xx = x > WPX - 50 ? x - WPX : x, h = hourAtX(camX + xx), dark = 1 - sunAt(h);
      ctx.fillStyle = rgb(mixc([255, 255, 255], skyColors(h)[0], 0.25 + 0.55 * dark), 0.85);
      const y = c.y - camY; ctx.fillRect(xx | 0, y, c.w, 4); ctx.fillRect((xx + 4) | 0, y - 3, c.w - 10, 3); ctx.fillRect((xx + 8) | 0, y - 5, Math.max(4, c.w - 22), 2);
    }
    // ciemne chmury deszczowe i burzowe
    for (const k of weather.cells) {
      const env = cellEnv(k) * k.str; if (env < 0.05) continue;
      for (let i = Math.floor((camX - 40) / 14) * 14; i <= camX + VW + 14; i += 14) {   // chmury nad całym niebem
        const x = i - camX, e = 1;
        const dark = 1 - sunAt(hourAtX(camX + x)), y = 46 + hash(wrapX(i) + 999, 3) * 26 - camY, w = 22 + Math.round(hash(wrapX(i) + 999, 4) * 18);
        ctx.fillStyle = rgb(mixc([150, 154, 164], [40, 44, 56], Math.min(1, dark * 0.7 + (k.storm ? 0.5 : 0.2))), 0.9 * env * e);
        ctx.fillRect(x | 0, y | 0, w, 6); ctx.fillRect((x + 4) | 0, (y - 4) | 0, w - 8, 4); ctx.fillRect((x + 9) | 0, (y - 7) | 0, Math.max(4, w - 20), 3);
      }
    }
  }
  function pline(x0, y0, x1, y1) { // linia z pikseli
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let k = 0; k < 300; k++) { ctx.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  function ring(x, y, r) { for (let a = 0; a < 24; a++) ctx.fillRect(Math.round(x + Math.cos(a / 24 * 6.283) * r), Math.round(y + Math.sin(a / 24 * 6.283) * r), 1, 1); }
  function disc(x, y, r) { for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); ctx.fillRect(Math.round(x - w), Math.round(y + dy), w * 2 + 1, 1); } }

  // ---------- rysowanie obiektów ----------
  const sxOf = (x, camX) => { let s = wrapX(x - camX); if (s > WPX - 40) s -= WPX; return s; };
  function drawWater(camX, camY, t) {
    const c0 = Math.floor(camX / T) - 1, n = Math.ceil(VW / T) + 2;
    for (let k = 0; k < n; k++) {
      const c = wrapC(c0 + k), sx = (c0 + k) * T - camX;
      for (let y = 0; y < TH; y++) if (tile[y * TW + c] === WATER) {
        const top = y === 0 || tile[(y - 1) * TW + c] !== WATER, depth = y - SEA;
        const ice = top && look.ice > 0.5 && c > lakeA - 4 && c < lakeB + 4;   // jezioro zamarza, morze nie
        ctx.fillStyle = ice ? (hash(c, y) < 0.15 ? 'rgba(180,205,228,0.97)' : 'rgba(214,232,246,0.97)') : top ? 'rgba(150,200,240,0.75)' : `rgba(${Math.max(10, 40 - depth * 2)},${Math.max(40, 96 - depth * 3)},${Math.max(90, 160 - depth * 3)},0.7)`;
        ctx.fillRect(sx, y * T - camY, T, T);
        if (top && !ice && Math.sin(t * 2 + c * 0.9) > 0.7) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(sx + 1, y * T - camY, 2, 1); }
      }
    }
  }
  // potok z wodospadami (więcej wody po deszczu i przy roztopach)
  function drawCreek(camX, camY, t) {
    if (!creek) return;
    const fl = weather.flow, ice = look.ice > 0.5;
    for (let c = creek.a; c <= creek.b; c++) {
      const x = Math.round(sxOf(c * T, camX)); if (x < -8 || x > VW + 8) continue;
      const y = surf[c] * T - camY;
      ctx.fillStyle = ice ? '#cfe2f0' : '#4a8ad0'; ctx.fillRect(x, y - 1, T, 1);
      if (fl > 0.75 && !ice) { ctx.fillStyle = 'rgba(74,138,208,0.7)'; ctx.fillRect(x, y - 2, T, 1); }
      if (!ice && (c * 5 + Math.floor(t * 8 * (0.3 + fl))) % 6 === 0) { ctx.fillStyle = '#d8ecff'; ctx.fillRect(x + 1, y - 1, 2, 1); }
      if (c < creek.b && surf[c + 1] < surf[c]) { // wodospad na stopniu
        const yt = surf[c + 1] * T - 1 - camY, w = fl > 0.7 ? 2 : 1;
        ctx.fillStyle = ice ? '#dbe8f2' : 'rgba(120,180,240,0.85)'; ctx.fillRect(x + T - w, yt, w, y - yt);
        if (!ice) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + T - 1, yt + ((Math.floor(t * 12) + c) % Math.max(1, y - yt)), 1, 1); }
      }
    }
  }
  // deszcz, śnieg, spadające liście i błyskawice
  const drops = Array.from({ length: 500 }, () => ({ x: Math.random() * 900, y: Math.random() * 500, k: Math.random(), v: 0.7 + Math.random() * 0.6 }));
  let flash = 0, bolt = null;
  let wCamX = null, wCamY = 0;
  function drawWeather(camX, camY, dt) {
    const W = weather, wind = W.wind * W.dir;
    // krople i płatki należą do świata: gdy kamera się przesuwa, zostają na swoim miejscu
    const mx = wCamX == null ? 0 : dWrap(wCamX, camX), my = wCamX == null ? 0 : camY - wCamY;
    wCamX = camX; wCamY = camY;
    const SW = VW + 24, SH = VH + 40;
    if (mx || my) {
      for (const d of drops) { d.x = ((d.x - mx + 12) % SW + SW) % SW - 12; d.y = ((d.y - my + 40) % SH + SH) % SH - 40; }
      if (bolt) for (const b of bolt) { b[0] -= mx; b[2] -= mx; b[1] -= my; b[3] -= my; }
    }
    for (const d of drops) {
      const wx = camX + d.x, inten = precipAt(wx), snow = snowsAt(wx);
      const leaf = inten < 0.05 && season === 2 && look.fall > 0.3 && W.wind > 0.25 && d.k < 0.04;
      d.y += (snow || leaf ? 12 + 6 * d.v : 140 * d.v) * dt;
      d.x += wind * (snow || leaf ? 18 : 30) * dt + (leaf ? Math.sin(d.y * 0.2) * 0.3 : 0);
      const gy = groundY(colAtX(wx)) - camY;
      if (d.y > gy || d.y > VH || d.x < -12 || d.x > VW + 12) { d.y = -2 - Math.random() * 30; d.x = Math.random() * (VW + 20) - 10; continue; }
      if (inten > 0.05 + d.k * 0.95) {
        if (snow) { ctx.fillStyle = 'rgba(248,250,255,0.9)'; ctx.fillRect(d.x | 0, d.y | 0, 1, 1); }
        else { ctx.fillStyle = 'rgba(176,196,226,0.5)'; ctx.fillRect(d.x | 0, d.y | 0, 1, 3); }
      } else if (leaf) { ctx.fillStyle = d.v > 1 ? '#d88a34' : '#b8542a'; ctx.fillRect(d.x | 0, d.y | 0, 1, 1); }
    }
    flash = Math.max(0, flash - dt);
    const storm = W.cells.find((k) => k.storm);
    if (storm && cellAt(0)[0] > 0.6 && Math.random() < dt * 0.06) {
      const x = Math.random() * VW;
      if (x > 0 && x < VW) {
        flash = 0.35; bolt = [];
        let bx = x, by = 50 - camY; const gy = groundY(colAtX(camX + x)) - camY;
        for (let k = 0; k < 60 && by < gy; k++) { const nx = bx + (Math.random() - 0.5) * 8, ny = Math.min(gy, by + 4 + Math.random() * 8); bolt.push([bx, by, nx, ny]); bx = nx; by = ny; }
      }
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(230,235,255,${flash * 0.5})`; ctx.fillRect(0, 0, VW, VH);
      if (bolt && flash > 0.15) { ctx.fillStyle = '#ffffff'; for (const [a, b, c2, d2] of bolt) pline(a, b, c2, d2); }
    }
  }
  function drawSnowman(c, camX, camY) {
    if (!c.snowman) return;
    const x = Math.round(sxOf(c.snowman.col * T + 2, camX)), y = groundY(c.snowman.col) - camY;
    if (x < -10 || x > VW + 10) return;
    ctx.fillStyle = '#eef3fa'; disc(x, y - 3, 3); disc(x, y - 8, 2); disc(x, y - 12, 2);
    ctx.fillStyle = '#222'; ctx.fillRect(x - 1, y - 13, 1, 1); ctx.fillRect(x + 1, y - 13, 1, 1); ctx.fillRect(x - 2, y - 15, 5, 1); ctx.fillRect(x - 1, y - 17, 3, 2);
    ctx.fillStyle = '#f08030'; ctx.fillRect(x + 1, y - 12, 2, 1);
  }
  function smoke(x, y, t, seed, n = 4) { // dym z komina, znoszony przez wiatr
    for (let i = 0; i < n; i++) {
      const a = (t * 0.35 + i / n + hash(seed, i)) % 1;
      ctx.fillStyle = `rgba(190,190,198,${0.55 * (1 - a)})`;
      ctx.fillRect(Math.round(x + weather.wind * weather.dir * a * 14 + Math.sin(a * 6 + i) * 1.5), Math.round(y - a * 16), 2, 2);
    }
  }
  function scaffold(x0, y0, w, prog) {
    const h = 4 + Math.round(12 * prog), b = Math.round(8 * prog);
    ctx.fillStyle = '#8a8a90'; ctx.fillRect(x0 + 1, y0 - b - 1, w - 2, b);
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x0, y0 - h, 1, h); ctx.fillRect(x0 + w - 1, y0 - h, 1, h); ctx.fillRect(x0, y0 - h, w, 1);
  }
  // zapasy osady: stos drewna przy ognisku, kamień, ruda i sztaby metalu
  function drawStock(c, camX, camY) {
    if (!c.settled || c.abandoned) return;
    const x0 = Math.round(sxOf((c.col - 5) * T, camX)), y0 = groundY(c.col - 4) - camY;
    if (x0 < -40 || x0 > VW + 40) return;
    const logs = Math.min(12, Math.ceil(c.stock.wood / 3));
    for (let i = 0; i < logs; i++) { const row = Math.floor(i / 3), x = x0 + (i % 3) * 4 + (row % 2) * 2, y = y0 - 2 - row * 2; ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x, y, 4, 2); ctx.fillStyle = '#c8986a'; ctx.fillRect(x, y, 1, 1); }
    const sx = Math.round(sxOf(c.col * T + 16, camX)), sy = groundY(c.col + 4) - camY, st = Math.min(6, Math.ceil((c.stock.stone || 0) / 4));
    for (let i = 0; i < st; i++) { ctx.fillStyle = i % 2 ? '#8a8a92' : '#9e9ea6'; ctx.fillRect(sx + (i % 2) * 3, sy - 2 - Math.floor(i / 2) * 2, 3, 2); }
    if (c.stock.ore > 0) { ctx.fillStyle = '#d8b850'; ctx.fillRect(sx + 1, sy - 3 - Math.floor(st / 2) * 2, 2, 1); }
    for (let i = 0; i < Math.min(4, c.stock.metal || 0); i++) { ctx.fillStyle = '#c4ccd6'; ctx.fillRect(sx - 4, sy - 1 - i, 3, 1); }
    for (let i = 0; i < Math.min(5, Math.ceil((c.stock.coal || 0) / 3)); i++) { ctx.fillStyle = i % 2 ? '#2a282c' : '#3a383e'; ctx.fillRect(sx + 7 + (i % 3) * 2, sy - 2 - Math.floor(i / 3) * 2, 2, 2); }
    if (c.stock.gold > 0) { ctx.fillStyle = '#ffd646'; ctx.fillRect(sx + 7, sy - 5, 2, 1); }
    if (c.stock.crystal > 0) { ctx.fillStyle = '#96f0ff'; ctx.fillRect(sx + 10, sy - 6, 1, 2); }
  }
  function drawBridge(s, camX, camY) {
    const n = spanLen(s);
    for (let k = 1; k <= n; k++) {
      if (!(k <= s.L || k > n - s.R)) continue;
      const cc = wrapC(s.a + k), x = Math.round(sxOf(cc * T, camX)); if (x < -6 || x > VW + 6) continue;
      const y = s.row * T - camY;
      ctx.fillStyle = '#7a5434'; ctx.fillRect(x, y - 4, T, 1); if (k % 2 === 0) ctx.fillRect(x, y - 4, 1, 4);
      if (k % 5 === 2) { ctx.fillStyle = dev.stone ? '#7c7c84' : '#5a3e26'; ctx.fillRect(x + 1, y + T, 2, Math.max(0, surf[cc] * T - (s.row + 1) * T)); }
    }
  }
  // linie elektryczne od elektrowni do osady
  // rakieta: wieża startowa, kadłub rosnący w czasie budowy, start z ogniem i dymem
  const rocketAlt = (s) => (s.launched ? 0.5 * ROCKET_A * Math.pow(nowS() - s.launched, 2) : 0);
  function drawRocket(s, camX, camY, t) {
    const x = Math.round(sxOf(s.col * T + 2, camX)), gy = groundY(s.col) - camY;
    if (x < -60 || x > VW + 60) return;
    ctx.fillStyle = '#5a5a62'; ctx.fillRect(x - 10, gy - 2, 21, 2);
    ctx.fillStyle = '#7a6a4a'; ctx.fillRect(x + 7, gy - 32, 1, 30); for (let k = 0; k < 6; k++) ctx.fillRect(x + 5, gy - 6 - k * 5, 3, 1);
    const H = 26, alt = Math.round(rocketAlt(s)), hb = done(s) ? H : Math.max(1, Math.floor(H * s.progress)), bot = gy - 2 - alt;
    if (s.progress < 1) scaffold(x - 9, gy, 19, s.progress);
    if (bot < -400) return;
    ctx.fillStyle = '#e8e8ee'; ctx.fillRect(x - 2, bot - hb, 5, hb);
    ctx.fillStyle = '#c8c8d0'; ctx.fillRect(x + 2, bot - hb, 1, hb);
    if (done(s)) {
      ctx.fillStyle = '#c03a2a'; ctx.fillRect(x - 1, bot - hb - 2, 3, 2); ctx.fillRect(x, bot - hb - 4, 1, 2);
      ctx.fillRect(x - 4, bot - 6, 2, 6); ctx.fillRect(x + 3, bot - 6, 2, 6);
      ctx.fillStyle = '#6ac8ff'; ctx.fillRect(x, bot - hb + 6, 1, 2);
    }
    if (s.launched) {
      const f = Math.floor(t * 12) % 3;
      for (let i = 0; i < 6 + f * 2; i++) { ctx.fillStyle = i < 2 ? '#fff6c0' : i < 5 ? '#ffb040' : '#e05a20'; ctx.fillRect(x - 1 + ((i + f) % 3), bot + i, 1, 1); }
      const since = nowS() - s.launched;
      if (since < 1200) for (let k = 0; k < 14; k++) { // dym przy wyrzutni i smuga za rakietą
        const a = (k * 37 % 100) / 100, sy = gy - 3 - (alt * a), sz = 3 + k % 4 + since / 200;
        ctx.fillStyle = `rgba(220,220,226,${0.5 * (1 - since / 1200) * (1 - a * 0.6)})`;
        ctx.fillRect(Math.round(x - sz / 2 + Math.sin(k * 1.7 + t) * (2 + a * 6)), Math.round(sy), Math.round(sz), Math.round(sz * 0.7));
      }
    } else if (s.launchAt) { ctx.fillStyle = 'rgba(240,240,244,0.6)'; ctx.fillRect(x - 4 + Math.floor(t * 3) % 3, gy - 4, 3, 2); }
  }
  // niebo po odkryciu lotów: balony nad osadami i samolot okrążający świat
  function drawSkyThings(camX, camY, t) {
    if (!dev.flight) return;
    const night = sunAt(H0) < 0.3, live = camps.filter((c) => c.settled && !c.abandoned).slice(0, 2), topY = minSurf * T - camY;
    live.forEach((c, i) => {
      const x = Math.round(sxOf(wrapX(c.col * T + (i ? -1 : 1) * t * 1.1 + i * 300), camX)), y = Math.round(topY - 34 - i * 14 + Math.sin(t * 0.4 + i) * 3);
      if (x < -20 || x > VW + 20) return;
      const cols = i ? ['#3a6aa8', '#f0d060'] : ['#c03a2a', '#f0e0c0'];
      for (let r = 0; r < 9; r++) { const w = [3, 5, 7, 7, 7, 7, 5, 3, 1][r]; for (let k = 0; k < w; k++) { ctx.fillStyle = cols[(k + (r > 6 ? 1 : 0)) % 2]; ctx.fillRect(x - (w >> 1) + k, y + r, 1, 1); } }
      ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x - 2, y + 9, 1, 3); ctx.fillRect(x + 2, y + 9, 1, 3); ctx.fillStyle = '#8a5a32'; ctx.fillRect(x - 2, y + 12, 5, 2);
      if (night || Math.floor(t * 2) % 7 === 0) { ctx.fillStyle = '#ffb040'; ctx.fillRect(x, y + 9, 1, 1); }
    });
    if (nowS() - dev.flight > 86400) { // samolot
      const px = wrapX(t * 22 + 700), x = Math.round(sxOf(px, camX)), y = Math.round(topY - 58 + Math.sin(t * 0.2) * 4);
      if (x > -30 && x < VW + 30) {
        ctx.fillStyle = 'rgba(240,240,250,0.35)'; ctx.fillRect(x - 40, y + 1, 32, 1);
        ctx.fillStyle = '#d8d8e0'; ctx.fillRect(x - 6, y, 10, 2); ctx.fillStyle = '#c03a2a'; ctx.fillRect(x - 2, y - 2, 3, 1); ctx.fillRect(x - 2, y + 2, 3, 1); ctx.fillRect(x - 7, y - 2, 1, 2);
        ctx.fillStyle = Math.floor(t * 20) % 2 ? '#3a3a3a' : '#9a9aa2'; ctx.fillRect(x + 4, y - 1, 1, 4);
        if (night) { ctx.fillStyle = Math.floor(t * 2) % 2 ? '#ff4040' : '#40ff60'; ctx.fillRect(x - 2, y - 2, 1, 1); }
      }
    }
  }
  // metro: tory w tunelu i kolejka jeżdżąca tam i z powrotem
  function drawMetro(s, camX, camY, t) {
    const y = s.row * T - camY - 1, n = s.cut;
    for (let k = 0; k <= n; k++) {
      const x = Math.round(sxOf(wrapC(s.a + s.dir * k) * T, camX));
      if (x < -8 || x > VW + 8) continue;
      ctx.fillStyle = '#3a2a1e'; ctx.fillRect(x, y, T, 1); ctx.fillStyle = '#8a8a96'; ctx.fillRect(x, y - 1, T, 1);
      if (k % 8 === 4 && done(s)) { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x + 1, y - 7, 1, 1); }
    }
    if (!done(s)) return;
    const L = s.len * T, period = L / 9, ph = (t % (2 * period)) / period, pos = ph < 1 ? ph : 2 - ph;   // ok. 9 px/s
    const hx = sxOf(s.a * T + s.dir * pos * L, camX);
    for (let k = 0; k < 3; k++) {
      const x = Math.round(hx - s.dir * k * 8 * (ph < 1 ? 1 : -1) - 3);
      if (x < -10 || x > VW + 10) continue;
      ctx.fillStyle = k === 0 ? '#c03a2a' : '#d8d0c0'; ctx.fillRect(x, y - 6, 7, 5);
      ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x + 1, y - 5, 2, 2); ctx.fillRect(x + 4, y - 5, 2, 2);
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x + 5, y - 1, 1, 1);
    }
  }
  function drawWires(camX, camY) {
    for (const s of builds) {
      if (!done(s) || (s.kind !== 'turbine' && s.kind !== 'hydro')) continue;
      const c = campById(s.owner), from = s.kind === 'hydro' ? s.col - 6 : s.col - 2, to = c.col + 10;
      const d = Math.round(dWrap(from * T, to * T) / T), n = Math.max(1, Math.round(Math.abs(d) / 12));
      let px = null, py = null;
      for (let i = 0; i <= n; i++) {
        const col = wrapC(from + Math.round(d * i / n)), x = Math.round(sxOf(col * T + 2, camX)), y = groundY(col) - camY - 12;
        if (x > -60 && x < VW + 60) { ctx.fillStyle = '#4a3a2c'; ctx.fillRect(x, y, 1, 12); ctx.fillRect(x - 1, y, 3, 1); }
        if (px != null && Math.abs(x - px) < 200 && Math.max(x, px) > -10 && Math.min(x, px) < VW + 10) { ctx.fillStyle = 'rgba(30,30,34,0.8)'; const mx = (px + x) / 2, my = Math.max(py, y) + 3; pline(px, py, mx, my); pline(mx, my, x, y); }
        px = x; py = y;
      }
    }
  }
  function drawCraft(s, x, y, camX, camY, t) {
    const pr = s.progress, R = (c, x0, y0, w, h) => { ctx.fillStyle = c; ctx.fillRect(x0, y0, w, h); };
    const wood = '#8a5a32', dark = '#5a3a1e', stone = '#9a9aa2';
    if (pr < 1 && s.kind !== 'pier' && s.kind !== 'fence') { // budowa: rosnący stosik materiału i rama
      const h = 1 + Math.round(pr * (BUILD[s.kind].w ? 10 : 5));
      R(s.kind === 'statue' || s.kind === 'well' ? stone : wood, x - 2, y - 1, 5, 1); R(dark, x - 2, y - h, 1, h); R(dark, x + 2, y - h, 1, h);
      return;
    }
    const snow = look.snow > 0.5;
    switch (s.kind) {
      case 'bench': R(wood, x - 3, y - 3, 7, 1); R(dark, x - 3, y - 2, 1, 2); R(dark, x + 3, y - 2, 1, 2); R(dark, x - 3, y - 5, 1, 2); R(wood, x - 3, y - 5, 4, 1); break;
      case 'flowers': {
        R('#6a4a2c', x - 2, y - 1, 6, 1);
        if (season < 3 && !snow) for (let i = 0; i < 3; i++) { const fx = x - 2 + i * 2, sw = Math.sin(t * 1.3 + i + s.col) > 0.7 ? 1 : 0; R('#4a8a3a', fx, y - 3, 1, 2); R(['#e04a6a', '#f0d040', '#b060e0'][(i + s.col) % 3], fx + sw, y - 4, 1, 1); }
        break;
      }
      case 'garden': {
        R('#5a3a22', x - 3, y - 1, 8, 1); R(dark, x - 4, y - 2, 1, 2); R(dark, x + 5, y - 2, 1, 2);
        if (season < 3 && !snow) for (let i = 0; i < 4; i++) { const big = season >= 1; R(i % 2 ? '#5aa040' : '#3a8a3a', x - 3 + i * 2, y - (big ? 3 : 2), big ? 2 : 1, big ? 2 : 1); if (season === 2 && i % 2 === 0) R('#e07a20', x - 3 + i * 2, y - 1, 1, 1); }
        break;
      }
      case 'well': {
        for (let i = 0; i < 7; i++) R(i % 2 ? stone : '#8a8a92', x - 3 + i, y - 3, 1, 3);
        R('#2a3a5a', x - 2, y - 3, 5, 1); R(dark, x - 3, y - 9, 1, 6); R(dark, x + 3, y - 9, 1, 6); R('#a04a2a', x - 4, y - 10, 9, 1); R('#a04a2a', x - 3, y - 11, 7, 1);
        R('#c8b890', x, y - 9, 1, 3); R('#6a6a72', x - 1, y - 6, 3, 2);
        break;
      }
      case 'shed': {
        const x0 = x - 6; R(dark, x0, y - 8, 1, 8); R(dark, x0 + 11, y - 7, 1, 7); R('#4a3020', x0 + 1, y - 7, 10, 7);
        for (let rw = 0; rw < 3; rw++) for (let k = 0; k < 3; k++) { R('#7a4e2c', x0 + 1 + k * 3 + (rw % 2), y - 2 - rw * 2, 3, 2); R('#c8986a', x0 + 1 + k * 3 + (rw % 2), y - 2 - rw * 2, 1, 1); }
        R(snow ? '#e8eef4' : '#6a4a2a', x0 - 1, y - 9, 14, 1); R(snow ? '#e8eef4' : '#6a4a2a', x0, y - 8, 12, 1);
        break;
      }
      case 'fence': {
        const pr2 = s.progress;
        for (const end of [s.a, s.b]) { const ex = Math.round(sxOf(end * T + 2, camX)), ey = groundY(end) - camY; if (pr2 < 1 && end === s.b) continue; R(dark, ex - 3, ey - 4, 1, 4); R(dark, ex, ey - 4, 1, 4); R(dark, ex + 3, ey - 4, 1, 4); R(wood, ex - 3, ey - 3, 7, 1); R(wood, ex - 3, ey - 1, 7, 1); }
        break;
      }
      case 'scarecrow': {
        R(dark, x, y - 9, 1, 9); R(wood, x - 3, y - 7, 7, 1); R('#a04a2a', x - 1, y - 7, 3, 3); R('#e8c890', x - 1, y - 10, 3, 2); R('#3a3020', x - 2, y - 11, 5, 1); R('#3a3020', x - 1, y - 12, 3, 1);
        if (Math.sin(t * 2 + s.col) > 0.6) R('#e8c890', x + 3, y - 8, 1, 1);
        break;
      }
      case 'sign': R(dark, x, y - 7, 1, 7); R(wood, x - 2, y - 7, 6, 2); R(wood, x + 4, y - 6, 1, 1); R('#d8c8a0', x - 1, y - 6, 4, 1); break;
      case 'harbor': { // nabrzeże z dźwigiem, magazyn na lądzie
        const wyy = (s.wy || SEA) * T - camY, dir = s.dir || 1, P = (c, dx, dy, w, h) => R(c, dir > 0 ? x + dx : x - dx - w + 1, dy, w, h);
        for (let k = 0; k < 30; k++) { P(k % 4 ? wood : '#a07040', k, wyy - 3, 1, 2); if (k % 5 === 4) P(dark, k, wyy - 1, 1, 6); }
        P('#7a5030', -14, y - 8, 11, 8); P(snow ? '#e8eef4' : '#a04a2a', -15, y - 9, 13, 1); P(snow ? '#e8eef4' : '#a04a2a', -14, y - 10, 11, 1); P('#3a2618', -10, y - 5, 3, 5);
        P(dark, 8, wyy - 17, 1, 14); P(dark, 8, wyy - 17, 12, 1); P('#c8c0b0', 18, wyy - 16, 1, 6 + Math.round(Math.sin(t * 0.7) * 2)); P('#6a6a72', 17, wyy - 10 + Math.round(Math.sin(t * 0.7) * 2), 3, 1);
        P('#8a5a32', 2, wyy - 5, 2, 2); P('#6a7a4a', 4, wyy - 5, 2, 2); P('#8a5a32', 3, wyy - 7, 2, 2); P('#9a9aa2', 23, wyy - 5, 2, 2);
        if (powerOn()) P('#fff2c4', 29, wyy - 7, 1, 1), P(dark, 29, wyy - 6, 1, 3);
        break;
      }
      case 'pier': {
        if (builds.some((b) => b.kind === 'harbor' && b.owner === s.owner && done(b))) break;   // pomost przebudowany na port
        const wyy = (s.wy || SEA) * T - camY, len = Math.round(18 * pr), dir = s.dir || 1;
        for (let k = 0; k < len; k++) { const px = x + dir * k; R(k % 3 ? wood : '#a07040', px, wyy - 2, 1, 1); if (k % 6 === 5) R(dark, px, wyy - 1, 1, 4); }
        break;
      }
      case 'lookout': {
        R(dark, x - 3, y - 20, 1, 20); R(dark, x + 3, y - 20, 1, 20); for (let k = 0; k < 4; k++) R(wood, x - 3, y - 4 - k * 4, 7, 1);
        R(wood, x - 4, y - 20, 9, 1); R(dark, x - 4, y - 23, 1, 3); R(dark, x + 4, y - 23, 1, 3); R('#a04a2a', x - 5, y - 24, 11, 1); R('#a04a2a', x - 3, y - 25, 7, 1);
        R('#c03a2a', x + 1, y - 29 + (Math.sin(t * 3) > 0 ? 0 : 1), 3, 1); R(dark, x, y - 29, 1, 4);
        break;
      }
      case 'pen': {
        R('#c8a860', x - 8, y - 1, 17, 1);
        for (let k = -9; k <= 9; k += 3) R(dark, x + k, y - 5, 1, 5);
        R(wood, x - 9, y - 4, 19, 1); R(wood, x - 9, y - 2, 19, 1);
        R('#7a4e2c', x + 11, y - 5, 5, 5); R(snow ? '#e8eef4' : '#a04a2a', x + 10, y - 6, 7, 1); R(snow ? '#e8eef4' : '#a04a2a', x + 11, y - 7, 5, 1); R('#2a1a10', x + 13, y - 2, 1, 2);
        R('#d8c070', x - 13, y - 3, 3, 3); R('#e8d080', x - 12, y - 4, 1, 1);
        break;
      }
      case 'statue': {
        R('#7a7a82', x - 3, y - 3, 7, 3); R('#8a8a92', x - 2, y - 4, 5, 1);
        R('#a8a8b0', x - 1, y - 11, 3, 7); R('#b8b8c0', x - 1, y - 13, 3, 2); R('#a8a8b0', x + 2, y - 10, 1, 3);
        break;
      }
    }
  }
  function drawFeast(c, camX, camY, t) {
    const R = (col, x0, y0, w, h) => { ctx.fillStyle = col; ctx.fillRect(x0, y0, w, h); };
    if (c.funeral && nowS() < c.funeral.until) { // znicz i kwiaty na świeżym grobie
      const x = Math.round(sxOf(c.funeral.col * T + 2, camX)), y = groundY(c.funeral.col) - camY;
      if (x > -10 && x < VW + 10) { R('#c03a3a', x + 3, y - 2, 1, 2); R(Math.sin(t * 9) > 0 ? '#ffd060' : '#ff9a30', x + 3, y - 3, 1, 1); R('#e8e070', x - 3, y - 1, 1, 1); R('#f4f4f4', x - 2, y - 1, 1, 1); }
    }
    const P = c.party; if (!P) return;
    const x0 = Math.round(sxOf((c.col - 13) * T + 2, camX)), x1 = Math.round(sxOf((c.col + 15) * T + 2, camX));
    if (x1 < -10 || x0 > VW + 10 || x1 < x0) return;
    const ya = groundY(c.col - 13) - camY, yb = groundY(c.col + 15) - camY, top = Math.min(ya, yb) - 16;
    R('#5a3a1e', x0, top, 1, ya - top); R('#5a3a1e', x1, top, 1, yb - top);
    const cols = P.kind === 'wesele' ? ['#f4f4f8', '#e04a6a'] : ['#e8c030', '#c03a2a', '#3a8a3a'];
    for (let x = x0 + 1; x < x1; x++) { // girlanda z chorągiewkami
      const u = (x - x0) / (x1 - x0), sag = Math.round(Math.sin(u * Math.PI) * 5), y = top + sag;
      R('#3a2a1e', x, y, 1, 1);
      const k = x - x0; if (k % 4 === 2) { R(cols[(k >> 2) % cols.length], x - 1, y + 1, 3, 1); R(cols[(k >> 2) % cols.length], x, y + 2, 1, 1); }
    }
    if (P.kind === 'dozynki') { // wieniec dożynkowy
      const x = Math.round(sxOf((c.col + 7) * T + 2, camX)), y = groundY(c.col + 7) - camY;
      R('#5a3a1e', x, y - 12, 1, 12); R('#d8b040', x - 2, y - 14, 5, 1); R('#d8b040', x - 3, y - 13, 1, 3); R('#d8b040', x + 3, y - 13, 1, 3); R('#e8c860', x - 2, y - 11, 5, 1); R('#c03a2a', x, y - 15, 1, 1);
    }
    if (P.on) { // muzyka
      const fx = Math.round(sxOf(c.col * T + 2, camX)), fy = groundY(c.col) - camY - 16;
      for (let i = 0; i < 2; i++) { const ph = (t * 0.6 + i * 0.5) % 1, nx = fx - 6 + i * 11 + Math.round(Math.sin(ph * 6) * 2), ny = Math.round(fy - ph * 12); ctx.fillStyle = `rgba(255,240,200,${(1 - ph).toFixed(2)})`; ctx.fillRect(nx, ny, 2, 1); ctx.fillRect(nx + 1, ny - 3, 1, 3); }
    }
  }
  function drawSoot(u, camX, camY) { // osmalona chata po pożarze (przez dobę)
    if (!u.soot || nowS() - u.soot > 86400 || u.progress < 1) return;
    const x0 = Math.round(sxOf(u.col * T - 6, camX)), y0 = groundY(u.col) - camY;
    if (x0 < -20 || x0 > VW + 20) return;
    ctx.fillStyle = 'rgba(20,16,14,0.55)';
    for (let i = 0; i < 9; i++) ctx.fillRect(x0 + 1 + Math.floor(hash(u.col, i) * 14), y0 - 6 - Math.floor(hash(i, u.col) * 12), 2, 1 + (i % 2));
  }
  function drawGlow(camX, camY, t) { // rzeczy, które świecą w ciemności: płomienie pożaru, fajerwerki
    for (const c of camps) { // pożar chaty
      if (!c.blaze) continue;
      const u = c.huts.find((h) => h.col === c.blaze.col); if (!u) continue;
      const x0 = Math.round(sxOf(u.col * T - 6, camX)), y0 = groundY(u.col) - camY, hh = u.big ? 15 : u.stone ? 8 : 7, k = clamp(c.blaze.hp, 0.2, 2.2);
      if (x0 < -30 || x0 > VW + 30) continue;
      for (let i = 0; i < 6; i++) { // dym
        const ph = (t * 0.35 + i / 6) % 1;
        ctx.fillStyle = `rgba(60,56,56,${(0.5 * (1 - ph)).toFixed(2)})`; ctx.fillRect(x0 + 6 + Math.round(Math.sin(ph * 5 + i) * 3 + ph * 8), y0 - hh - 8 - Math.round(ph * 30), 3, 2);
      }
      for (let x = 0; x < 16; x++) {
        const fl = Math.max(0, Math.round((2 + 4 * k) * (0.5 + 0.5 * Math.sin(t * 11 + x * 1.7) * Math.sin(t * 7.3 + x))));
        if (hash(x, 3) > 0.35 + k * 0.3) continue;
        const top = y0 - hh - 4 - fl;
        ctx.fillStyle = 'rgba(255,120,30,0.85)'; ctx.fillRect(x0 + x, top, 1, fl + 3);
        ctx.fillStyle = 'rgba(255,220,90,0.8)'; ctx.fillRect(x0 + x, top + Math.ceil(fl / 2), 1, Math.max(1, Math.floor(fl / 2)));
      }
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x0 + 8, y0 - hh, 0, x0 + 8, y0 - hh, 30); g.addColorStop(0, 'rgba(255,130,40,0.25)'); g.addColorStop(1, 'rgba(255,130,40,0)');
      ctx.fillStyle = g; ctx.fillRect(x0 - 22, y0 - hh - 30, 60, 60);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!dev.power) return;
    for (const c of camps) {
      if (!c.party || !c.party.on) continue;
      const base = sxOf(c.col * T + 2, camX), gy = groundY(c.col) - camY;
      if (base < -80 || base > VW + 80) continue;
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const per = 2.4 + k * 0.5, u0 = t / per + k * 0.31, cyc = Math.floor(u0), ph = u0 - cyc;
        const bx = base + (hash(cyc, k + c.id * 7) - 0.5) * 70, by = gy - 55 - hash(k, cyc) * 35;
        const col = [[255, 90, 90], [255, 220, 90], [120, 200, 255], [190, 120, 255], [120, 255, 150]][(cyc + k) % 5];
        if (ph < 0.3) { const q = ph / 0.3; ctx.fillStyle = 'rgba(255,220,160,0.8)'; ctx.fillRect(Math.round(bx), Math.round(gy - 6 - (gy - 6 - by) * q), 1, 2); }
        else {
          const q = (ph - 0.3) / 0.7, r = 3 + q * 13, a = (1 - q) * 0.9;
          ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${a.toFixed(2)})`;
          for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; ctx.fillRect(Math.round(bx + Math.cos(an) * r), Math.round(by + Math.sin(an) * r + q * q * 6), 1, 1); }
          if (q < 0.25) { ctx.fillStyle = `rgba(255,255,230,${(0.6 * (1 - q * 4)).toFixed(2)})`; ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 3, 3); }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  function drawAnimals(camX, camY, t) {
    const h = solar(H0), night = h >= 21 || h < 5.5, snow = look.snow > 0.5;
    for (const a of animals) {
      const x = Math.round(sxOf(a.x, camX)), y = Math.round(a.y - camY);
      if (x < -12 || x > VW + 12) continue;
      const f = a.face < 0 ? -1 : 1, moving = a.tx != null || a.flee > 0 || (a.kind === 'wolf' && a.phase !== 'howl'), st = moving ? Math.floor(a.frame * 2) % 2 : 0;
      const P = (c, dx, dy, w = 1, hh = 1) => { ctx.fillStyle = c; ctx.fillRect(f > 0 ? x + dx : x - dx - w + 1, y + dy, w, hh); };
      const graze = !moving && Math.sin(t * 0.6 + a.id * 40) > 0.1;
      const legs = (c, xs, hgt) => { for (const lx of xs) P(c, lx + (st && xs.indexOf(lx) % 2 ? 1 : 0), -hgt, 1, hgt); };
      switch (a.kind) {
        case 'rabbit': {
          if (night && a.flee <= 0) break;   // nocą w norach
          const c = snow ? '#e4e4ea' : '#9a8068', hop = a.flee > 0 ? st : 0;
          P(c, -1, -2 - hop, 3, 2); P(c, 1, -3 - hop, 2, 1); P(c, 2, -5 - hop, 1, 2); P('#f4f4f4', -2, -2 - hop); P('#1a1a1a', 2, -3 - hop);
          break;
        }
        case 'deer': {
          const c = '#8a5a34', ant = '#d8c8a0';
          if (night && !moving) { P(c, -3, -3, 6, 3); P(c, 3, -5, 2, 2); P('#1a1a1a', 4, -5); if (a.id < 0.4) { P(ant, 3, -7, 1, 2); P(ant, 5, -7, 1, 2); } break; }
          legs(c, [-3, -2, 1, 2], 3); P(c, -3, -6, 6, 3); P('#c8a070', -2, -4, 4, 1); P('#f0f0f0', -4, -6);
          if (graze) { P(c, 3, -5, 1, 2); P(c, 3, -3, 3, 2); P('#1a1a1a', 4, -3); }
          else { P(c, 2, -8, 2, 2); P(c, 3, -9, 3, 2); P('#1a1a1a', 4, -9); if (a.id < 0.4) { P(ant, 3, -11, 1, 2); P(ant, 5, -11, 1, 2); P(ant, 2, -12); P(ant, 6, -12); } }
          break;
        }
        case 'goat': {
          const c = a.id < 0.5 ? '#dcd8d0' : '#7a6e62', hn = '#4a4038';
          legs(c, [-2, -1, 1, 2], 2); P(c, -2, -5, 5, 3);
          if (graze) { P(c, 3, -3, 2, 2); P(hn, 3, -4); }
          else { P(c, 3, -7, 2, 2); P(hn, 3, -9, 1, 2); P(hn, 2, -9); P(c, 4, -5); }
          break;
        }
        case 'sheep': {
          const c = '#ecebe2', hd = '#3a3430';
          legs(hd, [-2, -1, 1, 2], 2); P(c, -3, -6, 6, 4); P('#d8d6cc', -3, -3, 6, 1); P(c, -2, -7, 4, 1);
          if (graze) P(hd, 3, -4, 2, 2); else { P(hd, 3, -6, 2, 2); P(hd, 2, -6); }
          break;
        }
        case 'hen': {
          if (night) break;   // nocą w kurniku
          const c = a.id < 0.5 ? '#f4f0e8' : '#b06a30', peck = !moving && Math.sin(t * 3 + a.id * 50) > 0.3 ? 2 : 0;
          P('#e8a030', -1, -1, 1, 1); P('#e8a030', 1, -1, 1, 1); P(c, -1, -3, 3, 2); P(c, -2, -4);
          P(c, 1, -4 + peck); P('#d02a2a', 1, -5 + peck); P('#e8a030', 2, -4 + peck);
          break;
        }
        case 'dog': {
          const c = '#7a5a3a';
          legs(c, [-2, 1], 2); P(c, -2, -4, 5, 2); P(c, 3, -6, 2, 2); P('#4a3424', 3, -7); P(c, -3, -6, 1, 2); P('#1a1a1a', 4, -6);
          if (a.bark > 0 && Math.floor(t * 4) % 2) { P('rgba(255,255,255,0.8)', 6, -8); P('rgba(255,255,255,0.8)', 7, -9); }
          break;
        }
        case 'wolf': {
          const c = '#6a6a74', howl = a.phase === 'howl';
          legs(c, [-3, -2, 1, 2], 3); P(c, -3, -5, 6, 2); P('#8a8a92', -2, -4, 4, 1); P(c, -5, -4, 2, 1);
          if (howl && Math.sin(t * 0.8 + a.id * 9) > 0) { P(c, 3, -8, 2, 2); P(c, 4, -10, 1, 2); P(c, 2, -9); if (Math.floor(t * 2) % 2) P('rgba(220,220,240,0.5)', 5, -13); }
          else { P(c, 3, -6, 3, 2); P(c, 3, -7); P(night ? '#f0e060' : '#1a1a1a', 4, -6); if (a.prey) P('#ecebe2', 5, -5, 3, 2); }
          break;
        }
      }
    }
  }
  function drawBirds(camX, camY, t) { // klucze ptaków na niebie (jesienią więcej, zimą prawie wcale)
    const h = solar(H0); if (h < 6.5 || h > 19.5 || endState) return;
    const n = season === 3 ? 0 : season === 2 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const dir = k % 2 ? 1 : -1, bx = wrapX(hash(k, 77) * WPX + dir * t * (7 + k * 2)), cx = sxOf(bx, camX);
      if (cx < -40 || cx > VW + 40) continue;
      const col = wrapC(Math.floor(bx / T)), cy = Math.min(surf[col], SEA) * T - camY - 55 - 18 * k + Math.sin(t * 0.25 + k) * 6;
      const m = season === 2 ? 9 : 5;
      ctx.fillStyle = 'rgba(30,30,38,0.75)';
      for (let i = 0; i < m; i++) {
        const o = i - (m - 1) / 2, x = Math.round(cx - dir * Math.abs(o) * 5 + o * 0.5), y = Math.round(cy + Math.abs(o) * 2 + o * 1.2), up = Math.floor(t * 5 + i * 1.7) % 2;
        if (up) { ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x, y, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); } else { ctx.fillRect(x - 1, y, 3, 1); }
      }
    }
  }
  function drawFish(camX, camY, t) { // ryby wyskakujące z wody
    if (season === 3) return;
    for (let i = 0; i < 2; i++) {
      const per = 21 + i * 8.7, u0 = t / per + i * 0.37, cyc = Math.floor(u0), ph = u0 - cyc;
      if (ph > 0.04) continue;
      const col = wrapC(Math.floor((camX + hash(i, cyc) * VW) / T));
      if (!isWet(col)) continue;
      let row = -1; for (let y = 0; y < TH; y++) if (tile[y * TW + col] === WATER) { row = y; break; }
      if (row < 0) continue;
      const u = ph / 0.04, dir = hash(cyc, i) < 0.5 ? -1 : 1, x = Math.round(sxOf(col * T + 2, camX) + (u - 0.5) * 8 * dir), wy = row * T - camY, y = Math.round(wy - Math.sin(u * Math.PI) * 7);
      ctx.fillStyle = '#c4d4e0'; ctx.fillRect(x - 1, y, 2, 1); ctx.fillStyle = '#8aa0b4'; ctx.fillRect(x - 1 - dir, y + (u < 0.5 ? 1 : -1), 1, 1);
      if (u < 0.15 || u > 0.85) { ctx.fillStyle = 'rgba(235,245,255,0.8)'; ctx.fillRect(x - 2, wy - 1, 1, 1); ctx.fillRect(x + 2, wy - 1, 1, 1); ctx.fillRect(x, wy - 2, 1, 1); }
    }
  }
  function drawBuild(s, camX, camY, t, night, dt) {
    if (s.kind === 'bridge') { drawBridge(s, camX, camY); return; }
    if (s.kind === 'metro') { drawMetro(s, camX, camY, t); return; }
    if (s.kind === 'rocket') { drawRocket(s, camX, camY, t); return; }
    const W = BUILD[s.kind].w, x = Math.round(sxOf(s.col * T + 2, camX)), y = groundY(s.col) - camY;
    if (x < -60 || x > VW + 60) return;
    if (s.craft) { drawCraft(s, x, y, camX, camY, t); return; }
    if (s.progress < 1) { if (s.kind !== 'lamp') scaffold(x - W * T - 2, s.kind === 'hydro' || s.kind === 'watermill' ? groundY(s.col - 2) - camY : y, W * T * 2 + 5, s.progress); return; }
    const pw = powerOn();
    if (s.kind === 'mine') { // wieża szybowa z kołem i wózek z urobkiem
      const c = campById(s.owner), o = Math.sign(dWrap(c.col * T, s.col * T)) || 1, busy = c.digBusy && c.digBusy.state === 'digging';
      s.ang = (s.ang || 0) + (busy ? dt * 3 : 0);
      ctx.fillStyle = '#6a4a2a'; pline(x - 5, y - 1, x - 1, y - 15); pline(x + 5, y - 1, x + 1, y - 15); ctx.fillRect(x - 4, y - 6, 9, 1); ctx.fillRect(x - 2, y - 11, 5, 1);
      ctx.fillStyle = '#4a3420'; ring(x, y - 16, 3);
      pline(x - Math.cos(s.ang) * 3, y - 16 - Math.sin(s.ang) * 3, x + Math.cos(s.ang) * 3, y - 16 + Math.sin(s.ang) * 3);
      ctx.fillStyle = '#b8a070'; ctx.fillRect(x + 3, y - 16, 1, 15);
      const cx = x + o * 10 - 3;
      ctx.fillStyle = '#5a5a62'; ctx.fillRect(cx, y - 4, 7, 3); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(cx + 1, y - 1, 1, 1); ctx.fillRect(cx + 5, y - 1, 1, 1);
      ctx.fillStyle = '#8e8e96'; ctx.fillRect(cx + 1, y - 5, 5, 1); ctx.fillStyle = '#e0c060'; ctx.fillRect(cx + 3, y - 5, 1, 1);
    } else if (s.kind === 'forge') { // kuźnia: kamienne ściany, palenisko, kowadło
      const x0 = x - 8, work = s.who && s.who.state === 'smelting';
      for (let yy = 0; yy < 9; yy++) for (let xx = 0; xx < 16; xx++) { ctx.fillStyle = (xx + (yy % 2) * 2) % 5 === 0 ? '#5e5e64' : hash(s.col * 7 + xx, yy) < 0.5 ? '#86868e' : '#78787f'; ctx.fillRect(x0 + xx, y - 1 - yy, 1, 1); }
      for (let k = 0; k < 4; k++) { ctx.fillStyle = look.snow > 0.4 && k >= 2 ? '#eef3fa' : k % 2 ? '#3e3e4c' : '#4a4a5a'; ctx.fillRect(x0 - 1 + k * 2, y - 10 - k, 18 - k * 4, 1); }
      ctx.fillStyle = '#6a6a70'; ctx.fillRect(x0 + 11, y - 18, 3, 7);
      ctx.fillStyle = work ? (Math.sin(t * 13) > 0 ? '#ffb848' : '#ff8a30') : '#2a1a12'; ctx.fillRect(x0 + 3, y - 6, 5, 5);
      ctx.fillStyle = '#34343c'; ctx.fillRect(x0 + 18, y - 4, 5, 1); ctx.fillRect(x0 + 19, y - 3, 3, 2);
      if (work) { smoke(x0 + 12, y - 20, t, s.col, 5); if (Math.floor(t * 6) % 3 === 0) { ctx.fillStyle = '#ffd070'; ctx.fillRect(x0 + 19 + Math.floor(hash(Math.floor(t * 6), 1) * 4), y - 6 - Math.floor(hash(Math.floor(t * 6), 2) * 3), 1, 1); } }
    } else if (s.kind === 'windmill') { // wiatrak: skrzydła kręcą się z siłą wiatru
      for (let k = 0; k < 17; k++) { const w = 8 - Math.floor(k / 4); ctx.fillStyle = k % 3 ? '#ded4bc' : '#cbbfa4'; ctx.fillRect(x - Math.floor(w / 2), y - 1 - k, w, 1); }
      ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 1, y - 4, 2, 3); ctx.fillRect(x - 1, y - 11, 2, 2);
      ctx.fillStyle = look.snow > 0.4 ? '#eef3fa' : '#8a5a32'; ctx.fillRect(x - 3, y - 19, 6, 2); ctx.fillRect(x - 2, y - 20, 4, 1);
      s.ang = (s.ang || 0) + dt * (0.1 + weather.wind * 2.2);
      const hy = y - 17;
      for (let i = 0; i < 4; i++) {
        const a = s.ang + i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        ctx.fillStyle = '#5a3a22'; pline(x, hy, x + ca * 12, hy + sa * 12);
        ctx.fillStyle = '#efe7d4'; pline(x + ca * 4 - sa * 2, hy + sa * 4 + ca * 2, x + ca * 12 - sa * 2, hy + sa * 12 + ca * 2);
      }
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 1, hy - 1, 2, 2);
    } else if (s.kind === 'watermill' || s.kind === 'hydro') {
      const wx = Math.round(sxOf((s.col + 1) * T + 2, camX)), wy = surf[s.col] * T - camY - 5, hx0 = Math.round(sxOf((s.col - 4) * T, camX)), hy = groundY(s.col - 2) - camY;
      if (s.kind === 'watermill') { // młyn z kołem wodnym na potoku
        for (let k = 0; k < 9; k++) { ctx.fillStyle = k % 2 ? '#8a5a32' : '#9a663a'; ctx.fillRect(hx0, hy - 1 - k, 13, 1); }
        for (let k = 0; k < 5; k++) { ctx.fillStyle = look.snow > 0.4 && k >= 2 ? '#eef3fa' : k % 2 ? '#7a3a2a' : '#8a4632'; ctx.fillRect(hx0 - 1 + Math.round(k * 1.5), hy - 10 - k, 15 - k * 3, 1); }
        ctx.fillStyle = night ? '#ffcf6a' : '#3a2a20'; ctx.fillRect(hx0 + 3, hy - 6, 2, 2);
        s.ang = (s.ang || 0) + dt * weather.flow * (look.ice > 0.5 ? 0.2 : 1.6);
        ctx.fillStyle = '#6a4a2a'; ctx.fillRect(hx0 + 13, wy, Math.max(0, wx - hx0 - 13), 1);
        ctx.fillStyle = '#5a3a20'; ring(wx, wy, 5);
        for (let i = 0; i < 4; i++) { const a = s.ang + i * Math.PI / 4; pline(wx - Math.cos(a) * 5, wy - Math.sin(a) * 5, wx + Math.cos(a) * 5, wy + Math.sin(a) * 5); }
        ctx.fillStyle = '#7a5030'; for (let i = 0; i < 8; i++) { const a = s.ang + i * Math.PI / 4; ctx.fillRect(Math.round(wx + Math.cos(a) * 6), Math.round(wy + Math.sin(a) * 6), 1, 1); }
        if (weather.flow > 0.2 && look.ice < 0.5) { ctx.fillStyle = 'rgba(230,245,255,0.8)'; for (let i = 0; i < 3; i++) ctx.fillRect(wx - 4 + ((Math.floor(t * 10) + i * 3) % 9), wy + 5 - (i % 2), 1, 1); }
      } else { // tama, zbiornik i elektrownia wodna
        const dx = Math.round(sxOf((s.col + 1) * T, camX)), top = Math.min(surf[wrapC(s.col + 3)], surf[wrapC(s.col + 2)]) * T - camY - 6, bot = surf[s.col] * T - camY;
        ctx.fillStyle = look.ice > 0.5 ? 'rgba(210,228,244,0.95)' : 'rgba(54,112,184,0.85)';
        for (let k = 1; k <= 9; k++) { const cc = wrapC(s.col + 1 + k), gy = surf[cc] * T - camY; if (gy > top + 1) ctx.fillRect(Math.round(sxOf(cc * T, camX)), top + 1, T, gy - top - 1); }
        ctx.fillStyle = '#a4a4a8'; ctx.fillRect(dx, top, 4, bot - top); ctx.fillStyle = '#8a8a90'; ctx.fillRect(dx, top, 4, 1);
        if (weather.flow > 0.15 && look.ice < 0.5) { ctx.fillStyle = 'rgba(200,230,255,0.85)'; ctx.fillRect(dx - 1, top + 2, 1, Math.max(0, bot - top - 2)); ctx.fillStyle = '#ffffff'; ctx.fillRect(dx - 2 + (Math.floor(t * 9) % 3), bot - 1, 1, 1); }
        ctx.fillStyle = '#b4b4b8'; ctx.fillRect(hx0, hy - 10, 14, 10); ctx.fillStyle = look.snow > 0.4 ? '#eef3fa' : '#7a7a80'; ctx.fillRect(hx0 - 1, hy - 11, 16, 1);
        ctx.fillStyle = night ? '#fff0b0' : '#2a3a5a'; for (let i = 0; i < 3; i++) ctx.fillRect(hx0 + 2 + i * 4, hy - 7, 2, 3);
        ctx.fillStyle = '#5a5a62'; ctx.fillRect(hx0 + 5, hy - 3, 3, 3);
      }
    } else if (s.kind === 'turbine') { // elektrownia wiatrowa
      ctx.fillStyle = '#e6e9ee'; ctx.fillRect(x, y - 30, 2, 30); ctx.fillStyle = '#c4c9d0'; ctx.fillRect(x + 1, y - 30, 1, 30);
      ctx.fillStyle = '#d8dce2'; ctx.fillRect(x - 1, y - 32, 5, 2);
      s.ang = (s.ang || 0) + dt * weather.wind * 3;
      ctx.fillStyle = '#f4f6f8'; for (let i = 0; i < 3; i++) { const a = s.ang + i * 2.094; pline(x + 1, y - 31, x + 1 + Math.cos(a) * 13, y - 31 + Math.sin(a) * 13); }
      if (night && Math.floor(t) % 2) { ctx.fillStyle = '#ff4040'; ctx.fillRect(x + 1, y - 33, 1, 1); }
    } else if (s.kind === 'lamp') { // latarnia
      ctx.fillStyle = '#44444c'; ctx.fillRect(x, y - 10, 1, 10); ctx.fillRect(x, y - 10, 3, 1);
      ctx.fillStyle = pw && night ? '#fff4c0' : '#6a6a60'; ctx.fillRect(x + 2, y - 9, 1, 1);
    }
  }
  function drawHut(u, camX, camY, night, t) {
    const x0 = sxOf(u.col * T - 6, camX), y0 = groundY(u.col) - camY;
    if (x0 < -20 || x0 > VW + 20) return;
    if (u.stone && !u.ruin) { // kamienny dom (z piętrem: kamienica) z czerwonym dachem i kominem
      const up = u.big ? 1 : u.rebuild != null ? u.rebuild : 0, hh = 8 + Math.round(7 * up), lit = night ? (powerOn() ? '#fff2c4' : '#ffd47a') : '#2a2a38';
      for (let y = 0; y < hh; y++) for (let x = 0; x < 16; x++) { const hv = hash(u.col * 31 + x, y); ctx.fillStyle = (x + (y % 2) * 2) % 4 === 0 ? '#6e6e74' : hv < 0.5 ? '#9a9aa2' : '#8a8a92'; ctx.fillRect(x0 + x, y0 - 1 - y, 1, 1); }
      ctx.fillStyle = '#3a2618'; ctx.fillRect(x0 + 6, y0 - 6, 4, 5);
      ctx.fillStyle = lit; ctx.fillRect(x0 + 12, y0 - 6, 2, 2); ctx.fillRect(x0 + 2, y0 - 6, 2, 2);
      if (hh >= 13) { ctx.fillStyle = '#5a4030'; ctx.fillRect(x0 - 1, y0 - 9, 18, 1); ctx.fillStyle = lit; ctx.fillRect(x0 + 2, y0 - 13, 2, 2); ctx.fillRect(x0 + 7, y0 - 13, 2, 2); ctx.fillRect(x0 + 12, y0 - 13, 2, 2); }
      if (u.rebuild != null && !u.big) { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x0 - 2, y0 - hh - 4, 1, hh + 4); ctx.fillRect(x0 + 17, y0 - hh - 4, 1, hh + 4); ctx.fillRect(x0 - 2, y0 - hh - 4, 20, 1); return; }
      for (let k = 0; k < 6; k++) { const w = 20 - k * 3; ctx.fillStyle = look.snow > 0.4 && k >= 3 ? '#eef3fa' : k % 2 ? '#a0402c' : '#b84a32'; ctx.fillRect(x0 + 8 - w / 2, y0 - 1 - hh - k, w, 1); }
      ctx.fillStyle = '#7a7a80'; ctx.fillRect(x0 + 12, y0 - hh - 7, 2, 4);
      if (night || season === 3) smoke(x0 + 12, y0 - hh - 9, t, u.col);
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
      } else { const k = y - 7, w = 20 - k * 3; ctx.fillStyle = look.snow > 0.4 && k >= 3 ? '#eef3fa' : (k + u.col) % 2 ? '#c8a050' : '#b48a40'; ctx.fillRect(x0 + 8 - w / 2, yy, w, 1); }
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
      ctx.fillStyle = look.snow > 0.5 ? '#dfe6ee' : '#6a4a2c'; ctx.fillRect(x, y - 1, 9, 1);              // zaorana ziemia
      if (!fl.planted) continue;
      const k = fl.g || 0, hgt = 1 + Math.round(k * 3);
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
    const x = Math.round(sxOf(p.x, camX)), y = Math.round(p.y - camY) - (p.state === 'dancing' && !p.route.length && Math.floor(t * 3 + p.id * 1.3) % 2 ? 1 : 0);
    if (x < -10 || x > VW + 10) return;
    if (p.riding && p.route.length) { // wagonik metra z pasażerem
      ctx.fillStyle = p.skin; ctx.fillRect(x, y - 7, 2, 2); ctx.fillStyle = p.hair; ctx.fillRect(x, y - 7, 2, 1);
      ctx.fillStyle = '#d8d0c0'; ctx.fillRect(x - 3, y - 5, 8, 4); ctx.fillStyle = '#c03a2a'; ctx.fillRect(x - 3, y - 5, 8, 1);
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(x - 2, y - 1, 1, 1); ctx.fillRect(x + 3, y - 1, 1, 1);
      return;
    }
    const H = p.child ? 5 : 7, walking = p.route.length > 0, f = Math.floor(p.frame) % 2;
    const sitting = !walking && (p.state === 'sitting' || (p.state === 'rest' && !(solar(H0) >= 22 || solar(H0) < 5.5)));
    const crouch = !walking && (p.state === 'gardening' || p.state === 'picking' || p.state === 'harvesting' || p.state === 'sowing');
    if (sitting || crouch) { // siedzi przy ognisku albo kuca przy grządce
      const yb = y + 2;
      ctx.fillStyle = '#3a2a1e'; if (sitting) ctx.fillRect(x + (p.face > 0 ? 1 : -2), y - 1, 2, 1); else ctx.fillRect(x - 1, y - 1, 3, 1);
      ctx.fillStyle = p.cloth; ctx.fillRect(x - 1, yb - H + 2, 3, H - 5);
      ctx.fillStyle = p.skin; ctx.fillRect(x - 1, yb - H, 3, 2);
      ctx.fillStyle = isElder(p) ? '#c8c8c8' : p.hair; ctx.fillRect(x - 1, yb - H, 3, 1); if (p.sex === 'K') ctx.fillRect(x - p.face, yb - H + 1, 1, p.child ? 1 : 2);
      ctx.fillStyle = p.skin; ctx.fillRect(x + p.face * 2, crouch ? y - 2 + (Math.floor(t * 3 + p.id) % 2) : yb - H + 3, 1, 1);
      if (sitting && Math.floor(t * 0.7 + p.id * 1.7) % 6 === 0 && people.some((q) => q !== p && q.state === p.state && Math.abs(q.x - p.x) < 16)) { // rozmowa
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; const k = Math.floor(t * 3) % 3; for (let i = 0; i <= k; i++) ctx.fillRect(x - 1 + i * 2, yb - H - 3, 1, 1);
      }
      return;
    }
    if (p.state === 'trade' && p.cargo) { // ręczny wóz z towarem
      const cx = x - p.face * 7, R = (c, a, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
      R('#5a3a1e', Math.min(cx, x) + (p.face > 0 ? 3 : 1), y - 4, 4, 1);
      R('#7a5030', cx - 3, y - 5, 7, 3); R('#5a3a1e', cx - 3, y - 3, 7, 1);
      R('#2a2018', cx - 2, y - 2, 2, 2); R('#2a2018', cx + 1, y - 2, 2, 2); R('#8a7a6a', cx - 2 + (walking && f ? 1 : 0), y - 2, 1, 1); R('#8a7a6a', cx + 1 + (walking && f ? 1 : 0), y - 2, 1, 1);
      const cc = { food: '#c43a52', wood: '#8a5a32', stone: '#9a9aa2', metal: '#c8c8d4', coal: '#2a2a2e', ore: '#a0603a' }[p.cargo.k];
      if (cc && p.cargo.n > 0) { R(cc, cx - 2, y - 6, 5, 1); if (p.cargo.n > 3) R(cc, cx - 1, y - 7, 3, 1); }
    }
    const sh = solar(H0), sleeping = p.state === 'rest' && (sh >= 22 || sh < 5.5);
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
    if (p.sex === 'K') ctx.fillRect(x - p.face, y - H + 1, 1, p.child ? 1 : 2);   // dłuższe włosy
    if (!p.child && !old) { // nakrycie głowy według zawodu
      const hat = { drwal: '#c03a2a', gornik: '#e8c030', rolnik: '#d8c070', rybak: '#3a5a9a', budowniczy: '#e07a20', inzynier: '#f0f0f0', kowal: '#3a3a3a' }[p.prof];
      if (hat) { ctx.fillStyle = hat; if (p.prof === 'rolnik') ctx.fillRect(x - 2, y - H, 5, 1); else ctx.fillRect(x - 1, y - H - 1, 3, 1); }
      if (p.prof === 'gornik' && p.y > surf[Math.floor(p.x / T)] * T + 4) { ctx.fillStyle = '#fff6c0'; ctx.fillRect(x + p.face, y - H - 1, 1, 1); }
      if (p.prof === 'kowal') { ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x - 1, y - 4, 3, 2); }
    }
    if (old && !p.carry) { ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x + p.face * 2, y - 4, 1, 4); }
    const act = ['chopping', 'digging', 'building', 'picking', 'crafting'].includes(p.state), swing = act && Math.floor(t * 4) % 2;
    if (p.state === 'rodfishing' && !walking) { // wędka nad wodą
      ctx.fillStyle = '#6a4a2a'; for (let k = 1; k <= 5; k++) ctx.fillRect(x + p.face * (1 + k), y - H + 3 - k, 1, 1);
      ctx.fillStyle = 'rgba(230,230,230,0.6)'; const ly = y - H - 2, bob = Math.sin(t * 2 + p.id) > 0.85 ? 1 : 0; ctx.fillRect(x + p.face * 7, ly, 1, 8 + bob); ctx.fillStyle = '#e04a3a'; ctx.fillRect(x + p.face * 7, ly + 8 + bob, 1, 1);
    }
    if (p.state === 'herding' || p.state === 'herd') { ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x + p.face * 2, y - H - 1, 1, H + 1); ctx.fillRect(x + p.face * 3, y - H - 1, 1, 1); }   // kij pasterski
    ctx.fillStyle = p.skin; ctx.fillRect(x + p.face * 2, y - H + 3 - (swing ? 1 : 0), 1, 1);
    if (p.state === 'dancing' && !walking) { const up = Math.floor(t * 3 + p.id) % 2; ctx.fillRect(x + p.face * 2, y - H + 1 - up, 1, 1); ctx.fillRect(x - p.face * 2, y - H + 1 + up, 1, 1); }
    const pc = campOf(p).party;
    if (pc && pc.kind === 'wesele' && (p.id === pc.a || p.id === pc.b)) { // para młoda
      if (p.id === pc.a) { ctx.fillStyle = '#f4f4f8'; ctx.fillRect(x - 1, y - H - 1, 3, 1); ctx.fillRect(x - p.face * 2, y - H, 1, 5); ctx.fillStyle = '#e04a6a'; ctx.fillRect(x + p.face, y - H + 4, 1, 1); }
      else { ctx.fillStyle = '#1a1a22'; ctx.fillRect(x - 1, y - H + 2, 3, 3); ctx.fillStyle = '#f4f4f8'; ctx.fillRect(x, y - H + 2, 1, 1); }
    }
    if (p.state === 'chopping' || p.state === 'digging' || p.state === 'building' || p.state === 'crafting') { ctx.fillStyle = '#9a9aa2'; ctx.fillRect(x + p.face * (swing ? 3 : 2), y - H + (swing ? 0 : 2), 1, 2); }
    if ((p.water && WATER_ST.includes(p.state)) || p.state === 'fetch') { ctx.fillStyle = '#6a6a72'; ctx.fillRect(x + p.face * 2, y - 4, 2, 2); if (p.water) { ctx.fillStyle = '#6aa8e0'; ctx.fillRect(x + p.face * 2, y - 4, 2, 1); } }
    if (p.state === 'pour' && Math.floor(t * 6) % 2) { ctx.fillStyle = '#9ad0ff'; ctx.fillRect(x + p.face * 4, y - 6, 1, 1); ctx.fillRect(x + p.face * 5, y - 4, 1, 1); ctx.fillRect(x + p.face * 5, y - 2, 1, 1); }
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
      const sun = Math.max(sunAt(hourAtX(c * T)) * (1 - 0.35 * cellAt(c * T)[0]), 0.1);
      for (let y = 0; y < TH; y++) { const i = y * TW + c, v = tile[i]; if (!wall[i] || (y < surf[c] && v !== WATER)) { light[i] = sun; q.push(i); } else if (v === WATER) { light[i] = sun * 0.8; q.push(i); } }
    }
    const src = (c, y, l) => { const i = y * TW + wrapC(c); if (y >= 0 && y < TH && l > light[i]) { light[i] = l; q.push(i); } };
    for (let i = 0; i < tile.length; i++) { if (tile[i] === TORCH) src(i % TW, (i / TW) | 0, 1); else if (tile[i] === CRYSTAL) src(i % TW, (i / TW) | 0, 0.55); }
    for (const s of builds) if (s.kind === 'metro' && done(s)) for (let k = 4; k < s.len; k += 8) src(s.a + s.dir * k, s.row - 2, 0.75);   // lampy w tunelu
    const pw = powerOn();
    for (const c of camps) { if (c.fireLit) src(c.col, surf[c.col] - 1, 1); for (const u of c.huts) if (u.progress >= 1 && !u.ruin) src(u.col + 1, surf[u.col] - 2, pw ? 0.8 : 0.6); }
    for (const s of builds) {
      if (!done(s)) continue;
      if (s.kind === 'lamp' && pw) src(s.col, surf[s.col] - 3, 1);
      if (s.kind === 'forge' && s.who && s.who.state === 'smelting') src(s.col - 1, surf[s.col] - 1, 0.8);
      if (s.kind === 'hydro') src(s.col - 2, surf[wrapC(s.col - 2)] - 2, 0.7);
    }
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
          const [top, bot] = skyColors(h); let c = mixc(top, bot, 0.6);
          const cl = row < ROW_TOP + 10 ? cellAt(wx)[0] : 0;   // chmury wysoko nad ziemią
          if (cl > 0.05) c = mixc(c, [230, 234, 242], cl * 0.8);
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = Math.round(255 * Math.min(1, 0.18 + 0.32 * sun + cl * 0.5)); continue;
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
  let camX = wrapX((Q.has('kamera') ? Number(Q.get('kamera')) : camp.col) * T - FX()), camTarget = null, camY = 0;
  let camYOff = Q.has('kameray') ? Number(Q.get('kameray')) : 0, camYWant = camYOff;   // przesunięcie w pionie: w dół pod ziemię, w górę do nieba
  const keys = new Set();
  addEventListener('keydown', (e) => { keys.add(e.key); if (e.key === ' ') { camTarget = camp.col * T - VW / 2; camYOff = camYWant = 0; } if (e.key === '+' || e.key === '=') zoomStep(1); if (e.key === '-') zoomStep(-1); if (e.key === 'p' || e.key === 'P') { showPlanet = !showPlanet; pcv.style.display = showPlanet ? '' : 'none'; } });
  addEventListener('keyup', (e) => keys.delete(e.key));
  let drag = null;
  let downXY = null;
  cv.addEventListener('mousedown', (e) => { drag = e.clientX; downXY = [e.clientX, e.clientY]; });
  cv.addEventListener('click', (e) => { if (downXY && Math.abs(e.clientX - downXY[0]) + Math.abs(e.clientY - downXY[1]) < 6) clickAt(e.clientX, e.clientY); });
  addEventListener('mouseup', () => { drag = null; });
  let dragY = null;
  addEventListener('mousemove', (e) => {
    if (drag != null) { camX = wrapX(camX - (e.clientX - drag) / SCALE); drag = e.clientX; camTarget = null; }
    if (drag != null && downXY) { if (dragY == null) dragY = e.clientY; camYOff -= (e.clientY - dragY) / SCALE; camYWant = camYOff; dragY = e.clientY; }
  });
  addEventListener('mouseup', () => { dragY = null; });
  addEventListener('wheel', (e) => { if (MODE !== 'okno') return; if (e.ctrlKey) { zoomStep(e.deltaY < 0 ? 1 : -1); return; } camYOff += e.deltaY / SCALE * 0.6; camYWant = camYOff; }, { passive: true });
  if (!showPlanet && !IS_WIDGET) pcv.style.display = 'none';

  // ---------- pętla ----------
  const saved = loadWorld();
  if (!saved && people.length >= 2) moment(`Nowy świat. Przy pierwszym ognisku siedzi dwoje ludzi: ${people[0].name} i ${people[1].name}. Od nich zaczyna się historia.`, camp.col);
  // czy w wylosowanym świecie da się żyć i rozwijać (potok na młyn, woda na most, miejsca na budowle)
  const worldOk = () => !!creek && spans.length > 0 && [['forge', 48, 110], ['windmill', 50, 110], ['turbine', 56, 130]].every(([k, a, b]) => freeSite(camps[0], BUILD[k].w, a, b) != null);
  if (IS_TESTRUN) console.log('SWIAT', SEED, worldOk(), JSON.stringify(BIOMES.map(([c, k]) => c + ':' + ['laka', 'las', 'gory', 'pust', 'morze'][k])), 'jezioro', lakeA, 'mosty', spans.length);
  if (!saved && !TEST && !worldOk()) {
    const n = Number(sessionStorage.getItem('terrarium-proby') || 0);
    if (n < 12) { sessionStorage.setItem('terrarium-proby', String(n + 1)); localStorage.setItem('terrarium-ziarno', String(1 + Math.floor(Math.random() * 2e9))); location.reload(); return; }
  }
  sessionStorage.removeItem('terrarium-proby');
  if (Q.has('demo')) { // test: od razu wszystkie odkrycia i budowle w pierwszej osadzie (bez zapisu)
    const c = camps[0], t0 = nowS() - 30 * 86400; worldBorn = t0;
    for (const d of DEVS) dev[d.id] = t0;
    for (const o of HUT_OFFSETS) c.huts.push({ col: wrapC(c.col + o), progress: 1 });
    c.huts.forEach((u, i) => { u.stone = i > 0; u.big = i > 1; });
    for (let i = 0; i < 20; i++) newPerson(c.col * T + rint(-40, 120), false, c.id, CHILD_GROW_S + rnd() * 10 * 86400);
    c.stock = { wood: 30, food: 20, stone: 20, ore: 6, metal: 8 }; c.metalMade = 5;
    extendDig(c); extendDig(c);
    for (const d of c.dig.plan) { set(d.c, d.r, d.ladder ? LADDER : AIR); wall[d.r * TW + d.c] = 1; }
    c.dig.idx = c.dig.plan.length;
    const mk = (kind, col, extra) => builds.push({ kind, col, owner: c.id, progress: 1, ...extra });
    mk('mine', c.dig.shaftCol);
    for (const [kind, a, b] of [['forge', 48, 110], ['windmill', 50, 110], ['turbine', 56, 130]]) { const col = freeSite(c, BUILD[kind].w, a, b); if (col != null) { clearTrees(col, BUILD[kind].w); mk(kind, col); } }
    LAMP_OFFSETS.forEach((o) => mk('lamp', wrapC(c.col + o)));
    if (creek) { clearTrees(creek.mill, 4); mk(Q.get('demo') === 'mlyn' ? 'watermill' : 'hydro', creek.mill); }
    for (const sp of spans) { const n = spanLen(sp); for (let k = 1; k <= n; k++) set(sp.a + k, sp.row, BRIDGE); mk('bridge', sp.a, { a: sp.a, b: sp.b, row: sp.row, L: n, R: 0, acc: 0 }); }
    for (let i = 0; i < 5; i++) c.fields.push({ col: wrapC(c.col + FIELD_OFFSETS[i]), planted: nowS(), g: 0.3 + i * 0.15, worker: null });
    c.totem = { col: wrapC(c.col + TOTEM_OFFSET), progress: 1 };
    const rc = freeSite(c, 3, 30, 160); if (rc != null) { clearTrees(rc, 3); mk('rocket', rc, Q.get('demo') === 'rakieta' ? { launchAt: nowS() - 100, launched: nowS() - Number(Q.get('lot') || 60) } : {}); }
  }
  if (Q.has('swieto')) { // test: święto w pierwszej osadzie (wesele | dozynki | pogrzeb)
    const c = camps[0], k = Q.get('swieto') || 'dozynki', ad = people.filter((p) => !p.child);
    if (k === 'pogrzeb') funeral(c, ad[0], wrapC(c.col - 10));
    else if (k === 'pozar') { const u = c.huts.find((h) => h.progress >= 1); if (u) c.blaze = { col: u.col, hp: 1 }; }
    else if (k === 'susza') weather.drought = nowS() + 86400;
    else if (k === 'port') { const sh = findShore(Number(Q.get('kamera') || c.col)); if (sh && seaRun(sh) >= 40) { c.shore = sh; builds.push({ kind: 'harbor', col: sh.land, owner: c.id, progress: 1, craft: true, dir: sh.dir, wy: sh.wy }); const hb = builds[builds.length - 1]; ships.push({ harbor: hb, x: wrapX(hb.col * T + 2 + hb.dir * 120), far: wrapX(hb.col * T + 2 + hb.dir * 600), dock: wrapX(hb.col * T + 2 + hb.dir * 40), dir: -hb.dir, phase: 'in', t: 0, steam: Q.get('parowiec') === '1' }); } } else planParty(c, k, ad.find((p) => p.sex === 'K'), ad.find((p) => p.sex === 'M'));
  }
  // nadrabianie czasu świata (po zamknięciu aplikacji albo uśpieniu komputera), krok 2 s
  const MAX_CATCH_S = 12 * 86400;
  function catchUp(awayS) {
    const from = simNow, t0 = performance.now();
    catchingUp = true;
    const logDays = Q.has('nieobecnosc') && IS_TESTRUN;
    for (let k = 0; k < awayS; k += 2) {
      const d0 = Math.floor(simNow / 86400000);
      simNow += 2000; H0 = campHour(); simulate(2);
      if (worldOver) break;
      if (logDays && Math.floor(simNow / 86400000) !== d0) console.log('DZIEN', d0 + 1, 'ludzi', people.length, 'dzieci', people.filter((p) => p.child).length, 'par', people.filter((p) => p.partner != null).length / 2, 'osad', camps.filter((c) => c.settled && !c.abandoned).length, 'ur', bornCount, 'odkr', Object.keys(dev).length, 'jedz', camps.reduce((n, c) => n + c.stock.food, 0));
    }
    catchingUp = false;
    const missed = moments.filter((m) => m.t > from);
    if (missed.length) momentQueue.push({ ...missed[missed.length - 1], recap: missed.length });
    console.log('nadrobiono', Math.round(awayS / 60), 'min świata w', Math.round(performance.now() - t0), 'ms');
  }
  const stan = () => JSON.stringify({ dzien: Math.floor((nowS() - worldBorn) / 86400) + 1, pora: SEASONS[season], epoka: eraName(), ludzi: people.length, osady: camps.map((c) => ({ id: c.id, n: residents(c).length, chaty: c.huts.map((u) => (u.big ? 'P' : u.stone ? 'K' : u.ruin ? 'R' : 'D') + (u.progress < 1 ? '?' : '')).join(''), zapasy: c.stock, poziomy: c.dig.levels, kopane: c.dig.idx + '/' + c.dig.plan.length, metalu: c.metalMade, praca: c.buildJob ? (c.buildJob.struct ? c.buildJob.struct.kind : c.buildJob.storey ? 'pietro' : c.buildJob.rebuild ? 'kamien' : 'chata') : '-' })), budowle: builds.map((b) => b.kind + '@' + b.col + (b.progress < 1 ? ':' + b.progress.toFixed(2) : '')), drzew: trees.filter((t) => !t.felled).length + '/' + TREES0, odkrycia: Object.keys(dev) });
  // nadrabianie dopiero po pierwszej klatce: tapeta pojawia się od razu, a świat dogania czas chwilę później
  if (saved) setTimeout(() => {
    const away = Q.has('nieobecnosc') ? Number(Q.get('nieobecnosc')) * 3600 : Math.min(MAX_CATCH_S, Math.max(0, (Date.now() - (saved.real || Date.now())) / 1000 * TIME_SCALE));   // test: godziny świata
    catchUp(away);
    if (Q.has('nieobecnosc')) { console.log('STAN', stan()); console.log('RZEMIOSLO', builds.filter((x) => x.craft).map((x) => x.kind + (x.progress < 1 ? '(' + Math.round(x.progress * 100) + '%)' : '')).join(' '), 'STANY', JSON.stringify(people.reduce((m, p) => { m[p.state] = (m[p.state] || 0) + 1; return m; }, {})), 'ZWIERZETA', JSON.stringify(animals.reduce((m, a) => { m[a.kind] = (m[a.kind] || 0) + 1; return m; }, {})), 'ZAGRODY', builds.filter((x) => x.kind === 'pen').map((x) => x.sheep + '/' + x.hens + (x.dog ? 'P' : '')).join(' '), 'WILKI', wolfVisits, dev.wilki ? 1 : 0, 'POZARY', dev.pozar ? 1 : 0); }
    last = performance.now();
  }, 400);
  updateSeason(nowS());
  if (Q.has('pogoda')) { // test: chmura nad kamerą (burza | deszcz)
    const k = Q.get('pogoda');
    weather.cells = [{ x: wrapX(camX + VW / 2), w: 120 * T, str: k === 'burza' ? 1 : 0.7, storm: k === 'burza', age: 2000, life: 1e12 }];
    weather.wind = weather.windT = 0.6; weather.nextCell = 1e15; weather.nextWind = 1e15;
  }
  paintAll(); computeLight();
  setInterval(saveWorld, 30000);
  // kronika w bazie: numer świata i wysyłanie paczek zdarzeń
  let worldId = null;
  const flushDb = () => { if (worldId && dbq.length && window.terra && window.terra.dbSend) window.terra.dbSend(worldId, dbq.splice(0, 20000)); };
  if (window.terra && window.terra.dbWorld) window.terra.dbWorld(SEED, null).then((id) => {
    worldId = id;
    for (const p of people) recPerson(p);   // na wypadek zdarzeń, które nie zdążyły trafić do bazy
    flushDb();
  }).catch(() => {});
  let statDay = -1;
  setInterval(() => {
    const d = Math.floor((nowS() - (worldBorn || nowS())) / 86400);
    if (d !== statDay) { statDay = d; rec('world', { peak: people.length, born: bornCount, days: d }); }
    flushDb();
  }, 5000);
  addEventListener('beforeunload', flushDb);
  // nowy świat: po końcu cyklu nowe ziarno, czysty zapis i przeładowanie
  function resetWorld() {
    resetAt = 0; flushDb();
    if (TEST) { console.log('NOWY SWIAT (test: bez przeładowania)'); return; }
    localStorage.removeItem(SAVE_KEY);
    localStorage.setItem('terrarium-ziarno', String(1 + Math.floor(Math.random() * 2e9)));
    console.log('NOWY SWIAT');
    setTimeout(() => location.reload(), 600);
  }
  setInterval(() => { if (worldOver && resetAt && performance.now() >= resetAt) resetWorld(); }, 1000);

  // ---------- karta mieszkańca (kliknięcie w postać) ----------
  const cardEl = document.getElementById('card');
  let sel = null, selDead = null, cardOpen = false, cardMore = false, cardUntil = 0, lifeData = null;
  const STATE_TXT = { chopping: 'rąbie drzewo', chop: 'idzie po drewno', digging: 'kopie', dig: 'schodzi do kopalni', building: 'buduje', build: 'idzie na budowę', picking: 'zbiera jagody', gather: 'idzie po jagody', sowing: 'sieje zboże', sow: 'idzie w pole', harvesting: 'zbiera plony', harvest: 'idzie na żniwa', fishing: 'łowi ryby', fish: 'idzie do łodzi', smelting: 'wytapia metal', smelt: 'idzie do kuźni', rest: 'odpoczywa przy ognisku', home: 'wraca do domu', play: 'bawi się', migrate: 'wędruje', visit: 'idzie w odwiedziny', visiting: 'jest w odwiedzinach', carry: 'niesie zapasy do osady', wander: 'spaceruje', idle: 'zastanawia się, co robić', craft: 'idzie coś zbudować', crafting: 'buduje', garden: 'idzie do ogródka', gardening: 'pracuje w ogródku', rodfish: 'idzie na pomost', rodfishing: 'łowi ryby z pomostu', sit: 'idzie posiedzieć przy ognisku', sitting: 'siedzi i rozmawia', stroll: 'idzie na spacer', looking: 'podziwia okolicę', herd: 'idzie do zagrody', herding: 'pasie owce', trade: 'wiezie towary wozem', fetch: 'biegnie po wodę', tohut: 'niesie wiadro z wodą', pour: 'wylewa wodę', dance: 'idzie na zabawę', dancing: 'tańczy przy ognisku', mourn: 'idzie na pogrzeb', mourning: 'żegna bliską osobę nad grobem' };
  const CARRY_TXT = { wood: 'drewno', food: 'jedzenie', stone: 'kamień', ore: 'rudę', metal: 'metal' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const dayOf = (t) => Math.floor((t - (worldBorn || 0)) / 86400) + 1;
  const yearsTxt = (n) => n + ' ' + (n === 1 ? 'rok' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'lata' : 'lat');
  const kin = (r) => (r ? esc(r.name + ' ' + r.surname) + (r.died != null || (!personById(r.id) && r.died !== undefined) ? ' †' : '') : '–');
  function stateText(p) {
    if (p.child && p.state === 'rest') return 'śpi przy ognisku';
    let s = STATE_TXT[p.state] || p.state;
    if ((p.state === 'crafting' || p.state === 'craft') && p.job && CRAFT_NAME[p.job.kind]) s = (p.state === 'craft' ? 'idzie zbudować ' : 'buduje ') + CRAFT_NAME[p.job.kind];
    if (p.state === 'rest' && (solar(H0) >= 22 || solar(H0) < 5.5)) s = 'śpi';
    if (p.carry && p.state === 'carry') s = 'niesie ' + (CARRY_TXT[p.carry] || p.carry) + ' do osady';
    return s;
  }
  function renderCard() {
    const p = sel; if (!p) return;
    const K = p.sex === 'K', dead = !!selDead, c = campById(p.home);
    const partner = personById(p.partner);
    const rel = partner ? (K ? 'mąż: ' : 'żona: ') + esc(fullName(partner)) : p.widowed ? (K ? 'wdowa po ' : 'wdowiec po ') + esc(p.partnerName || '') : p.child ? '' : K ? 'samotna' : 'samotny';
    const prof = p.child ? profName(p) : isElder(p) ? (K ? 'starsza' : 'starszy') + (p.prof ? ', dawniej ' + PROF[p.prof][K ? 1 : 0] : '') : profName(p);
    let h = `<div class="nm">${esc(fullName(p))}${p.maiden && p.maiden !== p.surname ? ` <i>z d. ${esc(p.maiden)}</i>` : ''}</div>`;
    h += `<div>${yearsTxt(yearsOf(p))} · ${esc(prof)} · ${esc(c.name || 'osada')}</div>`;
    if (rel) h += `<div>${rel}</div>`;
    h += `<div class="st">${dead ? (K ? 'zmarła' : 'zmarł') + ' (' + esc(selDead) + ')' : esc(stateText(p))} · ${esc(TRAITS[p.trait][K ? 1 : 0])}</div>`;
    if (cardMore) {
      const L = lifeData;
      const born = (dayOf(p.born) < 1 ? 'przed powstaniem świata' : `dzień ${dayOf(p.born)}`) + (L ? ', świat nr ' + L.worldNo : '');
      const orig = p.origin === 'założyciel' ? (K ? 'założycielka świata' : 'założyciel świata') : p.origin === 'przybysz' ? (K ? 'przybyła z dalekich stron' : 'przybył z dalekich stron') : 'pokolenie ' + p.gen;
      h += `<div class="more"><div>${K ? 'Urodzona' : 'Urodzony'}: ${born} · ${esc(orig)}</div>`;
      if (p.father != null || p.mother != null) h += `<div>Rodzice: ${L ? kin(L.fatherP) + ' i ' + kin(L.motherP) : esc(p.fatherName) + ' i ' + esc(p.motherName)}</div>`;
      if (L && L.siblings.length) h += `<div>Rodzeństwo: ${L.siblings.map(kin).join(', ')}</div>`;
      const kids = L ? L.kids : p.kids.map((id) => personById(id)).filter(Boolean);
      if (kids.length) h += `<div>Dzieci (${kids.length}): ${kids.map((k) => (L ? kin(k) : esc(k.name))).join(', ')}</div>`;
      if (p.profs.length) h += `<div>Zajęcia: ${p.profs.map(([k, t]) => esc(PROF[k][K ? 1 : 0]) + ' (dz. ' + dayOf(t) + ')').join(' → ')}</div>`;
      const st = p.stat || {}, parts = [];
      if (st.wood) parts.push(st.wood + ' drewna'); if (st.food) parts.push(st.food + ' jedzenia'); if (st.stone) parts.push(st.stone + ' kamienia'); if (st.ore) parts.push(st.ore + ' rudy'); if (st.metal) parts.push('wytopiony metal: ' + st.metal);
      if (parts.length || st.built) h += `<div>Dorobek: ${parts.length ? (K ? 'przyniosła ' : 'przyniósł ') + parts.join(', ') : ''}${st.built ? (parts.length ? '; ' : '') + (K ? 'ukończyła ' : 'ukończył ') + st.built + ' budow' + (st.built === 1 ? 'ę' : 'y') : ''}</div>`;
      h += `<div class="dim">Przewidywany wiek: ${yearsTxt(Math.floor(p.life / 86400 * YEARS_PER_DAY))}</div>`;
      h += `<button data-c="less">mniej ▴</button></div>`;
    } else h += `<button data-c="more">więcej ▾</button>`;
    h += `<button data-c="close" class="x">✕</button>`;
    cardEl.innerHTML = h;
  }
  function openCard(p) {
    sel = p; selDead = null; cardOpen = true; cardMore = false; lifeData = null; cardUntil = performance.now() + 45000;
    cardEl.classList.add('on'); renderCard();
    if (IS_WALL) { autoTarget = p; autoUntil = performance.now() / 1000 + 45; }
  }
  function closeCard() { sel = null; cardOpen = false; cardEl.classList.remove('on'); }
  function cardButton(b) {
    const a = b.dataset.c;
    cardUntil = performance.now() + 60000;
    if (a === 'close') return closeCard();
    if (a === 'less') { cardMore = false; return renderCard(); }
    if (a === 'more') {
      cardMore = true; renderCard();
      if (worldId && sel && window.terra && window.terra.dbLife) { flushDb(); const id = sel.id; setTimeout(() => window.terra.dbLife(worldId, id).then((L) => { if (sel && sel.id === id && L) { lifeData = L; renderCard(); } }), 150); }
    }
  }
  cardEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) cardButton(b); });
  // kliknięcie w punkcie ekranu (okno: zdarzenie myszy, tapeta: przekazane z procesu głównego)
  function clickAt(cx, cy) {
    const wx = wrapX(camX + cx / SCALE), wy = camY + cy / SCALE;
    let best = null, bd = 1e9;
    for (const p of people) {
      if (p.hidden) continue;
      const dx = Math.abs(dWrap(p.x, wx)), top = p.y - (p.child ? 7 : 9);
      if (dx > 5 || wy < top - 2 || wy > p.y + 2) continue;
      const d = dx + Math.abs(wy - (p.y - 4)) * 0.5;
      if (d < bd) { bd = d; best = p; }
    }
    if (best) openCard(best); else if (cardOpen) closeCard();
  }
  if (window.terra && window.terra.onClick) window.terra.onClick((m) => {
    const x = m.fx * innerWidth, y = m.fy * innerHeight, el = document.elementFromPoint(x, y);
    const b = el && el.closest && el.closest('#card button');
    if (b) cardButton(b); else if (el && el.closest && el.closest('#card')) cardUntil = performance.now() + 60000; else clickAt(...toLogical(x, y));
  });
  setInterval(() => {
    if (!cardOpen) return;
    if (sel && !selDead && !people.includes(sel)) selDead = 'dzień ' + dayOf(nowS());
    if (performance.now() > cardUntil && (IS_WALL || selDead)) return closeCard();
    if (!cardMore || !lifeData) renderCard();
  }, 1000);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCard(); });
  if (Q.has('karta')) setTimeout(() => { const p = people.filter((q) => !q.child && q.partner != null && q.kids.length).sort((a, b) => b.kids.length - a.kids.length)[0] || people[0]; openCard(p); cardButton({ dataset: { c: 'more' } }); }, 1500);   // test: karta otwarta
  addEventListener('beforeunload', saveWorld);
  let last = performance.now(), lightTimer = 0, renderPaused = false, lastDraw = 0;
  const FPS = IS_WALL ? 30 : IS_WIDGET ? 12 : 60;
  if (window.terra) window.terra.onRender((m) => { renderPaused = m.paused; });
  // liczenie świata (także gdy nic nie jest rysowane)
  function step(now) {
    const gap = (now - last) / 1000; last = now;
    if (!TEST && gap > 5) { catchUp(Math.min(MAX_CATCH_S, gap * TIME_SCALE)); return 0; }   // np. po uśpieniu komputera
    const rdt = Math.min(IS_WALL || IS_WIDGET ? 1 : 0.1, gap), dt = rdt * SPEED * TIME_SCALE;
    simNow += dt * 1000;
    H0 = campHour();
    simulate(dt);
    return rdt;
  }
  setInterval(() => { if (renderPaused || performance.now() - lastDraw > 800) step(performance.now()); }, 250);
  // kamera tapety: zwykle nad obozem, czasem powoli płynie do kogoś, kto pracuje dalej
  let autoTarget = null, autoCamp = null, autoUntil = 0, skyLook = false;
  const skyThings = () => !!dev.flight;
  let manualUntil = 0, baseSm = null;   // po ręcznym przesunięciu kamera chwilę stoi, potem znów sama zwiedza
  if (window.terra && window.terra.onPan) window.terra.onPan((m) => {
    camX = wrapX(camX - m.dx * innerWidth / SCALE); camYOff -= m.dy * innerHeight / SCALE; camYWant = camYOff;
    manualUntil = performance.now() / 1000 + 60; autoTarget = null; autoUntil = manualUntil;
  });
  // gdy nikt nie rusza kamery, płynie ona powoli w jedną stronę dookoła świata (podpis wielkiej chwili lub start rakiety na chwilę ją zatrzymują)
  const DRIFT = Number(Q.get('dryf') || 3);   // piksele świata na sekundę
  let focusUntil = 0, drifting = false, shiftX = 0, shiftY = 0;
  function applyShift(extra) {   // przesunięcie gotowego obrazu: ułamek piksela + dryf od ostatniego rysowania (płynnie przy każdym odświeżeniu ekranu)
    let z = 1;
    if (zoomAnim) { const p = clamp((performance.now() - zoomAnim.t0) / ZOOM_MS, 0, 1), e = p * p * (3 - 2 * p); z = zoomAnim.a + (zoomAnim.b - zoomAnim.a) * e; }
    const tr = `translate(${(-(shiftX + extra) * SCALE).toFixed(2)}px,${(-shiftY * SCALE).toFixed(2)}px) scale(${z.toFixed(4)})`;
    const fx = FX() * SCALE, fy = FY(0.5) * SCALE;   // środek głównego ekranu zostaje w miejscu
    if (monCvs) for (const k of monCvs) { k.c.style.transformOrigin = `${(fx - k.sx * SCALE).toFixed(1)}px ${fy.toFixed(1)}px`; k.c.style.transform = tr; }
    else { cv.style.transformOrigin = `${fx.toFixed(1)}px ${fy.toFixed(1)}px`; cv.style.transform = tr; }
  }
  // przybliżanie: większe lub mniejsze piksele, środek głównego ekranu zostaje w tym samym miejscu świata
  const zoomFits = (z) => Math.ceil((MONS ? Math.max(...MONS.map((m) => m[0] + m[2])) - MINX : innerWidth) / z) <= WPX - 8;   // nie dalej niż cały świat naraz
  const ZOOM_MS = 700;
  let zoomAnim = null;   // { a, b: skala obrazu od-do, t0, then: skala do ustawienia po animacji }
  function zoomNow(z) { // natychmiastowa zmiana skali: ten sam punkt świata pośrodku głównego ekranu
    const cx = camX + FX(), wy = camY + FY(0.5), sT = (baseSm != null ? baseSm : camY - camYOff) + FY(0.56);
    SCALE = z; resize();
    camX = wrapX(cx - FX()); baseSm = sT - FY(0.56); camYOff = camYWant = wy - FY(0.5) - baseSm;
  }
  // zmiana skali czyści płótna, więc robi się ją tylko tuż przed rysowaniem klatki (inaczej ekran mignąłby na czarno)
  let zoomReq = null;
  const setZoom = (z, smooth = true) => { zoomReq = [z, smooth]; };
  function doZoom(z, smooth = true) {
    z = ZOOMS.includes(z) ? z : 3;
    while (!zoomFits(z) && z < 8) z = ZOOMS[ZOOMS.indexOf(z) + 1];
    if (zoomAnim && zoomAnim.then) zoomNow(zoomAnim.then);
    zoomAnim = null;
    if (z !== SCALE) {
      if (!smooth) zoomNow(z);
      else if (z > SCALE) zoomAnim = { a: 1, b: z / SCALE, t0: performance.now(), then: z };   // bliżej: gotowy obraz rośnie, na końcu rysuje się w nowej skali
      else { const r = SCALE / z; zoomNow(z); zoomAnim = { a: r, b: 1, t0: performance.now() }; }   // dalej: od razu więcej świata, obraz płynnie maleje
    }
    applyShift(0);
    if (window.terra && window.terra.zoomSaved) window.terra.zoomSaved(z);
  }
  const zoomStep = (d) => { const cur = (zoomReq && zoomReq[0]) || (zoomAnim && zoomAnim.then) || SCALE, z = ZOOMS[clamp(ZOOMS.indexOf(cur) + d, 0, ZOOMS.length - 1)]; if (z !== cur && zoomFits(z)) setZoom(z); };
  if (window.terra && window.terra.onZoom) window.terra.onZoom((m) => { if (m.set) setZoom(m.set); else zoomStep(m.step); });
  function autoCamera(dt) {
    const now = performance.now() / 1000;
    if (now < manualUntil) return;
    drifting = now > focusUntil;
    if (drifting) { camYWant = 0; camX = wrapX(camX + DRIFT * dt); return; }
    if (now > autoUntil) {
      const busy = people.filter((p) => ['chopping', 'picking', 'digging', 'building', 'migrate', 'smelting'].includes(p.state));
      const live = camps.filter((c) => c.settled && !c.abandoned);
      const r = Math.random();
      const below = people.filter((p) => p.riding || ((p.state === 'digging' || p.state === 'building') && p.y > surf[Math.floor(p.x / T)] * T + 10));
      autoTarget = below.length && r < 0.15 ? below[Math.floor(Math.random() * below.length)] : busy.length && r < 0.4 ? busy[Math.floor(Math.random() * busy.length)] : null;
      skyLook = !autoTarget && skyThings() && Math.random() < 0.3;
      const sights = builds.filter((s) => done(s) && s.kind !== 'lamp');
      autoCamp = !autoTarget && live.length > 1 && r < 0.65 ? live[Math.floor(Math.random() * live.length)] : !autoTarget && sights.length && r < 0.8 ? { col: sights[Math.floor(Math.random() * sights.length)].col } : camps[0];
      autoUntil = now + (autoTarget ? 90 : 180);
    }
    // pion: za kimś pod ziemią kamera zjeżdża w dół, czasem unosi się ku niebu
    const under = autoTarget && people.includes(autoTarget) && autoTarget.y > surf[Math.floor(autoTarget.x / T)] * T + 10;
    const baseY = Math.min(surf[wrapC(Math.floor((camX + FX()) / T))], surf[camp.col]) * T - FY(0.56);
    camYWant = under ? autoTarget.y - FY(0.5) - baseY : skyLook ? -VH * 0.4 : 0;
    const want = (autoTarget ? autoTarget.x : (autoCamp || camps[0]).col * T) - FX() - (autoTarget ? 0 : FW() * 0.05);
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
      const wh = (shown.t / 3600000) % 24, d = { getHours: () => Math.floor(wh), getMinutes: () => Math.floor((wh % 1) * 60) };
      momEl.querySelector('.when').textContent = (shown.recap > 1 ? `Gdy cię nie było (${shown.recap} wydarzeń) · ` : '') + `Dzień ${Math.max(1, Math.floor((shown.t / 1000 - (worldBorn || shown.t / 1000)) / 86400) + 1)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      momEl.querySelector('.text').textContent = shown.text;
      momEl.classList.add('on');
      if (shown.col != null && (IS_WALL || MODE === 'okno') && !Q.has('kamera')) { autoTarget = null; autoCamp = { col: shown.col }; autoUntil = focusUntil = performance.now() / 1000 + 45; if (MODE === 'okno') camTarget = wrapX(shown.col * T - VW / 2); }
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (renderPaused) { return; }
    if (now - lastDraw < 1000 / FPS - 2) {
      const extra = IS_WALL && drifting && performance.now() / 1000 > manualUntil ? DRIFT * Math.min(0.1, (now - lastDraw) / 1000) : 0;
      if (extra || zoomAnim) applyShift(extra);
      return;
    }
    if (zoomReq) { const [z, sm] = zoomReq; zoomReq = null; doZoom(z, sm); }
    if (zoomAnim && performance.now() - zoomAnim.t0 >= ZOOM_MS) { const z = zoomAnim.then; zoomAnim = null; if (z) zoomNow(z); }
    lastDraw = now;
    const dt = step(now);
    const t = now / 1000;
    if (needRepaint) { needRepaint = false; paintAll(); }
    paintDirty();
    if (IS_WIDGET) {
      planetTimer -= dt;
      if (planetTimer <= 0) { lightTimer -= 1; if (lightTimer <= 0) { computeLight(); lightTimer = 4; } drawPlanet(camp.col * T - VW / 2); planetTimer = 0.25; }
      return;
    }
    updateMoment(performance.now());
    if (IS_WALL) autoCamera(dt);
    const rk = builds.find((s) => s.kind === 'rocket' && s.launched && nowS() - s.launched < 900);
    if (rk && (IS_WALL || MODE === 'okno')) { // kamera leci za rakietą do nieba
      const cc = wrapC(Math.floor((camX + FX()) / T)), base = Math.min(surf[cc], surf[camp.col]) * T - FY(0.56);
      camYWant = groundY(rk.col) - 30 - rocketAlt(rk) - FY(0.5) - base;
      if (IS_WALL) { autoTarget = null; autoCamp = { col: rk.col }; autoUntil = focusUntil = performance.now() / 1000 + 30; } else if (!drag) camTarget = wrapX(rk.col * T - VW / 2);
    }
    if (keys.has('ArrowLeft')) { camX = wrapX(camX - 120 * Math.min(0.1, dt)); camTarget = null; }
    if (keys.has('ArrowRight')) { camX = wrapX(camX + 120 * Math.min(0.1, dt)); camTarget = null; }
    if (keys.has('ArrowUp')) { camYOff -= 90 * Math.min(0.1, dt); camYWant = camYOff; }
    if (keys.has('ArrowDown')) { camYOff += 90 * Math.min(0.1, dt); camYWant = camYOff; }
    camYOff += (camYWant - camYOff) * Math.min(1, dt * 0.4);
    if (camTarget != null) { const d = dWrap(camX, camTarget); camX = wrapX(camX + d * Math.min(1, dt * 3)); if (Math.abs(d) < 1) camTarget = null; }
    const centerCol = wrapC(Math.floor((camX + VW / 2) / T));
    const baseRaw = Math.min(surf[wrapC(Math.floor((camX + FX()) / T))], surf[camp.col]) * T - FY(0.56);
    baseSm = baseSm == null || Math.abs(baseRaw - baseSm) > VH ? baseRaw : baseSm + (baseRaw - baseSm) * Math.min(1, dt * 0.5);   // łagodnie w górę i w dół nad górami
    const baseY = baseSm;
    camYOff = clamp(camYOff, -VH * 0.9 - baseY, HPX - VH - baseY); camYWant = clamp(camYWant, -VH * 0.9 - baseY, HPX - VH - baseY);
    // płynny ruch: świat rysowany w całych pikselach, a ułamek piksela przesuwa gotowy obraz na ekranie
    const camYf = clamp(baseY + camYOff, -VH * 0.9, HPX - VH);
    camY = Math.floor(camYf);
    const fracX = camX - Math.floor(camX), fracY = camYf - camY;
    camX -= fracX; camFracX = fracX;

    drawSky(camX, camY, t);
    blitWrapped(tileCv, WPX, 1, camX, camY);
    drawWater(camX, camY, t);
    drawFish(camX, camY, t);
    drawCreek(camX, camY, t);
    const campSol = solar(H0), campNight = campSol >= 19.5 || campSol < 6;
    drawWires(camX, camY);
    drawSkyThings(camX, camY, t);
    drawBirds(camX, camY, t);
    for (const s of builds) drawBuild(s, camX, camY, t, campNight, dt);
    for (const c of camps) { drawFields(c, camX, camY, t); drawStock(c, camX, camY); for (const u of c.huts) { drawHut(u, camX, camY, campNight, t); drawSoot(u, camX, camY); } drawTotem(c, camX, camY); drawSnowman(c, camX, camY); drawFeast(c, camX, camY, t); if (c.fireLit) drawFire(c, camX, camY, t, campNight); drawBoat(c, camX, camY, t); }
    drawShips(camX, camY, t);
    drawAnimals(camX, camY, t);
    for (const p of people) drawPerson(p, camX, camY, t);
    if (sel && !selDead && !sel.hidden) { // znacznik nad wybraną osobą
      const x = Math.round(sxOf(sel.x, camX)), y = Math.round(sel.y - camY) - (sel.child ? 9 : 11) - (Math.floor(t * 2) % 2);
      ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y + 1, 1, 1);
    }
    if (sel && !selDead && MODE === 'okno' && camTarget == null && !drag) { const d = dWrap(camX + VW / 2, sel.x); if (Math.abs(d) > VW * 0.3) camTarget = wrapX(sel.x - VW / 2); }
    lightTimer -= dt;
    if (lightTimer <= 0) { computeLight(); lightTimer = 0.5; }
    ctx.imageSmoothingEnabled = false;
    blitWrapped(lightCv, TW, T, camX, camY);
    if (camY < 0) { // nad górną krawędzią świata: ta sama ciemność co w najwyższym wierszu
      const sx = wrapX(camX) / T, w = VW / T, first = Math.min(w, TW - sx);
      ctx.drawImage(lightCv, sx, 0, first, 1, 0, 0, first * T, -camY);
      if (first < w) ctx.drawImage(lightCv, 0, 0, w - first, 1, first * T, 0, (w - first) * T, -camY);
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
    if (sunCamp < 0.9 && powerOn()) for (const s of builds) { // latarnie
      if (s.kind !== 'lamp' || !done(s)) continue;
      const lx = sxOf(s.col * T + 2, camX), ly = groundY(s.col) - 9 - camY;
      if (lx < -30 || lx > VW + 30) continue;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 22); g.addColorStop(0, `rgba(255,240,190,${0.3 * (1 - sunCamp)})`); g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = g; ctx.fillRect(lx - 22, ly - 22, 44, 44);
      ctx.globalCompositeOperation = 'source-over';
    }
    drawGlow(camX, camY, t);
    drawWeather(camX, camY, dt);
    planetTimer -= dt;
    if (showPlanet && planetTimer <= 0) { drawPlanet(camX); planetTimer = 0.25; }
    const hh = Math.floor(H0), mm = Math.floor((H0 - hh) * 60);
    camX = wrapX(camX + fracX);
    shiftX = fracX; shiftY = fracY; applyShift(0);
    if (!monCvs) { cv.style.width = VW * SCALE + 'px'; cv.style.height = VH * SCALE + 'px'; }
    if (monCvs) for (const k of monCvs) k.x.drawImage(cv, k.sx, 0, k.c.width, k.c.height, 0, 0, k.c.width, k.c.height);   // kawałki pasa na poszczególne ekrany
    if (IS_WALL) return;   // tapeta bez napisów
    const sum = (k) => camps.reduce((n, c) => n + (c.stock[k] || 0), 0), wd = (nowS() - (worldBorn || nowS())) / 86400;
    document.getElementById('hud').innerHTML = `Terrarium · <span>${SEASONS[season]}</span>, rok ${Math.floor(wd / YEAR_DAYS) + 1} · <span>${eraName()}</span> · wiatr ${Math.round(weather.wind * 100)}%${precipAt(camX + VW / 2) > 0.1 ? (snowsAt(camX + VW / 2) ? ' · śnieg' : ' · deszcz') : ''} · zapasy: drewno ${sum('wood')}, jedzenie ${sum('food')}, kamień ${sum('stone')}, ruda ${sum('ore')}, metal ${sum('metal')}${sum('coal') ? ', węgiel ' + sum('coal') : ''}${sum('gold') ? ', złoto ' + sum('gold') : ''}${sum('crystal') ? ', kryształy ' + sum('crystal') : ''}${powerOn() ? ' · <span>prąd</span>' : ''}<br>w obozie ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · mieszkańców: <span>${people.length}</span> (starszych: ${people.filter(isElder).length}, dzieci: ${people.filter((p) => p.child).length}) · osad: <span>${camps.filter((c) => c.settled && !c.abandoned).length}</span> · chat: <span>${camps.reduce((n, c) => n + c.huts.filter((u) => u.progress >= 1 && !u.ruin).length, 0)}</span> · grobów: <span>${camps.reduce((n, c) => n + c.graves, 0)}</span> · dzień <span>${Math.floor((nowS() - (worldBorn || nowS())) / 86400) + 1}</span><br><small>strzałki, kółko lub przeciąganie: kamera · kliknij mieszkańca: karta · Spacja: obóz · P: planetka</small>`;
  }
  document.querySelectorAll('#wbtn button').forEach((b) => b.addEventListener('click', () => window.terra && window.terra.widgetAction(b.dataset.a)));
  if (!zoomFits(SCALE)) doZoom(SCALE, false);
  if (Q.has('zoomdo')) setTimeout(() => setZoom(Number(Q.get('zoomdo')), !Q.has('ostro')), 2500);   // test: zmiana przybliżenia w trakcie
  requestAnimationFrame(frame);
  window.__ter = { save: () => { saveWorld(); flushDb(); }, people, camps, builds, weather, spans, creek, dev, moments, moment, look: () => ({ season, yearPos, look }), setCam: (c) => { camX = wrapX(c * T - VW / 2); } };
})();
