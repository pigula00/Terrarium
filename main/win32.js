// Niskopoziomowe wywołania WinAPI (user32) przez koffi.
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const gdi32 = koffi.load('gdi32.dll');
const HWND = koffi.pointer('HWND', koffi.opaque());

const EnumProc = koffi.proto('bool __stdcall EnumWindowsProc(HWND hwnd, intptr_t lParam)');
const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const POINT = koffi.struct('POINT', { x: 'long', y: 'long' });

const api = {
  FindWindowW: user32.func('HWND __stdcall FindWindowW(str16 cls, str16 name)'),
  FindWindowExW: user32.func('HWND __stdcall FindWindowExW(HWND parent, HWND after, str16 cls, str16 name)'),
  SendMessageTimeoutW: user32.func('intptr_t __stdcall SendMessageTimeoutW(HWND hwnd, uint32_t msg, uintptr_t wParam, intptr_t lParam, uint32_t flags, uint32_t timeout, _Out_ uintptr_t *result)'),
  EnumWindows: user32.func('bool __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lParam)'),
  EnumChildWindows: user32.func('bool __stdcall EnumChildWindows(HWND parent, EnumWindowsProc *cb, intptr_t lParam)'),
  GetClassNameW: user32.func('int __stdcall GetClassNameW(HWND hwnd, _Out_ uint16_t *buf, int max)'),
  GetParent: user32.func('HWND __stdcall GetParent(HWND hwnd)'),
  SetParent: user32.func('HWND __stdcall SetParent(HWND child, HWND parent)'),
  SetWindowPos: user32.func('bool __stdcall SetWindowPos(HWND hwnd, HWND after, int x, int y, int cx, int cy, uint32_t flags)'),
  GetWindowLongPtrW: user32.func('intptr_t __stdcall GetWindowLongPtrW(HWND hwnd, int idx)'),
  SetWindowLongPtrW: user32.func('intptr_t __stdcall SetWindowLongPtrW(HWND hwnd, int idx, intptr_t val)'),
  GetForegroundWindow: user32.func('HWND __stdcall GetForegroundWindow()'),
  GetWindowRect: user32.func('bool __stdcall GetWindowRect(HWND hwnd, _Out_ RECT *rect)'),
  GetSystemMetrics: user32.func('int __stdcall GetSystemMetrics(int idx)'),
  IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(HWND hwnd)'),
  GetWindow: user32.func('HWND __stdcall GetWindow(HWND hwnd, uint32_t cmd)'),
  ShowWindow: user32.func('bool __stdcall ShowWindow(HWND hwnd, int cmd)'),
  GetAsyncKeyState: user32.func('int16_t __stdcall GetAsyncKeyState(int vKey)'),
  GetCursorPos: user32.func('bool __stdcall GetCursorPos(_Out_ POINT *pt)'),
  WindowFromPoint: user32.func('HWND __stdcall WindowFromPoint(POINT pt)'),
  GetAncestor: user32.func('HWND __stdcall GetAncestor(HWND hwnd, uint32_t flags)'),
  IsZoomed: user32.func('bool __stdcall IsZoomed(HWND hwnd)'),
  SetWindowRgn: user32.func('int __stdcall SetWindowRgn(HWND hwnd, void *rgn, bool redraw)'),
  CreateEllipticRgn: gdi32.func('void * __stdcall CreateEllipticRgn(int x1, int y1, int x2, int y2)'),
};

function className(hwnd) {
  const buf = new Uint16Array(256);
  const n = api.GetClassNameW(hwnd, buf, 256);
  return String.fromCharCode(...buf.slice(0, n));
}

function children(parent) {
  const out = [];
  const cb = koffi.register((h) => { out.push(h); return true; }, koffi.pointer(EnumProc));
  try { api.EnumChildWindows(parent, cb, 0); } finally { koffi.unregister(cb); }
  return out;
}

function topLevel() {
  const out = [];
  const cb = koffi.register((h) => { out.push(h); return true; }, koffi.pointer(EnumProc));
  try { api.EnumWindows(cb, 0); } finally { koffi.unregister(cb); }
  return out;
}

const addr = (h) => (h ? koffi.address(h) : 0n);
const fromBuffer = (buf) => koffi.decode(buf, HWND); // Electron getNativeWindowHandle() -> HWND

module.exports = { koffi, api, HWND, RECT, className, children, topLevel, addr, fromBuffer };
