/* ============================================================
   LabConnect – Contrôleur Authentification (Patient & Admin)
   ============================================================ */
'use strict';

const crypto = require('crypto');
const UserModel = require('../models/UserModel');
const AuthModel = require('../models/AuthModel');
const mailer = require('../utils/mailer');
const { hashPassword, verifyPassword } = require('../utils/crypto');
const { nowSql, inSql, isEmail, isPhone, strongPassword } = require('../utils/domain');
const { appBaseUrl } = require('../utils/helpers');
const { setSessionCookie, clearSessionCookies, getSessionUser } = require('../middlewares/auth');
const { checkRateLimit } = require('../middlewares/rateLimit');

async function register(req, res) {
  const { name, email, phone, password, confirmPassword } = req.body || {};
  const nameText = String(name || '').trim();
  const emailText = String(email || '').trim().toLowerCase();
  const phoneText = String(phone || '').trim();
  const pwdText = String(password || '');
  const errors = [];

  if (nameText.length < 2) errors.push('Nom complet invalide (2 caractères minimum).');
  if (!isEmail(emailText)) errors.push('Adresse e-mail invalide.');
  if (phoneText && !isPhone(phoneText)) errors.push('Numéro de téléphone invalide.');
  if (!strongPassword(pwdText)) errors.push('Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.');
  if (confirmPassword !== undefined && pwdText !== String(confirmPassword)) errors.push('Les mots de passe ne correspondent pas.');
  if (isEmail(emailText) && (await UserModel.emailTaken(emailText))) errors.push('Cette adresse e-mail est déjà utilisée.');

  if (errors.length) return res.status(400).json({ ok: false, errors, error: errors[0] });

  const id = await UserModel.createUser({
    name: nameText.slice(0, 100),
    email: emailText.slice(0, 150),
    phone: phoneText.slice(0, 30),
    role: 'user',
    active: true,
    passwordHash: hashPassword(pwdText)
  });
  const created = await UserModel.getUser(id);
  await AuthModel.audit(id, 'register', emailText, req.ip);
  res.status(201).json({ ok: true, user: UserModel.publicUser(created) });
}

async function handleLogin(req, res, { adminOnly = false } = {}) {
  const ipKey = `login:${req.ip}`;
  const rate = checkRateLimit(ipKey, 8);
  if (rate.limited) {
    return res.status(429).json({ ok: false, error: 'Trop de tentatives, réessayez dans 10 min.' });
  }

  const body = req.body || {};
  const identifier = String(body.email || body.username || '').trim().toLowerCase();
  const password = String(body.password || '');

  const user = identifier ? await UserModel.findUserByIdentifier(identifier) : null;
  if (user && user.lockedUntil && user.lockedUntil > nowSql()) {
    return res.status(429).json({
      ok: false,
      error: 'Compte temporairement verrouillé suite à plusieurs échecs. Réinitialisez votre mot de passe ou patientez 15 min.'
    });
  }

  if (!user || !verifyPassword(password, user.passwordHash)) {
    rate.list.push(rate.now);
    if (user) {
      const fails = (user.failedAttempts || 0) + 1;
      if (fails >= 5) {
        await UserModel.updateUser(user.id, { failedAttempts: fails, lockedUntil: inSql(15 * 60 * 1000) });
        await AuthModel.audit(user.id, 'account_locked', `Verrouillé après ${fails} échecs`, req.ip);
      } else {
        await UserModel.updateUser(user.id, { failedAttempts: fails });
        await AuthModel.audit(user.id, 'login_failed', identifier, req.ip);
      }
    } else {
      await AuthModel.audit(null, 'login_failed', identifier, req.ip);
    }
    return res.status(401).json({ ok: false, error: 'Identifiants incorrects' });
  }

  if (!user.active) {
    return res.status(403).json({ ok: false, error: 'Ce compte est désactivé. Contactez un administrateur.' });
  }

  if (adminOnly && user.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Accès réservé aux administrateurs.' });
  }

  await UserModel.updateUser(user.id, { failedAttempts: 0, lockedUntil: null, lastLogin: nowSql() });
  const fresh = await UserModel.getUser(user.id);
  setSessionCookie(res, fresh);
  await AuthModel.audit(fresh.id, 'login_success', fresh.email, req.ip);
  const redirect = fresh.role === 'admin' ? '/admin/' : '/compte.html';
  return res.json({ ok: true, user: UserModel.publicUser(fresh), redirect });
}

const login = (req, res) => handleLogin(req, res, { adminOnly: false });
const adminLogin = (req, res) => handleLogin(req, res, { adminOnly: true });

function logout(req, res) {
  clearSessionCookies(res);
  res.json({ ok: true });
}

async function me(req, res) {
  const user = await getSessionUser(req);
  if (!user) return res.json({ ok: true, authenticated: false, user: null });
  return res.json({ ok: true, authenticated: true, user: UserModel.publicUser(user) });
}

function adminMe(req, res) {
  res.json({ ok: true, user: UserModel.publicUser(req.user) });
}

async function updateProfile(req, res) {
  const { name, email, phone, currentPassword, newPassword } = req.body || {};
  const updates = {};
  let bumpSession = false;

  if (name !== undefined) {
    const n = String(name).trim();
    if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide (2 caractères min.).' });
    updates.name = n.slice(0, 100);
  }
  if (email !== undefined) {
    const e = String(email).trim().toLowerCase();
    if (!isEmail(e)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
    if (await UserModel.emailTaken(e, req.user.id)) return res.status(400).json({ ok: false, error: 'Cette adresse e-mail est déjà utilisée.' });
    updates.email = e.slice(0, 150);
  }
  if (phone !== undefined) {
    const p = String(phone).trim();
    if (p && !isPhone(p)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
    updates.phone = p.slice(0, 30);
  }
  if (newPassword !== undefined && newPassword !== '') {
    if (!currentPassword || !verifyPassword(currentPassword, req.user.passwordHash)) {
      return res.status(400).json({ ok: false, error: 'Mot de passe actuel incorrect.' });
    }
    if (!strongPassword(newPassword)) {
      return res.status(400).json({ ok: false, error: 'Le nouveau mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.' });
    }
    updates.passwordHash = hashPassword(newPassword);
    bumpSession = true;
  }

  await UserModel.updateUser(req.user.id, updates, { bumpSession });
  const fresh = await UserModel.getUser(req.user.id);
  if (bumpSession) setSessionCookie(res, fresh);
  res.json({ ok: true, user: UserModel.publicUser(fresh) });
}

async function forgotPassword(req, res) {
  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  if (!isEmail(email)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });

  const message = 'Si un compte actif correspond à cette adresse, un lien de réinitialisation vient d’être envoyé.';
  const user = await UserModel.findUserByEmail(email);
  if (user && user.active) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await AuthModel.createReset(user.id, tokenHash, inSql(3600 * 1000), req.ip);
    const link = `${appBaseUrl(req)}/reinitialiser-mot-de-passe.html?token=${token}`;
    await mailer.sendMail({
      to: user.email,
      subject: 'LabConnect – Réinitialisation de votre mot de passe',
      text: `Bonjour ${user.name},\n\nCliquez sur ce lien (valable 1 heure) pour choisir un nouveau mot de passe :\n${link}\n`
    });
    await AuthModel.audit(user.id, 'password_reset_requested', user.email, req.ip);
  }
  res.json({ ok: true, message });
}

async function resetPassword(req, res) {
  const { token, password, confirmPassword } = req.body || {};
  const tok = String(token || '').trim();
  if (!/^[a-f0-9]{64}$/.test(tok)) return res.status(400).json({ ok: false, error: 'Jeton de réinitialisation invalide.' });
  if (!strongPassword(password)) return res.status(400).json({ ok: false, error: 'Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.' });
  if (confirmPassword !== undefined && String(password) !== String(confirmPassword)) {
    return res.status(400).json({ ok: false, error: 'Les mots de passe ne correspondent pas.' });
  }

  const tokenHash = crypto.createHash('sha256').update(tok).digest('hex');
  const reset = await AuthModel.findValidReset(tokenHash);
  if (!reset) return res.status(400).json({ ok: false, error: 'Lien invalide ou expiré.' });

  await AuthModel.consumeReset(reset.id);
  await UserModel.updateUser(
    reset.id_utilisateur,
    { passwordHash: hashPassword(password), failedAttempts: 0, lockedUntil: null },
    { bumpSession: true }
  );
  await AuthModel.audit(reset.id_utilisateur, 'password_reset_completed', 'Mot de passe réinitialisé', req.ip);
  res.json({ ok: true, message: 'Mot de passe mis à jour avec succès.' });
}

module.exports = {
  register,
  login,
  adminLogin,
  logout,
  me,
  adminMe,
  updateProfile,
  forgotPassword,
  resetPassword
};
