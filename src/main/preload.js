const { contextBridge, ipcRenderer } = require('electron');

/**
 * The only bridge between the page and the main process. Keep it minimal:
 * every channel here has a validated handler in ipc.js.
 */
contextBridge.exposeInMainWorld('mintzy', {
  auth: {
    getToken: () => ipcRenderer.invoke('auth:get-token'),
    setToken: (token) => ipcRenderer.invoke('auth:set-token', token),
    clearToken: () => ipcRenderer.invoke('auth:clear-token'),
    /** Tray "Logout". Returns an unsubscribe function. */
    onLogoutRequested: (callback) => {
      const listener = () => callback();
      ipcRenderer.on('auth:logout-requested', listener);
      return () => ipcRenderer.removeListener('auth:logout-requested', listener);
    },
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:get-version'),
    checkForUpdates: () => ipcRenderer.invoke('app:check-for-updates'),
    installUpdate: () => ipcRenderer.invoke('app:install-update'),
  },
  system: {
    getTheme: () => ipcRenderer.invoke('system:get-theme'),
    setTheme: (theme) => ipcRenderer.invoke('system:set-theme', theme),
    getAutoLaunch: () => ipcRenderer.invoke('system:get-auto-launch'),
    setAutoLaunch: (enable) => ipcRenderer.invoke('system:set-auto-launch', enable),
    getMinimizeToTray: () => ipcRenderer.invoke('system:get-minimize-to-tray'),
    setMinimizeToTray: (enable) => ipcRenderer.invoke('system:set-minimize-to-tray', enable),
    getNotifications: () => ipcRenderer.invoke('system:get-notifications'),
    setNotifications: (enable) => ipcRenderer.invoke('system:set-notifications', enable),
    showNotification: (title, body) => ipcRenderer.send('system:show-notification', { title, body }),
  },
});
