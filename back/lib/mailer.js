/* LabConnect – envoi d'e-mails (réinitialisation de mot de passe)
   - SMTP configuré (SMTP_HOST…) et paquet « nodemailer » installé : envoi réel.
   - Sinon : le message est affiché dans la console du serveur (mode développement). */
'use strict';
let transporter = null, tried = false;

function getTransporter() {
  if (tried) return transporter;
  tried = true;
  if (!process.env.SMTP_HOST) return null;
  try {
    const nodemailer = require('nodemailer');
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || '' } : undefined
    });
  } catch (e) { console.warn('[mail] SMTP_HOST défini mais « nodemailer » est introuvable : npm install nodemailer'); }
  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  const t = getTransporter();
  const from = process.env.MAIL_FROM || 'LabConnect <no-reply@labconnect.tn>';
  if (t) { await t.sendMail({ from, to, subject, text, html }); return { delivered: true }; }
  console.log('\n──────── E-MAIL (mode développement : SMTP non configuré) ────────');
  console.log(`À : ${to}\nObjet : ${subject}\n\n${text}`);
  console.log('───────────────────────────────────────────────────────────────\n');
  return { delivered: false };
}
module.exports = { sendMail };
