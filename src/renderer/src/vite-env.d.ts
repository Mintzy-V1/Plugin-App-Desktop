/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

type ThemePreference = 'system' | 'light' | 'dark';

interface UpdateCheckResult {
  status: 'checking' | 'up-to-date' | 'available' | 'downloaded' | 'error';
  version?: string;
  message: string;
}

/** The desktop bridge from src/main/preload.js. Absent when the page runs outside Electron. */
interface MintzyDesktopApi {
  auth: {
    getToken: () => Promise<string | null>;
    setToken: (token: string) => Promise<{ persisted: boolean }>;
    clearToken: () => Promise<{ success: boolean }>;
    onLogoutRequested: (callback: () => void) => () => void;
  };
  app: {
    getVersion: () => Promise<string>;
    checkForUpdates: () => Promise<UpdateCheckResult>;
    installUpdate: () => Promise<{ success: boolean; message?: string }>;
  };
  system: {
    getTheme: () => Promise<ThemePreference>;
    setTheme: (theme: ThemePreference) => Promise<{ success: boolean }>;
    getAutoLaunch: () => Promise<boolean>;
    setAutoLaunch: (enable: boolean) => Promise<{ success: boolean }>;
    getMinimizeToTray: () => Promise<boolean>;
    setMinimizeToTray: (enable: boolean) => Promise<{ success: boolean }>;
    getNotifications: () => Promise<boolean>;
    setNotifications: (enable: boolean) => Promise<{ success: boolean }>;
    showNotification: (title: string, body: string) => void;
  };
}

interface Window {
  mintzy?: MintzyDesktopApi;
}
