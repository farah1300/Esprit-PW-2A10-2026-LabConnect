/* ============================================================
   LabConnect – Limitation de débit en mémoire par IP
   ============================================================ */
'use strict';

let attempts = {};

function resetRateLimits() {
  attempts = {};
}

function checkRateLimit(key, max = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const list = (attempts[key] = (attempts[key] || []).filter((t) => now - t < windowMs));
  return { limited: list.length >= max, list, now };
}

module.exports = { checkRateLimit, resetRateLimits };
