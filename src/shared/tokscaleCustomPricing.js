'use strict';

const { readJson, writeJsonAtomic } = require('./config');

const INVALID_UNIT_PRICE = Symbol('invalid custom pricing value');

// Built-in static corrections for models absent from LiteLLM where tokscale
// otherwise falls back to $0 Models.dev rows (e.g. amd/deepseek-v4.1-flash) or
// underpriced OpenRouter rates. User settings and hand-authored entries always
// take precedence over these fallbacks.
const BUILTIN_PRICING_FALLBACKS = Object.freeze([
  'deepseek-v4.1-flash',
  'deepseek/deepseek-v4.1-flash',
  'deepseek/deepseek-v4.1-flash-1017',
  'deepseek/deepseek-v4.1-flash-1017-cm',
  'deepseek/deepseek-v4.1-flash-fast',
  'cline-pass/deepseek-v4.1-flash',
  'deepseek-flash'
].map((modelId) => Object.freeze({
  modelId,
  inputPerM: 0.30,
  outputPerM: 1.20,
  cacheReadPerM: 0.006
})));

// '' / null / undefined => unset (undefined). Finite numbers >= 0 are accepted
// (0 = explicit free). Other provided values are invalid, not unset.
function toUnitPrice(value) {
  if (value === '' || value === null || value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return INVALID_UNIT_PRICE;
  return value;
}

// Array<{modelId,inputPerM,outputPerM,cacheReadPerM,cacheWritePerM,cacheWrite1hPerM}> -> cleaned array.
// Mirrors tokscale's rule: at least one of input/output must be present.
// A present zero is an explicit free price; undefined means unset.
function normalizeCustomPricingSetting(value) {
  if (!Array.isArray(value)) return [];
  const byId = new Map();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const modelId = typeof raw.modelId === 'string' ? raw.modelId.trim() : '';
    if (!modelId) continue;
    const inputPerM = toUnitPrice(raw.inputPerM);
    const outputPerM = toUnitPrice(raw.outputPerM);
    const cacheReadPerM = toUnitPrice(raw.cacheReadPerM);
    const cacheWritePerM = toUnitPrice(raw.cacheWritePerM);
    const cacheWrite1hPerM = toUnitPrice(raw.cacheWrite1hPerM);
    if ([inputPerM, outputPerM, cacheReadPerM, cacheWritePerM, cacheWrite1hPerM].includes(INVALID_UNIT_PRICE)) continue;
    if (inputPerM === undefined && outputPerM === undefined) continue;
    byId.set(modelId, { modelId, inputPerM, outputPerM, cacheReadPerM,
      ...(cacheWritePerM !== undefined ? { cacheWritePerM } : {}),
      ...(cacheWrite1hPerM !== undefined ? { cacheWrite1hPerM } : {}) });
  }
  return [...byId.values()];
}

// Cleaned entries -> tokscale `models` map (per-million keys), omitting unset fields.
function buildTokscaleModels(entries) {
  const models = {};
  for (const e of entries) {
    const m = {};
    if (e.inputPerM !== undefined) m.input_cost_per_million_tokens = e.inputPerM;
    if (e.outputPerM !== undefined) m.output_cost_per_million_tokens = e.outputPerM;
    if (e.cacheReadPerM !== undefined) m.cache_read_input_token_cost_per_million_tokens = e.cacheReadPerM;
    if (e.cacheWritePerM !== undefined) m.cache_creation_input_token_cost_per_million_tokens = e.cacheWritePerM;
    if (e.cacheWrite1hPerM !== undefined) m.cache_creation_input_token_cost_per_million_tokens_above_1hr = e.cacheWrite1hPerM;
    models[e.modelId] = m;
  }
  return models;
}

// Merge our managed models into the existing file's models, preserving entries
// the user hand-added and dropping managed ids we no longer own.
function mergeManaged(existingModels, managedModels, previousManagedIds) {
  const result = { ...(existingModels || {}) };
  for (const id of previousManagedIds || []) {
    if (!Object.prototype.hasOwnProperty.call(managedModels, id)) delete result[id];
  }
  Object.assign(result, managedModels);
  return { models: result, managedIds: Object.keys(managedModels) };
}

// Orchestrate: read existing file + sidecar, merge, write both atomically.
// No-op (creates nothing) when there are no overrides, no fallbacks and no
// prior state, so a fresh install with no overrides never litters tokscale's
// config dir.
// Precedence: user settings > hand-authored manual entries > fallbackEntries.
function applyCustomPricing(settingValue, { pricingPath, sidecarPath, fallbackEntries = [] }) {
  const userModels = buildTokscaleModels(normalizeCustomPricingSetting(settingValue));
  const fallbackModels = buildTokscaleModels(normalizeCustomPricingSetting(fallbackEntries));

  const existing = readJson(pricingPath, null);
  const existingModels = (existing && typeof existing === 'object' && existing.models && typeof existing.models === 'object')
    ? existing.models
    : {};

  const sidecar = readJson(sidecarPath, null);
  const previousManagedIds = (sidecar && Array.isArray(sidecar.managedIds)) ? sidecar.managedIds : [];
  const previousManagedSet = new Set(previousManagedIds);

  const managedModels = {};
  for (const [id, rate] of Object.entries(fallbackModels)) {
    if (Object.prototype.hasOwnProperty.call(userModels, id)) continue;
    // Preserve hand-authored manual overrides written outside Token Monitor.
    if (Object.prototype.hasOwnProperty.call(existingModels, id) && !previousManagedSet.has(id)) continue;
    managedModels[id] = rate;
  }
  Object.assign(managedModels, userModels);

  if (Object.keys(managedModels).length === 0 && previousManagedIds.length === 0 && existing === null) {
    return { models: {}, managedIds: [] };
  }

  const { models, managedIds } = mergeManaged(existingModels, managedModels, previousManagedIds);

  const manualFields = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};
  writeJsonAtomic(pricingPath, { ...manualFields, models });
  writeJsonAtomic(sidecarPath, { version: 1, managedIds });
  return { models, managedIds };
}

module.exports = {
  BUILTIN_PRICING_FALLBACKS,
  normalizeCustomPricingSetting,
  buildTokscaleModels,
  mergeManaged,
  applyCustomPricing
};
