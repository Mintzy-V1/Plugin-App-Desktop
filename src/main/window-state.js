const fs = require('fs');
const path = require('path');
const { app, screen } = require('electron');

const STATE_FILE = 'window-state.json';
const DEFAULTS = { width: 1440, height: 900 };
const SAVE_DELAY_MS = 500;

let saveTimer = null;

function getPath() {
  return path.join(app.getPath('userData'), STATE_FILE);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** True when at least part of the window's title bar lands on a connected display. */
function isOnScreen({ x, y, width }) {
  return screen.getAllDisplays().some(({ workArea }) => (
    x + width > workArea.x + 50 &&
    x < workArea.x + workArea.width - 50 &&
    y >= workArea.y - 10 &&
    y < workArea.y + workArea.height - 50
  ));
}

/**
 * Saved bounds, or defaults. A position on a monitor that is no longer connected
 * is dropped so the window never opens off-screen.
 */
function loadWindowState() {
  let saved = {};
  try {
    if (fs.existsSync(getPath())) saved = JSON.parse(fs.readFileSync(getPath(), 'utf-8')) || {};
  } catch {
    saved = {};
  }

  const state = {
    width: isFiniteNumber(saved.width) && saved.width > 0 ? saved.width : DEFAULTS.width,
    height: isFiniteNumber(saved.height) && saved.height > 0 ? saved.height : DEFAULTS.height,
  };
  if (isFiniteNumber(saved.x) && isFiniteNumber(saved.y) && isOnScreen({ ...state, x: saved.x, y: saved.y })) {
    state.x = saved.x;
    state.y = saved.y;
  }
  return state;
}

function writeWindowState(bounds) {
  try {
    fs.writeFileSync(getPath(), JSON.stringify({
      width: bounds.width, height: bounds.height,
      x: bounds.x, y: bounds.y,
    }), 'utf-8');
  } catch (err) {
    console.error('Could not save window state:', err);
  }
}

/** Persist the window's bounds as it moves and resizes (debounced), and once more on close. */
function trackWindowState(win) {
  const saveNow = () => {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!win.isDestroyed() && !win.isMinimized() && !win.isMaximized()) writeWindowState(win.getBounds());
  };
  const saveSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, SAVE_DELAY_MS);
  };
  win.on('resize', saveSoon);
  win.on('move', saveSoon);
  win.on('close', saveNow);
}

module.exports = { loadWindowState, trackWindowState };
