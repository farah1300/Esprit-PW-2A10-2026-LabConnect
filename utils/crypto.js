/* ============================================================
   LabConnect – Utilitaires cryptographiques & mots de passe
   ============================================================ */
'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { SECRET } = require('../config/env');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const hash = String(storedHash || '');
  if (/^\$2[aby]\$/.test(hash)) {
    try {
      return bcrypt.compareSync(String(password), hash.replace(/^\$2y\$/, '$2a$'));
    } catch {
      return false;
    }
  }
  const parts = hash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(String(password), salt, 64);
    return keyBuf.length === derivedBuf.length && crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('hex');

const safeEq = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

module.exports = { hashPassword, verifyPassword, sign, safeEq };
