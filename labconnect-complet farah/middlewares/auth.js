/* ============================================================
   LabConnect – Middleware d'authentification & contrôle de rôle
   ============================================================ */
'use strict';

const { IS_PROD, SESSION_TTL_MS } = require('../config/env');
const UserModel = require('../models/UserModel');
const { sign, safeEq } = require('../utils/crypto');
const { wrap } = require('../utils/helpers');

function setSessionCookie(res, user) {
  const payload = Buffer.from(JSON.stringify({
    id: user.id,
    role: user.role,
    v: user.sessionVersion,
    exp: Date.now() + SESSION_TTL_MS
  })).toString('base64url');
  const token = `${payload}.${sign(payload)}`;
  const flags = `HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${IS_PROD ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', `lc_session=${encodeURIComponent(token)}; ${flags}`);
}

function clearSessionCookies(res) {
  res.setHeader('Set-Cookie', [
    'lc_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
    'lc_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
  ]);
}

async function getSessionUser(req) {
  const m = /(?:^|;\s*)lc_session=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const parts = decodeURIComponent(m[1]).split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig || !safeEq(sig, sign(payload))) return null;

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!parsed || !parsed.id || Date.now() > Number(parsed.exp)) return null;

  const user = await UserModel.getUser(Number(parsed.id));
  if (!user || !user.active) return null;
  if (Number(parsed.v) !== user.sessionVersion) return null;
  return user;
}

const requireAuth = wrap(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'Veuillez vous connecter pour accéder à cette fonctionnalité.' });
  req.user = user;
  next();
});

const requireAdmin = wrap(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user || user.role !== 'admin') return res.status(401).json({ ok: false, error: 'Non autorisé.' });
  req.user = user;
  next();
});

module.exports = {
  setSessionCookie,
  clearSessionCookies,
  getSessionUser,
  requireAuth,
  requireAdmin
};
