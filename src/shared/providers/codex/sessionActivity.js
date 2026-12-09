'use strict';

const { readT3Activity } = require('../../t3/sessionActivity');
const { isArchivedSession } = require('../../sessionLive');

const { nativeSessionsForPeriod, activityEntries, rememberProjection } = require('../../sessionActivityProjection');

const RENEW_INTERVAL_MS = 10_000;

// Codex live activity previously opened rollout transcripts and thread title
// databases. Conversation content/titles are never read on the collection side.
async function readSessionActivity() {
  return { readings: new Map(), sessions: {} };
}

function projectSessionActivity(summary, activity, now = Date.now()) {
  let next = null;
  const observations = [];
  const entries = activityEntries(summary, 'codex', activity.readings.keys());
  for (const name of ['today', 'month', 'allTime']) {
    let sessions = null;
    for (const { key, session } of entries.filter((row) => row.name === name)) {
      if (session.client !== 'codex' || isArchivedSession(session)) continue;
      const reading = activity.readings.get(session.sessionId);
      const previous = session.liveActivity;
      const state = reading?.state || 'unknown';
      const observedAt = state === 'idle' && reading ? reading.observedAt : new Date(now).toISOString();
      if (previous?.state === state && previous.observedAt === observedAt) continue;
      if ((!reading && (!previous || previous.state === 'unknown'))
        || (previous?.state === state && (state === 'unknown' || now - Date.parse(previous.observedAt) < RENEW_INTERVAL_MS))) continue;
      sessions ||= require('../../sessionActivityProjection').compactActivity(summary[name], now);
      const liveActivity = { state, observedAt };
      sessions[key] = liveActivity;
      observations.push({ client: 'codex', sessionId: session.sessionId, liveActivity });
    }
    if (!sessions) continue;
    next ||= { ...summary };
    next[name] = { ...summary[name], sessionActivity: sessions };
  }
  // Suppress unchanged observations between renewals, just like usage rows.
  const withoutClock = (views) => JSON.stringify(views, (key, value) =>
    ['observedAt', 'lastUsedAt', 'lastMessageAt'].includes(key) ? undefined : value);
  const oldNative = summary.nativeSessions || { today: {}, month: {}, allTime: {} };
  const codexOnly = (view) => Object.fromEntries(Object.entries(view || {}).filter(([, session]) => session.client === 'codex'));
  const byPeriod = Object.fromEntries(['today', 'month', 'allTime'].map((name) =>
    [name, nativeSessionsForPeriod(summary, 'codex', activity.sessions, name)]));
  const changed = ['today', 'month', 'allTime'].some((name) => withoutClock(codexOnly(oldNative[name])) !== withoutClock(byPeriod[name]));
  const oldCodex = Object.values(codexOnly(oldNative.today));
  const renew = oldCodex.some((session) => session.liveActivity
    ? now - Date.parse(session.liveActivity.observedAt) >= RENEW_INTERVAL_MS
    : Date.parse(activity.sessions[`codex:${session.sessionId}`]?.lastUsedAt) - Date.parse(session.lastUsedAt) >= RENEW_INTERVAL_MS);
  if (changed || renew) {
    next ||= { ...summary };
    next.nativeSessions = { ...summary.nativeSessions };
    for (const name of ['today', 'month', 'allTime']) {
      const existing = Object.fromEntries(Object.entries(oldNative[name] || {}).filter(([, session]) => session.client !== 'codex'));
      next.nativeSessions[name] = { ...existing, ...byPeriod[name] };
    }
  }
  if (next) next.updatedAt = new Date(now).toISOString();
  rememberProjection(summary, next, observations);
  return next;
}

module.exports = { readT3Activity, readSessionActivity, projectSessionActivity,
  readActivity: readSessionActivity, projectActivity: projectSessionActivity };
