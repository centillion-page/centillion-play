const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');

const PLAY_URL = process.env.CENTILLION_PLAY_URL || 'https://play.centillion.page/';

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    backgroundColor: '#111112',
    title: 'Centillion Play',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(PLAY_URL);

  // F11 / fullscreen handling is built into Electron + the page's own
  // fullscreen + Pointer Lock flow. Keep external links in the real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://play.centillion.page')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  return win;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
