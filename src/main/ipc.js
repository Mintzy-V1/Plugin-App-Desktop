const { app, ipcMain, Notification } = require('electron');
const { getSettings, setSetting } = require('./settings');
const { resolveIconPath } = require('./icon');
const { checkForUpdatesManual, installDownloadedUpdate } = require('./updater');
const tokenStore = require('./token-store');
const { isTrustedSender } = require('./security');
const { refreshTrayMenu } = require('./tray');

const THEMES = ['system', 'light', 'dark'];
const MAX_NOTIFICATION_TITLE = 120;
const MAX_NOTIFICATION_BODY = 500;

function clip(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/**
 * Register every channel the preload exposes. Each handler rejects messages
 * that do not come from the app's own page in the main window.
 *
 * @param {{ getMainWindow: () => Electron.BrowserWindow | null, showMainWindow: () => void }} deps
 */
function registerIpcHandlers({ getMainWindow, showMainWindow }) {
  const handle = (channel, fn) => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!isTrustedSender(event, getMainWindow())) throw new Error('Untrusted sender');
      return fn(...args);
    });
  };
  const on = (channel, fn) => {
    ipcMain.on(channel, (event, ...args) => {
      if (!isTrustedSender(event, getMainWindow())) return;
      fn(...args);
    });
  };

  // Session token (encrypted at rest; see token-store.js)
  handle('auth:get-token', () => tokenStore.readToken());
  handle('auth:set-token', (token) => ({ persisted: tokenStore.writeToken(token) }));
  handle('auth:clear-token', () => {
    tokenStore.clearToken();
    return { success: true };
  });

  // Desktop preferences
  handle('system:get-auto-launch', () => app.getLoginItemSettings().openAtLogin);
  handle('system:set-auto-launch', (enable) => {
    app.setLoginItemSettings({ openAtLogin: Boolean(enable) });
    refreshTrayMenu();
    return { success: true };
  });

  handle('system:get-minimize-to-tray', () => getSettings().minimizeToTray !== false);
  handle('system:set-minimize-to-tray', (enable) => {
    setSetting('minimizeToTray', Boolean(enable));
    return { success: true };
  });

  handle('system:get-theme', () => {
    const theme = getSettings().theme;
    return THEMES.includes(theme) ? theme : 'system';
  });
  handle('system:set-theme', (theme) => {
    if (!THEMES.includes(theme)) throw new Error('Invalid theme preference');
    setSetting('theme', theme);
    return { success: getSettings().theme === theme };
  });

  handle('system:get-notifications', () => getSettings().notificationsEnabled !== false);
  handle('system:set-notifications', (enable) => {
    setSetting('notificationsEnabled', Boolean(enable));
    return { success: true };
  });

  on('system:show-notification', (payload) => {
    if (!Notification.isSupported() || getSettings().notificationsEnabled === false) return;
    const title = clip(payload?.title, MAX_NOTIFICATION_TITLE);
    if (!title) return;
    const notification = new Notification({
      title,
      body: clip(payload?.body, MAX_NOTIFICATION_BODY),
      icon: resolveIconPath() || undefined,
    });
    notification.on('click', showMainWindow);
    notification.show();
  });

  // App version and updates
  handle('app:get-version', () => app.getVersion());
  handle('app:check-for-updates', () => checkForUpdatesManual());
  handle('app:install-update', () => installDownloadedUpdate());
}

module.exports = { registerIpcHandlers };
