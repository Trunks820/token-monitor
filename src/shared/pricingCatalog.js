'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { writeJsonAtomic } = require('./config');
const { tokscaleConfigDir } = require('./tokscaleConfig');

const CATALOG_ENTRIES = Object.freeze([
  ['litellm', 'pricing-litellm.json'],
  ['openrouter', 'pricing-openrouter.json'],
  ['models-dev', 'pricing-models-dev.json']
]);
const CATALOG_FILES = CATALOG_ENTRIES.map(([, file]) => file);
const LITELLM_CATALOG_URLS = Object.freeze([
  'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json',
  'https://cdn.jsdelivr.net/gh/BerriAI/litellm@main/model_prices_and_context_window.json'
]);
const FRESH_MS = 60 * 60 * 1000;
const LITELLM_FETCH_TIMEOUT_MS = 20_000;
// Catalogs are large (tens of MB together). Parse one once per file identity
// instead of re-reading and re-parsing it on every check; a timestamp prefix
// alone cannot prove the file is complete, and a truncated catalog must not be
// reported fresh for up to an hour. A replacement changes the stat identity
// and is parsed again.
const catalogFreshness = new Map();

function catalogPaths(options = {}) {
  return CATALOG_FILES.map(name => path.join(tokscaleConfigDir(options), 'cache', name));
}

function liteLlmCatalogPath(options = {}) {
  return path.join(tokscaleConfigDir(options), 'cache', 'pricing-litellm.json');
}

// Disk catalogs are shared by main and the usage worker. Include replacement
// identity so a background refresh invalidates both price caches and anchors.
function catalogRevision(options = {}) {
  return catalogPaths(options).map(file => {
    try {
      const stat = fs.statSync(file);
      return [file, stat.size, stat.mtimeMs, stat.ctimeMs];
    } catch (_) { return [file, 'missing']; }
  });
}

function readCatalogTimestamp(file) {
  try {
    const stat = fs.statSync(file);
    const key = [stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
    const cached = catalogFreshness.get(file);
    if (cached?.key === key) return cached.timestamp;
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!value?.data || typeof value.data !== 'object' || Array.isArray(value.data) || !Number.isFinite(value.timestamp)) {
      catalogFreshness.delete(file);
      return null;
    }
    catalogFreshness.set(file, { key, timestamp: value.timestamp });
    return value.timestamp;
  } catch (_) {
    // A missing or unreadable file cannot stay cached: the next check must
    // see a replacement that appears between calls.
    catalogFreshness.delete(file);
    return null;
  }
}

function isTimestampFresh(timestamp, now) {
  return Number.isFinite(timestamp) && timestamp * 1000 <= now && now - timestamp * 1000 < FRESH_MS;
}

function catalogStatus(options = {}, now = Date.now()) {
  const cacheDir = path.join(tokscaleConfigDir(options), 'cache');
  const missing = [];
  let litellmPresent = false;
  let litellmFresh = false;
  let fresh = true;
  for (const [id, fileName] of CATALOG_ENTRIES) {
    const timestamp = readCatalogTimestamp(path.join(cacheDir, fileName));
    const present = timestamp !== null;
    const entryFresh = present && isTimestampFresh(timestamp, now);
    if (!present) missing.push(id);
    if (!entryFresh) fresh = false;
    if (id === 'litellm') {
      litellmPresent = present;
      litellmFresh = entryFresh;
    }
  }
  return { complete: missing.length === 0, litellmPresent, litellmFresh, missing, fresh };
}

function catalogsFresh(options, now = Date.now()) {
  return catalogStatus(options, now).fresh;
}

function combineAbortSignal(signal, timeoutMs) {
  const timeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : null;
  if (signal && timeout && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([signal, timeout]);
  }
  return signal || timeout || undefined;
}

async function fetchLiteLlmJson(url, { fetchImpl, signal, timeoutMs }) {
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json' },
    signal: combineAbortSignal(signal, timeoutMs)
  });
  if (!response?.ok) {
    throw new Error(`HTTP ${response?.status ?? 'unknown'} fetching ${url}`);
  }
  const data = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0) {
    throw new Error(`Empty or invalid LiteLLM catalog payload from ${url}`);
  }
  return data;
}

async function ensureLiteLlmCatalog(options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const file = liteLlmCatalogPath(options);
  if (!options.force && isTimestampFresh(readCatalogTimestamp(file), now())) {
    return { status: 'fresh', path: file };
  }
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch is unavailable for LiteLLM catalog download');
  }
  const urls = Array.isArray(options.urls) && options.urls.length > 0 ? options.urls : LITELLM_CATALOG_URLS;
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : LITELLM_FETCH_TIMEOUT_MS;
  const primaryRetries = Number.isInteger(options.primaryRetries) && options.primaryRetries >= 0
    ? options.primaryRetries
    : 1;
  let lastError = null;
  for (let index = 0; index < urls.length; index += 1) {
    const url = urls[index];
    const attempts = index === 0 ? 1 + primaryRetries : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (options.signal?.aborted) {
        throw options.signal.reason || new Error('LiteLLM catalog download aborted');
      }
      try {
        const data = await fetchLiteLlmJson(url, { fetchImpl, signal: options.signal, timeoutMs });
        const timestamp = Math.floor(now() / 1000);
        writeJsonAtomic(file, { timestamp, data });
        catalogFreshness.delete(file);
        readCatalogTimestamp(file);
        return { status: 'updated', url, path: file };
      } catch (error) {
        lastError = error;
        if (options.signal?.aborted) throw error;
      }
    }
  }
  throw lastError || new Error('Failed to fetch LiteLLM pricing catalog');
}

function createPricingCatalogRefresher(options, timers = {}) {
  const later = timers.setTimeout || setTimeout;
  const cancel = timers.clearTimeout || clearTimeout;
  const now = timers.now || Date.now;
  const random = timers.random || Math.random;
  let timer = null;
  let running = null;
  let stopped = false;
  let failures = 0;

  function arm(delay) {
    if (stopped) return;
    timer = later(run, delay);
    timer?.unref?.();
  }

  function run() {
    timer = null;
    if (stopped || running) return;
    if (catalogsFresh(options, now())) { arm(60_000); return; }
    const before = JSON.stringify(catalogRevision(options));
    running = Promise.resolve().then(options.refresh).then(() => {
      failures = 0;
    }).catch(error => {
      failures += 1;
      options.onError?.(error);
    }).then(async () => {
      // A partially successful refresh may replace one source even when the
      // command fails. Those prices must also invalidate the current snapshot.
      if (!stopped && before !== JSON.stringify(catalogRevision(options))) await options.onUpdate();
    }).catch(error => {
      options.onError?.(error);
    }).finally(() => {
      running = null;
      const retry = Math.min(30 * 60_000, 5 * 60_000 * 2 ** Math.min(failures - 1, 3));
      arm(failures ? retry * (1 + random() * 0.2) : 60_000);
    });
  }

  return {
    start() { if (!stopped && !running && timer === null) arm(0); },
    stop() { stopped = true; if (timer !== null) cancel(timer); timer = null; },
    whenIdle() { return running || Promise.resolve(); }
  };
}

module.exports = {
  LITELLM_CATALOG_URLS,
  catalogRevision,
  catalogStatus,
  catalogsFresh,
  createPricingCatalogRefresher,
  ensureLiteLlmCatalog,
  liteLlmCatalogPath
};
