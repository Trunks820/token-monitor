'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { readStartupSettings } = require('../../src/electron/startupSettings');

const settings = { language: 'zh-CN', hiddenHomeLimitProviders: 'grok,workbuddy',
  limitProviderHiddenItems: { antigravity: ['weekly'] }, ledgerExport: { enabled: true, days: 30 } };
const error = code => Object.assign(new Error(code), { code });
const noWait = () => {};

test('BOM and temporary read failures retain display preferences and export together', () => {
  const steps = [error('EBUSY'), error('EACCES'), '', '\uFEFF' + JSON.stringify(settings)];
  assert.deepEqual(readStartupSettings(__filename, () => {
    const step = steps.shift();
    if (step instanceof Error) throw step;
    return step;
  }, noWait), settings);
});

test('a transient missing file is retried before treating it as a new profile', () => {
  let attempts = 0;
  assert.deepEqual(readStartupSettings(__filename + '.missing', () => {
    if (++attempts < 3) throw error('ENOENT');
    return JSON.stringify(settings);
  }, noWait), settings);
  assert.equal(readStartupSettings(__filename + '.missing', () => { throw error('ENOENT'); }, noWait), null);
});

test('unreadable or malformed settings never become a default profile', () => {
  for (const code of ['EACCES', 'EBUSY', 'ENOENT', 'EPERM', 'EIO']) {
    let attempts = 0;
    assert.throws(() => readStartupSettings(__filename, () => {
      attempts++;
      throw error(code);
    }, noWait), { code });
    assert.ok(attempts <= 5);
  }
  for (const raw of ['', '[]', 'null', '{']) {
    assert.throws(() => readStartupSettings(__filename, () => raw, noWait), SyntaxError);
  }
});

test('pinned Windows profile overrides both views and snapshots once without merging WALs', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { configureProfile, migrateProfile } = require('../../src/electron/startupSettings');
  const home = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'tm-profile-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const directory = path.join(home, 'data');
  fs.mkdirSync(directory);
  const paths = { userData: home };
  const app = { getPath: k => paths[k], setPath: (k, v) => { paths[k] = v; } };
  const env = {};
  assert.equal(configureProfile(app, home, env), null);
  fs.writeFileSync(path.join(home, '.token-monitor-home.json'), JSON.stringify({ directory }));
  assert.throws(() => configureProfile(app, home, env), /unavailable/);
  fs.writeFileSync(path.join(directory, 'settings.json'), JSON.stringify(settings));
  fs.writeFileSync(path.join(directory, '.migration-pending'), '');
  fs.writeFileSync(path.join(home, 'old.sqlite-wal'), 'old');
  const profile = configureProfile(app, home, env);
  assert.equal(paths.userData, directory);
  assert.equal(paths.sessionData, directory);
  assert.equal(env.TOKEN_MONITOR_SHARED_DIR, directory);
  let calls = 0;
  for (let i = 0; i < 2; i++) migrateProfile(profile, () => calls++);
  assert.equal(calls, 1);
  assert.equal(fs.existsSync(path.join(directory, 'old.sqlite-wal')), false);
  const backup = fs.readdirSync(directory).find(name => name.startsWith('previous-'));
  assert.equal(fs.readFileSync(path.join(directory, backup, 'old.sqlite-wal'), 'utf8'), 'old');
});

test('widget preferences expose only four controls and remove legacy settings markup', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '../../src/electron/renderer/index.html'), 'utf8');
  const panel = html.split('<section id="settingsPanel"')[1].split('</section>', 1);
  assert.doesNotMatch(html, /legacySettings|advancedSettingsGroup|proxyUrlInput|openTokscaleLinkButton|settings-section-toggle|providerOwners\//);
  assert.deepEqual([...panel[0].matchAll(/<(?:input|select) id="([^"]+)"/g)].map(m => m[1]),
    ['languageInput', 'startAtLoginInput', 'compactTokenUnitsInput', 'showLiveTokenRateInput']);
  assert.doesNotMatch(panel[0], /proxy|tokscale|settings-section-toggle/i);
});
