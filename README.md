# Mintzy Plugin Desktop

Windows desktop app for the Mintzy Plugin: sign in with a Mintzy API key, connect
a broker account, and start, watch and stop trading sessions. Electron shell with a
React + Vite renderer that talks to the Mintzy API gateway (`mintzy-api-gateway`).

## Development

Requires Node.js 22 and npm.

```bash
npm install
npm run build:renderer   # build the React app into dist/renderer
npm run dev              # run Electron against that build (DevTools open)
npm run typecheck        # TypeScript check of the renderer
```

The renderer calls `https://gateway.mintzy.in` by default. To use another gateway,
set `VITE_API_URL` when building (for example `VITE_API_URL=http://localhost:3000 npm run build:renderer`).
Production builds only allow network calls to that one origin (see `vite.config.ts`).

## Build and release

```bash
npm run build        # Windows x64 NSIS installer in release/
npm run build:dir    # unpacked app, for a quick check
```

The electron-builder config is the `build` block in `package.json`.

To release, bump `version` in `package.json`, merge, then push a matching tag
(`v3.0.5`). `.github/workflows/build.yml` builds the installer and publishes a
GitHub Release, which the in-app updater (`electron-updater`) reads.
`.github/workflows/ci.yml` type-checks and builds every pull request.

## Layout

```
src/
  main/                    Electron main process (CommonJS, shipped as-is)
    main.js                app lifecycle and the main window
    preload.js             the window.mintzy bridge exposed to the page
    ipc.js                 handlers for every bridge channel
    security.js            navigation, window and permission lockdown; IPC sender check
    token-store.js         session token, encrypted with safeStorage
    settings.js            desktop preferences (tray, notifications, theme)
    window-state.js        window size and position
    tray.js, icon.js, updater.js
  renderer/                Vite root
    index.html
    public/                copied as-is (logos, font licences, theme-init.js)
    src/
      pages/               top-level screens; pages/admin/ for admin mode
      components/          ui/ (shared), plugin/, dashboard/, admin/
      hooks/               reusable React hooks
      context/             React context providers (auth, admin, theme, session data)
      lib/                 API clients, domain models, formatting
      content/             long-form guide content
assets/, build/            app icons
scripts/                   build helpers
docs/user-guide/           user manual and screenshots
docs/archive/              early planning notes (historical)
```

## Security model

- The window runs with `contextIsolation`, `sandbox` and no Node integration. The
  page reaches the main process only through `window.mintzy` (`preload.js`), and
  `ipc.js` accepts messages only from the app's own page and validates arguments.
- Navigation away from the bundled page, new windows, webviews and permission
  requests are blocked (`security.js`); only `https` links open, in the default browser.
- The user's session JWT is kept in memory and persisted by the main process with
  Electron `safeStorage` (DPAPI on Windows), never in `localStorage`.
- The admin token lives in memory and `sessionStorage` only, so it is gone when the
  app closes. Admin keys and users' API keys are never stored.
- A strict Content-Security-Policy is injected at build time: scripts from the
  bundle only, network calls to the gateway only.
- DevTools are disabled in packaged builds.

## Admin mode

Press **Ctrl+Shift+A** on the login screen to sign in with an admin key (or the master
key) instead of an API key. Admin mode shows every account's live sessions, trades and
P&L from the gateway's `/api/v1/admin` API, which enforces access and audit-logs every
view. On a running session an admin can also **Stop session** or **Exit position**,
but only by entering that account's own Mintzy API key, which the gateway checks
against the session's owner (the key is never saved). The master key also manages
per-admin keys and reads the audit log. See `docs/API.md` in `mintzy-api-gateway`.
