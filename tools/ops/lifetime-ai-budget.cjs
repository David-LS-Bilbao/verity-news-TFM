// One lifetime authority. Production callers cannot select a fresh state file.
'use strict';
const { createHash, randomUUID } = require('node:crypto');
const guard = require('../test-budget/guard.cjs');

const CARRY_FORWARD_MICROS_EUR = 3196341;
const MBA_GEMINI_RESERVATION_MICROS_EUR = 250000;
const MBA_GEMINI_MAX_PROMPT_BYTES = 80000;
const VERITY_GEMINI_MAX_REQUEST_BYTES = 100000;
const VERITY_GEMINI_MAX_OUTPUT_TOKENS = 8192;
const VERITY_GEMINI_RESERVATION_MICROS_EUR = 200000;
const VERITY_GROUNDED_RESERVATION_MICROS_EUR = 250000;
const HASH = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function unavailable() { const error = new Error('IA no disponible por presupuesto global'); error.code = 'AI_BUDGET_UNAVAILABLE'; return error; }

function checkPause() {
  if (process.env.VERITY_LOCAL_PERSISTENT === 'true') require('../local/admin-operations.cjs').requireDispatch();
}
function verifiedBudget(open = guard.openBudget) {
  checkPause();
  const budget = open();
  const status = budget.inspect();
  if (status.authorizationId !== guard.AUTHORIZATION_ID || status.capMicrosEUR !== 4000000 ||
      !Number.isSafeInteger(status.reservedMicrosEUR) || status.reservedMicrosEUR < CARRY_FORWARD_MICROS_EUR ||
      status.reservedMicrosEUR > 4000000 || status.remainingMicrosEUR !== 4000000 - status.reservedMicrosEUR) {
    throw unavailable();
  }
  return budget;
}

// Only this bounded, non-grounded profile is enabled here. Unknown models/costs fail before callback.
async function dispatchMbaGemini(input, request, dependencies = {}) {
  if (!input || input.model !== 'gemini-2.5-flash' || typeof input.prompt !== 'string' ||
      typeof request !== 'function' || input.maxOutputTokens !== 2000) throw unavailable();
  const bytes = Buffer.byteLength(input.prompt, 'utf8');
  if (bytes < 1 || bytes > MBA_GEMINI_MAX_PROMPT_BYTES) throw unavailable();
  let budget; try { budget = verifiedBudget(dependencies.openBudget); } catch { throw unavailable(); }
  const planHash = HASH({ version: 'verity-lifetime-ai-budget/v1', authorization: guard.AUTHORIZATION_ID,
    module: 'mba', provider: 'gemini', model: input.model, priceReview: '2026-11-30',
    noGrounding: true, maxPromptBytes: MBA_GEMINI_MAX_PROMPT_BYTES,
    maxOutputTokens: 2000, reservationMicrosEUR: MBA_GEMINI_RESERVATION_MICROS_EUR });
  const requestHash = HASH({ model: input.model, prompt: input.prompt, maxOutputTokens: 2000 });
  let entered = false;
  try { return await budget.dispatch({ attemptId: 'mba-gemini:' + randomUUID(), planHash, requestHash,
    reservationMicrosEUR: MBA_GEMINI_RESERVATION_MICROS_EUR }, () => { checkPause(); entered = true; return request(); }); }
  catch (error) { if (!entered) throw unavailable(); throw error; }
}

async function dispatchVerityFlash(input, request, dependencies = {}) {
  if (!input || input.model !== 'gemini-2.5-flash' || typeof request !== 'function' ||
      ![true, false].includes(input.grounding) || input.maxOutputTokens !== VERITY_GEMINI_MAX_OUTPUT_TOKENS) {
    throw unavailable();
  }
  let encoded;
  try { encoded = JSON.stringify(input.payload); } catch { throw unavailable(); }
  if (typeof encoded !== 'string' || Buffer.byteLength(encoded, 'utf8') < 1 ||
      Buffer.byteLength(encoded, 'utf8') > VERITY_GEMINI_MAX_REQUEST_BYTES) {
    throw unavailable();
  }
  const reservationMicrosEUR = input.grounding
    ? VERITY_GROUNDED_RESERVATION_MICROS_EUR : VERITY_GEMINI_RESERVATION_MICROS_EUR;
  let budget; try { budget = verifiedBudget(dependencies.openBudget); } catch { throw unavailable(); }
  const planHash = HASH({ version: 'verity-lifetime-ai-budget/v1', authorization: guard.AUTHORIZATION_ID,
    module: 'verity', provider: 'gemini', model: input.model, priceReview: '2026-11-30',
    grounding: input.grounding, maxRequestBytes: VERITY_GEMINI_MAX_REQUEST_BYTES,
    maxOutputTokens: VERITY_GEMINI_MAX_OUTPUT_TOKENS, reservationMicrosEUR });
  const requestHash = HASH({ model: input.model, payload: input.payload, grounding: input.grounding });
  let entered = false;
  try { return await budget.dispatch({ attemptId: 'verity-gemini:' + randomUUID(), planHash, requestHash,
    reservationMicrosEUR }, () => { checkPause(); entered = true; return request(); }); }
  catch (error) { if (!entered) throw unavailable(); throw error; }
}

module.exports = { CARRY_FORWARD_MICROS_EUR, MBA_GEMINI_RESERVATION_MICROS_EUR,
  MBA_GEMINI_MAX_PROMPT_BYTES, VERITY_GEMINI_MAX_REQUEST_BYTES, VERITY_GEMINI_MAX_OUTPUT_TOKENS,
  VERITY_GEMINI_RESERVATION_MICROS_EUR, VERITY_GROUNDED_RESERVATION_MICROS_EUR,
  verifiedBudget, dispatchMbaGemini, dispatchVerityFlash };
