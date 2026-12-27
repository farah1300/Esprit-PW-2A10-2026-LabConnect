/* ============================================================
   LabConnect – Modèle Utilisateurs (`utilisateurs`, `roles`)
   Compatible schéma PHP (`id_role`, `prenom`, `statut`) & Node
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql, toIso } = require('../utils/domain');

const uMeta = () => db.userMeta || { pk: 'id_utilisateur', hasPrenom: false, hasIdRole: false, activeCol: 'actif', createdCol: 'cree_le' };

function userSelectSql() {
  const m = uMeta();
  return m.hasIdRole
    ? 'SELECT u.*, LOWER(rl.nom) AS role_nom FROM utilisateurs u LEFT JOIN roles rl ON rl.id = u.id_role'
    : 'SELECT u.* FROM utilisateurs u';
}

async function resolveRoleId(roleName) {
  const target = roleName === 'admin' ? 'admin' : 'patient';
  const rows = await db.query('SELECT id FROM roles WHERE LOWER(nom) = ?', [target]);
  if (rows.length) return rows[0].id;
  const r = await db.exec('INSERT INTO roles (nom) VALUES (?)', [roleName === 'admin' ? 'Admin' : 'Patient']);
  return r.insertId;
}

function splitName(full) {
  const parts = String(full || '').trim().split(/\s+/);
  if (parts.length <= 1) return { prenom: '', nom: parts[0] || '' };
  return { prenom: parts[0].slice(0, 100), nom: parts.slice(1).join(' ').slice(0, 100) };
}

function toUser(r) {
  if (!r) return null;
  const rawRole = String(r.role_nom || r.role || '').toLowerCase();
  const rawActive = r.statut !== undefined ? r.statut : r.actif;
  return {
    id: r.id_utilisateur !== undefined ? r.id_utilisateur : r.id,
    name: r.prenom ? `${r.prenom} ${r.nom}`.trim() : r.nom,
    email: r.email,
    username: r.identifiant || null,
    phone: r.telephone || '',
    role: rawRole === 'admin' ? 'admin' : 'user',
    active: !!rawActive,
    createdAt: toIso(r.date_creation || r.cree_le),
    lastLogin: toIso(r.derniere_connexion),
    passwordHash: r.mot_de_passe,
    sessionVersion: Number(r.version_session || 1),
    failedAttempts: Number(r.tentatives_echec || 0),
    lockedUntil: r.verrouille_jusqua || null
  };
}

const publicUser = (u) => u && ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  active: u.active,
  createdAt: u.createdAt,
  lastLogin: u.lastLogin
});

const getUser = async (id) =>
  toUser((await db.query(`${userSelectSql()} WHERE u.${uMeta().pk} = ?`, [id]))[0]);

const findUserByEmail = async (email) =>
  toUser((await db.query(`${userSelectSql()} WHERE u.email = ?`, [email]))[0]);

const findUserByIdentifier = async (v) =>
  toUser((await db.query(`${userSelectSql()} WHERE u.email = ? OR u.identifiant = ?`, [v, v]))[0]);

const emailTaken = async (email, exceptId = 0) =>
  (await db.query(`SELECT ${uMeta().pk} FROM utilisateurs WHERE email = ? AND ${uMeta().pk} <> ?`, [email, exceptId])).length > 0;

async function createUser(u) {
  const m = uMeta();
  if (m.hasIdRole) {
    const roleId = await resolveRoleId(u.role);
    const { prenom, nom } = splitName(u.name);
    const r = await db.exec(
      `INSERT INTO utilisateurs (nom, prenom, email, identifiant, telephone, id_role, ${m.activeCol}, mot_de_passe, ${m.createdCol}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nom || u.name, prenom, u.email, u.username || null, u.phone || '', roleId, u.active === false ? 0 : 1, u.passwordHash, nowSql()]
    );
    return r.insertId;
  }
  const r = await db.exec(
    'INSERT INTO utilisateurs (nom, email, identifiant, telephone, role, actif, mot_de_passe, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [u.name, u.email, u.username || null, u.phone || '', u.role === 'admin' ? 'admin' : 'patient', u.active === false ? 0 : 1, u.passwordHash, nowSql()]
  );
  return r.insertId;
}

async function updateUser(id, fields, { bumpSession = false } = {}) {
  const m = uMeta();
  const sets = [], vals = [];
  for (const [k, v] of Object.entries(fields)) {
    if (k === 'role') {
      if (m.hasIdRole) { sets.push('id_role = ?'); vals.push(await resolveRoleId(v)); }
      else { sets.push('role = ?'); vals.push(v === 'admin' ? 'admin' : 'patient'); }
    } else if (k === 'name') {
      if (m.hasPrenom) {
        const { prenom, nom } = splitName(v);
        sets.push('nom = ?', 'prenom = ?'); vals.push(nom || v, prenom);
      } else { sets.push('nom = ?'); vals.push(v); }
    } else if (k === 'active') {
      sets.push(`${m.activeCol} = ?`); vals.push(v ? 1 : 0);
    } else if (k === 'email') {
      sets.push('email = ?'); vals.push(v);
    } else if (k === 'phone') {
      sets.push('telephone = ?'); vals.push(v);
    } else if (k === 'passwordHash') {
      sets.push('mot_de_passe = ?'); vals.push(v);
    } else if (k === 'failedAttempts') {
      sets.push('tentatives_echec = ?'); vals.push(v);
    } else if (k === 'lockedUntil') {
      sets.push('verrouille_jusqua = ?'); vals.push(v);
    } else if (k === 'lastLogin') {
      sets.push('derniere_connexion = ?'); vals.push(v);
    }
  }
  if (bumpSession) sets.push('version_session = version_session + 1');
  if (!sets.length) return;
  await db.exec(`UPDATE utilisateurs SET ${sets.join(', ')} WHERE ${m.pk} = ?`, [...vals, id]);
}

const deleteUser = (id) => db.exec(`DELETE FROM utilisateurs WHERE ${uMeta().pk} = ?`, [id]);

async function countActiveAdmins(exceptId = 0) {
  const m = uMeta();
  if (m.hasIdRole) {
    return (await db.query(
      `SELECT COUNT(*) AS c FROM utilisateurs u JOIN roles rl ON rl.id = u.id_role WHERE LOWER(rl.nom) = 'admin' AND u.${m.activeCol} = 1 AND u.${m.pk} <> ?`,
      [exceptId]
    ))[0].c;
  }
  return (await db.query(
    "SELECT COUNT(*) AS c FROM utilisateurs WHERE role = 'admin' AND actif = 1 AND id_utilisateur <> ?",
    [exceptId]
  ))[0].c;
}

async function hasAdmin() {
  const m = uMeta();
  if (m.hasIdRole) {
    return (await db.query("SELECT COUNT(*) AS c FROM utilisateurs u JOIN roles rl ON rl.id = u.id_role WHERE LOWER(rl.nom) = 'admin'"))[0].c > 0;
  }
  return (await db.query("SELECT COUNT(*) AS c FROM utilisateurs WHERE role = 'admin'"))[0].c > 0;
}

async function userImpact(id, today) {
  const [a] = await db.query('SELECT COUNT(*) AS c FROM rendez_vous WHERE id_utilisateur = ?', [id]);
  const [u] = await db.query(
    "SELECT COUNT(*) AS c FROM rendez_vous WHERE id_utilisateur = ? AND statut NOT IN ('annulé', 'refusé') AND date_rdv >= ?",
    [id, today]
  );
  const [r] = await db.query('SELECT COUNT(*) AS c FROM resultats res JOIN rendez_vous rv ON rv.id_rdv = res.id_rdv WHERE rv.id_utilisateur = ?', [id]);
  return { appointments: a.c, upcoming: u.c, results: r.c };
}

async function getUserWithAppointments(id) {
  const { listAppointmentsForUser } = require('./AppointmentModel');
  const u = await getUser(id);
  if (!u) return null;
  const appointments = await listAppointmentsForUser(u);
  return { ...publicUser(u), reservationsCount: appointments.length, hasReservation: appointments.length > 0, appointments };
}

async function listUsersWithAppointments() {
  const m = uMeta();
  const users = (await db.query(`${userSelectSql()} ORDER BY u.${m.pk} DESC`)).map(toUser);
  const appts = await db.query(
    `SELECT r.id_rdv, r.id_utilisateur, r.date_rdv, r.heure, r.statut, r.domicile, r.cree_le, l.nom AS labo
       FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire ORDER BY r.date_rdv DESC, r.id_rdv DESC`
  );
  const items = await db.query('SELECT id_rdv, nom FROM rendez_vous_analyses ORDER BY id');
  const names = {};
  items.forEach((i) => { (names[i.id_rdv] = names[i.id_rdv] || []).push(i.nom); });
  return users.map((u) => {
    const mine = appts
      .filter((a) => a.id_utilisateur === u.id)
      .map((a) => ({
        id: a.id_rdv,
        date: a.date_rdv,
        time: a.heure || '',
        labo: a.labo,
        exam: (names[a.id_rdv] || []).join(', '),
        status: a.statut,
        domicile: !!a.domicile,
        createdAt: toIso(a.cree_le)
      }));
    return { ...publicUser(u), reservationsCount: mine.length, hasReservation: mine.length > 0, appointments: mine };
  });
}

module.exports = {
  uMeta,
  toUser,
  publicUser,
  getUser,
  findUserByEmail,
  findUserByIdentifier,
  emailTaken,
  createUser,
  updateUser,
  deleteUser,
  countActiveAdmins,
  hasAdmin,
  userImpact,
  getUserWithAppointments,
  listUsersWithAppointments
};
