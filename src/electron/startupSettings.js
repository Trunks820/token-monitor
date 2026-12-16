'use strict';

const fs = require('node:fs');

// Called before the first window exists. Only retry the read, never replay
// migrations or settings writes. A fresh installation has no settings file.
function readStartupSettings(file, read = fs.readFileSync, wait = waitForFile) {
  const delays = [50, 150, 400, 800];
  let previouslyPresent = fs.existsSync(file);
  for (let attempt = 0; ; attempt++) {
    try {
      const raw = read(file, 'utf8');
      previouslyPresent = true;
      const value = JSON.parse(raw.replace(/^\uFEFF/, ''));
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new SyntaxError('Invalid settings root');
      }
      return value;
    } catch (error) {
      const missing = error.code === 'ENOENT';
      if (!missing) previouslyPresent = true;
      if (missing && !previouslyPresent && attempt >= 2) return null;
      const transient = missing || error instanceof SyntaxError ||
        ['EBUSY', 'EPERM', 'EACCES', 'EAGAIN', 'EINTR'].includes(error.code);
      if (!transient || attempt >= delays.length) throw error;
      console.warn('[settings] Retrying startup read:', error.code || error.name);
      wait(delays[attempt]);
    }
  }
}

function waitForFile(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// An opt-in profile outside AppData is shared by packaged and normal Windows launchers.
function configureProfile(app, home, env) {
  const path = require('node:path');
  const marker = path.join(home, '.token-monitor-home.json');
  let raw;
  try { raw = fs.readFileSync(marker, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  const { directory } = JSON.parse(raw.replace(/^\uFEFF/, ''));
  if (!path.isAbsolute(directory) || !readStartupSettings(path.join(directory, 'settings.json'))) {
    throw new Error('Token Monitor profile unavailable: ' + directory);
  }
  const previous = app.getPath('userData');
  app.setPath('userData', directory);
  app.setPath('sessionData', directory);
  env.TOKEN_MONITOR_SHARED_DIR = directory;
  return { previous, directory };
}

// Snapshot the original launcher's data once. Never overlay two SQLite WALs.
function migrateProfile(profile, restoreLogin) {
  if (!profile) return;
  const path = require('node:path');
  const { previous, directory } = profile;
  const pending = path.join(directory, '.migration-pending');
  if (!fs.existsSync(pending)) return;
  const backup = fs.mkdtempSync(path.join(directory, 'previous-'));
  for (const file of fs.readdirSync(previous, { withFileTypes: true })) {
    if (file.isFile() && /\.(json|sqlite(-wal|-shm)?)$/.test(file.name)) {
      fs.copyFileSync(path.join(previous, file.name), path.join(backup, file.name), fs.constants.COPYFILE_EXCL);
    }
  }
  restoreLogin();
  fs.renameSync(pending, path.join(backup, '.migrated'));
}

module.exports = { readStartupSettings, configureProfile, migrateProfile };
