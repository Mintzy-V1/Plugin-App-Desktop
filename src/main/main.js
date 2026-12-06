const { app, BrowserWindow, powerMonitor, nativeTheme } = require('electron');
const path = require('path');
const { loadWindowState, trackWindowState } = require('./window-state');
const { getSettings } = require('./settings');
const { createTray, destroyTray } = require('./tray');
const { resolveIconPath, loadAppIcon } = require('./icon');
const { setupAutoUpdater } = require('./updater');
const { registerIpcHandlers } = require('./ipc');
const { hardenWebContents, restrictPermissions } = require('./security');
const tokenStore = require('./token-store');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// Vite outputs to <project root>/dist/renderer; __dirname is <project root>/src/main.
const RENDERER_INDEX = path.join(__dirname, '..', '..', 'dist', 'renderer', 'index.html');

let mainWindow = null;

function getMainWindow() {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
}

/** Bring the existing window back when the user launches the app again (Start menu / desktop). */
function showMainWindow() {
  const win = getMainWindow();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.show();
  win.focus();
  if (process.platform === 'win32') {
    // Windows sometimes needs a brief flash to surface a previously hidden window.
    win.setAlwaysOnTop(true);
    win.setAlwaysOnTop(false);
  }
}

function prefersDark() {
  const { theme } = getSettings();
  return theme === 'dark' || (theme !== 'light' && nativeTheme.shouldUseDarkColors);
}

function loadApp() {
  const win = getMainWindow();
  if (win) win.loadFile(RENDERER_INDEX);
}

function createMainWindow() {
  const windowState = loadWindowState();

  mainWindow = new BrowserWindow({
    ...windowState,
    minWidth: 800,
    minHeight: 600,
    show: false,
    title: 'Mintzy Plugin',
    icon: resolveIconPath() || undefined,
    backgroundColor: prefersDark() ? '#14130f' : '#f6f4ef',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: isDev,
    },
  });

  // Ensure the dock uses the Mintzy mark even if the BrowserWindow icon option is ignored.
  if (process.platform === 'darwin' && app.dock) {
    const dockIcon = loadAppIcon(128);
    if (!dockIcon.isEmpty()) app.dock.setIcon(dockIcon);
  }

  trackWindowState(mainWindow);

  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.on('close', (e) => {
    // X button: hide to tray when enabled; otherwise quit for real.
    if (!app.isQuitting && getSettings().minimizeToTray !== false) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });

  loadApp();
}

/** Tray "Logout": forget the saved session, then let the page clear its account state. */
function logoutFromTray() {
  tokenStore.clearToken();
  const win = getMainWindow();
  if (win) win.webContents.send('auth:logout-requested');
}

// Single-instance lock: if another copy is already running, focus it and exit this one.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showMainWindow);

  hardenWebContents();

  app.whenReady().then(() => {
    restrictPermissions();
    tokenStore.removeLegacyCredentials();
    registerIpcHandlers({ getMainWindow, showMainWindow });

    createMainWindow();
    createTray({ onOpen: showMainWindow, onLogout: logoutFromTray });
    setupAutoUpdater(mainWindow, { isDev });

    // Reload after sleep so the page starts from fresh gateway data.
    powerMonitor.on('resume', loadApp);
  });

  app.on('before-quit', () => {
    app.isQuitting = true;
    destroyTray();
  });

  app.on('window-all-closed', () => {
    // On Windows/Linux, closing the last window should exit the process so the
    // single-instance lock is released and the app can be opened again.
    // (macOS keeps apps alive with no windows by convention.)
    if (process.platform !== 'darwin') {
      app.isQuitting = true;
      destroyTray();
      app.quit();
    }
  });

  app.on('activate', () => {
    // macOS dock click with no windows
    if (getMainWindow()) showMainWindow();
    else createMainWindow();
  });
}
