/* ============================================================
   LabConnect – Configuration centralisée & chemins du projet
   ============================================================ */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const VIEWS_DIR = path.join(ROOT_DIR, 'views');
const VIEWS_FRONT_DIR = path.join(VIEWS_DIR, 'front');
const VIEWS_ADMIN_DIR = path.join(VIEWS_DIR, 'admin');
const LAB_UPLOADS_DIR = path.join(PUBLIC_DIR, 'assets', 'uploads', 'laboratoires');
const ORD_UPLOADS_DIR = path.join(ROOT_DIR, 'uploads', 'ordonnances');

function loadEnvFile(envPath = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    } else {
      const hash = val.indexOf(' #');
      if (hash >= 0) val = val.slice(0, hash).trim();
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@labconnect.tn').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
/* Clé qui signe les sessions et les PDF de résultats. Sans SECRET dans .env, elle est créée une fois dans
   data/.secret : un redémarrage ne déconnecte donc personne et n'invalide pas les QR codes déjà imprimés. */
function loadSecret() {
  if (process.env.SECRET) return process.env.SECRET;
  if (process.env.NODE_ENV === 'test') return crypto.randomBytes(32).toString('hex');
  const file = path.join(ROOT_DIR, 'data', '.secret');
  try {
    const saved = fs.readFileSync(file, 'utf8').trim();
    if (saved.length >= 32) return saved;
  } catch { /* premier démarrage */ }
  const created = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, created, { mode: 0o600 });
  return created;
}
const SECRET = loadSecret();
const IS_PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const SESSION_TTL_MS = 8 * 3600 * 1000;
const MAX_APPT_PER_DAY = Number(process.env.MAX_APPT_PER_DAY ?? 2);
const MIN_ADVANCE_HOURS = Number(process.env.MIN_ADVANCE_HOURS ?? 0);

const MAX_ANALYSES = 8;          /* analyses par rendez-vous, donc par panier */
const PRICE_VARIATION_MAX = 0.5; /* au-delà de 50 % d'écart, un nouveau tarif doit être confirmé (virgule mal placée : 12 -> 120) */

const STATUSES = ['en attente', 'confirmé', 'refusé', 'annulé'];
const ROLES = ['user', 'admin'];

function ensureDirectories() {
  fs.mkdirSync(LAB_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(ORD_UPLOADS_DIR, { recursive: true });
}

module.exports = {
  ROOT_DIR,
  PUBLIC_DIR,
  VIEWS_DIR,
  VIEWS_FRONT_DIR,
  VIEWS_ADMIN_DIR,
  LAB_UPLOADS_DIR,
  ORD_UPLOADS_DIR,
  PORT,
  ADMIN_USER,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  SECRET,
  IS_PROD,
  TRUST_PROXY,
  SESSION_TTL_MS,
  MAX_APPT_PER_DAY,
  MIN_ADVANCE_HOURS,
  MAX_ANALYSES,
  PRICE_VARIATION_MAX,
  STATUSES,
  ROLES,
  ensureDirectories
};
