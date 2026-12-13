// @ts-check
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const { buildLedgerExport, ledgerTimestamp, ledgerFileName } = require('../shared/ledgerExport');

const GIT_TIMEOUT_MS = 30_000;

/** @param {string} cwd @param {string[]} args */
function runGit(cwd, args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    }, (error, stdout) => {
      if (error) reject(error);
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

/** @param {() => { attributePeriod: import('../shared/ledgerExport').AttributePeriod }} attribution */
function createLedgerExporter(attribution) {
  let lastTarget = '';
  let lastDigest = '';
  let lastWrite = 0;
  let pending = false;
  let lastPushedKey = '';
  let pushInFlight = false;
  /** @type {{ outputDir: string, fileName: string, key: string } | null} */
  let queuedPush = null;

  /** @param {string} outputDir @param {string} fileName @param {string} key */
  function enqueueGitPush(outputDir, fileName, key) {
    if (key === lastPushedKey) return;
    queuedPush = { outputDir, fileName, key };
    if (pushInFlight) return;
    const drain = async () => {
      while (queuedPush) {
        const job = queuedPush;
        queuedPush = null;
        pushInFlight = true;
        try {
          await pushLedgerFile(job.outputDir, job.fileName);
          lastPushedKey = job.key;
        } catch {
          console.warn('[ledger-export] Git push failed; will retry.');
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
   */
  return function exportLedger(device, config, trigger, now = new Date()) {
    if (!config?.enabled || !config.deviceId || !config.outputDir || !device?.history?.daily) return false;
    if (trigger === 'update' || trigger === 'manual') pending = true;
    try {
      const generatedAt = ledgerTimestamp(now, config.timeZone);
      const fileName = ledgerFileName(config.deviceId, generatedAt);
      const targetPath = path.join(config.outputDir, fileName);
      const needsPushRetry = config.gitPush && lastTarget === targetPath && lastDigest
        && `${targetPath}:${lastDigest}` !== lastPushedKey && fs.existsSync(targetPath);
      if (targetPath === lastTarget && trigger !== 'manual' && trigger !== 'quit') {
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
      if (targetPath === lastTarget && digest === lastDigest && fs.existsSync(targetPath)) {
        pending = false;
        if (config.gitPush && trigger !== 'quit' && pushKey !== lastPushedKey) {
          enqueueGitPush(config.outputDir, fileName, pushKey);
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
      if (config.gitPush && trigger !== 'quit') enqueueGitPush(config.outputDir, fileName, pushKey);
      return true;
    } catch {
      pending = true;
      console.warn('[ledger-export] Export failed; will retry.');
      return false;
    }
  };
}

module.exports = { createLedgerExporter, pushLedgerFile };
