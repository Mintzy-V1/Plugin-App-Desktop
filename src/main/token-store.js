const { safeStorage, app } = require('electron');
const fs = require('fs');
const path = require('path');

/**
 * The signed-in user's Mintzy JWT, encrypted at rest with the OS keychain
 * (DPAPI on Windows) instead of sitting in plaintext in Chromium localStorage.
 */
const TOKEN_FILE = 'session.enc';

/** Files written by the pre-React app (they held the raw API key; the .b64 one unencrypted). */
const LEGACY_FILES = ['credentials.enc', 'credentials.enc.b64'];

const MAX_TOKEN_LENGTH = 16 * 1024;

function tokenPath() {
  return path.join(app.getPath('userData'), TOKEN_FILE);
}

function removeQuietly(file) {
  try {
    fs.rmSync(file, { force: true });
  } catch (err) {
    console.error(`Could not remove ${path.basename(file)}:`, err);
  }
}

function isValidToken(token) {
  return typeof token === 'string' && token.length > 0 && token.length <= MAX_TOKEN_LENGTH;
}

function readToken() {
  try {
    if (!fs.existsSync(tokenPath())) return null;
    const token = safeStorage.decryptString(fs.readFileSync(tokenPath()));
    return isValidToken(token) ? token : null;
  } catch (err) {
    // Unreadable (keychain changed, file corrupt): drop it; the user signs in again.
    console.error('Could not read the saved session:', err);
    removeQuietly(tokenPath());
    return null;
  }
}

/** @returns {boolean} whether the token was saved to disk */
function writeToken(token) {
  if (!isValidToken(token)) throw new Error('Invalid token');
  if (!safeStorage.isEncryptionAvailable()) {
    // Never fall back to plaintext: the session lasts until the app closes.
    removeQuietly(tokenPath());
    return false;
  }
  const target = tokenPath();
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, safeStorage.encryptString(token), { mode: 0o600 });
  fs.renameSync(tmp, target);
  return true;
}

function clearToken() {
  removeQuietly(tokenPath());
}

function removeLegacyCredentials() {
  const dir = app.getPath('userData');
  for (const name of LEGACY_FILES) removeQuietly(path.join(dir, name));
}

module.exports = { readToken, writeToken, clearToken, removeLegacyCredentials };
