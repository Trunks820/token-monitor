// @ts-check
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const { buildLedgerExport, ledgerTimestamp, ledgerFileName } = require('../shared/ledgerExport');

const GIT_TIMEOUT_MS = 90_000;

/** @param {string} cwd @param {string[]} args */
function runGit(cwd, args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    }, (error, stdout) => {
      if (error) reject(Object.assign(error, { operation: args[0] }));
      else resolve(String(stdout || ''));
    });
  });
}

/** @param {string} outputDir @param {string} fileName */
async function pushLedgerFile(outputDir, fileName) {
  await runGit(outputDir, ['add', '--', fileName]);
  let hasStaged = false;
  try {
    await runGit(outputDir, ['diff', '--cached', '--quiet', '--', fileName]);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 1) hasStaged = true;
    else throw error;
  }
  if (hasStaged) {
    await runGit(outputDir, ['commit', '-m', `chore(ledger): update ${fileName}`, '--', fileName]);
  }
  const remoteHeads = await runGit(outputDir, ['ls-remote', '--heads', 'origin', 'main']);
  if (remoteHeads.trim()) {
    await runGit(outputDir, ['pull', '--rebase', '--autostash', 'origin', 'main']);
  }
  await runGit(outputDir, ['push', '-u', 'origin', 'main']);
}

/** @typedef {{ enabled: boolean, state: 'idle' | 'syncing' | 'ok' | 'error', lastOkAt: string | null, lastErrorAt: string | null, gitPush: boolean }} LedgerExportStatus */

/** @param {() => { attributePeriod: import('../shared/ledgerExport').AttributePeriod }} attribution @param {{ onStatus?: (status: LedgerExportStatus) => void }} [options] */
function createLedgerExporter(attribution, options = {}) {
  const notifyStatus = typeof options.onStatus === 'function' ? options.onStatus : null;
  let lastTarget = '';
  let lastDigest = '';
  let lastWrite = 0;
  let pending = false;
  let lastPushedKey = '';
  let pushInFlight = false;
  /** @type {{ outputDir: string, fileName: string, key: string } | null} */
  let queuedPush = null;
  /** @type {LedgerExportStatus} */
  let status = { enabled: false, state: 'idle', lastOkAt: null, lastErrorAt: null, gitPush: false };

  /** @param {Partial<LedgerExportStatus>} patch */
  function setStatus(patch) {
    const next = { ...status, ...patch };
    if (next.enabled === status.enabled && next.state === status.state
      && next.lastOkAt === status.lastOkAt && next.lastErrorAt === status.lastErrorAt
      && next.gitPush === status.gitPush) return;
    status = next;
    try { notifyStatus?.({ ...status }); } catch { /* renderer may be closed */ }
  }

  /** @param {string} outputDir @param {string} fileName @param {string} key @param {boolean} [force] */
  function enqueueGitPush(outputDir, fileName, key, force = false) {
    if (!force && key === lastPushedKey) return;
    queuedPush = { outputDir, fileName, key };
    setStatus({ state: 'syncing' });
    if (pushInFlight) return;
    const drain = async () => {
      while (queuedPush) {
        const job = queuedPush;
        queuedPush = null;
        pushInFlight = true;
        setStatus({ state: 'syncing' });
        try {
          await pushLedgerFile(job.outputDir, job.fileName);
          lastPushedKey = job.key;
          setStatus({ state: 'ok', lastOkAt: new Date().toISOString() });
        } catch (error) {
          // Never log stderr, which can contain remote credentials.
          const reason = error instanceof Error && 'operation' in error && 'code' in error
            ? String(error.operation) + ' ' + String(error.code) : 'unknown';
          console.warn('[ledger-export] Git push failed; will retry.', reason);
          setStatus({ state: 'error', lastErrorAt: new Date().toISOString() });
        } finally {
          pushInFlight = false;
        }
      }
    };
    void drain();
  }

  /**
   * @param {import('../shared/ledgerExport').LocalDevice | null} device
   * @param {ReturnType<typeof import('../shared/ledgerExport').normalizeLedgerExport>} config
   * @param {'update' | 'timer' | 'manual' | 'quit'} trigger
   * @param {Date} [now]
   * @param {{ force?: boolean }} [runOptions]
   */
  function exportLedger(device, config, trigger, now = new Date(), runOptions = {}) {
    const active = Boolean(config?.enabled && config.deviceId && config.outputDir);
    setStatus({ enabled: active, gitPush: Boolean(config?.gitPush) });
    if (!active || !device?.history?.daily) return false;
    const force = runOptions.force === true;
    if (trigger === 'update' || trigger === 'manual') pending = true;
    try {
      const generatedAt = ledgerTimestamp(now, config.timeZone);
      const fileName = ledgerFileName(config.deviceId, generatedAt);
      const targetPath = path.join(config.outputDir, fileName);
      const needsPushRetry = config.gitPush && lastTarget === targetPath && lastDigest
        && `${targetPath}:${lastDigest}` !== lastPushedKey && fs.existsSync(targetPath);
      if (!force && targetPath === lastTarget && trigger !== 'manual' && trigger !== 'quit') {
        if (now.getTime() - lastWrite < config.intervalMinutes * 60000) return false;
        if (!pending && fs.existsSync(targetPath)) {
          if (needsPushRetry) enqueueGitPush(config.outputDir, fileName, `${targetPath}:${lastDigest}`);
          return false;
        }
      }
      /** @type {ReturnType<typeof attribution> | undefined} */
      let snapshot;
      const { payload, signature } = buildLedgerExport(device, config, generatedAt, (...args) => {
        snapshot ??= attribution();
        return snapshot.attributePeriod(...args);
      });
      const digest = createHash('sha256').update(signature).digest('hex');
      const pushKey = `${targetPath}:${digest}`;
      if (!force && targetPath === lastTarget && digest === lastDigest && fs.existsSync(targetPath)) {
        pending = false;
        if (config.gitPush && trigger !== 'quit' && pushKey !== lastPushedKey) {
          enqueueGitPush(config.outputDir, fileName, pushKey);
        } else if (status.state === 'idle') {
          setStatus({ state: 'ok', lastOkAt: now.toISOString() });
        }
        return false;
      }
      fs.mkdirSync(config.outputDir, { recursive: true });
      const json = JSON.stringify(payload);
      fs.writeFileSync(targetPath, Buffer.from(json + '\n', 'utf8'));
      lastTarget = targetPath;
      lastDigest = digest;
      lastWrite = now.getTime();
      pending = false;
      if (config.gitPush && trigger !== 'quit') enqueueGitPush(config.outputDir, fileName, pushKey, force);
      else setStatus({ state: 'ok', lastOkAt: now.toISOString() });
      return true;
    } catch {
      pending = true;
      console.warn('[ledger-export] Export failed; will retry.');
      setStatus({ state: 'error', lastErrorAt: new Date().toISOString() });
      return false;
    }
  }

  /** @param {ReturnType<typeof import('../shared/ledgerExport').normalizeLedgerExport>} [config] */
  exportLedger.getStatus = function getStatus(config) {
    if (config) {
      const active = Boolean(config.enabled && config.deviceId && config.outputDir);
      setStatus({ enabled: active, gitPush: Boolean(config.gitPush) });
    }
    return { ...status };
  };

  return exportLedger;
}

module.exports = { createLedgerExporter, pushLedgerFile };
