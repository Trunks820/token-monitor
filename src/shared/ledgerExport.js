// @ts-check
'use strict';

/** @typedef {{ tokens: number, costUsd: number }} Usage */
/** @typedef {{ tokens?: number, cost?: number, costUsd?: number }} HistoryUsage */
/** @typedef {HistoryUsage & { date: string, totalTokens?: number, perClient?: Record<string, HistoryUsage>, perModel?: Record<string, HistoryUsage> }} Day */
/** @typedef {{ history?: { daily?: Day[] } | null, updatedAt?: string, dailySessionPeriods?: Record<string, object>, periods?: { today?: object }, today?: object, periodWindows?: { today?: { key?: string } } }} LocalDevice */
/** @typedef {(period: { clients: { antigravity: number }, clientCosts: { antigravity: number } }, name: string, options: { localPeriod: object, range: { start: string, end: string }, timeZone: string, observedAt: string }) => (Usage & { key: string, unattributed?: boolean })[]} AttributePeriod */

/** @param {unknown} input */
function normalizeLedgerExport(input) {
  const value = /** @type {Record<string, unknown>} */ (input && typeof input === 'object' ? input : {});
  const deviceId = typeof value.deviceId === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(value.deviceId)
    ? value.deviceId.toLowerCase() : '';
  const outputDir = typeof value.outputDir === 'string' ? value.outputDir.trim() : '';
  let timeZone = typeof value.timeZone === 'string' && value.timeZone.trim() ? value.timeZone.trim() : 'Asia/Shanghai';
  try { new Intl.DateTimeFormat('en', { timeZone }); } catch { timeZone = 'Asia/Shanghai'; }
  return {
    enabled: value.enabled === true, deviceId, outputDir,
    gitPush: value.gitPush === true,
    days: typeof value.days === 'number' && Number.isFinite(value.days) && value.days !== 7
      ? Math.max(1, Math.min(31, Math.trunc(value.days))) : 30,
    backfillDate: typeof value.backfillDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.backfillDate)
      ? value.backfillDate : '',
    intervalMinutes: typeof value.intervalMinutes === 'number' && Number.isFinite(value.intervalMinutes) && value.intervalMinutes > 0
      ? value.intervalMinutes : 30,
    timeZone
  };
}

/** @param {Date} now @param {string} timeZone */
function ledgerTimestamp(now, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hourCycle: 'h23',
    hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'longOffset'
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
  const offset = parts.timeZoneName.slice(3) || '+00:00';
  return parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute + ':' + parts.second + offset;
}

/** @param {number | undefined} value */
function positive(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/** @param {HistoryUsage} row */
function usage(row) {
  return { tokens: positive(row.tokens), costUsd: Number(positive(row.cost ?? row.costUsd).toFixed(6)) };
}

/** @param {Record<string, HistoryUsage> | undefined} entries */
function breakdown(entries = {}) {
  /** @type {Record<string, Usage>} */
  const result = Object.create(null);
  for (const key of Object.keys(entries).sort()) {
    if (!key.trim() || /[@\\\x00-\x1f]|^\/|^[A-Za-z]:|(^|\/)\.\.?\//.test(key)) continue;
    const item = usage(entries[key]);
    if (item.tokens || item.costUsd) result[key] = item;
  }
  return result;
}

/** @param {Usage} total @param {ReturnType<AttributePeriod>} rows */
function accountBreakdown(total, rows) {
  const unknown = '__unattributed__';
  /** @type {Map<string, Usage>} */
  const named = new Map();
  for (const row of rows) {
    const key = typeof row.key === 'string' ? row.key.trim() : '';
    if (row.unattributed || !key || key === unknown || /[@/\\:\x00-\x1f]/.test(key)) continue;
    const item = named.get(key) || { tokens: 0, costUsd: 0 };
    item.tokens += positive(row.tokens);
    item.costUsd += positive(row.costUsd);
    named.set(key, item);
  }
  /** @type {Record<string, Usage>} */
  const result = Object.create(null);
  let remainingTokens = total.tokens;
  let cumulativeCost = 0;
  let allocatedMicros = 0;
  const totalMicros = Math.round(total.costUsd * 1e6);
  for (const key of [...named.keys()].sort()) {
    const item = /** @type {Usage} */ (named.get(key));
    const tokens = Math.min(remainingTokens, item.tokens);
    remainingTokens -= tokens;
    cumulativeCost += item.costUsd;
    const nextMicros = Math.min(totalMicros, Math.round(cumulativeCost * 1e6));
    const costUsd = (nextMicros - allocatedMicros) / 1e6;
    allocatedMicros = nextMicros;
    if (tokens || costUsd) result[key] = { tokens, costUsd };
  }
  if (remainingTokens || allocatedMicros < totalMicros) {
    result[unknown] = { tokens: remainingTokens, costUsd: (totalMicros - allocatedMicros) / 1e6 };
  }
  return result;
}

/** @param {LocalDevice} device @param {ReturnType<typeof normalizeLedgerExport>} config @param {string} generatedAt @param {AttributePeriod} attributePeriod */
function buildLedgerExport(device, config, generatedAt, attributePeriod) {
  const { deviceId, timeZone } = config;
  const today = generatedAt.slice(0, 10);
  // Keep the same-day snapshot complete across interval, manual and quit writes.
  const start = config.backfillDate === today ? ''
    : new Date(Date.parse(today) - (config.days - 1) * 86400000).toISOString().slice(0, 10);
  const days = [];
  for (const row of device.history?.daily || []) {
    const { date } = row;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < start || date > today) continue;
    const totalTokens = positive(row.tokens ?? row.totalTokens);
    const { costUsd } = usage(row);
    if (!totalTokens && !costUsd) continue;
    const byClient = breakdown(row.perClient);
    const byModel = breakdown(row.perModel);
    const total = byClient.antigravity;
    let antigravityAccounts = {};
    if (total) {
      const isToday = date === today && (device.periodWindows?.today?.key ?? today) === today;
      const localPeriod = device.dailySessionPeriods?.[date] ?? (isToday ? device.periods?.today ?? device.today : null) ?? {};
      const rows = attributePeriod({ clients: { antigravity: total.tokens }, clientCosts: { antigravity: total.costUsd } }, 'today', {
        localPeriod, range: { start: date, end: date }, timeZone, observedAt: device.updatedAt || generatedAt
      });
      antigravityAccounts = accountBreakdown(total, rows);
    }
    days.push({ date, totalTokens, costUsd, byClient, byModel, antigravityAccounts });
  }
  days.sort((left, right) => left.date.localeCompare(right.date));
  const payload = { schemaVersion: 1, deviceId, generatedAt, timeZone, days };
  const fileName = ledgerFileName(deviceId, generatedAt);
  const signature = JSON.stringify({ fileName, schemaVersion: payload.schemaVersion, deviceId, timeZone, days });
  return { fileName, payload, signature };
}

/** @param {string} deviceId @param {string} generatedAt */
function ledgerFileName(deviceId, generatedAt) {
  return 'tm-' + deviceId + '-' + generatedAt.slice(0, 10) + '.json';
}

module.exports = { ledgerFileName, normalizeLedgerExport, ledgerTimestamp, buildLedgerExport };
