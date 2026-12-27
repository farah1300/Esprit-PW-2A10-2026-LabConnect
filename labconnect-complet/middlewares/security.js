/* ============================================================
   LabConnect – Middleware de sécurité HTTP & protection CSRF
   ============================================================ */
'use strict';

const { IS_PROD } = require('../config/env');

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.tile.openstreetmap.org; frame-src https://www.openstreetmap.org https://www.google.com; connect-src 'self'"
  );
  if (IS_PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

function csrfProtection(req, res, next) {
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    try {
      const u = new URL(origin);
      if (u.host !== req.headers.host) {
        return res.status(403).json({ ok: false, error: 'Origine non autorisée (CSRF).' });
      }
    } catch {
      return res.status(403).json({ ok: false, error: 'Origine invalide.' });
    }
  }
  next();
}

module.exports = { securityHeaders, csrfProtection };
