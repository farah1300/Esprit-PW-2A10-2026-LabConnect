/* ============================================================
   LabConnect – Point d'entrée Express (Architecture MVC)
   ============================================================ */
'use strict';

const crypto = require('crypto');
const express = require('express');
const path = require('path');

const {
  PORT,
  ADMIN_USER,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  TRUST_PROXY,
  PUBLIC_DIR,
  ensureDirectories
} = require('./config/env');
const db = require('./config/database');
const { ensureSchema, seedSamples } = require('./config/schema');
const UserModel = require('./models/UserModel');
const AppointmentModel = require('./models/AppointmentModel');
const { hashPassword } = require('./utils/crypto');
const { securityHeaders, csrfProtection } = require('./middlewares/security');
const { bodyParserErrorHandler, errorHandler } = require('./middlewares/errorHandler');
const { resetRateLimits } = require('./middlewares/rateLimit');
const apiRoutes = require('./routes');
const viewRoutes = require('./routes/viewRoutes');

ensureDirectories();

const app = express();
if (TRUST_PROXY) app.set('trust proxy', 1);

/* ---------- Middlewares globaux ---------- */
app.use(securityHeaders);
app.use(csrfProtection);
app.use(express.json({ limit: '4mb' }));
app.use(bodyParserErrorHandler);

/* ---------- API & Vues ---------- */
app.use('/api', apiRoutes);
app.use(viewRoutes);

/* ---------- Fichiers statiques ---------- */
app.use(express.static(PUBLIC_DIR));
/* Compatibilité pour d'anciens enregistrements DB pointant vers images/* ou /admin/*.css|js */
app.use('/images', express.static(path.join(PUBLIC_DIR, 'assets', 'images')));
app.use('/admin', express.static(path.join(PUBLIC_DIR, 'assets', 'admin'), { index: false }));

/* ---------- Gestion globale des erreurs ---------- */
app.use(errorHandler);

/* ---------- Initialisation base + Admin par défaut ---------- */
let initialized = false;
async function init() {
  if (initialized) return;
  await db.init();
  await ensureSchema();
  await seedSamples();
  await AppointmentModel.generateCreneaux(30);
  if (!(await UserModel.hasAdmin())) {
    const generated = ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await UserModel.createUser({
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
