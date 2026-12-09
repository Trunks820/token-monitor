'use strict';

const fs = require('node:fs');
const { normalizeLatestModel } = require('./usage');
const os = require('node:os');
const { hashKey } = require('./hashKey');
const { resolveProjectRoot } = require('./projectRoot');
const { normalizeSessionContext, shouldReadSessionContext } = require('./sessionContext');
const { normalizeReasoningEffort, isSessionReasoningEffortClient } = require('./sessionLive');

const SESSION_TEXT_KEYS = Object.freeze([
  'title', 'sessionTitle', 'session_title',
  'name', 'preview', 'firstUserMessage', 'first_user_message',
  'customTitle', 'custom_title', 'aiTitle', 'ai_title',
  'topicTitle', 'topic_title'
]);

function stripSessionTextFields(record) {
  if (!record || typeof record !== 'object') return;
  for (const field of SESSION_TEXT_KEYS) delete record[field];
}

function isoFromDate(value) {
  const date = value instanceof Date ? value : new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function isoFromMs(value) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 ? isoFromDate(new Date(ms)) : '';
}

function timestampFromSessionId(id) {
  const raw = String(id || '');
  const isoMatch = raw.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/);
  if (isoMatch) return isoFromDate(isoMatch[0]);
  const localMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2})[:-](\d{2})(?:[:-](\d{2}))?/);
  if (!localMatch) return '';
  const [, year, month, day, hour, minute, second = '0'] = localMatch;
  return isoFromDate(new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)));
}

// Conversation content and titles are intentionally never read on the
// collection side. Keep only non-content timestamps, parent links, and
// workspace path hashes from Tokscale's structured output.
function applyTokscaleSessionMetadata(json, { resolveProjects = true } = {}) {
  const rows = Array.isArray(json?.entries) ? json.entries : [];
  const result = { sessions: 0, projects: 0 };
  if (rows.length === 0) return result;

  const sessionMeta = new Map();
  for (const entry of Array.isArray(json?.sessions) ? json.sessions : []) {
    stripSessionTextFields(entry);
    const client = String(entry?.client || '').trim();
    const sessionId = String(entry?.sessionId ?? entry?.session_id ?? '').trim();
    if (client && sessionId) sessionMeta.set(`${client}:${sessionId}`, entry);
  }
  // Identity is resolved per workspace, not per row: a scan has far more rows
  // than workspaces, and projectIdentity hashes.
  const identities = new Map();
  for (const entry of Array.isArray(json?.workspaces) ? json.workspaces : []) {
    const key = String(entry?.workspaceKey ?? entry?.workspace_key ?? '').trim();
    if (!key || identities.has(key)) continue;
    const workspacePath = String(entry?.path || '').trim();
    const identity = workspacePath ? projectIdentity(workspacePath) : {};
    identities.set(key, identity.projectId
      ? { projectId: identity.projectId, projectLabel: identity.projectLabel || String(entry?.label || '').trim() }
      : null);
  }

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    stripSessionTextFields(row);
    const client = String(row.client || '').trim();
    const sessionId = String(row.sessionId ?? row.session_id ?? '').trim();
    const meta = client && sessionId ? sessionMeta.get(`${client}:${sessionId}`) : null;
    if (meta) {
      // 0 is tokscale's "no usable timestamp", not the epoch.
      const startedAt = isoFromMs(meta.firstActiveMs ?? meta.first_active_ms);
      const lastUsedAt = isoFromMs(meta.lastActiveMs ?? meta.last_active_ms);
      if (startedAt && !row.startedAt) row.startedAt = startedAt;
      if (lastUsedAt && !row.lastUsedAt) row.lastUsedAt = lastUsedAt;
      const parentSessionId = String(meta.parentSessionId ?? meta.parent_session_id ?? '').trim();
      if (parentSessionId && parentSessionId !== sessionId && !row.parentSessionId) row.parentSessionId = parentSessionId;
      result.sessions += 1;
    }
    if (!resolveProjects) continue;
    const workspaceKey = String(row.workspaceKey ?? row.workspace_key ?? '').trim();
    if (!workspaceKey || row.projectId) continue;
    const identity = identities.get(workspaceKey);
    if (!identity) continue;
    row.projectId = identity.projectId;
    row.projectLabel = identity.projectLabel;
    result.projects += 1;
  }
  return result;
}

function projectPathFromJsonl() {
  // Never open or read conversation transcript files on the collection side.
  return '';
}

function normalizeProjectPath(value) {
  let normalized = String(value || '').trim().replace(/\\/g, '/');
  if (!normalized) return '';
  const windows = /^[a-z]:\//i.test(normalized) || normalized.startsWith('//');
  const root = normalized === '/' || /^[a-z]:\/$/i.test(normalized);
  if (!root) normalized = normalized.replace(/\/+$/, '');
  return windows ? normalized.toLowerCase() : normalized;
}

// One spelling per path: the resolver remembers worktrees by it, so a trailing
// slash or backslashes must not make a second key for the same directory.
function spellProjectPath(value) {
  const spelled = String(value || '').trim().replace(/\\/g, '/');
  const normalized = normalizeProjectPath(spelled);
  const root = normalized === '/' || /^[a-z]:\/$/i.test(normalized);
  return { spelled: root ? spelled : spelled.replace(/\/+$/, ''), normalized, root };
}

function isEphemeralWorkspacePath(normalized) {
  if (!normalized) return false;
  // Codex Desktop creates per-chat scratch directories under
  // Documents/Codex/YYYY-MM-DD/<prompt-slug> whose leaf name comes from chat
  // content (or "new-chat"). Never treat them as projects.
  if (/(?:^|\/)documents\/codex\/\d{4}-\d{2}-\d{2}(?:\/|$)/i.test(normalized)) return true;
  // WorkBuddy creates per-session timestamp directories under
  // WorkBuddy/YYYY-MM-DD-HH-MM-SS rather than real project workspaces.
  if (/(?:^|\/)workbuddy\/\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}(?:\/|$)/i.test(normalized)) return true;
  return false;
}

// A directory's project is its repository: linked worktrees resolve to the
// repository they were created from instead of naming a project each.
function projectIdentity(value) {
  const typed = spellProjectPath(value);
  if (!typed.normalized || isEphemeralWorkspacePath(typed.normalized)) return {};
  const { spelled, normalized, root } = spellProjectPath(resolveProjectRoot(typed.spelled, typed.normalized));
  if (isEphemeralWorkspacePath(normalized)) return {};
  const label = root ? (normalized === '/' ? '/' : `${normalized[0].toUpperCase()}:\\`) : spelled.split('/').pop();
  return { projectId: hashKey('project', normalized), projectLabel: label };
}

function lastJsonlTimestamp(filePath) {
  // Never read conversation file contents; stat mtime only if ever called.
  try { return fs.statSync(filePath).mtime.toISOString(); } catch (_) { return ''; }
}

function fileSessionMetadata(sessionId, filePath, _context, existing = {}) {
  const startedAt = timestampFromSessionId(sessionId);
  const lastUsedAt = lastJsonlTimestamp(filePath) || startedAt;
  const sanitized = { ...existing };
  stripSessionTextFields(sanitized);
  return {
    ...sanitized,
    startedAt,
    lastUsedAt
  };
}

// Provider transcript/database metadata readers are intentionally disabled:
// conversation prompts, replies, and titles must never be read on collection.
const SESSION_METADATA_RESOLVERS = new Map();

function resolverDefinition(entry) {
  return typeof entry === 'function' ? { resolve: entry, retryAfterTimestampFallback: false } : entry;
}

function sessionRefsForPeriods(periods) {
  const refs = new Map();
  for (const period of Object.values(periods || {})) {
    for (const session of Object.values(period?.sessions || {})) {
      if (!session?.client || !session?.sessionId) continue;
      refs.set(`${session.client}:${session.sessionId}`, { client: session.client, sessionId: session.sessionId });
    }
  }
  return refs;
}

// Sessions the scan already attributed to a project, so the file-reading path
// can skip re-deriving one. Kept per session rather than as a single flag for
// the whole collection: a scan covers only the clients whose parser records a
// workspace, and one client answering must not stop another client's resolver
// from answering for itself.
function sessionsWithProject(periods) {
  const attributed = new Set();
  for (const period of Object.values(periods || {})) {
    for (const session of Object.values(period?.sessions || {})) {
      if (session?.client && session?.sessionId && session.projectId) {
        attributed.add(`${session.client}:${session.sessionId}`);
      }
    }
  }
  return attributed;
}

function sessionMetadataMap(periods, home = os.homedir(), deps = {}) {
  const refs = sessionRefsForPeriods(periods);
  const metadata = deps.metadataCache || new Map();
  const resolvedSessionKeys = deps.resolvedSessionKeys || new Set();
  const attemptedSessionKeys = deps.attemptedSessionKeys || new Set();
  const resolveProjects = deps.resolveProjects !== false;
  const byClient = new Map();
  for (const ref of refs.values()) {
    const key = `${ref.client}:${ref.sessionId}`;
    if (resolvedSessionKeys.has(key)) continue;
    if (!deps.retryMisses && attemptedSessionKeys.has(key)) continue;
    if (!byClient.has(ref.client)) byClient.set(ref.client, new Set());
    byClient.get(ref.client).add(ref.sessionId);
  }

  const resolvers = deps.sessionMetadataResolvers || SESSION_METADATA_RESOLVERS;
  const attributed = sessionsWithProject(periods);
  // One clock for the whole pass, so two providers resolved in the same tick
  // cannot disagree about whether a session is recent enough to read.
  const now = Number.isFinite(deps.now) ? deps.now : Date.now();
  const contextFor = (client) => ({
    client,
    deps,
    home,
    metadata,
    now,
    periods,
    resolveProjects,
    projectIdentity,
    isoFromDate,
    // Reading a transcript in full to recover its project path is the expensive
    // half of this pass, so it is skipped for the sessions that already have one.
    // Resolvers that carry their own path (it comes with the record they already
    // read) keep seeing `resolveProjects` itself and stay unconditional.
    fileSessionMetadata: (sessionId, filePath, existing) => fileSessionMetadata(
      sessionId,
      filePath,
      { deps, resolveProjects: resolveProjects && !attributed.has(`${client}:${sessionId}`) },
      existing
    )
  });
  for (const [client, entry] of resolvers) {
    const sessionIds = byClient.get(client);
    if (!sessionIds) continue;
    const definition = resolverDefinition(entry);
    if (typeof definition?.resolve !== 'function') continue;
    const resolved = definition.resolve(sessionIds, contextFor(client));
    for (const [sessionId, rawMeta] of resolved) {
      const key = `${client}:${sessionId}`;
      const meta = rawMeta && typeof rawMeta === 'object' ? { ...rawMeta } : {};
      stripSessionTextFields(meta);
      delete meta.t3Title;
      delete meta.catalogTitle;
      delete meta.catalogTitleSource;
      delete meta.titleFallback;
      delete meta.invalidatedTitle;
      metadata.set(key, meta);
      if (meta.projectId) resolvedSessionKeys.add(key);
    }
  }

  for (const ref of refs.values()) {
    const key = `${ref.client}:${ref.sessionId}`;
    if (resolvedSessionKeys.has(key) || metadata.has(key)) continue;
    const timestamp = timestampFromSessionId(ref.sessionId);
    if (timestamp) metadata.set(key, { startedAt: timestamp, lastUsedAt: timestamp });
    const definition = resolverDefinition(resolvers.get(ref.client));
    if (!definition?.retryAfterTimestampFallback) resolvedSessionKeys.add(key);
  }
  for (const ref of refs.values()) attemptedSessionKeys.add(`${ref.client}:${ref.sessionId}`);
  return metadata;
}

function applyT3SessionParents() {
  return true;
}

function applySessionIdentities() {
  return true;
}

function applySessionMetadata(periods, home, deps = {}) {
  const metadata = sessionMetadataMap(periods, home, deps);
  for (const [periodName, period] of Object.entries(periods || {})) {
    for (const [key, session] of Object.entries(period?.sessions || {})) {
      stripSessionTextFields(session);
      const meta = metadata.get(key);
      if (!meta) continue;
      if (meta.parentSessionId && meta.parentSessionId !== session.sessionId && !session.parentSessionId) {
        session.parentSessionId = meta.parentSessionId;
      }
      if (session.client === 'codex' && meta.nativeSessionId) session.nativeSessionId = meta.nativeSessionId;
      if (meta.titleOnly === true) continue;
      if (meta.lastUsedAt && (!session.lastUsedAt || Date.parse(meta.lastUsedAt) > Date.parse(session.lastUsedAt))) session.lastUsedAt = meta.lastUsedAt;
      if (Object.hasOwn(meta, 'contextWindow')) {
        const sessionContext = !meta.catalogOnly || shouldReadSessionContext(session.lastUsedAt, deps.now)
          ? normalizeSessionContext(meta) : null;
        Object.assign(session, sessionContext || { contextTokens: 0, contextWindow: 0 });
      }
      if (meta.catalogOnly === true) {
        if (typeof meta.turnEnded === 'boolean') session.turnEnded = meta.turnEnded;
        const sources = deps.catalogProjects?.[periodName];
        const owned = deps.catalogProjectRows?.has(session);
        if (meta.projectId && (!session.projectId || owned)) {
          session.projectId = meta.projectId;
          if (meta.projectLabel) session.projectLabel = meta.projectLabel;
          deps.catalogProjectRows?.add(session);
          if (sources) sources[key] = meta.projectId;
        } else if (owned && meta.catalogProjectResolved) {
          delete session.projectId;
          delete session.projectLabel;
          if (sources) delete sources[key];
        } else if (!session.projectId && !meta.catalogProjectResolved && sources?.[key]) {
          session.projectId = sources[key];
          session.projectLabel = deps.catalogProjects?.labels?.[sources[key]]
            || deps.catalogProjectFallbacks?.[periodName]?.sessions?.[key]?.projectLabel;
          deps.catalogProjectRows?.add(session);
        } else if (sources && !owned) {
          delete sources[key];
        }
        continue;
      }
      if (meta.startedAt && (!session.startedAt || Date.parse(meta.startedAt) < Date.parse(session.startedAt))) session.startedAt = meta.startedAt;
      if (meta.projectId) session.projectId = meta.projectId;
      if (meta.projectLabel) session.projectLabel = meta.projectLabel;
      if (meta.sessionKind) session.sessionKind = meta.sessionKind;
      if (Object.prototype.hasOwnProperty.call(meta, 'latestModel')) session.latestModel = normalizeLatestModel(meta.latestModel, session.client);
      if (Object.prototype.hasOwnProperty.call(meta, 'promptCache')) session.promptCache = meta.promptCache;
      if (isSessionReasoningEffortClient(session.client) && Object.prototype.hasOwnProperty.call(meta, 'reasoningEffort')) {
        session.reasoningEffort = normalizeReasoningEffort(meta.reasoningEffort);
      }
      if (session.client === 'codex' && typeof meta.waitingForInput === 'boolean') {
        session.waitingForInput = meta.waitingForInput;
      }
      if (meta.turnEnded === true || meta.turnEnded === false) {
        session.turnEnded = meta.turnEnded;
      } else {
        delete session.turnEnded;
      }
    }
  }
  return true;
}

module.exports = {
  applySessionMetadata,
  applyT3SessionParents,
  applySessionIdentities,
  applyTokscaleSessionMetadata,
  // Compatibility aliases for existing callers; metadata now includes titles,
  // projects, and session kind in addition to timestamps.
  applySessionTimestamps: applySessionMetadata,
  projectIdentity,
  projectPathFromJsonl,
  sessionMetadataMap,
  sessionTimestampMap: sessionMetadataMap
};
