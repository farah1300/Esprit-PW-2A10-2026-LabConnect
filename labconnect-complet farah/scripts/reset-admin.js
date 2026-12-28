/* LabConnect – crée ou réinitialise le compte administrateur.
   Usage : node scripts/reset-admin.js [mot_de_passe]
   (mot de passe par défaut : Admin@2026Lab – à changer après la première connexion) */
'use strict';
const crypto = require('crypto');
const db = require('../config/database');
const UserModel = require('../models/UserModel');
const { ensureSchema } = require('../config/schema');

const EMAIL = process.env.ADMIN_EMAIL || 'admin@labconnect.tn';
const USER = process.env.ADMIN_USER || 'admin';
const PASSWORD = process.argv[2] || process.env.ADMIN_PASSWORD || 'Admin@2026Lab';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(password), salt, 64).toString('hex')}`;
}

(async () => {
  await db.init();
  await ensureSchema();
  const existing = await UserModel.findUserByEmail(EMAIL);
  if (existing) {
    await UserModel.updateUser(existing.id, { passwordHash: hashPassword(PASSWORD), role: 'admin', active: true, failedAttempts: 0, lockedUntil: null }, { bumpSession: true });
    console.log(`Mot de passe réinitialisé pour ${EMAIL}`);
  } else {
    await UserModel.createUser({ name: 'Administrateur LabConnect', username: USER, email: EMAIL, phone: '', role: 'admin', active: true, passwordHash: hashPassword(PASSWORD) });
    console.log(`Compte admin créé : ${EMAIL}`);
  }
  console.log(`Identifiant : ${EMAIL}  |  Mot de passe : ${PASSWORD}`);
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
