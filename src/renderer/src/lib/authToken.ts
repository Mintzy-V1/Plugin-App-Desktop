/**
 * The signed-in user's Mintzy JWT.
 *
 * Held in memory and persisted through the desktop bridge, which encrypts it
 * with the OS keychain (src/main/token-store.js). It is never written to
 * localStorage. Outside Electron (the Vite dev server) it lives in memory only.
 */

/** Where builds before the encrypted store kept the token, in plaintext. */
const LEGACY_STORAGE_KEY = 'mintzy_token';

let token: string | null = null;

function bridge() {
  return window.mintzy?.auth;
}

function takeLegacyToken(): string | null {
  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return legacy;
  } catch {
    return null;
  }
}

function persist(next: string | null): void {
  const auth = bridge();
  if (!auth) return;
  const done = next ? auth.setToken(next) : auth.clearToken();
  done.catch(() => { /* The in-memory token still works for this run. */ });
}

/** Read the saved token once at startup, moving a legacy plaintext token into the encrypted store. */
export async function loadStoredToken(): Promise<string | null> {
  const legacy = takeLegacyToken();
  let stored: string | null = null;
  try {
    stored = (await bridge()?.getToken()) ?? null;
  } catch {
    stored = null;
  }
  token = stored ?? legacy;
  if (!stored && legacy) persist(legacy);
  return token;
}

export function getToken(): string | null {
  return token;
}

export function setToken(next: string): void {
  if (next === token) return;
  token = next;
  persist(next);
}

export function clearToken(): void {
  token = null;
  takeLegacyToken();
  persist(null);
}

/** Decode a JWT segment: base64url, UTF-8. */
function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * The JWT's claims, unverified. Only for display and routing hints (name,
 * broker); the gateway verifies the signature on every request.
 */
export function decodeJwtPayload(jwt: string | null): Record<string, unknown> | null {
  const segment = jwt?.split('.')[1];
  if (!segment) return null;
  try {
    const payload: unknown = JSON.parse(decodeBase64Url(segment));
    return payload && typeof payload === 'object' ? payload as Record<string, unknown> : null;
  } catch {
    return null;
  }
}
