const { app, session, shell } = require('electron');

/** Permissions the renderer may use. Everything else (camera, geolocation, …) is denied. */
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write']);

function isHttpsUrl(url) {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Open a link in the user's browser. Only https links leave the app. */
function openExternalSafely(url) {
  if (isHttpsUrl(url)) {
    shell.openExternal(url).catch((err) => console.error('openExternal failed:', err));
  }
}

/**
 * True when an IPC message comes from the app's own page in the main window.
 * Navigation is locked to the bundled renderer (see hardenWebContents), so the
 * main frame of the main window on a file: URL is the app itself.
 */
function isTrustedSender(event, mainWindow) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const contents = mainWindow.webContents;
  if (event.sender !== contents) return false;
  const frame = event.senderFrame;
  if (!frame || frame !== contents.mainFrame) return false;
  try {
    return new URL(frame.url).protocol === 'file:';
  } catch {
    return false;
  }
}

/** Lock every web contents the app creates: no navigation away, no new windows, no webviews. */
function hardenWebContents() {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      openExternalSafely(url);
      return { action: 'deny' };
    });

    contents.on('will-navigate', (event, url) => {
      event.preventDefault();
      openExternalSafely(url);
    });

    contents.on('will-redirect', (event) => {
      event.preventDefault();
    });

    contents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });
  });
}

function restrictPermissions() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(ALLOWED_PERMISSIONS.has(permission));
  });
  ses.setPermissionCheckHandler((_contents, permission) => ALLOWED_PERMISSIONS.has(permission));
}

module.exports = { hardenWebContents, restrictPermissions, isTrustedSender, openExternalSafely };
