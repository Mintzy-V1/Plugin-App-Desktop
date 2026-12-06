const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const SETTINGS_FILE = 'app-settings.json';
const DEFAULTS = { minimizeToTray: true, notificationsEnabled: true, theme: 'system' };

function getPath() {
  return path.join(app.getPath('userData'), SETTINGS_FILE);
}

function getSettings() {
  try {
    if (fs.existsSync(getPath())) {
      const saved = JSON.parse(fs.readFileSync(getPath(), 'utf-8'));
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) return { ...DEFAULTS, ...saved };
    }
  } catch (err) {
    console.error('Could not read settings; using defaults:', err);
  }
  return { ...DEFAULTS };
}

function setSetting(key, value) {
  const settings = { ...getSettings(), [key]: value };
  try {
    fs.writeFileSync(getPath(), JSON.stringify(settings), 'utf-8');
  } catch (err) {
    console.error('Could not save settings:', err);
  }
  return settings;
}

module.exports = { getSettings, setSetting };
