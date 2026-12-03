// Kronika wszystkich światów i ludzi w bazie SQLite (wbudowany node:sqlite, plik kronika.db w folderze danych).
// Widok wysyła paczki zdarzeń; zapisy są powtarzalne (świat po wczytaniu zapisu może powtórzyć kilka zdarzeń).
const { DatabaseSync } = require('node:sqlite');

let db = null;

function open(file) {
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS worlds (
      id INTEGER PRIMARY KEY AUTOINCREMENT, seed INTEGER NOT NULL, started TEXT NOT NULL, ended TEXT,
      end_kind TEXT, days REAL, peak INTEGER DEFAULT 0, born INTEGER DEFAULT 0, ending TEXT
    );
    CREATE TABLE IF NOT EXISTS people (
      world INTEGER NOT NULL, id INTEGER NOT NULL, name TEXT, surname TEXT, maiden TEXT, sex TEXT,
      born REAL, died REAL, cause TEXT, father INTEGER, mother INTEGER, partner INTEGER, prof TEXT,
      camp INTEGER, trait TEXT, gen INTEGER, origin TEXT, life REAL, stat TEXT,
      PRIMARY KEY (world, id)
    );
    CREATE TABLE IF NOT EXISTS events (
      world INTEGER NOT NULL, t REAL NOT NULL, kind TEXT NOT NULL, who INTEGER, other INTEGER, text TEXT,
      UNIQUE (world, t, kind, who, text)
    );
    CREATE INDEX IF NOT EXISTS people_parents ON people (world, father, mother);
  `);
  return db;
}

// świat o danym ziarnie (ten sam przy każdym wczytaniu strony) albo nowy
function world(seed, ending) {
  const row = db.prepare('SELECT id FROM worlds WHERE seed = ? AND ended IS NULL ORDER BY id DESC LIMIT 1').get(seed);
  if (row) return row.id;
  return Number(db.prepare('INSERT INTO worlds (seed, started, ending) VALUES (?, ?, ?)').run(seed, new Date().toISOString(), ending || null).lastInsertRowid);
}

function apply(w, batch) {
  const upPerson = db.prepare(`INSERT INTO people (world, id, name, surname, maiden, sex, born, father, mother, partner, prof, camp, trait, gen, origin, life)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (world, id) DO UPDATE SET name = excluded.name, surname = excluded.surname, maiden = excluded.maiden, partner = excluded.partner,
      prof = COALESCE(excluded.prof, people.prof), camp = excluded.camp`);
  const die = db.prepare('UPDATE people SET died = ?, cause = ?, stat = ?, prof = COALESCE(?, prof) WHERE world = ? AND id = ?');
  const prof = db.prepare('UPDATE people SET prof = ? WHERE world = ? AND id = ?');
  const evs = db.prepare('INSERT OR IGNORE INTO events (world, t, kind, who, other, text) VALUES (?, ?, ?, ?, ?, ?)');
  const ev = { run: (w0, t, k, who, other, text) => evs.run(w0, t, k, who ?? 0, other ?? null, text ?? '') };   // NULL w UNIQUE nie blokuje powtórek
  const n = (v) => (v === undefined ? null : v);
  db.exec('BEGIN');
  try {
    for (const e of batch) {
      if (e.kind === 'person') upPerson.run(w, e.id, e.name, e.surname, n(e.maiden), e.sex, e.born, n(e.father), n(e.mother), n(e.partner), n(e.prof), n(e.camp), n(e.trait), n(e.gen), n(e.origin), n(e.life));
      else if (e.kind === 'death') { die.run(e.t, e.cause, JSON.stringify(e.stat || {}), n(e.prof), w, e.id); ev.run(w, e.t, 'death', e.id, null, e.cause); }
      else if (e.kind === 'prof') { prof.run(e.prof, w, e.id); ev.run(w, e.t, 'prof', e.id, null, e.prof); }
      else if (e.kind === 'pair') ev.run(w, e.t, 'pair', e.a, e.b, null);
      else if (e.kind === 'adult') ev.run(w, e.t, 'adult', e.id, null, null);
      else if (e.kind === 'event') ev.run(w, e.t, 'event', null, null, e.text);
      else if (e.kind === 'world') db.prepare('UPDATE worlds SET peak = MAX(peak, ?), born = ?, days = ? WHERE id = ?').run(e.peak, e.born, e.days, w);
      else if (e.kind === 'end') db.prepare('UPDATE worlds SET ended = ?, end_kind = ?, days = ? WHERE id = ?').run(new Date().toISOString(), e.how, e.days, w);
    }
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
}

// pełny życiorys jednej osoby: rodzice, partner, dzieci, zawody, zdarzenia
function life(w, id) {
  const p = db.prepare('SELECT * FROM people WHERE world = ? AND id = ?').get(w, id);
  if (!p) return null;
  const nm = (x) => (x == null ? null : db.prepare('SELECT id, name, surname, sex, born, died FROM people WHERE world = ? AND id = ?').get(w, x) || null);
  return {
    ...p,
    fatherP: nm(p.father), motherP: nm(p.mother), partnerP: nm(p.partner),
    kids: db.prepare('SELECT id, name, surname, sex, born, died FROM people WHERE world = ? AND (father = ? OR mother = ?) ORDER BY born').all(w, id, id),
    siblings: p.mother == null ? [] : db.prepare('SELECT id, name, surname, sex, born, died FROM people WHERE world = ? AND id != ? AND (mother = ? OR (father IS NOT NULL AND father = ?)) ORDER BY born').all(w, id, p.mother, p.father ?? -1),
    events: db.prepare("SELECT t, kind, other, text FROM events WHERE world = ? AND (who = ? OR other = ?) ORDER BY t").all(w, id, id),
    worldNo: db.prepare('SELECT COUNT(*) AS n FROM worlds WHERE id <= ?').get(w).n,
  };
}

// kronika: lista światów i pełne dane jednego świata (ludzie, zdarzenia)
function worlds() {
  return db.prepare('SELECT w.*, (SELECT COUNT(*) FROM people p WHERE p.world = w.id) AS people, (SELECT MAX(t) FROM events e WHERE e.world = w.id) AS last FROM worlds w ORDER BY w.id DESC').all();
}
function worldData(w) {
  return {
    people: db.prepare('SELECT id, name, surname, maiden, sex, born, died, cause, father, mother, partner, prof, camp, trait, gen, origin, life, stat FROM people WHERE world = ? ORDER BY born').all(w),
    events: db.prepare('SELECT t, kind, who, other, text FROM events WHERE world = ? ORDER BY t').all(w),
  };
}

module.exports = { open, world, apply, life, worlds, worldData };
