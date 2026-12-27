/* ============================================================
   LabConnect – Gestion centralisée des erreurs Express
   ============================================================ */
'use strict';

function bodyParserErrorHandler(err, req, res, next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'JSON invalide.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ ok: false, error: 'Fichier ou requête trop volumineuse.' });
  }
  next(err);
}

function apiNotFoundHandler(req, res) {
  res.status(404).json({ ok: false, error: 'Route API introuvable.' });
}

function errorHandler(err, req, res, _next) {
  if (err && err.publicMessage && req.path.startsWith('/api/')) {
    return res.status(err.status || 400).json({ ok: false, error: err.publicMessage });
  }
  console.error('[server]', err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ ok: false, error: 'Erreur interne du serveur.' });
  }
  res.status(500).send('Erreur interne du serveur.');
}

module.exports = { bodyParserErrorHandler, apiNotFoundHandler, errorHandler };
