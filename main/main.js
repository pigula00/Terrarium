// ============================================================
//  Terrarium – okno makiety (tapeta i widżet przyjdą w etapie 3).
//  Opcje testowe: --q="godzina=21&kamera=300"  --zrzut=plik.png --po=sekundy  --log
// ============================================================
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.setPath('userData', path.join(app.getPath('appData'), 'terrarium'));
const argVal = (n) => { const a = process.argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.split('=').slice(1).join('=') : null; };

app.whenReady().then(() => {
  const shot = argVal('zrzut');
  const win = new BrowserWindow({ width: 1600, height: 900, backgroundColor: '#05060a', title: 'Terrarium', autoHideMenuBar: true, show: false });
  const q = argVal('q');
  win.loadFile(path.join(__dirname, '..', 'renderer', 'terrarium.html'), q ? { search: q } : {});
  win.once('ready-to-show', () => (shot ? win.showInactive() : win.show()));
  if (process.argv.includes('--log')) win.webContents.on('console-message', (e) => console.log('[okno]', e.level, e.message));
  if (shot) setTimeout(async () => {
    await win.webContents.executeJavaScript('window.__ter && window.__ter.save()').catch(() => {});
    const img = await win.webContents.capturePage();
    fs.writeFileSync(shot, img.toPNG());
    console.log('ZRZUT', shot);
    app.quit();
  }, Number(argVal('po') || 6) * 1000);
});
app.on('window-all-closed', () => app.quit());
