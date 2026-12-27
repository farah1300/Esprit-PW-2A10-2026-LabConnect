/* ============================================================
   LabConnect – Contrôleur Vues HTML (Patient & Admin)
   ============================================================ */
'use strict';

const path = require('path');
const { VIEWS_FRONT_DIR, VIEWS_ADMIN_DIR } = require('../config/env');
const { getSessionUser } = require('../middlewares/auth');

async function adminDashboard(req, res) {
  const user = await getSessionUser(req);
  if (user && user.role === 'admin') {
    return res.sendFile(path.join(VIEWS_ADMIN_DIR, 'index.html'));
  }
  return res.redirect('/admin/login.html');
}

function adminLoginPage(req, res) {
  return res.sendFile(path.join(VIEWS_ADMIN_DIR, 'login.html'));
}

function frontHome(req, res) {
  return res.sendFile(path.join(VIEWS_FRONT_DIR, 'index.html'));
}

module.exports = { adminDashboard, adminLoginPage, frontHome };
