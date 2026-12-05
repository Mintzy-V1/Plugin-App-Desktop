const { Tray, Menu, app } = require('electron');
const { loadAppIcon } = require('./icon');

let tray = null;
let trayCallbacks = {};

function buildMenu() {
  const { onOpen, onLogout } = trayCallbacks;
  return Menu.buildFromTemplate([
    { label: 'Open Mintzy', click: () => onOpen?.() },
    { type: 'separator' },
    {
      label: 'Launch at startup',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (menuItem) => app.setLoginItemSettings({ openAtLogin: menuItem.checked }),
    },
    { type: 'separator' },
    { label: 'Logout', click: () => onLogout?.() },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);
}

/** Rebuild the menu so "Launch at startup" matches a change made in Settings. */
function refreshTrayMenu() {
  if (tray && !tray.isDestroyed()) tray.setContextMenu(buildMenu());
}

/** @param {{ onOpen: () => void, onLogout: () => void }} callbacks */
function createTray(callbacks) {
  trayCallbacks = callbacks;
  // Windows taskbar / tray needs a small crisp icon; resize from the Mintzy mark.
  const icon = loadAppIcon(process.platform === 'win32' ? 32 : 16);
  tray = new Tray(icon.isEmpty() ? loadAppIcon() : icon);
  tray.setToolTip('Mintzy Plugin');
  tray.setContextMenu(buildMenu());

  // Windows: single-click tray icon should reopen the window (users rarely double-click).
  tray.on('click', () => callbacks.onOpen());
  tray.on('double-click', () => callbacks.onOpen());
  return tray;
}

function destroyTray() {
  if (tray && !tray.isDestroyed()) tray.destroy();
  tray = null;
}

module.exports = { createTray, destroyTray, refreshTrayMenu };
