/* ============================================================
   LabConnect – Serveur Express & API (MySQL / MariaDB + SQLite tests)
   - Tous les rendez-vous, créneaux, analyses, laboratoires,
     utilisateurs et notifications sont persistés en base de données.
   ============================================================ */
'use strict';

const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const db = require('./lib/db');
const { ensureSchema, seedSamples } = require('./lib/schema');
const repo = require('./lib/repo');
const mailer = require('./lib/mailer');
const {
  DAY_ORDER,
  localDateStr,
  localTimeStr,
  nowSql,
  inSql,
  parseDateOnly,
  isHHMM,
  toMin,
  emptyHours,
  slotsForLab,
  isEmail,
  isPhone,
  strongPassword
} = require('./lib/domain');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@labconnect.tn').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECRET = process.env.SECRET || crypto.randomBytes(32).toString('hex');
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_TTL_MS = 8 * 3600 * 1000;
const MAX_APPT_PER_DAY = Number(process.env.MAX_APPT_PER_DAY ?? 2);
const MIN_ADVANCE_HOURS = Number(process.env.MIN_ADVANCE_HOURS ?? 0);

const STATUSES = ['en attente', 'confirmé', 'refusé', 'annulé'];
const ROLES = ['user', 'admin'];
const FRONT_DIR = path.join(__dirname, '..', 'front');
const LAB_UPLOADS_DIR = path.join(FRONT_DIR, 'assets', 'uploads', 'laboratoires');
const ORD_UPLOADS_DIR = path.join(__dirname, 'uploads', 'ordonnances');

fs.mkdirSync(LAB_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(ORD_UPLOADS_DIR, { recursive: true });

if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

/* ---------- En-têtes de sécurité & CSRF ---------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.tile.openstreetmap.org; frame-src https://www.openstreetmap.org https://www.google.com; connect-src 'self'"
  );
  if (IS_PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

app.use((req, res, next) => {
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
});

app.use(express.json({ limit: '4mb' }));
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'JSON invalide.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ ok: false, error: 'Fichier ou requête trop volumineuse.' });
  }
  next(err);
});

/* ---------- Crypto & mots de passe ---------- */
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

  const user = await repo.getUser(Number(parsed.id));
  if (!user || !user.active) return null;
  if (Number(parsed.v) !== user.sessionVersion) return null;
  return user;
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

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

/* ---------- Limitation de débit par IP ---------- */
let attempts = {};
function resetRateLimits() {
  attempts = {};
}
function checkRateLimit(key, max = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const list = (attempts[key] = (attempts[key] || []).filter((t) => now - t < windowMs));
  return { limited: list.length >= max, list, now };
}

/* ---------- Helpers métiers ---------- */
const normText = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function appBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

function validateLabHours(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = emptyHours();
  for (const d of DAY_ORDER) {
    const v = raw[d];
    if (!v) { out[d] = null; continue; }
    if (!isHHMM(v.open) || !isHHMM(v.close) || toMin(v.open) >= toMin(v.close)) return null;
    out[d] = { open: v.open, close: v.close };
  }
  return out;
}

function parseOrdonnanceUpload(dataUrl, originalName = '') {
  const m = /^data:(application\/pdf|image\/jpeg|image\/jpg|image\/png);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
  if (!m) return { error: "L'ordonnance doit être un fichier PDF, JPG ou PNG valide." };
  const mime = m[1].toLowerCase();
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 2 * 1024 * 1024) {
    return { error: "L'ordonnance ne doit pas dépasser 2 Mo." };
  }
  const isPdf = mime === 'application/pdf' && buf.slice(0, 5).toString('ascii') === '%PDF-';
  const isPng = mime === 'image/png' && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = (mime === 'image/jpeg' || mime === 'image/jpg') && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (!isPdf && !isPng && !isJpg) {
    return { error: "Le contenu du fichier d'ordonnance ne correspond pas à un PDF, JPG ou PNG valide." };
  }
  const ext = isPdf ? 'pdf' : isPng ? 'png' : 'jpg';
  const filename = `ord_${crypto.randomBytes(8).toString('hex')}.${ext}`;
  return { buf, filename, originalName: String(originalName || filename).slice(0, 120) };
}

function parseImageUpload(dataUrl) {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
  if (!m) return { error: 'Format image invalide (PNG, JPG ou WebP uniquement).' };
  const type = m[1].toLowerCase();
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 2 * 1024 * 1024) {
    return { error: "L'image ne doit pas dépasser 2 Mo." };
  }
  const isPng = type === 'png' && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = (type === 'jpeg' || type === 'jpg') && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = type === 'webp' && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  if (!isPng && !isJpg && !isWebp) {
    return { error: 'Fichier image corrompu ou non reconnu.' };
  }
  const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
  return { buf, ext };
}

function formatApptFr(dateStr, timeStr) {
  const [y, m, d] = String(dateStr || '').split('-');
  return `${d}/${m}/${y}${timeStr ? ` à ${timeStr}` : ''}`;
}

function enrichPatientAppt(a) {
  const today = localDateStr();
  const active = a.status === 'en attente' || a.status === 'confirmé';
  return {
    ...a,
    ordonnanceUrl: a.ordonnance ? `/api/appointments/${a.id}/ordonnance` : null,
    canEdit: active && a.date >= today,
    canCancel: active
  };
}

/* ---------- Routes publiques : Laboratoires, Analyses, Créneaux ---------- */
app.get('/api/labs', wrap(async (req, res) => {
  const q = normText(req.query.q || '').trim();
  let labs = await repo.listLabs({ onlyActive: true });
  if (q) {
    labs = labs.filter((l) => normText([l.name, l.city, l.address, l.description, l.services.join(' ')].join(' ')).includes(q));
  }
  res.json({ ok: true, labs });
}));

app.get('/api/labs/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const lab = await repo.getLab(id, { onlyActive: true });
  if (!lab) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  res.json({ ok: true, lab });
}));

app.get('/api/labs/:id/slots', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const lab = Number.isInteger(id) && id > 0 ? await repo.getLab(id, { onlyActive: true }) : null;
  if (!lab) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const parsed = parseDateOnly(req.query.date);
  if (!parsed) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  const ignoreId = Number(req.query.ignore || 0) || 0;
  const booked = await repo.bookedMap(lab.id, parsed.str, ignoreId);
  const slots = slotsForLab(lab, parsed.str, booked);
  res.json({ ok: true, slots });
}));

app.get('/api/analyses', wrap(async (req, res) => {
  const analyses = await repo.listAnalyses({ withLabs: true });
  const categories = [...new Set(analyses.map((a) => a.category))].sort((a, b) => a.localeCompare(b, 'fr'));
  res.json({ ok: true, analyses, categories });
}));

app.get('/api/analyses/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const analyse = Number.isInteger(id) && id > 0 ? await repo.getAnalyse(id) : null;
  if (!analyse) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  res.json({ ok: true, analyse });
}));

app.get('/api/exams', wrap(async (req, res) => {
  const exams = await repo.listAnalyses({ withLabs: true });
  res.json({ ok: true, exams });
}));

/* ---------- Auth (Patient & Admin) ---------- */
app.post('/api/auth/register', wrap(async (req, res) => {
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
  if (isEmail(emailText) && (await repo.emailTaken(emailText))) errors.push('Cette adresse e-mail est déjà utilisée.');

  if (errors.length) return res.status(400).json({ ok: false, errors, error: errors[0] });

  const id = await repo.createUser({
    name: nameText.slice(0, 100),
    email: emailText.slice(0, 150),
    phone: phoneText.slice(0, 30),
    role: 'user',
    active: true,
    passwordHash: hashPassword(pwdText)
  });
  const created = await repo.getUser(id);
  await repo.audit(id, 'register', emailText, req.ip);
  res.status(201).json({ ok: true, user: repo.publicUser(created) });
}));

async function handleLogin(req, res, { adminOnly = false } = {}) {
  const ipKey = `login:${req.ip}`;
  const rate = checkRateLimit(ipKey, 8);
  if (rate.limited) {
    return res.status(429).json({ ok: false, error: 'Trop de tentatives, réessayez dans 10 min.' });
  }

  const body = req.body || {};
  const identifier = String(body.email || body.username || '').trim().toLowerCase();
  const password = String(body.password || '');

  const user = identifier ? await repo.findUserByIdentifier(identifier) : null;
  if (user && user.lockedUntil && user.lockedUntil > nowSql()) {
    return res.status(429).json({ ok: false, error: 'Compte temporairement verrouillé suite à plusieurs échecs. Réinitialisez votre mot de passe ou patientez 15 min.' });
  }

  if (!user || !verifyPassword(password, user.passwordHash)) {
    rate.list.push(rate.now);
    if (user) {
      const fails = (user.failedAttempts || 0) + 1;
      if (fails >= 5) {
        await repo.updateUser(user.id, { failedAttempts: fails, lockedUntil: inSql(15 * 60 * 1000) });
        await repo.audit(user.id, 'account_locked', `Verrouillé après ${fails} échecs`, req.ip);
      } else {
        await repo.updateUser(user.id, { failedAttempts: fails });
        await repo.audit(user.id, 'login_failed', identifier, req.ip);
      }
    } else {
      await repo.audit(null, 'login_failed', identifier, req.ip);
    }
    return res.status(401).json({ ok: false, error: 'Identifiants incorrects' });
  }

  if (!user.active) {
    return res.status(403).json({ ok: false, error: 'Ce compte est désactivé. Contactez un administrateur.' });
  }

  if (adminOnly && user.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Accès réservé aux administrateurs.' });
  }

  await repo.updateUser(user.id, { failedAttempts: 0, lockedUntil: null, lastLogin: nowSql() });
  const fresh = await repo.getUser(user.id);
  setSessionCookie(res, fresh);
  await repo.audit(fresh.id, 'login_success', fresh.email, req.ip);
  const redirect = fresh.role === 'admin' ? '/admin/' : '/compte.html';
  return res.json({ ok: true, user: repo.publicUser(fresh), redirect });
}

app.post('/api/auth/login', wrap((req, res) => handleLogin(req, res, { adminOnly: false })));
app.post('/api/auth/logout', (req, res) => { clearSessionCookies(res); res.json({ ok: true }); });
app.get('/api/auth/me', wrap(async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) return res.json({ ok: true, authenticated: false, user: null });
  return res.json({ ok: true, authenticated: true, user: repo.publicUser(user) });
}));

app.patch('/api/auth/profile', requireAuth, wrap(async (req, res) => {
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
    if (await repo.emailTaken(e, req.user.id)) return res.status(400).json({ ok: false, error: 'Cette adresse e-mail est déjà utilisée.' });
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

  await repo.updateUser(req.user.id, updates, { bumpSession });
  const fresh = await repo.getUser(req.user.id);
  if (bumpSession) setSessionCookie(res, fresh);
  res.json({ ok: true, user: repo.publicUser(fresh) });
}));

app.post('/api/auth/forgot-password', wrap(async (req, res) => {
  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  if (!isEmail(email)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });

  const message = 'Si un compte actif correspond à cette adresse, un lien de réinitialisation vient d’être envoyé.';
  const user = await repo.findUserByEmail(email);
  if (user && user.active) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await repo.createReset(user.id, tokenHash, inSql(3600 * 1000), req.ip);
    const link = `${appBaseUrl(req)}/reinitialiser-mot-de-passe.html?token=${token}`;
    await mailer.sendMail({
      to: user.email,
      subject: 'LabConnect – Réinitialisation de votre mot de passe',
      text: `Bonjour ${user.name},\n\nCliquez sur ce lien (valable 1 heure) pour choisir un nouveau mot de passe :\n${link}\n`
    });
    await repo.audit(user.id, 'password_reset_requested', user.email, req.ip);
  }
  res.json({ ok: true, message });
}));

app.post('/api/auth/reset-password', wrap(async (req, res) => {
  const { token, password, confirmPassword } = req.body || {};
  const tok = String(token || '').trim();
  if (!/^[a-f0-9]{64}$/.test(tok)) return res.status(400).json({ ok: false, error: 'Jeton de réinitialisation invalide.' });
  if (!strongPassword(password)) return res.status(400).json({ ok: false, error: 'Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.' });
  if (confirmPassword !== undefined && String(password) !== String(confirmPassword)) {
    return res.status(400).json({ ok: false, error: 'Les mots de passe ne correspondent pas.' });
  }

  const tokenHash = crypto.createHash('sha256').update(tok).digest('hex');
  const reset = await repo.findValidReset(tokenHash);
  if (!reset) return res.status(400).json({ ok: false, error: 'Lien invalide ou expiré.' });

  await repo.consumeReset(reset.id);
  await repo.updateUser(
    reset.id_utilisateur,
    { passwordHash: hashPassword(password), failedAttempts: 0, lockedUntil: null },
    { bumpSession: true }
  );
  await repo.audit(reset.id_utilisateur, 'password_reset_completed', 'Mot de passe réinitialisé', req.ip);
  res.json({ ok: true, message: 'Mot de passe mis à jour avec succès.' });
}));

/* Aliases admin auth */
app.post('/api/admin/login', wrap((req, res) => handleLogin(req, res, { adminOnly: true })));
app.post('/api/admin/logout', (req, res) => { clearSessionCookies(res); res.json({ ok: true }); });
app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ ok: true, user: repo.publicUser(req.user) }));

/* ---------- API Patient : Rendez-vous & Notifications ---------- */
app.get('/api/notifications', requireAuth, wrap(async (req, res) => {
  const notifications = await repo.listNotificationsForUser(req.user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;
  res.json({ ok: true, notifications, unreadCount });
}));

app.post('/api/notifications/read', requireAuth, wrap(async (req, res) => {
  const id = Number((req.body && req.body.id) || 0);
  if (id > 0) await repo.markNotificationRead(id, req.user.id);
  else await repo.markAllNotificationsRead(req.user.id);
  res.json({ ok: true });
}));

app.get('/api/appointments/my', requireAuth, wrap(async (req, res) => {
  const appointments = (await repo.listAppointmentsForUser(req.user)).map(enrichPatientAppt);
  const unreadNotifications = await repo.countUnreadNotifications(req.user.id);
  res.json({ ok: true, appointments, unreadNotifications });
}));

app.get('/api/appointments/:id', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const appt = Number.isInteger(id) && id > 0 ? await repo.getAppointment(id) : null;
  if (!appt || (req.user.role !== 'admin' && appt.userId !== req.user.id)) {
    return res.status(404).json({ ok: false, error: 'Rendez-vous introuvable.' });
  }
  const notifications = await repo.listNotificationsForRdv(appt.id);
  res.json({ ok: true, appointment: enrichPatientAppt(appt), notifications });
}));

app.get('/api/appointments/:id/ordonnance', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const appt = Number.isInteger(id) && id > 0 ? await repo.getAppointment(id) : null;
  if (!appt || !appt.ordonnance || (req.user.role !== 'admin' && appt.userId !== req.user.id)) {
    return res.status(404).json({ ok: false, error: 'Ordonnance introuvable.' });
  }
  const filePath = path.join(ORD_UPLOADS_DIR, path.basename(appt.ordonnance));
  if (!fs.existsSync(filePath)) return res.status(404).json({ ok: false, error: 'Fichier introuvable.' });
  res.sendFile(filePath);
}));

app.post('/api/appointments', requireAuth, wrap(async (req, res) => {
  const body = req.body || {};
  const nameText = String(body.name || req.user.name || '').trim();
  const emailText = String(body.email || req.user.email || '').trim().toLowerCase();
  const phoneText = String(body.phone || req.user.phone || '').trim();
  const messageText = String(body.message || '').trim();
  const domicile = !!body.domicile;

  const labId = Number(body.labId || 0);
  const analyseIds = Array.isArray(body.analyseIds)
    ? [...new Set(body.analyseIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  const parsedDate = parseDateOnly(body.date);
  const time = String(body.time || '').trim();

  if (nameText.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide.' });
  if (!isEmail(emailText)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
  if (!isPhone(phoneText)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
  if (!Number.isInteger(labId) || labId <= 0) return res.status(400).json({ ok: false, error: 'Laboratoire requis.' });
  if (!analyseIds.length || analyseIds.length > 8) {
    return res.status(400).json({ ok: false, error: 'Veuillez choisir entre 1 et 8 analyses.' });
  }
  if (!parsedDate) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  const today = localDateStr();
  if (parsedDate.str < today) return res.status(400).json({ ok: false, error: 'Impossible de réserver dans le passé.' });
  if (parsedDate.str > localDateStr(new Date(Date.now() + 180 * 86400 * 1000))) {
    return res.status(400).json({ ok: false, error: 'Date hors de la période de réservation (180 jours max).' });
  }
  if (!isHHMM(time)) return res.status(400).json({ ok: false, error: 'Créneau horaire invalide.' });

  if (MIN_ADVANCE_HOURS > 0) {
    const slotDt = new Date(`${parsedDate.str}T${time}:00`);
    if (slotDt.getTime() < Date.now() + MIN_ADVANCE_HOURS * 3600 * 1000) {
      return res.status(400).json({ ok: false, error: `Les réservations se font au moins ${MIN_ADVANCE_HOURS} h à l'avance.` });
    }
  }

  let ordonnanceFile = null;
  if (body.ordonnanceData) {
    const up = parseOrdonnanceUpload(body.ordonnanceData, body.ordonnanceName);
    if (up.error) return res.status(400).json({ ok: false, error: up.error });
    ordonnanceFile = up;
  }

  let createdId;
  try {
    createdId = await db.tx(async (x) => {
      const lab = await repo.getLab(labId, { onlyActive: true, lock: true }, x);
      if (!lab) throw Object.assign(new Error('Laboratoire introuvable ou inactif.'), { status: 400 });
      if (domicile && !lab.homeCollection) {
        throw Object.assign(new Error('Ce laboratoire ne propose pas le prélèvement à domicile.'), { status: 400 });
      }
      const priced = await repo.labPrices(lab.id, analyseIds, x);
      if (priced.length !== analyseIds.length) {
        throw Object.assign(new Error('Certaines analyses ne sont pas proposées par ce laboratoire.'), { status: 400 });
      }
      const booked = await repo.bookedMap(lab.id, parsedDate.str, 0, x);
      const slots = slotsForLab(lab, parsedDate.str, booked);
      if (!slots.length) throw Object.assign(new Error('Le laboratoire est fermé ce jour-là.'), { status: 400 });
      const slot = slots.find((s) => s.time === time);
      if (!slot) throw Object.assign(new Error('Ce créneau horaire n’existe pas pour ce laboratoire.'), { status: 400 });
      if (!slot.available) throw Object.assign(new Error('Ce créneau n’est plus disponible.'), { status: 400 });

      if (await repo.userHasSlot(req.user.id, parsedDate.str, time, 0, x)) {
        throw Object.assign(new Error('Vous avez déjà un rendez-vous à cet horaire.'), { status: 400 });
      }
      if (MAX_APPT_PER_DAY > 0 && (await repo.countUserAppointmentsForDate(req.user.id, parsedDate.str, 0, x)) >= MAX_APPT_PER_DAY) {
        throw Object.assign(new Error(`Maximum ${MAX_APPT_PER_DAY} rendez-vous actifs par jour.`), { status: 400 });
      }

      if (ordonnanceFile) {
        fs.writeFileSync(path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename), ordonnanceFile.buf);
      }

      const items = priced.map((p) => ({ id: p.id_analyse, name: p.nom, price: Number(p.prix) }));
      return repo.insertAppointment({
        userId: req.user.id,
        labId: lab.id,
        name: nameText.slice(0, 100),
        email: emailText.slice(0, 150),
        phone: phoneText.slice(0, 30),
        date: parsedDate.str,
        time,
        domicile,
        message: messageText.slice(0, 1000),
        ordonnance: ordonnanceFile ? ordonnanceFile.filename : null,
        items
      }, x);
    });
  } catch (err) {
    if (ordonnanceFile) {
      const p = path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    if (err.status) return res.status(err.status).json({ ok: false, error: err.message });
    throw err;
  }

  const appointment = enrichPatientAppt(await repo.getAppointment(createdId));
  await repo.audit(req.user.id, 'appointment_created', `RDV #${createdId} (${appointment.labo} - ${appointment.date} ${appointment.time})`, req.ip);
  res.status(201).json({ ok: true, id: createdId, appointment });
}));

app.patch('/api/appointments/:id', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getAppointment(id) : null;
  if (!existing || existing.userId !== req.user.id) {
    return res.status(404).json({ ok: false, error: 'Rendez-vous introuvable.' });
  }
  if (existing.status === 'annulé' || existing.status === 'refusé') {
    return res.status(400).json({ ok: false, error: 'Un rendez-vous clôturé ne peut plus être modifié.' });
  }

  const body = req.body || {};
  const nextDate = body.date !== undefined ? parseDateOnly(body.date) : parseDateOnly(existing.date);
  if (!nextDate) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  if (nextDate.str < localDateStr()) return res.status(400).json({ ok: false, error: 'Date passée interdite.' });

  const nextTime = body.time !== undefined ? String(body.time).trim() : existing.time;
  if (!isHHMM(nextTime)) return res.status(400).json({ ok: false, error: 'Créneau horaire invalide.' });

  const nextPhone = body.phone !== undefined ? String(body.phone).trim() : existing.phone;
  if (!isPhone(nextPhone)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });

  const nextDomicile = body.domicile !== undefined ? !!body.domicile : existing.domicile;
  const nextMessage = body.message !== undefined ? String(body.message).trim().slice(0, 1000) : existing.message;
  const nextAnalyseIds = body.analyseIds !== undefined
    ? [...new Set((Array.isArray(body.analyseIds) ? body.analyseIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : existing.analyses.map((a) => a.id).filter(Boolean);

  if (!nextAnalyseIds.length || nextAnalyseIds.length > 8) {
    return res.status(400).json({ ok: false, error: 'Veuillez choisir entre 1 et 8 analyses.' });
  }

  let ordonnanceFile = null;
  if (body.ordonnanceData) {
    const up = parseOrdonnanceUpload(body.ordonnanceData, body.ordonnanceName);
    if (up.error) return res.status(400).json({ ok: false, error: up.error });
    ordonnanceFile = up;
  }

  try {
    await db.tx(async (x) => {
      const lab = await repo.getLab(existing.labId, { onlyActive: true, lock: true }, x);
      if (!lab) throw Object.assign(new Error('Laboratoire indisponible.'), { status: 400 });
      if (nextDomicile && !lab.homeCollection) {
        throw Object.assign(new Error('Prélèvement à domicile non proposé par ce laboratoire.'), { status: 400 });
      }
      const priced = await repo.labPrices(lab.id, nextAnalyseIds, x);
      if (priced.length !== nextAnalyseIds.length) {
        throw Object.assign(new Error('Analyses non disponibles dans ce laboratoire.'), { status: 400 });
      }
      const booked = await repo.bookedMap(lab.id, nextDate.str, existing.id, x);
      const slots = slotsForLab(lab, nextDate.str, booked);
      const slot = slots.find((s) => s.time === nextTime);
      if (!slots.length) throw Object.assign(new Error('Le laboratoire est fermé ce jour-là.'), { status: 400 });
      if (!slot || !slot.available) throw Object.assign(new Error('Ce créneau n’est plus disponible.'), { status: 400 });
      if (await repo.userHasSlot(req.user.id, nextDate.str, nextTime, existing.id, x)) {
        throw Object.assign(new Error('Vous avez déjà un rendez-vous à cet horaire.'), { status: 400 });
      }

      if (ordonnanceFile) {
        fs.writeFileSync(path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename), ordonnanceFile.buf);
        if (existing.ordonnance) {
          const oldP = path.join(ORD_UPLOADS_DIR, path.basename(existing.ordonnance));
          if (fs.existsSync(oldP)) fs.unlinkSync(oldP);
        }
      }

      const fields = {
        date: nextDate.str,
        time: nextTime,
        phone: nextPhone.slice(0, 30),
        domicile: nextDomicile,
        message: nextMessage,
        status: existing.status === 'confirmé' ? 'en attente' : existing.status,
        isNew: true
      };
      if (ordonnanceFile) fields.ordonnance = ordonnanceFile.filename;
      await repo.updateAppointment(existing.id, fields, x);
      await repo.setAppointmentItems(existing.id, priced.map((p) => ({ id: p.id_analyse, name: p.nom, price: Number(p.prix) })), x);
    });
  } catch (err) {
    if (ordonnanceFile) {
      const p = path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    if (err.status) return res.status(err.status).json({ ok: false, error: err.message });
    throw err;
  }

  const updated = enrichPatientAppt(await repo.getAppointment(id));
  res.json({ ok: true, appointment: updated });
}));

app.post('/api/appointments/:id/cancel', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getAppointment(id) : null;
  if (!existing || existing.userId !== req.user.id) {
    return res.status(404).json({ ok: false, error: 'Rendez-vous introuvable.' });
  }
  if (existing.status === 'annulé' || existing.status === 'refusé') {
    return res.status(400).json({ ok: false, error: 'Ce rendez-vous est déjà clôturé.' });
  }
  await repo.updateAppointment(id, { status: 'annulé', cancelledBy: 'patient', isNew: false });
  await repo.audit(req.user.id, 'appointment_cancelled', `RDV #${id} annulé par patient`, req.ip);
  const updated = enrichPatientAppt(await repo.getAppointment(id));
  res.json({ ok: true, appointment: updated });
}));

/* ---------- API Admin : Stats, Notifications, Journal ---------- */
app.get('/api/admin/stats', requireAdmin, wrap(async (req, res) => {
  const today = localDateStr();
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(localDateStr(d));
  }
  const s = await repo.stats(days[0], days[days.length - 1], today);
  const perDay = days.map((date) => ({ date, count: s.perDayMap[date] || 0 }));
  res.json({ ok: true, totals: s.totals, perDay, perLab: s.perLab, perExam: s.perExam, perCity: s.perCity });
}));

app.get('/api/admin/notifications', requireAdmin, wrap(async (req, res) => {
  const items = await repo.newAppointments();
  res.json({ ok: true, count: items.length, items });
}));

app.post('/api/admin/notifications/read', requireAdmin, wrap(async (req, res) => {
  const id = Number((req.body && req.body.id) || 0);
  if (id > 0) await repo.markSeen(id);
  else await repo.markAllSeen();
  res.json({ ok: true });
}));

app.get('/api/admin/audit', requireAdmin, wrap(async (req, res) => {
  const items = await repo.listAudit(req.query.limit || 100);
  res.json({ ok: true, items });
}));

/* ---------- API Admin : Rendez-vous ---------- */
app.get('/api/admin/appointments', requireAdmin, wrap(async (req, res) => {
  let list = await repo.listAppointments();
  if (req.query.status && STATUSES.includes(req.query.status)) {
    list = list.filter((a) => a.status === req.query.status);
  }
  res.json(list.map((a) => ({ ...a, ordonnanceUrl: a.ordonnance ? `/api/appointments/${a.id}/ordonnance` : null })));
}));

app.patch('/api/admin/appointments/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getAppointment(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Introuvable' });

  const { status, motifRefus, name, email, phone, date, time, labId, analyseIds, domicile, message } = req.body || {};
  const updates = {};

  if (status !== undefined) {
    if (!STATUSES.includes(status)) return res.status(400).json({ ok: false, error: 'Statut invalide' });
    if (status === 'refusé') {
      const m = String(motifRefus || '').trim();
      if (m.length < 3 || m.length > 255) {
        return res.status(400).json({ ok: false, error: 'Le motif du refus est obligatoire (3 à 255 caractères).' });
      }
      updates.motifRefus = m;
    }
    if (status === 'annulé') updates.cancelledBy = 'admin';
    updates.status = status;
    updates.isNew = false;
  }

  if (name !== undefined) updates.name = String(name).trim().slice(0, 100) || existing.name;
  if (email !== undefined) {
    const e = String(email).trim().toLowerCase();
    if (isEmail(e)) updates.email = e.slice(0, 150);
  }
  if (phone !== undefined) updates.phone = String(phone).trim().slice(0, 30);
  if (domicile !== undefined) updates.domicile = !!domicile;
  if (message !== undefined) updates.message = String(message).trim().slice(0, 1000);

  const targetLabId = labId !== undefined ? Number(labId) : existing.labId;
  const targetDate = date !== undefined ? parseDateOnly(date) : parseDateOnly(existing.date);
  const targetTime = time !== undefined ? String(time).trim() : existing.time;

  if (!targetDate) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  if (time !== undefined && !isHHMM(targetTime)) return res.status(400).json({ ok: false, error: 'Créneau horaire invalide.' });

  const scheduleChanged = (date !== undefined && targetDate.str !== existing.date) ||
    (time !== undefined && targetTime !== existing.time) ||
    (labId !== undefined && targetLabId !== existing.labId);

  try {
    await db.tx(async (x) => {
      if (scheduleChanged) {
        const lab = await repo.getLab(targetLabId, { lock: true }, x);
        if (!lab) throw Object.assign(new Error('Laboratoire introuvable.'), { status: 400 });
        const booked = await repo.bookedMap(lab.id, targetDate.str, existing.id, x);
        const slots = slotsForLab(lab, targetDate.str, booked);
        const slot = slots.find((s) => s.time === targetTime);
        if (!slot || !slot.available) {
          throw Object.assign(new Error('Ce créneau n’est pas disponible pour ce laboratoire.'), { status: 400 });
        }
        updates.labId = lab.id;
        updates.date = targetDate.str;
        updates.time = targetTime;
        updates.isNew = false;
      }

      if (Array.isArray(analyseIds) && analyseIds.length) {
        const cleanIds = [...new Set(analyseIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
        const priced = await repo.labPrices(targetLabId, cleanIds, x);
        if (priced.length !== cleanIds.length) {
          throw Object.assign(new Error('Analyses non proposées par ce laboratoire.'), { status: 400 });
        }
        await repo.setAppointmentItems(existing.id, priced.map((p) => ({ id: p.id_analyse, name: p.nom, price: Number(p.prix) })), x);
      }

      await repo.updateAppointment(existing.id, updates, x);
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ ok: false, error: err.message });
    throw err;
  }

  const updated = await repo.getAppointment(id);
  let notifMsg = '';
  if (status && status !== existing.status) {
    if (status === 'confirmé') notifMsg = `Votre rendez-vous du ${formatApptFr(updated.date, updated.time)} chez ${updated.labo} est confirmé.`;
    else if (status === 'refusé') notifMsg = `Votre rendez-vous du ${formatApptFr(updated.date, updated.time)} a été refusé. Motif : ${updated.motifRefus}.`;
    else if (status === 'annulé') notifMsg = `Votre rendez-vous du ${formatApptFr(updated.date, updated.time)} a été annulé par le laboratoire.`;
  } else if (scheduleChanged) {
    notifMsg = `Votre rendez-vous du ${formatApptFr(existing.date, existing.time)} a été déplacé au ${formatApptFr(updated.date, updated.time)} (${updated.labo}).`;
  }

  if (notifMsg) {
    await repo.createNotification(updated.id, updated.userId, notifMsg);
    if (updated.email && process.env.SMTP_HOST) {
      mailer.sendMail({ to: updated.email, subject: 'LabConnect – Mise à jour de votre rendez-vous', text: notifMsg }).catch(() => {});
    }
  }

  res.json({ ok: true, appointment: { ...updated, ordonnanceUrl: updated.ordonnance ? `/api/appointments/${updated.id}/ordonnance` : null } });
}));

app.delete('/api/admin/appointments/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getAppointment(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Introuvable' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Veuillez confirmer la suppression (confirm: "SUPPRIMER").' });
  }
  if (existing.ordonnance) {
    const p = path.join(ORD_UPLOADS_DIR, path.basename(existing.ordonnance));
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  await repo.deleteAppointment(id);
  await repo.audit(req.user.id, 'appointment_deleted', `RDV #${id} supprimé`, req.ip);
  res.json({ ok: true });
}));

/* ---------- API Admin : Laboratoires ---------- */
app.get('/api/admin/labs', requireAdmin, wrap(async (req, res) => {
  res.json({ ok: true, labs: await repo.listLabs({ onlyActive: false }) });
}));

async function parseAndValidateLab(body, existing = null) {
  const name = body.name !== undefined ? String(body.name).trim() : existing?.name || '';
  const city = body.city !== undefined ? String(body.city).trim() : existing?.city || '';
  const address = body.address !== undefined ? String(body.address).trim() : existing?.address || '';
  const phone = body.phone !== undefined ? String(body.phone).trim() : existing?.phone || '';
  const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing?.email || '';
  const description = body.description !== undefined ? String(body.description || '').trim() : existing?.description || '';
  const lat = body.lat !== undefined ? (body.lat === null || body.lat === '' ? null : Number(body.lat)) : existing?.lat ?? null;
  const lng = body.lng !== undefined ? (body.lng === null || body.lng === '' ? null : Number(body.lng)) : existing?.lng ?? null;
  const slotMinutes = body.slotMinutes !== undefined ? Number(body.slotMinutes) : existing?.slotMinutes ?? 30;
  const capacity = body.capacity !== undefined ? Number(body.capacity) : existing?.capacity ?? 2;
  const homeCollection = body.homeCollection !== undefined ? !!body.homeCollection : existing?.homeCollection ?? false;
  const active = body.active !== undefined ? !!body.active : existing?.active ?? true;
  const image = existing ? existing.image : null;

  if (name.length < 2) return { error: 'Nom du laboratoire invalide.' };
  if (city.length < 2) return { error: 'Ville invalide.' };
  if (address.length < 3) return { error: 'Adresse invalide.' };
  if (!isPhone(phone)) return { error: 'Numéro de téléphone invalide.' };
  if (!isEmail(email)) return { error: 'Adresse e-mail invalide.' };
  if (![10, 15, 20, 30, 45, 60].includes(slotMinutes)) return { error: 'Durée de créneau invalide.' };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) return { error: 'Capacité invalide (1 à 50).' };

  const hours = body.hours !== undefined ? validateLabHours(body.hours) : existing?.hours;
  if (!hours) return { error: 'Horaires invalides (heure de fermeture doit être après l’ouverture).' };

  let analyses = existing ? existing.analyses.map((a) => ({ id: a.id, price: a.price })) : null;
  if (body.analyses !== undefined) {
    if (!Array.isArray(body.analyses) || !body.analyses.length) {
      return { error: 'Veuillez sélectionner au moins une analyse avec un tarif.' };
    }
    analyses = [];
    const seen = new Set();
    for (const item of body.analyses) {
      const aid = Number(item.id);
      const price = Number(item.price);
      if (!Number.isInteger(aid) || aid <= 0 || isNaN(price) || price <= 0) {
        return { error: 'Chaque analyse doit avoir un prix positif (> 0).' };
      }
      if (!seen.has(aid)) { seen.add(aid); analyses.push({ id: aid, price: Math.round(price * 100) / 100 }); }
    }
    const found = await repo.analysesByIds(analyses.map((a) => a.id));
    if (found.length !== analyses.length) return { error: 'Analyse inconnue dans la sélection.' };
  }
  if (!analyses || !analyses.length) return { error: 'Au moins une analyse est requise.' };

  const exceptId = existing ? existing.id : 0;
  if (await repo.labNameTaken(name, city, exceptId)) return { error: 'Un laboratoire avec ce nom existe déjà dans cette ville.' };
  if (await repo.labEmailTaken(email, exceptId)) return { error: 'Cette adresse e-mail de laboratoire est déjà utilisée.' };

  return {
    lab: { name: name.slice(0, 120), city: city.slice(0, 80), address: address.slice(0, 255), phone: phone.slice(0, 20), email: email.slice(0, 120), description, lat, lng, image, hours, slotMinutes, capacity, homeCollection, active, analyses }
  };
}

app.post('/api/admin/labs', requireAdmin, wrap(async (req, res) => {
  const parsed = await parseAndValidateLab(req.body || {});
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
  const id = await repo.createLab(parsed.lab);
  res.status(201).json({ ok: true, lab: await repo.getLab(id) });
}));

app.patch('/api/admin/labs/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const parsed = await parseAndValidateLab(req.body || {}, existing);
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
  await repo.updateLab(id, parsed.lab);
  res.json({ ok: true, lab: await repo.getLab(id) });
}));

app.get('/api/admin/labs/:id/impact', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  res.json({ ok: true, impact: await repo.labImpact(id, localDateStr()) });
}));

app.delete('/api/admin/labs/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Confirmation requise (confirm: "SUPPRIMER").' });
  }
  const impact = await repo.labImpact(id, localDateStr());
  if (impact.appointments > 0) {
    return res.status(409).json({ ok: false, error: 'Ce laboratoire a des rendez-vous enregistrés : désactivez-le plutôt que de le supprimer.' });
  }
  await repo.deleteLab(id);
  res.json({ ok: true });
}));

app.post('/api/admin/labs/:id/image', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const parsed = parseImageUpload(req.body && req.body.data);
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });

  const rel = `assets/uploads/laboratoires/lab-${id}-${crypto.randomBytes(6).toString('hex')}.${parsed.ext}`;
  fs.writeFileSync(path.join(FRONT_DIR, rel), parsed.buf);
  if (existing.image && existing.image.startsWith('assets/uploads/laboratoires/')) {
    const oldFile = path.join(FRONT_DIR, existing.image);
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
  }
  await repo.setLabImage(id, rel);
  res.json({ ok: true, image: rel });
}));

app.delete('/api/admin/labs/:id/image', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await repo.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  if (existing.image && existing.image.startsWith('assets/uploads/laboratoires/')) {
    const oldFile = path.join(FRONT_DIR, existing.image);
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
  }
  await repo.setLabImage(id, null);
  res.json({ ok: true });
}));

/* ---------- API Admin : Analyses ---------- */
app.get('/api/admin/analyses', requireAdmin, wrap(async (req, res) => {
  res.json({ ok: true, analyses: await repo.analyseAdminRows() });
}));

app.post('/api/admin/analyses', requireAdmin, wrap(async (req, res) => {
  const { name, description, category } = req.body || {};
  const n = String(name || '').trim();
  const c = String(category || 'Divers').trim();
  if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom d’analyse invalide.' });
  if (await repo.analyseNameTaken(n)) return res.status(400).json({ ok: false, error: 'Une analyse avec ce nom existe déjà.' });
  const id = await repo.createAnalyse({ name: n.slice(0, 120), description: String(description || '').trim(), category: c.slice(0, 80) });
  res.status(201).json({ ok: true, id, analyse: await repo.getAnalyseRow(id) });
}));

app.patch('/api/admin/analyses/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) && id > 0 ? await repo.getAnalyseRow(id) : null;
  if (!row) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  const n = req.body.name !== undefined ? String(req.body.name).trim() : row.nom;
  const c = req.body.category !== undefined ? String(req.body.category).trim() : row.categorie;
  const d = req.body.description !== undefined ? String(req.body.description || '').trim() : (row.description || '');
  if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom d’analyse invalide.' });
  if (await repo.analyseNameTaken(n, id)) return res.status(400).json({ ok: false, error: 'Ce nom est déjà utilisé.' });
  await repo.updateAnalyse(id, { name: n.slice(0, 120), category: c.slice(0, 80), description: d });
  res.json({ ok: true });
}));

app.get('/api/admin/analyses/:id/impact', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) && id > 0 ? await repo.getAnalyseRow(id) : null;
  if (!row) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  res.json({ ok: true, impact: await repo.analyseImpact(id, localDateStr()) });
}));

app.delete('/api/admin/analyses/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) && id > 0 ? await repo.getAnalyseRow(id) : null;
  if (!row) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Confirmation requise (confirm: "SUPPRIMER").' });
  }
  const impact = await repo.analyseImpact(id, localDateStr());
  if (impact.upcoming > 0) {
    return res.status(409).json({ ok: false, error: 'Cette analyse est liée à des rendez-vous à venir.' });
  }
  await repo.deleteAnalyse(id);
  res.json({ ok: true });
}));

/* ---------- API Admin : Utilisateurs (CRUD) ---------- */
app.get('/api/admin/users', requireAdmin, wrap(async (req, res) => {
  res.json(await repo.listUsersWithAppointments());
}));

app.get('/api/admin/users/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await repo.getUserWithAppointments(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });
  res.json({ ok: true, user });
}));

app.get('/api/admin/users/:id/impact', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await repo.getUser(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });
  res.json({ ok: true, impact: await repo.userImpact(id, localDateStr()) });
}));

app.post('/api/admin/users', requireAdmin, wrap(async (req, res) => {
  const { name, email, phone, password, role = 'user', active = true } = req.body || {};
  const nameText = String(name || '').trim();
  const emailText = String(email || '').trim().toLowerCase();
  const phoneText = String(phone || '').trim();
  const pwdText = String(password || '');

  if (nameText.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide (2 caractères min.).' });
  if (!isEmail(emailText)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
  if (phoneText && !isPhone(phoneText)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
  if (!strongPassword(pwdText)) return res.status(400).json({ ok: false, error: 'Mot de passe invalide (8 caractères min., lettres + chiffres).' });
  if (!ROLES.includes(role)) return res.status(400).json({ ok: false, error: 'Rôle invalide.' });
  if (await repo.emailTaken(emailText)) return res.status(400).json({ ok: false, error: 'Cette adresse e-mail est déjà utilisée.' });

  const id = await repo.createUser({
    name: nameText.slice(0, 100),
    email: emailText.slice(0, 150),
    phone: phoneText.slice(0, 30),
    role,
    active: active !== false,
    passwordHash: hashPassword(pwdText)
  });
  res.status(201).json({ ok: true, user: await repo.getUserWithAppointments(id) });
}));

app.patch('/api/admin/users/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await repo.getUser(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });

  const { name, email, phone, password, role, active } = req.body || {};
  const nextRole = role !== undefined ? role : user.role;
  const nextActive = active !== undefined ? !!active : user.active;

  if (!ROLES.includes(nextRole)) return res.status(400).json({ ok: false, error: 'Rôle invalide.' });
  if (req.user.id === user.id && (!nextActive || nextRole !== 'admin')) {
    return res.status(400).json({ ok: false, error: 'Vous ne pouvez pas désactiver ou rétrograder votre propre compte.' });
  }
  if ((user.role === 'admin' && user.active) && (nextRole !== 'admin' || !nextActive)) {
    if ((await repo.countActiveAdmins(user.id)) === 0) {
      return res.status(400).json({ ok: false, error: 'Impossible de supprimer le dernier administrateur actif.' });
    }
  }

  const updates = { role: nextRole, active: nextActive };
  let bumpSession = !nextActive || nextRole !== user.role;

  if (name !== undefined) {
    const n = String(name).trim();
    if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide.' });
    updates.name = n.slice(0, 100);
  }
  if (email !== undefined) {
    const e = String(email).trim().toLowerCase();
    if (!isEmail(e)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
    if (await repo.emailTaken(e, user.id)) return res.status(400).json({ ok: false, error: 'Cette adresse e-mail est déjà utilisée.' });
    updates.email = e.slice(0, 150);
  }
  if (phone !== undefined) {
    const p = String(phone).trim();
    if (p && !isPhone(p)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
    updates.phone = p.slice(0, 30);
  }
  if (password !== undefined && String(password) !== '') {
    if (!strongPassword(password)) return res.status(400).json({ ok: false, error: 'Mot de passe invalide (8 caractères min., lettres + chiffres).' });
    updates.passwordHash = hashPassword(password);
    bumpSession = true;
  }

  await repo.updateUser(user.id, updates, { bumpSession });
  res.json({ ok: true, user: await repo.getUserWithAppointments(id) });
}));

app.delete('/api/admin/users/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await repo.getUser(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });
  if (req.user.id === id) return res.status(400).json({ ok: false, error: 'Vous ne pouvez pas supprimer votre propre compte.' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Confirmation requise (confirm: "SUPPRIMER").' });
  }
  if (user.role === 'admin' && user.active && (await repo.countActiveAdmins(id)) === 0) {
    return res.status(400).json({ ok: false, error: 'Impossible de supprimer le dernier administrateur actif.' });
  }
  const impact = await repo.userImpact(id, localDateStr());
  if (impact.upcoming > 0) {
    return res.status(409).json({ ok: false, error: 'Cet utilisateur a des rendez-vous à venir : désactivez le compte plutôt que de le supprimer.' });
  }
  await repo.deleteUser(id);
  res.json({ ok: true });
}));

/* ---------- API fallback & Pages ---------- */
app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'Route API introuvable.' }));

app.get(['/admin', '/admin/', '/admin/index.html'], wrap(async (req, res) => {
  const user = await getSessionUser(req);
  if (user && user.role === 'admin') {
    return res.sendFile(path.join(__dirname, 'admin', 'index.html'));
  }
  return res.redirect('/admin/login.html');
}));
app.use('/admin', express.static(path.join(__dirname, 'admin'), { index: false }));
app.use(express.static(FRONT_DIR));

app.use((err, req, res, next) => {
  console.error('[server]', err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ ok: false, error: 'Erreur interne du serveur.' });
  }
  res.status(500).send('Erreur interne du serveur.');
});

/* ---------- Initialisation base + Admin par défaut ---------- */
let initialized = false;
async function init() {
  if (initialized) return;
  await db.init();
  await ensureSchema();
  await seedSamples();
  await repo.generateCreneaux(30);
  if (!(await repo.hasAdmin())) {
    const generated = ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await repo.createUser({
      name: 'Administrateur LabConnect',
      username: ADMIN_USER,
      email: ADMIN_EMAIL,
      phone: '',
      role: 'admin',
      active: true,
      passwordHash: hashPassword(generated)
    });
    if (!ADMIN_PASSWORD) {
      console.log(`[LabConnect] Mot de passe admin généré pour ${ADMIN_EMAIL} : ${generated}`);
    }
  }
  initialized = true;
}

if (require.main === module) {
  init()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`LabConnect (${db.dialect.toUpperCase()})`);
        console.log(`Patient : http://localhost:${PORT}`);
        console.log(`Admin   : http://localhost:${PORT}/admin (${ADMIN_EMAIL})`);
      });
    })
    .catch((err) => {
      console.error('Échec du démarrage :', err);
      process.exit(1);
    });
}

module.exports = { app, init, db, resetRateLimits };
