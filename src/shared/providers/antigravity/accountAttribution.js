// @ts-check
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { antigravityCliDataDir } = require('../../clientSources');
const { dayKeyAddDays, localDayKey, normalizeTokscaleModelNameForClient } = require('../../history');
const { liteLlmCatalogPath } = require('../../pricingCatalog');
const { customPricingPath, tokscaleConfigDir, tokscaleHomeDir } = require('../../tokscaleConfig');

const UNATTRIBUTED_KEY = '__unattributed__';
const HOUR_MS = 60 * 60 * 1000;
const EFFORT_SUFFIX = /-(?:low|medium|high)$/i;

/** @typedef {{ tokens: number, costUsd: number }} Usage */
/** @typedef {Usage & { key: string, label: string, unattributed: boolean, share: number }} AccountRow */
/** @typedef {{ timestamp: number, email: string }} AccountWindow */
/** @typedef {{ sessionId: string, modelId: string, timestamp: number, tokens: number, components: number[] }} UsageEvent */
/** @typedef {{ tokens: number, priced: number, weighted: number, hasRates: boolean }} TurnTotals */
/** @typedef {{ client: string, sessionId: string, sessionKind?: string, startedAt?: string, lastUsedAt?: string, totalTokens: number, costUsd: number, models?: Record<string, number>, modelCosts?: Record<string, number> }} Session */
/** @typedef {{ clients?: Record<string, number>, clientCosts?: Record<string, number>, sessions?: Record<string, Session> | Session[] }} Period */
/** @typedef {{ key?: string, endsAt?: string }} PeriodWindow */
/** @typedef {{ today?: PeriodWindow, month?: PeriodWindow, timeZone?: string }} PeriodWindows */
/** @typedef {{ range?: { start: string, end: string }, periodWindows?: PeriodWindows, timeZone?: string, observedAt?: string, localPeriod?: Period }} PeriodOptions */

/** @param {unknown} value */
function normalizedEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** @param {unknown} value @returns {Record<string, string>} */
function normalizeAntigravityAccountAliases(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, alias]) => {
    const email = normalizedEmail(key);
    return email && typeof alias === 'string' ? [[email, alias.trim()]] : [];
  }));
}

/** @param {unknown} value */
function positiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

/** @template T @param {(text: string) => T} parse */
function createFileReader(parse) {
  /** @type {Map<string, { mtimeMs: number, size: number, value: T }>} */
  const files = new Map();
  return {
    /** @param {string} file */
    read(file) {
      try {
        const { mtimeMs, size } = fs.statSync(file);
        const cached = files.get(file);
        if (cached?.mtimeMs === mtimeMs && cached.size === size) return cached.value;
        const value = parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        files.set(file, { mtimeMs, size, value });
        return value;
      } catch (_) {
        files.delete(file);
        return null;
      }
    },
    /** @param {string[]} filesInUse */
    retain(filesInUse) {
      const current = new Set(filesInUse);
      for (const file of files.keys()) if (!current.has(file)) files.delete(file);
    }
  };
}

/** @param {string} text @param {(line: string) => boolean} [include] */
function parseJsonLines(text, include) {
  return text.split(/\r?\n/).flatMap(line => {
    if (!line.trim() || (include && !include(line))) return [];
    try {
      const value = JSON.parse(line);
      return value && typeof value === 'object' && !Array.isArray(value) ? [value] : [];
    } catch (_) { return []; }
  });
}

/** @param {string} text @returns {UsageEvent[]} */
function parseUsageEvents(text) {
  // The discriminator can appear anywhere in a cache row. Only parse usage
  // records and retain their counters and IDs.
  return parseJsonLines(text, line => /[{,]\s*"type"\s*:\s*"usage"/.test(line)).flatMap(row => {
    if (row.type !== 'usage' || typeof row.sessionId !== 'string' || !row.sessionId) return [];
    const components = [row.input, row.cacheWrite, row.cacheRead, positiveNumber(row.output) + positiveNumber(row.reasoning)]
      .map(positiveNumber);
    return [{
      sessionId: row.sessionId,
      modelId: typeof row.modelId === 'string' ? row.modelId.trim() : '',
      timestamp: typeof row.timestamp === 'number' ? row.timestamp : NaN,
      tokens: components.reduce((sum, tokens) => sum + tokens, 0),
      components
    }];
  });
}

/** @param {string} directory */
function fileNames(directory) {
  try { return fs.readdirSync(directory); } catch (_) { return []; }
}

/** @param {AccountWindow[]} windows @param {number} timestamp */
function windowAt(windows, timestamp) {
  if (!Number.isFinite(timestamp)) return undefined;
  let low = 0;
  let high = windows.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (windows[mid].timestamp <= timestamp) low = mid + 1;
    else high = mid;
  }
  return windows[low - 1];
}

/** @param {string} key */
function validDayKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const instant = new Date(key + 'T00:00:00Z');
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === key;
}

/** @param {string} [timeZone] */
function calendar(timeZone) {
  if (timeZone) {
    try {
      const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
      return (/** @type {number} */ timestamp) => {
        const parts = Object.fromEntries(formatter.formatToParts(timestamp).map(part => [part.type, part.value]));
        return parts.year + '-' + parts.month + '-' + parts.day;
      };
    } catch (_) { /* Legacy records may lack a usable timezone. */ }
  }
  return (/** @type {number} */ timestamp) => localDayKey(new Date(timestamp));
}

/** @param {string} name @param {PeriodOptions} options */
function periodBounds(name, { range, periodWindows, timeZone = periodWindows?.timeZone, observedAt }) {
  if (name === 'allTime') return [-Infinity, Infinity];
  const dayAt = calendar(timeZone);
  /** @param {string} key */
  const dayStart = key => {
    if (!validDayKey(key)) return NaN;
    if (!timeZone) return Date.parse(key + 'T00:00:00');
    // Search for the local date boundary, including skipped midnights and DST.
    const utc = Date.parse(key + 'T00:00:00Z');
    let low = utc - 36 * HOUR_MS;
    let high = utc + 36 * HOUR_MS;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (dayAt(mid) < key) low = mid;
      else high = mid;
    }
    return high;
  };
  if (range) return [dayStart(range.start), validDayKey(range.end) ? dayStart(dayKeyAddDays(range.end, 1)) : NaN];
  if (name !== 'today' && name !== 'month') return [NaN, NaN];
  const window = periodWindows?.[name];
  const end = Date.parse(window?.endsAt || '');
  const observed = Date.parse(observedAt || '');
  const day = dayAt(Number.isFinite(end) ? end - 1 : Number.isFinite(observed) ? observed : Date.now());
  const startKey = name === 'month' ? (window?.key || day.slice(0, 7)) + '-01' : window?.key || day;
  if (!validDayKey(startKey)) return [NaN, NaN];
  const nextKey = name === 'month'
    ? dayKeyAddDays(startKey, 32).slice(0, 7) + '-01'
    : dayKeyAddDays(startKey, 1);
  return [dayStart(startKey), Number.isFinite(end) ? end : dayStart(nextKey)];
}

/** @param {string} model */
function canonicalModel(model) {
  return normalizeTokscaleModelNameForClient(model, 'antigravity').toLowerCase();
}

/** @param {Record<string, number>} models */
function modelMatcher(models) {
  const keys = Object.keys(models);
  const canonical = new Map(keys.map(key => [canonicalModel(key), key]));
  /** @type {Map<string, string | null>} */
  const withoutEffort = new Map();
  for (const key of keys) {
    const base = canonicalModel(key).replace(EFFORT_SUFFIX, '');
    withoutEffort.set(base, withoutEffort.has(base) ? null : key);
  }
  return (/** @type {string} */ id) => {
    const model = canonicalModel(id);
    const base = model.replace(EFFORT_SUFFIX, '');
    return Object.hasOwn(models, id) ? id : canonical.get(model) ?? canonical.get(base) ?? withoutEffort.get(base) ?? null;
  };
}

const PRICE_FIELDS = [
  ['input_cost_per_token', 'input_cost_per_million_tokens'],
  ['cache_creation_input_token_cost', 'cache_creation_input_token_cost_per_million_tokens'],
  ['cache_read_input_token_cost', 'cache_read_input_token_cost_per_million_tokens'],
  ['output_cost_per_token', 'output_cost_per_million_tokens']
];
const FALLBACK_WEIGHTS = [1, 1.25, 0.1, 5];

/** @param {Record<string, Record<string, number>>} catalog @param {Record<string, Record<string, number>>} custom */
function turnPricing(catalog, custom) {
  /** @type {Map<string, (number | undefined)[]>} */
  const cache = new Map();
  /** @param {string} model */
  return model => {
    const cached = cache.get(model);
    if (cached) return cached;
    const canonical = canonicalModel(model);
    const candidates = [...new Set([model, model.toLowerCase(), canonical, canonical.replace(EFFORT_SUFFIX, '')])];
    const base = candidates.map(id => catalog[id]).find(Boolean);
    const override = candidates.map(id => custom[id]).find(Boolean);
    const rates = PRICE_FIELDS.map(([perToken, perMillion]) => {
      const rate = override?.[perMillion];
      if (typeof rate === 'number' && Number.isFinite(rate) && rate >= 0) return rate / 1e6;
      const listed = base?.[perToken];
      return typeof listed === 'number' && Number.isFinite(listed) && listed >= 0 ? listed : undefined;
    });
    cache.set(model, rates);
    return rates;
  };
}

/** @template {Record<K, number>} T @template {string} K @param {T[]} rows @param {K} field @param {number} limit */
function capTotals(rows, field, limit) {
  const total = rows.reduce((sum, row) => sum + row[field], 0);
  if (total <= limit) return;
  let seen = 0;
  let allocated = 0;
  for (const row of rows) {
    seen += row[field];
    const fraction = seen / total;
    const target = field === 'tokens' && Number.isInteger(limit) ? Math.round(limit * fraction) : limit * fraction;
    row[field] = /** @type {T[K]} */ (target - allocated);
    allocated = target;
  }
}

/** @param {Map<string, Usage>} buckets @param {string} alias @param {number} tokens @param {number} costUsd */
function addUsage(buckets, alias, tokens, costUsd) {
  if (!alias || (tokens <= 0 && costUsd <= 0)) return;
  const bucket = buckets.get(alias) || { tokens: 0, costUsd: 0 };
  bucket.tokens += tokens;
  bucket.costUsd += costUsd;
  buckets.set(alias, bucket);
}

/** @param {Map<string, Usage>} buckets @param {Map<string, TurnTotals>} group @param {number} tokens @param {number} costUsd */
function allocateTurns(buckets, group, tokens, costUsd) {
  const turns = Array.from(group, ([alias, turn]) => ({ alias, ...turn }));
  const observed = turns.reduce((sum, turn) => sum + turn.tokens, 0);
  if (observed <= 0 || tokens <= 0) return;
  const priced = turns.reduce((sum, turn) => sum + turn.priced, 0);
  const useRates = priced > 0 && turns.every(turn => turn.hasRates);
  const totalWeight = useRates ? priced : turns.reduce((sum, turn) => sum + turn.weighted, 0);
  const coveredCost = costUsd * Math.min(1, observed / tokens);
  capTotals(turns, 'tokens', tokens);
  for (const turn of turns) {
    addUsage(buckets, turn.alias, turn.tokens, coveredCost * ((useRates ? turn.priced : turn.weighted) / totalWeight));
  }
}

/** @param {Session} session @param {UsageEvent[]} events @param {number[]} bounds @param {(t: number) => string} aliasAt @param {ReturnType<typeof turnPricing>} rates */
function desktopUsage(session, events, [start, end], aliasAt, rates) {
  const tokens = positiveNumber(session.totalTokens);
  const cost = positiveNumber(session.costUsd);
  const modelCosts = session.modelCosts || {};
  const models = session.models || {};
  const match = modelMatcher(models);
  const last = Date.parse(session.lastUsedAt || '');
  const latest = Number.isFinite(last) ? last + 5000 : Infinity;
  /** @type {Map<string | null, Map<string, TurnTotals>>} */
  const byModel = new Map();
  for (const event of events) {
    if (!(event.timestamp >= start && event.timestamp < end && event.timestamp <= latest) || event.tokens <= 0) continue;
    const model = match(event.modelId);
    const alias = aliasAt(event.timestamp);
    const group = byModel.get(model) || new Map();
    const turn = group.get(alias) || { tokens: 0, priced: 0, weighted: 0, hasRates: true };
    const prices = rates(event.modelId);
    turn.tokens += event.tokens;
    event.components.forEach((count, index) => {
      const price = prices[index];
      if (count > 0 && price === undefined) turn.hasRates = false;
      turn.priced += count * (price ?? 0);
      turn.weighted += count * FALLBACK_WEIGHTS[index];
    });
    group.set(alias, turn);
    byModel.set(model, group);
  }

  /** @type {Map<string, Usage>} */
  const buckets = new Map();
  let remainingTokens = tokens;
  let remainingCost = cost;
  for (const [model, group] of byModel) {
    if (model === null) continue;
    const modelTokens = positiveNumber(models[model]);
    const modelCost = positiveNumber(modelCosts[model]);
    allocateTurns(buckets, group, modelTokens, modelCost);
    remainingTokens -= modelTokens;
    remainingCost -= modelCost;
  }
  // An unmatched model can use only the session budget that no matched
  // model claimed. Unobserved shares of matched models remain unattributed.
  const unmatched = byModel.get(null);
  if (unmatched) allocateTurns(buckets, unmatched, remainingTokens, remainingCost > 0 ? remainingCost : 0);
  const named = [...buckets.values()];
  capTotals(named, 'tokens', tokens);
  capTotals(named, 'costUsd', cost);
  return buckets;
}

/** @param {Map<string, Usage>} buckets @param {number} tokens @param {number} costUsd @returns {AccountRow[]} */
function finishPeriod(buckets, tokens, costUsd) {
  const entries = [...buckets].map(([alias, usage]) => ({
    key: alias, label: alias, unattributed: false, ...usage, share: 0
  }));
  // Only named usage competes for the budget. Any overage consumes the
  // unattributed remainder first, then proportionally reduces named usage.
  capTotals(entries, 'tokens', tokens);
  capTotals(entries, 'costUsd', costUsd);
  entries.sort((a, b) => b.tokens - a.tokens || b.costUsd - a.costUsd || a.label.localeCompare(b.label));
  const remainingTokens = tokens - entries.reduce((sum, row) => sum + row.tokens, 0);
  let remainingCost = costUsd - entries.reduce((sum, row) => sum + row.costUsd, 0);
  if (remainingTokens <= 0 && remainingCost > 0 && remainingCost < 5e-5) {
    if (entries.length > 0) entries[0].costUsd += remainingCost;
    remainingCost = 0;
  }
  entries.push({
    key: UNATTRIBUTED_KEY, label: '未归属', unattributed: true,
    tokens: Math.max(0, remainingTokens), costUsd: Math.max(0, remainingCost), share: 0
  });
  return entries.filter(row => row.tokens > 0 || row.costUsd > 0).map(row => ({
    ...row, share: tokens > 0 ? row.tokens / tokens : row.costUsd / costUsd
  }));
}

/**
 * @param {{ cliRows: { email?: unknown, session_id?: unknown }[],
 *   windowRows: { email?: unknown, ts?: unknown }[],
 *   hasCliSession: (id: string) => boolean,
 *   usageEvents: (id: string) => UsageEvent[] | undefined,
 *   rates: ReturnType<typeof turnPricing> }} sources
 */
function createAntigravityAttributionSnapshot({ cliRows, windowRows, hasCliSession, usageEvents, rates }) {
  /** @type {Map<string, string>} */
  const cliEmails = new Map();
  const emails = new Set();
  for (const row of cliRows) {
    const email = normalizedEmail(row.email);
    if (email) emails.add(email);
    if (typeof row.session_id !== 'string' || !row.session_id.trim()) continue;
    const id = row.session_id.trim();
    // Distinct emails are ambiguous even if the user gives them one alias.
    cliEmails.set(id, cliEmails.has(id) && cliEmails.get(id) !== email ? '' : email);
  }
  /** @type {AccountWindow[]} */
  const windows = [];
  for (const row of windowRows) {
    const email = normalizedEmail(row.email);
    if (email) emails.add(email);
    const timestamp = typeof row.ts === 'string' ? Date.parse(row.ts) : NaN;
    if (Number.isFinite(timestamp)) windows.push({ timestamp, email });
  }
  windows.sort((a, b) => a.timestamp - b.timestamp);
  const discoveredEmails = [...emails].sort();
  const activeEmail = windows.length ? windows[windows.length - 1].email : '';

  return {
    discoveredEmails,
    /** @param {unknown} aliases */
    forAliases(aliases) {
      const mapping = normalizeAntigravityAccountAliases(aliases);
      /** @param {string | undefined} email */
      const aliasFor = email => email && Object.hasOwn(mapping, email) ? mapping[email] : '';
      const unmappedEmails = discoveredEmails.filter(email => !aliasFor(email));
      const activeAlias = aliasFor(activeEmail);
      return {
        discoveredEmails,
        unmappedEmails,
        activeAlias,
        /** @param {Period} period @param {string} name @param {PeriodOptions} [options] */
        attributePeriod(period, name, options = {}) {
          const tokens = positiveNumber(period.clients?.antigravity);
          const cost = positiveNumber(period.clientCosts?.antigravity);
          if (tokens <= 0 && cost <= 0) return [];
          /** @type {Map<string, Usage>} */
          const buckets = new Map();
          if (unmappedEmails.length === discoveredEmails.length) return finishPeriod(buckets, tokens, cost);
          const bounds = periodBounds(name, options);
          const localPeriod = options.localPeriod ?? period;
          for (const session of Object.values(localPeriod.sessions || {})) {
            if (session.client !== 'antigravity') continue;
            const id = session.sessionId;
            const sessionTokens = positiveNumber(session.totalTokens);
            const sessionCost = positiveNumber(session.costUsd);
            if (cliEmails.has(id)) {
              addUsage(buckets, aliasFor(cliEmails.get(id)), sessionTokens, sessionCost);
              continue;
            }
            if (session.sessionKind === 'cli' || hasCliSession(id)) continue;

            const startMs = Date.parse(session.startedAt || '');
            const endMs = Date.parse(session.lastUsedAt || '');
            const first = windowAt(windows, startMs);
            const last = windowAt(windows, endMs);
            if (first && first === last && startMs <= endMs) {
              addUsage(buckets, aliasFor(first.email), sessionTokens, sessionCost);
              continue;
            }

            const events = usageEvents(id);
            if (events?.length) {
              const split = desktopUsage(session, events, bounds, timestamp => aliasFor(windowAt(windows, timestamp)?.email), rates);
              for (const [alias, amounts] of split) addUsage(buckets, alias, amounts.tokens, amounts.costUsd);
              continue;
            }
          }
          // A synced aggregate can contain peer usage. Local log evidence
          // can claim at most the local device's portion of that period.
          if (localPeriod !== period) {
            const named = [...buckets.values()];
            capTotals(named, 'tokens', positiveNumber(localPeriod.clients?.antigravity));
            capTotals(named, 'costUsd', positiveNumber(localPeriod.clientCosts?.antigravity));
          }
          return finishPeriod(buckets, tokens, cost);
        }
      };
    }
  };
}

/** @param {{ homeDir?: string, env?: NodeJS.ProcessEnv }} [options] */
function createAntigravityAccountAttributor({ homeDir = os.homedir(), env = process.env } = {}) {
  const configOptions = { homeDir, env };
  const cacheDirectory = path.join(tokscaleConfigDir(configOptions), 'antigravity-cache', 'sessions');
  const cliDirectories = [...new Set([
    antigravityCliDataDir({ homeDir, env: {} }),
    antigravityCliDataDir({ homeDir: tokscaleHomeDir(configOptions), env })
  ])];
  const cliLog = path.join(homeDir, 'agy-usage-log.jsonl');
  const windowLog = path.join(homeDir, 'agy-account-windows.jsonl');
  const liteLlmPath = liteLlmCatalogPath(configOptions);
  const overridePath = customPricingPath(configOptions);
  const logReader = createFileReader(parseJsonLines);
  const cacheReader = createFileReader(parseUsageEvents);
  const priceReader = createFileReader(JSON.parse);
  /** @type {UsageEvent[][]} */
  let previousFiles = [];
  /** @type {Map<string, UsageEvent[]>} */
  let eventsBySession = new Map();

  function desktopEvents() {
    const names = fileNames(cacheDirectory).filter(name => name.endsWith('.jsonl')).sort()
      .map(name => path.join(cacheDirectory, name));
    cacheReader.retain(names);
    const files = names.map(file => cacheReader.read(file)).filter(file => file !== null);
    if (files.length !== previousFiles.length || files.some((file, index) => file !== previousFiles[index])) {
      eventsBySession = new Map();
      for (const file of files) for (const event of file) {
        const existing = eventsBySession.get(event.sessionId);
        if (existing) existing.push(event);
        else eventsBySession.set(event.sessionId, [event]);
      }
      previousFiles = files;
    }
    return eventsBySession;
  }

  return {
    read() {
      /** @type {Set<string> | undefined} */
      let cliFiles;
      /** @type {Map<string, UsageEvent[]> | undefined} */
      let events;
      /** @type {ReturnType<typeof turnPricing> | undefined} */
      let rates;

      return createAntigravityAttributionSnapshot({
        cliRows: logReader.read(cliLog) || [],
        windowRows: logReader.read(windowLog) || [],
        hasCliSession(id) {
          cliFiles ??= new Set(cliDirectories.flatMap(fileNames).filter(name => name.endsWith('.db')));
          return cliFiles.has(id + '.db');
        },
        usageEvents(id) {
          events ??= desktopEvents();
          return events.get(id);
        },
        rates(model) {
          rates ??= turnPricing(priceReader.read(liteLlmPath)?.data || {}, priceReader.read(overridePath)?.models || {});
          return rates(model);
        }
      });
    }
  };
}

module.exports = {
  createAntigravityAccountAttributor, createAntigravityAttributionSnapshot, normalizeAntigravityAccountAliases
};
