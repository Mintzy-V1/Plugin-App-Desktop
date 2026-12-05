import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const DEFAULT_API_ORIGIN = 'https://gateway.mintzy.in';

/**
 * Content-Security-Policy for the renderer. Production allows scripts from the
 * bundle only and network calls to the gateway only; the dev server also needs
 * inline scripts (React refresh) and its own websocket.
 */
function contentSecurityPolicy(apiUrl: string | undefined, dev: boolean): Plugin {
  const apiOrigin = new URL(apiUrl || DEFAULT_API_ORIGIN).origin;
  const connect = ["'self'", apiOrigin, ...(dev ? ['ws://localhost:*', 'http://localhost:*'] : [])];
  const policy = [
    "default-src 'self'",
    `script-src 'self'${dev ? " 'unsafe-inline'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src ${[...new Set(connect)].join(' ')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

  return {
    name: 'mintzy-csp',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), contentSecurityPolicy(env.VITE_API_URL, command === 'serve')],
    root: path.resolve(__dirname, 'src/renderer'),
    base: './',
    build: {
      outDir: path.resolve(__dirname, 'dist/renderer'),
      emptyOutDir: true,
      // Maps stay on disk for debugging; package.json "build.files" keeps them out of the installer.
      sourcemap: true,
    },
    server: {
      port: 5173,
      strictPort: true,
    },
  };
});
