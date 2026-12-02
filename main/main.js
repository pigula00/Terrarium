// ============================================================
//  Terrarium – proces główny: ikona w zasobniku, ustawienia,
//  widoki (tapeta pod ikonami / widżet na pulpicie / widżet na wierzchu / okno).
//  W danej chwili działa jeden widok; on liczy świat i go zapisuje.
//  Opcje testowe: --styl=tapeta|widzet|widzet-wierzch|okno  --q="godzina=21"
//                 --zrzut=plik.png --po=sekundy  --log  --test (osobny folder danych)
// ============================================================
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');

const argVal = (n) => { const a = process.argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.split('=').slice(1).join('=') : null; };
const TEST = process.argv.includes('--test');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); // tapeta nie może być uznana za zasłoniętą
app.setPath('userData', path.join(app.getPath('appData'), TEST ? 'terrarium-test' : 'terrarium'));
app.setAppUserModelId(app.isPackaged ? 'terrarium' : process.execPath);
if (!TEST && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const ROOT = path.join(__dirname, '..');
const SETTINGS = path.join(app.getPath('userData'), 'ustawienia.json');
let settings = { style: 'tapeta', widgetSize: 340, widgetPos: null };
try { Object.assign(settings, JSON.parse(fs.readFileSync(SETTINGS, 'utf8'))); } catch { /* pierwszy start */ }
if (argVal('styl')) settings.style = argVal('styl');
const saveSettings = () => { if (TEST) return; try { fs.mkdirSync(path.dirname(SETTINGS), { recursive: true }); fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2)); } catch { } };

let wallpaper = null; // moduł Windows (ładowany tylko na Windows)
if (process.platform === 'win32') wallpaper = require('./wallpaper');
let view = null, viewStyle = null, tray = null, quitting = false, paused = null, screenLocked = false, widgetShape = null;

// ---------- prostokąt monitora w fizycznych pikselach ----------
function physicalRect(d = screen.getPrimaryDisplay()) {
  const tl = screen.dipToScreenPoint({ x: d.bounds.x, y: d.bounds.y });
  return { x: tl.x, y: tl.y, w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor), d };
}

// ---------- widoki ----------
const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false };
function load(win, style) {
  const q = new URLSearchParams(argVal('q') || '');
  q.set('tryb', style);
  if (TEST) q.set('test', '1');
  win.loadFile(path.join(ROOT, 'renderer', 'terrarium.html'), { search: q.toString() });
  if (process.argv.includes('--log')) win.webContents.on('console-message', (e) => console.log('[widok]', e.level, e.message));
}

function widgetBounds() {
  const d = screen.getPrimaryDisplay(), size = settings.widgetSize || 340, wa = d.workArea;
  let pos = settings.widgetPos;
  const ok = pos && screen.getAllDisplays().some((x) => pos.x >= x.bounds.x - 50 && pos.y >= x.bounds.y - 50 && pos.x + size <= x.bounds.x + x.bounds.width + 50 && pos.y + size <= x.bounds.y + x.bounds.height + 50);
  if (!ok) pos = { x: wa.x + wa.width - size - 40, y: wa.y + wa.height - size - 40 };
  return { x: Math.round(pos.x), y: Math.round(pos.y), width: size, height: size };
}

function createView(style) {
  closeView();
  if (TEST) return createTestView(style);
  viewStyle = style;
  paused = null;
  if (style === 'okno') {
    view = new BrowserWindow({ width: 1600, height: 900, backgroundColor: '#05060a', title: 'Terrarium', autoHideMenuBar: true, show: false, icon: trayIcon(64), webPreferences });
    load(view, style);
    view.once('ready-to-show', () => (argVal('zrzut') ? view.showInactive() : view.show()));
    view.on('close', (e) => { if (!quitting) { e.preventDefault(); setStyle(settings.lastDesktop || 'tapeta'); } });
  } else if (style === 'tapeta' && wallpaper) {
    const r = physicalRect();
    view = new BrowserWindow({ x: r.d.bounds.x, y: r.d.bounds.y, width: r.d.size.width, height: r.d.size.height, frame: false, thickFrame: false, show: false, skipTaskbar: true, resizable: false, focusable: false, backgroundColor: '#05060a', webPreferences });
    load(view, style);
    view.once('ready-to-show', () => {
      const res = wallpaper.attach(view, r);
      if (!res.ok) { console.error('tapeta:', res.reason); setStyle('okno'); return; }
      view.showInactive(); updatePause();
    });
  } else if (style === 'widzet' || style === 'widzet-wierzch') {
    const onTop = style === 'widzet-wierzch' || !wallpaper;
    const b = widgetBounds();
    view = new BrowserWindow({ ...b, frame: false, thickFrame: false, show: false, skipTaskbar: true, resizable: false, transparent: onTop, hasShadow: false, focusable: onTop, alwaysOnTop: onTop, backgroundColor: onTop ? '#00000000' : '#05060a', webPreferences });
    load(view, style);
    view.once('ready-to-show', () => {
      if (onTop) { view.setAlwaysOnTop(true, 'floating'); view.showInactive(); }
      else {
        const d = screen.getPrimaryDisplay(), sc = d.scaleFactor, tl = screen.dipToScreenPoint({ x: b.x, y: b.y });
        const rect = { x: tl.x, y: tl.y, w: Math.round(b.width * sc), h: Math.round(b.height * sc) };
        const res = wallpaper.attach(view, rect);
        if (!res.ok) { setStyle('widzet-wierzch'); return; }
        view.showInactive();
        widgetShape = { w: rect.w, h: rect.h };
        applyWidgetShape(); setTimeout(applyWidgetShape, 400); setTimeout(applyWidgetShape, 1500);
      }
      updatePause();
    });
    view.on('moved', () => { if (view && onTop) { const [x, y] = view.getPosition(); settings.widgetPos = { x, y }; saveSettings(); } });
  }
  if (view) view.on('closed', () => { view = null; });
  updateTray();
}

// Okno testowe: rysuje ten sam widok, ale daleko poza ekranem (nie przeszkadza przy pracy)
function createTestView(style) {
  viewStyle = style; paused = false;
  const widget = style.startsWith('widzet'), size = widget ? { width: settings.widgetSize || 340, height: settings.widgetSize || 340 } : style === 'tapeta' ? { width: 2560, height: 1440 } : { width: 1600, height: 900 };
  view = new BrowserWindow({ ...size, x: -32000, y: -32000, frame: false, show: false, skipTaskbar: true, focusable: false, transparent: widget, backgroundColor: widget ? '#00000000' : '#05060a', webPreferences });
  load(view, style);
  view.once('ready-to-show', () => { view.setPosition(-32000, -32000); view.showInactive(); });
  view.on('closed', () => { view = null; });
}

function applyWidgetShape() {
  if (!widgetShape || !view || view.isDestroyed() || viewStyle !== 'widzet' || !wallpaper) return;
  wallpaper.roundShape(view, widgetShape.w, widgetShape.h, 0.97);
}

function closeView() {
  widgetShape = null;
  if (view && !view.isDestroyed()) { view.removeAllListeners('close'); view.destroy(); }
  view = null;
}

// Przed zmianą widoku obecny widok zapisuje świat, a nowy go wczyta
async function setStyle(style) {
  if (view && !view.isDestroyed()) await view.webContents.executeJavaScript('window.__ter && window.__ter.save()').catch(() => {});
  if (style !== 'okno' && style !== 'off') settings.lastDesktop = style;
  settings.style = style; saveSettings();
  if (style === 'off') { closeView(); viewStyle = 'off'; updateTray(); return; }
  createView(style);
}

// ---------- oszczędzanie: rysowanie wstrzymane, gdy nikt nie widzi (symulacja liczy się dalej) ----------
function updatePause() {
  if (!view || view.isDestroyed() || viewStyle === 'okno') return;
  const onTop = viewStyle === 'widzet-wierzch';
  const covered = wallpaper && wallpaper.foregroundIsFullscreen(physicalRect(), onTop);
  const p = argVal('zrzut') ? false : !!(screenLocked || covered);
  if (p !== paused) { paused = p; view.webContents.send('render', { paused: p }); }
}
function watchdog() {
  updatePause();
  applyWidgetShape();
  // restart Eksploratora odpina tapetę: tworzymy widok od nowa
  if ((viewStyle === 'tapeta' || viewStyle === 'widzet') && view && !view.isDestroyed() && view.isVisible() && wallpaper && !wallpaper.stillAttached(view)) setStyle(viewStyle);
}

// ---------- zasobnik ----------
function trayIcon(size = 32) {
  // mała pikselowa planetka z obozem
  const buf = Buffer.alloc(size * size * 4), r0 = size * 0.42, c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5 - c) / r0, dy = (y + 0.5 - c) / r0, d = Math.hypot(dx, dy), o = (y * size + x) * 4;
    if (d > 1) continue;
    let col = d > 0.82 ? [86, 160, 58] : d > 0.62 ? [122, 82, 52] : d > 0.3 ? [100, 100, 110] : [240, 140, 40];
    if (d > 0.82 && dy < -0.5 && Math.abs(dx) < 0.25) col = [255, 200, 90];
    const light = 0.75 + 0.35 * (-dx * 0.6 - dy * 0.4);
    buf[o] = Math.min(255, col[2] * light); buf[o + 1] = Math.min(255, col[1] * light); buf[o + 2] = Math.min(255, col[0] * light); buf[o + 3] = 255;
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}
const loginArgs = () => (app.isPackaged ? {} : { path: process.execPath, args: [ROOT] });
function updateTray() {
  if (!tray) return;
  const radio = (label, style) => ({ label, type: 'radio', checked: viewStyle === style, click: () => setStyle(style) });
  tray.setToolTip('Terrarium');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Terrarium', enabled: false },
    { type: 'separator' },
    radio('Tapeta (pod ikonami pulpitu)', 'tapeta'),
    radio('Widżet na pulpicie', 'widzet'),
    radio('Widżet zawsze na wierzchu', 'widzet-wierzch'),
    radio('Okno', 'okno'),
    radio('Ukryte (świat żyje dalej po ponownym otwarciu)', 'off'),
    { type: 'separator' },
    { label: 'Większy widżet', enabled: viewStyle && viewStyle.startsWith('widzet'), click: () => { settings.widgetSize = Math.min(640, (settings.widgetSize || 340) + 60); setStyle(viewStyle); } },
    { label: 'Mniejszy widżet', enabled: viewStyle && viewStyle.startsWith('widzet'), click: () => { settings.widgetSize = Math.max(200, (settings.widgetSize || 340) - 60); setStyle(viewStyle); } },
    { label: 'Uruchamiaj razem z Windows', type: 'checkbox', checked: app.getLoginItemSettings(loginArgs()).openAtLogin, click: (i) => app.setLoginItemSettings({ ...loginArgs(), openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: 'Zakończ', click: () => app.quit() },
  ]));
}

// ---------- kronika (SQLite) ----------
let db = null;
function openDb() {
  try { db = require('./db'); db.open(path.join(app.getPath('userData'), 'kronika.db')); } catch (e) { console.error('baza:', e.message); db = null; }
}
ipcMain.handle('db:world', (_e, seed, ending) => (db ? db.world(seed, ending) : null));
ipcMain.on('db', (_e, w, batch) => { try { if (db && w) db.apply(w, batch); } catch (e) { console.error('baza:', e.message); } });
ipcMain.handle('db:life', (_e, w, id) => { try { return db ? db.life(w, id) : null; } catch (e) { console.error('baza:', e.message); return null; } });

// ---------- kliknięcia w tapetę (krótkie kliknięcie na pustym pulpicie) ----------
let mouseWas = false, downAt = null, panAt = null;
function pollMouse() {
  if (viewStyle !== 'tapeta' || !view || view.isDestroyed() || paused || !wallpaper || TEST) { mouseWas = false; return; }
  const down = wallpaper.mouseDown();
  if (down && !mouseWas) downAt = wallpaper.cursor();
  if (!down && mouseWas && downAt) {
    const p = wallpaper.cursor(), r = physicalRect();
    if (Math.abs(p.x - downAt.x) + Math.abs(p.y - downAt.y) < 8 && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h && wallpaper.desktopInFront())
      view.webContents.send('click', { fx: (p.x - r.x) / r.w, fy: (p.y - r.y) / r.h });
  }
  mouseWas = down;
  // przesuwanie świata wciśniętym kółkiem (środkowy przycisk) nad pustym pulpitem
  const mid = wallpaper.mouseDown(0x04);
  if (mid) {
    const p = wallpaper.cursor(), r = physicalRect();
    if (!panAt) panAt = wallpaper.desktopUnder(p) ? p : false;
    else if (panAt && (p.x !== panAt.x || p.y !== panAt.y)) { view.webContents.send('pan', { dx: (p.x - panAt.x) / r.w, dy: (p.y - panAt.y) / r.h }); panAt = p; }
  } else panAt = null;
}

// ---------- IPC ----------
ipcMain.on('widget:action', (_e, a) => {
  if (a === 'full') setStyle('tapeta');
  else if (a === 'pin') setStyle('widzet');
  else if (a === 'window') setStyle('okno');
  else if (a === 'hide') setStyle('off');
});

// ---------- start / koniec ----------
app.on('second-instance', () => setStyle('okno'));
app.on('window-all-closed', () => { /* żyje w zasobniku */ });
app.whenReady().then(() => {
  openDb();
  tray = new Tray(trayIcon(32));
  tray.on('click', () => setStyle(viewStyle === 'okno' ? (settings.lastDesktop || 'tapeta') : 'okno'));
  if (settings.style !== 'off') createView(settings.style); else { viewStyle = 'off'; updateTray(); }
  setInterval(watchdog, 3000);
  setInterval(pollMouse, 20);
  powerMonitor.on('lock-screen', () => { screenLocked = true; updatePause(); });
  powerMonitor.on('unlock-screen', () => { screenLocked = false; updatePause(); });
  screen.on('display-metrics-changed', () => { if (viewStyle === 'tapeta' || viewStyle === 'widzet') setTimeout(() => setStyle(viewStyle), 800); });

  const shot = argVal('zrzut');
  if (shot) setTimeout(async () => {
    try {
      await view.webContents.executeJavaScript('window.__ter && window.__ter.save()').catch(() => {});
      const img = await view.webContents.capturePage();
      fs.writeFileSync(shot, img.toPNG());
      console.log('ZRZUT', shot);
    } catch (e) { console.error('zrzut', e); }
    quitting = true; app.quit();
  }, Number(argVal('po') || 6) * 1000);
});
app.on('before-quit', async (e) => {
  if (quitting) return;
  e.preventDefault(); quitting = true;
  if (view && !view.isDestroyed()) await view.webContents.executeJavaScript('window.__ter && window.__ter.save()').catch(() => {});
  app.exit(0);
});
