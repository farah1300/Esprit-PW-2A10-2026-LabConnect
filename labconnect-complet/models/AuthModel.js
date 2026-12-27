/* ============================================================
   LabConnect – Modèle Sécurité & Réinitialisation
   (`reinitialisations_mdp`, `journal_securite`)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql, toIso } = require('../utils/domain');
const { uMeta } = require('./UserModel');

async function createReset(userId, tokenHash, expireLe, ip) {
  await db.exec('DELETE FROM reinitialisations_mdp WHERE id_utilisateur = ? AND utilise_le IS NULL', [userId]);
  await db.exec(
    'INSERT INTO reinitialisations_mdp (id_utilisateur, token_hash, expire_le, ip, cree_le) VALUES (?, ?, ?, ?, ?)',
    [userId, tokenHash, expireLe, ip || null, nowSql()]
  );
}

const findValidReset = async (tokenHash) =>
  (await db.query('SELECT * FROM reinitialisations_mdp WHERE token_hash = ? AND utilise_le IS NULL AND expire_le > ?', [tokenHash, nowSql()]))[0] || null;

const consumeReset = (id) =>
  db.exec('UPDATE reinitialisations_mdp SET utilise_le = ? WHERE id = ?', [nowSql(), id]);

const purgeResets = () =>
  db.exec('DELETE FROM reinitialisations_mdp WHERE expire_le < ? OR utilise_le IS NOT NULL', [nowSql()]);

const audit = (userId, action, details, ip, resultId = null) =>
  db.exec(
    'INSERT INTO journal_securite (id_utilisateur, action, details, ip, cree_le, id_resultat) VALUES (?, ?, ?, ?, ?, ?)',
    [userId || null, action, details ? String(details).slice(0, 255) : null, ip || null, nowSql(), resultId]
  ).catch((e) => console.error('audit:', e.message));

/* Journal général, ou historique d'un seul résultat si resultId est donné */
async function listAudit(limit = 100, resultId = 0) {
  const n = Math.max(1, Math.min(500, Number(limit) || 100));
  const m = uMeta();
  const nameExpr = m.hasPrenom ? "CONCAT_WS(' ', u.prenom, u.nom)" : 'u.nom';
  const rows = await db.query(
    `SELECT j.*, ${nameExpr} AS nom, u.email FROM journal_securite j LEFT JOIN utilisateurs u ON u.${m.pk} = j.id_utilisateur${resultId ? ' WHERE j.id_resultat = ?' : ''} ORDER BY j.id DESC LIMIT ${n}`,
    resultId ? [resultId] : []
  );
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    details: r.details || '',
    ip: r.ip || '',
    user: r.nom ? `${r.nom} (${r.email})` : '',
    createdAt: toIso(r.cree_le)
  }));
}

module.exports = {
  createReset,
  findValidReset,
  consumeReset,
  purgeResets,
  audit,
  listAudit
};
