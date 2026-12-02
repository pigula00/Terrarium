// ============================================================
//  Tryb tapety: wpina okno Electrona pod ikony pulpitu Windows.
//  Na nowszych Windows 11 (24H2+) okna pulpitu wyglądają tak:
//    Progman
//      ├─ SHELLDLL_DefView  (ikony)
//      ├─ [nasze okno]      <- wstawiamy tutaj
//      └─ WorkerW           (tapeta systemowa)
//  Na starszych systemach ikony siedzą w osobnym WorkerW, a tapeta w drugim.
// ============================================================
const w = require('./win32');

const GWL_STYLE = -16;
const WS_CHILD = 0x40000000n, WS_POPUP = 0x80000000n, WS_CAPTION = 0x00C00000n, WS_THICKFRAME = 0x00040000n;
const SWP_NOACTIVATE = 0x0010, SWP_SHOWWINDOW = 0x0040, SWP_NOZORDER = 0x0004;

let attachedTo = 0n;

// rect = położenie monitora w fizycznych pikselach ekranu {x, y, w, h}
function attach(win, rect) {
  try {
    const hwnd = w.fromBuffer(win.getNativeWindowHandle());
    const progman = w.api.FindWindowW('Progman', null);
    if (!progman) return { ok: false, reason: 'Nie znaleziono okna Progman' };
    const res = [0];
    // Prośba do Eksploratora o utworzenie warstwy WorkerW za ikonami
    w.api.SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, 0, 1000, res);
    w.api.SendMessageTimeoutW(progman, 0x052C, 0, 0, 0, 1000, res);

    let style = BigInt(w.api.GetWindowLongPtrW(hwnd, GWL_STYLE));
    style = (style & ~(WS_POPUP | WS_CAPTION | WS_THICKFRAME)) | WS_CHILD;
    w.api.SetWindowLongPtrW(hwnd, GWL_STYLE, style);

    // Warstwa pulpitu obejmuje wszystkie monitory i może zaczynać się w ujemnych współrzędnych
    // (np. gdy drugi monitor stoi wyżej), więc pozycję liczymy względem niej.
    const toLocal = (parent) => { const pr = {}; w.api.GetWindowRect(parent, pr); return { x: rect.x - pr.left, y: rect.y - pr.top }; };
    const defview = w.api.FindWindowExW(progman, null, 'SHELLDLL_DefView', null);
    if (defview) {
      const pos = toLocal(progman);
      // Nowy układ (Windows 11 24H2+): wstaw pod ikonami, nad tapetą systemową
      w.api.SetParent(hwnd, progman);
      w.api.SetWindowPos(hwnd, defview, pos.x, pos.y, rect.w, rect.h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
      attachedTo = w.addr(progman);
      return { ok: true, layout: 'progman' };
    }
    // Stary układ: znajdź WorkerW, który leży ZA oknem z ikonami
    let target = null;
    for (const top of w.topLevel()) {
      if (w.className(top) !== 'WorkerW') continue;
      if (w.api.FindWindowExW(top, null, 'SHELLDLL_DefView', null)) {
        target = w.api.FindWindowExW(null, top, 'WorkerW', null);
        break;
      }
    }
    if (!target) return { ok: false, reason: 'Nie znaleziono warstwy WorkerW' };
    w.api.SetParent(hwnd, target);
    const pos = toLocal(target);
    w.api.SetWindowPos(hwnd, null, pos.x, pos.y, rect.w, rect.h, SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOZORDER);
    attachedTo = w.addr(target);
    return { ok: true, layout: 'workerw' };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

// Czy okno nadal jest wpięte (np. po restarcie Eksploratora trzeba wpiąć je ponownie)
function stillAttached(win) {
  try {
    const hwnd = w.fromBuffer(win.getNativeWindowHandle());
    const parent = w.addr(w.api.GetParent(hwnd));
    if (!parent || parent !== attachedTo) return false;
    const progman = w.addr(w.api.FindWindowW('Progman', null));
    return progman !== 0n;
  } catch { return false; }
}

// Czy pulpit jest zasłonięty: aplikacja pełnoekranowa (gra, film) albo zmaksymalizowane okno?
const IGNORE = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd']);
function foregroundIsFullscreen(rect, ignoreMaximized = false) {
  try {
    const fg = w.api.GetForegroundWindow();
    if (!fg) return false;
    if (IGNORE.has(w.className(fg))) return false;
    // pauza tylko wtedy, gdy okno na pierwszym planie zasłania prawie cały ekran z tapetą
    // (zmaksymalizowane okno na innym monitorze nie wstrzymuje tapety)
    const r = {};
    if (!w.api.GetWindowRect(fg, r)) return false;
    const ox = Math.max(0, Math.min(r.right, rect.x + rect.w) - Math.max(r.left, rect.x));
    const oy = Math.max(0, Math.min(r.bottom, rect.y + rect.h) - Math.max(r.top, rect.y));
    return ox * oy >= rect.w * rect.h * (ignoreMaximized ? 0.99 : 0.88);
  } catch { return false; }
}

// Okrągły kształt okna (widżet przyklejony do pulpitu nie może być przezroczysty)
// frac: jaka część połowy okna to tarcza planety (reszta zostaje odcięta)
function roundShape(win, pw, ph, frac = 1) {
  try {
    const hwnd = w.fromBuffer(win.getNativeWindowHandle());
    const rx = Math.round(pw / 2 * frac), ry = Math.round(ph / 2 * frac);
    const cx = Math.round(pw / 2), cy = Math.round(ph / 2);
    return w.api.SetWindowRgn(hwnd, w.api.CreateEllipticRgn(cx - rx, cy - ry, cx + rx + 1, cy + ry + 1), true) !== 0;
  } catch (e) { return false; }
}

// Kliknięcia w tapetę: okno leży pod ikonami, więc mysz czytamy bezpośrednio z systemu
const mouseDown = (vk = 0x01) => { try { return (w.api.GetAsyncKeyState(vk) & 0x8000) !== 0; } catch { return false; } };
// czy pod kursorem jest pulpit (ikony albo tapeta), a nie jakieś okno
const desktopUnder = (p) => { try { const h = w.api.WindowFromPoint({ x: p.x, y: p.y }); if (!h) return false; const root = w.api.GetAncestor(h, 2); const k = w.className(root || h); return k === 'Progman' || k === 'WorkerW'; } catch { return false; } };
const cursor = () => { const p = {}; try { w.api.GetCursorPos(p); } catch { } return p; };
const desktopInFront = () => { try { const fg = w.api.GetForegroundWindow(); return !!fg && (w.className(fg) === 'Progman' || w.className(fg) === 'WorkerW'); } catch { return false; } };

module.exports = { attach, stillAttached, foregroundIsFullscreen, roundShape, mouseDown, cursor, desktopInFront, desktopUnder };
