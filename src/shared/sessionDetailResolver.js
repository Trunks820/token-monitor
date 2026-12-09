'use strict';

const { readSessionDetail } = require('./sessionDetail');

function disabledSessionDetail(args = {}) {
  return readSessionDetail({
    client: args?.client || '',
    sessionId: args?.sessionId || '',
    period: args?.period || 'total'
  });
}

async function resolveSessionDetailForPlatform(args = {}) {
  return disabledSessionDetail(args);
}

async function runSessionDetailWorker(args = {}) {
  return args?.action === 'listReasonixSessions' ? {} : disabledSessionDetail(args);
}

async function readSessionDetailForPlatform(args = {}) {
  return disabledSessionDetail(args);
}

module.exports = {
  readSessionDetailForPlatform,
  resolveSessionDetailForPlatform,
  runSessionDetailWorker
};
