/* ============================================================
   LabConnect – Accès aux données (toutes les requêtes SQL sont ici,
   uniquement avec des paramètres préparés « ? »).
   ============================================================ */
'use strict';
const db = require('./db');
const { emptyHours, summarizeHoraires, nowSql, toIso, slotsForLab, toMin, fromMin, localDateStr } = require('./domain');

const ph = (n) => Array(n).fill('?').join(',');
const num = (v) => (v === null || v === undefined ? null : Number(v));
const parseJson = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };

/* ================= Laboratoires & analyses ================= */
function toLab(r, analyses) {
  return {
    id: r.id_laboratoire, name: r.nom, city: r.ville, address: r.adresse, phone: r.telephone, email: r.email,
    description: r.description || '', image: r.image || '', lat: num(r.latitude), lng: num(r.longitude),
    hours: parseJson(r.horaires_json, emptyHours()), hoursText: r.horaires || '',
    slotMinutes: Number(r.creneau_minutes) || 30, capacity: Number(r.capacite) || 1, homeCollection: !!r.domicile, active: !!r.actif,
    analyses: analyses || [], services: (analyses || []).map((a) => a.name),
    minPrice: analyses && analyses.length ? Math.min(...analyses.map((a) => a.price)) : null
  };
}
async function analysesByLab(labIds, x = db) {
  const map = {}; labIds.forEach((i) => { map[i] = []; });
  if (!labIds.length) return map;
  const rows = await x.query(
    `SELECT la.id_laboratoire, a.id_analyse, a.nom, a.categorie, a.description, la.prix
       FROM laboratoire_analyse la JOIN analyses a ON a.id_analyse = la.id_analyse
      WHERE la.id_laboratoire IN (${ph(labIds.length)}) ORDER BY a.categorie, a.nom`, labIds);
  rows.forEach((r) => map[r.id_laboratoire].push({ id: r.id_analyse, name: r.nom, category: r.categorie, description: r.description || '', price: Number(r.prix) }));
  return map;
}
async function listLabs({ onlyActive = false } = {}, x = db) {
  const rows = await x.query(`SELECT * FROM laboratoires ${onlyActive ? 'WHERE actif = 1' : ''} ORDER BY ville, nom`);
  const map = await analysesByLab(rows.map((r) => r.id_laboratoire), x);
  return rows.map((r) => toLab(r, map[r.id_laboratoire]));
}
async function getLab(id, { onlyActive = false, lock = false } = {}, x = db) {
  const rows = await x.query(`SELECT * FROM laboratoires WHERE id_laboratoire = ? ${onlyActive ? 'AND actif = 1' : ''}${lock ? db.forUpdate : ''}`, [id]);
  if (!rows.length) return null;
  const map = await analysesByLab([rows[0].id_laboratoire], x);
  return toLab(rows[0], map[rows[0].id_laboratoire]);
}
async function setLabAnalyses(labId, items, x) {
  await x.exec('DELETE FROM laboratoire_analyse WHERE id_laboratoire = ?', [labId]);
  for (const it of items) await x.exec('INSERT INTO laboratoire_analyse (id_laboratoire, id_analyse, prix) VALUES (?, ?, ?)', [labId, it.id, it.price]);
}
function labParams(l) {
  return [l.name, l.address, l.city, l.phone, l.email, summarizeHoraires(l.hours), l.description || null, l.lat, l.lng, l.image || null,
    JSON.stringify(l.hours), l.slotMinutes, l.capacity, l.homeCollection ? 1 : 0, l.active ? 1 : 0];
}
async function createLab(l) {
  return db.tx(async (x) => {
    const r = await x.exec(
      `INSERT INTO laboratoires (nom, adresse, ville, telephone, email, horaires, description, latitude, longitude, image, horaires_json, creneau_minutes, capacite, domicile, actif)
       VALUES (${ph(15)})`, labParams(l));
    await setLabAnalyses(r.insertId, l.analyses, x);
    return r.insertId;
  });
}
async function updateLab(id, l) {
  return db.tx(async (x) => {
    await x.exec(
      `UPDATE laboratoires SET nom=?, adresse=?, ville=?, telephone=?, email=?, horaires=?, description=?, latitude=?, longitude=?, image=?,
         horaires_json=?, creneau_minutes=?, capacite=?, domicile=?, actif=? WHERE id_laboratoire = ?`, [...labParams(l), id]);
    if (l.analyses) await setLabAnalyses(id, l.analyses, x);
  });
}
const setLabImage = (id, path) => db.exec('UPDATE laboratoires SET image = ? WHERE id_laboratoire = ?', [path, id]);
const deleteLab = (id) => db.exec('DELETE FROM laboratoires WHERE id_laboratoire = ?', [id]);
async function labImpact(id, today) {
  const [a] = await db.query('SELECT COUNT(*) AS c FROM rendez_vous WHERE id_laboratoire = ?', [id]);
  const [u] = await db.query("SELECT COUNT(*) AS c FROM rendez_vous WHERE id_laboratoire = ? AND statut NOT IN ('annulé', 'refusé') AND date_rdv >= ?", [id, today]);
  const [n] = await db.query('SELECT COUNT(*) AS c FROM laboratoire_analyse WHERE id_laboratoire = ?', [id]);
  return { appointments: a.c, upcoming: u.c, analyses: n.c };
}
const labNameTaken = async (name, city, exceptId = 0) => (await db.query('SELECT id_laboratoire FROM laboratoires WHERE nom = ? AND ville = ? AND id_laboratoire <> ?', [name, city, exceptId])).length > 0;
const labEmailTaken = async (email, exceptId = 0) => (await db.query('SELECT id_laboratoire FROM laboratoires WHERE email = ? AND id_laboratoire <> ?', [email, exceptId])).length > 0;

/* Analyses (catalogue) */
async function listAnalyses({ withLabs = true } = {}) {
  const rows = await db.query('SELECT * FROM analyses ORDER BY categorie, nom');
  const links = withLabs ? await db.query(
    `SELECT la.id_analyse, l.id_laboratoire, l.nom, l.ville, la.prix FROM laboratoire_analyse la
       JOIN laboratoires l ON l.id_laboratoire = la.id_laboratoire WHERE l.actif = 1 ORDER BY la.prix`) : [];
  return rows.map((a) => {
    const labs = links.filter((k) => k.id_analyse === a.id_analyse).map((k) => ({ id: k.id_laboratoire, name: k.nom, city: k.ville, price: Number(k.prix) }));
    return { id: a.id_analyse, name: a.nom, description: a.description || '', category: a.categorie, labs, labsCount: labs.length, minPrice: labs.length ? labs[0].price : null };
  });
}
async function getAnalyse(id) { return (await listAnalyses()).find((a) => a.id === id) || null; }
async function analyseAdminRows() {
  const rows = await db.query(
    `SELECT a.*, (SELECT COUNT(*) FROM laboratoire_analyse la WHERE la.id_analyse = a.id_analyse) AS nb_labs,
            (SELECT MIN(prix) FROM laboratoire_analyse la WHERE la.id_analyse = a.id_analyse) AS prix_min
       FROM analyses a ORDER BY a.categorie, a.nom`);
  return rows.map((a) => ({ id: a.id_analyse, name: a.nom, description: a.description || '', category: a.categorie, labsCount: a.nb_labs, minPrice: num(a.prix_min) }));
}
const analyseNameTaken = async (name, exceptId = 0) => (await db.query('SELECT id_analyse FROM analyses WHERE nom = ? AND id_analyse <> ?', [name, exceptId])).length > 0;
const createAnalyse = async (a) => (await db.exec('INSERT INTO analyses (nom, description, categorie) VALUES (?, ?, ?)', [a.name, a.description || null, a.category])).insertId;
const updateAnalyse = (id, a) => db.exec('UPDATE analyses SET nom = ?, description = ?, categorie = ? WHERE id_analyse = ?', [a.name, a.description || null, a.category, id]);
const getAnalyseRow = async (id) => (await db.query('SELECT * FROM analyses WHERE id_analyse = ?', [id]))[0] || null;
const deleteAnalyse = (id) => db.exec('DELETE FROM analyses WHERE id_analyse = ?', [id]);
async function analyseImpact(id, today) {
  const [l] = await db.query('SELECT COUNT(*) AS c FROM laboratoire_analyse WHERE id_analyse = ?', [id]);
  const [a] = await db.query('SELECT COUNT(*) AS c FROM rendez_vous_analyses WHERE id_analyse = ?', [id]);
  const [u] = await db.query(
    `SELECT COUNT(DISTINCT r.id_rdv) AS c FROM rendez_vous r JOIN rendez_vous_analyses i ON i.id_rdv = r.id_rdv
      WHERE i.id_analyse = ? AND r.statut NOT IN ('annulé', 'refusé') AND r.date_rdv >= ?`, [id, today]);
  return { labs: l.c, appointments: a.c, upcoming: u.c };
}
async function analysesByIds(ids, x = db) {
  if (!ids.length) return [];
  return x.query(`SELECT id_analyse, nom FROM analyses WHERE id_analyse IN (${ph(ids.length)})`, ids);
}
async function labPrices(labId, ids, x = db) {
  if (!ids.length) return [];
  return x.query(
    `SELECT a.id_analyse, a.nom, la.prix FROM laboratoire_analyse la JOIN analyses a ON a.id_analyse = la.id_analyse
      WHERE la.id_laboratoire = ? AND la.id_analyse IN (${ph(ids.length)})`, [labId, ...ids]);
}

/* ================= Utilisateurs (compatible PHP `utilisateurs`/`roles` & Node) ================= */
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
    email: r.email, username: r.identifiant || null, phone: r.telephone || '',
    role: rawRole === 'admin' ? 'admin' : 'user', active: !!rawActive,
    createdAt: toIso(r.date_creation || r.cree_le), lastLogin: toIso(r.derniere_connexion),
    passwordHash: r.mot_de_passe, sessionVersion: Number(r.version_session || 1),
    failedAttempts: Number(r.tentatives_echec || 0), lockedUntil: r.verrouille_jusqua || null
  };
}
const publicUser = (u) => u && ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, active: u.active, createdAt: u.createdAt, lastLogin: u.lastLogin });
const getUser = async (id) => toUser((await db.query(`${userSelectSql()} WHERE u.${uMeta().pk} = ?`, [id]))[0]);
const findUserByEmail = async (email) => toUser((await db.query(`${userSelectSql()} WHERE u.email = ?`, [email]))[0]);
const findUserByIdentifier = async (v) => toUser((await db.query(`${userSelectSql()} WHERE u.email = ? OR u.identifiant = ?`, [v, v]))[0]);
const emailTaken = async (email, exceptId = 0) => (await db.query(`SELECT ${uMeta().pk} FROM utilisateurs WHERE email = ? AND ${uMeta().pk} <> ?`, [email, exceptId])).length > 0;
async function createUser(u) {
  const m = uMeta();
  if (m.hasIdRole) {
    const roleId = await resolveRoleId(u.role);
    const { prenom, nom } = splitName(u.name);
    const r = await db.exec(
      `INSERT INTO utilisateurs (nom, prenom, email, identifiant, telephone, id_role, ${m.activeCol}, mot_de_passe, ${m.createdCol}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nom || u.name, prenom, u.email, u.username || null, u.phone || '', roleId, u.active === false ? 0 : 1, u.passwordHash, nowSql()]);
    return r.insertId;
  }
  const r = await db.exec(
    `INSERT INTO utilisateurs (nom, email, identifiant, telephone, role, actif, mot_de_passe, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [u.name, u.email, u.username || null, u.phone || '', u.role === 'admin' ? 'admin' : 'patient', u.active === false ? 0 : 1, u.passwordHash, nowSql()]);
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
    return (await db.query(`SELECT COUNT(*) AS c FROM utilisateurs u JOIN roles rl ON rl.id = u.id_role WHERE LOWER(rl.nom) = 'admin' AND u.${m.activeCol} = 1 AND u.${m.pk} <> ?`, [exceptId]))[0].c;
  }
  return (await db.query("SELECT COUNT(*) AS c FROM utilisateurs WHERE role = 'admin' AND actif = 1 AND id_utilisateur <> ?", [exceptId]))[0].c;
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
  const [u] = await db.query("SELECT COUNT(*) AS c FROM rendez_vous WHERE id_utilisateur = ? AND statut NOT IN ('annulé', 'refusé') AND date_rdv >= ?", [id, today]);
  return { appointments: a.c, upcoming: u.c };
}
async function getUserWithAppointments(id) {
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
       FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire ORDER BY r.date_rdv DESC, r.id_rdv DESC`);
  const items = await db.query('SELECT id_rdv, nom FROM rendez_vous_analyses ORDER BY id');
  const names = {}; items.forEach((i) => { (names[i.id_rdv] = names[i.id_rdv] || []).push(i.nom); });
  return users.map((u) => {
    const mine = appts.filter((a) => a.id_utilisateur === u.id).map((a) => ({ id: a.id_rdv, date: a.date_rdv, time: a.heure || '', labo: a.labo, exam: (names[a.id_rdv] || []).join(', '), status: a.statut, domicile: !!a.domicile, createdAt: toIso(a.cree_le) }));
    return { ...publicUser(u), reservationsCount: mine.length, hasReservation: mine.length > 0, appointments: mine };
  });
}

/* ================= Rendez-vous ================= */
const APPT_SELECT = 'SELECT r.*, l.nom AS labo FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire';
async function toAppts(rows, x = db) {
  const ids = rows.map((r) => r.id_rdv), map = {};
  if (ids.length) (await x.query(`SELECT id_rdv, id_analyse, nom, prix FROM rendez_vous_analyses WHERE id_rdv IN (${ph(ids.length)}) ORDER BY id`, ids))
    .forEach((i) => { (map[i.id_rdv] = map[i.id_rdv] || []).push({ id: i.id_analyse, name: i.nom, price: Number(i.prix) }); });
  return rows.map((r) => {
    const analyses = map[r.id_rdv] || [];
    return {
      id: r.id_rdv, userId: r.id_utilisateur, name: r.nom_patient, email: r.email_patient, phone: r.telephone || '',
      date: r.date_rdv, time: r.heure || '', labId: r.id_laboratoire, labo: r.labo, analyses, exam: analyses.map((a) => a.name).join(', '),
      total: Math.round(analyses.reduce((s, a) => s + a.price, 0) * 100) / 100, domicile: !!r.domicile, message: r.message || '',
      ordonnance: r.ordonnance || null, motifRefus: r.motif_refus || null,
      status: r.statut, isNew: !!r.nouveau, cancelledBy: r.annule_par || null, createdAt: toIso(r.cree_le), updatedAt: toIso(r.modifie_le)
    };
  });
}
const listAppointments = async () => toAppts(await db.query(`${APPT_SELECT} ORDER BY r.id_rdv DESC`));
const listAppointmentsForUser = async (user) => toAppts(await db.query(`${APPT_SELECT} WHERE r.id_utilisateur = ? ORDER BY r.id_rdv DESC`, [user.id]));
const getAppointment = async (id, x = db) => (await toAppts(await x.query(`${APPT_SELECT} WHERE r.id_rdv = ?`, [id]), x))[0] || null;
async function bookedMap(labId, date, ignoreId = 0, x = db) {
  const rows = await x.query(
    "SELECT heure, COUNT(*) AS c FROM rendez_vous WHERE id_laboratoire = ? AND date_rdv = ? AND statut NOT IN ('annulé', 'refusé') AND heure IS NOT NULL AND id_rdv <> ? GROUP BY heure", [labId, date, ignoreId]);
  const m = {}; rows.forEach((r) => { m[r.heure] = Number(r.c); }); return m;
}
const userHasSlot = async (userId, date, time, ignoreId = 0, x = db) =>
  (await x.query("SELECT id_rdv FROM rendez_vous WHERE id_utilisateur = ? AND date_rdv = ? AND heure = ? AND statut NOT IN ('annulé', 'refusé') AND id_rdv <> ?", [userId, date, time, ignoreId])).length > 0;
const countUserAppointmentsForDate = async (userId, date, ignoreId = 0, x = db) =>
  Number((await x.query("SELECT COUNT(*) AS c FROM rendez_vous WHERE id_utilisateur = ? AND date_rdv = ? AND statut NOT IN ('annulé', 'refusé') AND id_rdv <> ?", [userId, date, ignoreId]))[0].c);
/* ================= Créneaux (table « creneau ») =================
   Un créneau = une plage horaire d'un laboratoire pour une date donnée.
   statut : « disponible » tant qu'il reste de la capacité, « complet » sinon.
   La table est recalculée à chaque création / modification / annulation / suppression de rendez-vous. */
async function syncCreneaux(labId, date, x = db) {
  try {
    if (!labId || !date) return;
    const lab = await getLab(labId, {}, x);
    if (!lab) return;
    const booked = await bookedMap(labId, date, 0, x);
    const slots = slotsForLab(lab, date, booked);
    const step = Number(lab.slotMinutes) || 30;
    const existing = await x.query('SELECT id_creneau, heure_debut FROM creneau WHERE id_laboratoire = ? AND date_creneau = ?', [labId, date]);
    const byStart = {}; existing.forEach((r) => { byStart[String(r.heure_debut).slice(0, 5)] = r.id_creneau; });
    for (const s of slots) {
      const statut = s.remaining > 0 ? 'disponible' : 'complet';
      const start = s.time + ':00', end = fromMin(toMin(s.time) + step) + ':00';
      if (byStart[s.time]) await x.exec('UPDATE creneau SET heure_fin = ?, capacite = ?, statut = ? WHERE id_creneau = ?', [end, lab.capacity, statut, byStart[s.time]]);
      else await x.exec('INSERT INTO creneau (id_laboratoire, date_creneau, heure_debut, heure_fin, capacite, statut) VALUES (?, ?, ?, ?, ?, ?)', [labId, date, start, end, lab.capacity, statut]);
    }
  } catch (e) { console.error('[LabConnect] synchronisation des créneaux :', e.message); }
}
/* Génère les créneaux des `days` prochains jours pour tous les laboratoires actifs. */
async function generateCreneaux(days = 30) {
  const labs = await db.query('SELECT id_laboratoire FROM laboratoires WHERE actif = 1');
  for (const l of labs) {
    for (let i = 0; i < days; i++) await syncCreneaux(l.id_laboratoire, localDateStr(new Date(Date.now() + i * 86400000)));
  }
}

async function insertAppointment(a, x) {
  const r = await x.exec(
    `INSERT INTO rendez_vous (id_utilisateur, id_laboratoire, nom_patient, email_patient, telephone, date_rdv, heure, domicile, message, ordonnance, statut, nouveau, cree_le)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'en attente', 1, ?)`,
    [a.userId, a.labId, a.name, a.email, a.phone, a.date, a.time, a.domicile ? 1 : 0, a.message || null, a.ordonnance || null, nowSql()]);
  await setAppointmentItems(r.insertId, a.items, x);
  await syncCreneaux(a.labId, a.date, x);
  return r.insertId;
}
async function setAppointmentItems(id, items, x) {
  await x.exec('DELETE FROM rendez_vous_analyses WHERE id_rdv = ?', [id]);
  for (const it of items) await x.exec('INSERT INTO rendez_vous_analyses (id_rdv, id_analyse, nom, prix) VALUES (?, ?, ?, ?)', [id, it.id, it.name, it.price]);
}
const APPT_COLS = { labId: 'id_laboratoire', name: 'nom_patient', email: 'email_patient', phone: 'telephone', date: 'date_rdv', time: 'heure', domicile: 'domicile', message: 'message', ordonnance: 'ordonnance', motifRefus: 'motif_refus', status: 'statut', isNew: 'nouveau', cancelledBy: 'annule_par' };
async function updateAppointment(id, fields, x = db) {
  const before = (await x.query('SELECT id_laboratoire, date_rdv FROM rendez_vous WHERE id_rdv = ?', [id]))[0];
  const sets = [], vals = [];
  for (const [k, v] of Object.entries(fields)) if (APPT_COLS[k]) { sets.push(`${APPT_COLS[k]} = ?`); vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : v); }
  sets.push('modifie_le = ?'); vals.push(nowSql());
  await x.exec(`UPDATE rendez_vous SET ${sets.join(', ')} WHERE id_rdv = ?`, [...vals, id]);
  const after = (await x.query('SELECT id_laboratoire, date_rdv FROM rendez_vous WHERE id_rdv = ?', [id]))[0];
  if (before) await syncCreneaux(before.id_laboratoire, String(before.date_rdv).slice(0, 10), x);
  if (after && (!before || after.id_laboratoire !== before.id_laboratoire || String(after.date_rdv) !== String(before.date_rdv))) await syncCreneaux(after.id_laboratoire, String(after.date_rdv).slice(0, 10), x);
}
async function deleteAppointment(id) {
  const before = (await db.query('SELECT id_laboratoire, date_rdv FROM rendez_vous WHERE id_rdv = ?', [id]))[0];
  const r = await db.exec('DELETE FROM rendez_vous WHERE id_rdv = ?', [id]);
  if (before) await syncCreneaux(before.id_laboratoire, String(before.date_rdv).slice(0, 10));
  return r;
}
const markSeen = (id) => db.exec('UPDATE rendez_vous SET nouveau = 0 WHERE id_rdv = ? AND nouveau = 1', [id]);
const markAllSeen = () => db.exec('UPDATE rendez_vous SET nouveau = 0 WHERE nouveau = 1');
const newAppointments = async () => (await toAppts(await db.query(`${APPT_SELECT} WHERE r.nouveau = 1 ORDER BY r.id_rdv DESC`)));

/* ================= Notifications patient ================= */
async function createNotification(rdvId, userId, message, x = db) {
  const r = await x.exec(
    'INSERT INTO notifications (id_rdv, id_utilisateur, message, lu, date_envoi) VALUES (?, ?, ?, 0, ?)',
    [rdvId, userId || null, String(message).slice(0, 255), nowSql()]
  );
  return r.insertId;
}
async function listNotificationsForUser(userId) {
  const rows = await db.query(
    `SELECT n.*, r.date_rdv, r.heure, r.statut, l.nom AS labo
       FROM notifications n
       JOIN rendez_vous r ON r.id_rdv = n.id_rdv
       JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire
      WHERE n.id_utilisateur = ? OR r.id_utilisateur = ?
      ORDER BY n.date_envoi DESC, n.id_notification DESC`,
    [userId, userId]
  );
  return rows.map((n) => ({
    id: n.id_notification, rdvId: n.id_rdv, message: n.message, read: !!n.lu,
    sentAt: toIso(n.date_envoi), date: n.date_rdv, time: n.heure || '', status: n.statut, labo: n.labo
  }));
}
async function countUnreadNotifications(userId) {
  const [r] = await db.query(
    `SELECT COUNT(*) AS c FROM notifications n JOIN rendez_vous r ON r.id_rdv = n.id_rdv
      WHERE (n.id_utilisateur = ? OR r.id_utilisateur = ?) AND n.lu = 0`,
    [userId, userId]
  );
  return Number(r.c);
}
async function listNotificationsForRdv(rdvId) {
  const rows = await db.query(
    'SELECT * FROM notifications WHERE id_rdv = ? ORDER BY date_envoi DESC, id_notification DESC',
    [rdvId]
  );
  return rows.map((n) => ({ id: n.id_notification, rdvId: n.id_rdv, message: n.message, read: !!n.lu, sentAt: toIso(n.date_envoi) }));
}
async function markNotificationRead(notifId, userId) {
  await db.exec(
    `UPDATE notifications SET lu = 1 WHERE id_notification = ? AND (id_utilisateur = ? OR id_rdv IN (SELECT id_rdv FROM rendez_vous WHERE id_utilisateur = ?))`,
    [notifId, userId, userId]
  );
}
async function markAllNotificationsRead(userId) {
  await db.exec(
    `UPDATE notifications SET lu = 1 WHERE id_utilisateur = ? OR id_rdv IN (SELECT id_rdv FROM rendez_vous WHERE id_utilisateur = ?)`,
    [userId, userId]
  );
}

/* ================= Statistiques ================= */
async function stats(dateFrom, dateTo, today) {
  const one = async (sql, p) => Number((await db.query(sql, p))[0].c);
  const byStatus = async (s) => one('SELECT COUNT(*) AS c FROM rendez_vous WHERE statut = ?', [s]);
  const perDayRows = await db.query("SELECT date_rdv AS d, COUNT(*) AS c FROM rendez_vous WHERE date_rdv BETWEEN ? AND ? AND statut NOT IN ('annulé', 'refusé') GROUP BY date_rdv", [dateFrom, dateTo]);
  const perLab = await db.query('SELECT l.nom AS label, COUNT(*) AS cnt FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire GROUP BY l.id_laboratoire, l.nom ORDER BY cnt DESC LIMIT 8');
  const perExam = await db.query('SELECT nom AS label, COUNT(*) AS cnt FROM rendez_vous_analyses GROUP BY nom ORDER BY cnt DESC LIMIT 6');
  const perCity = await db.query('SELECT ville AS label, COUNT(*) AS cnt FROM laboratoires GROUP BY ville ORDER BY cnt DESC LIMIT 6');
  const rev = await db.query(
    "SELECT COALESCE(SUM(i.prix), 0) AS c FROM rendez_vous_analyses i JOIN rendez_vous r ON r.id_rdv = i.id_rdv WHERE r.statut = 'confirmé'");
  const totalAppts = await one('SELECT COUNT(*) AS c FROM rendez_vous');
  const cancelled = await byStatus('annulé');
  const refused = await byStatus('refusé');
  const m = uMeta();
  const patientsCount = m.hasIdRole
    ? await one("SELECT COUNT(*) AS c FROM utilisateurs u JOIN roles rl ON rl.id = u.id_role WHERE LOWER(rl.nom) = 'patient'")
    : await one("SELECT COUNT(*) AS c FROM utilisateurs WHERE role = 'patient'");
  return {
    totals: {
      patients: patientsCount, appointments: totalAppts,
      pending: await byStatus('en attente'), confirmed: await byStatus('confirmé'), refused, cancelled,
      cancellationRate: totalAppts > 0 ? Math.round((cancelled * 100) / totalAppts) : 0,
      labs: await one('SELECT COUNT(*) AS c FROM laboratoires'), analyses: await one('SELECT COUNT(*) AS c FROM analyses'),
      today: await one("SELECT COUNT(*) AS c FROM rendez_vous WHERE date_rdv = ? AND statut NOT IN ('annulé', 'refusé')", [today]), revenue: Math.round(Number(rev[0].c) * 100) / 100
    },
    perDayMap: Object.fromEntries(perDayRows.map((r) => [r.d, Number(r.c)])),
    perLab: perLab.map((r) => ({ label: r.label, count: Number(r.cnt) })), perExam: perExam.map((r) => ({ label: r.label, count: Number(r.cnt) })),
    perCity: perCity.map((r) => ({ label: r.label, count: Number(r.cnt) }))
  };
}

/* ================= Réinitialisation du mot de passe & journal ================= */
async function createReset(userId, tokenHash, expireLe, ip) {
  await db.exec('DELETE FROM reinitialisations_mdp WHERE id_utilisateur = ? AND utilise_le IS NULL', [userId]);
  await db.exec('INSERT INTO reinitialisations_mdp (id_utilisateur, token_hash, expire_le, ip, cree_le) VALUES (?, ?, ?, ?, ?)', [userId, tokenHash, expireLe, ip || null, nowSql()]);
}
const findValidReset = async (tokenHash) => (await db.query('SELECT * FROM reinitialisations_mdp WHERE token_hash = ? AND utilise_le IS NULL AND expire_le > ?', [tokenHash, nowSql()]))[0] || null;
const consumeReset = (id) => db.exec('UPDATE reinitialisations_mdp SET utilise_le = ? WHERE id = ?', [nowSql(), id]);
const purgeResets = () => db.exec('DELETE FROM reinitialisations_mdp WHERE expire_le < ? OR utilise_le IS NOT NULL', [nowSql()]);
const audit = (userId, action, details, ip) =>
  db.exec('INSERT INTO journal_securite (id_utilisateur, action, details, ip, cree_le) VALUES (?, ?, ?, ?, ?)', [userId || null, action, details ? String(details).slice(0, 255) : null, ip || null, nowSql()]).catch((e) => console.error('audit:', e.message));
async function listAudit(limit = 100) {
  const n = Math.max(1, Math.min(500, Number(limit) || 100));
  const m = uMeta();
  const nameExpr = m.hasPrenom ? "CONCAT_WS(' ', u.prenom, u.nom)" : 'u.nom';
  const rows = await db.query(`SELECT j.*, ${nameExpr} AS nom, u.email FROM journal_securite j LEFT JOIN utilisateurs u ON u.${m.pk} = j.id_utilisateur ORDER BY j.id DESC LIMIT ${n}`);
  return rows.map((r) => ({ id: r.id, action: r.action, details: r.details || '', ip: r.ip || '', user: r.nom ? `${r.nom} (${r.email})` : '', createdAt: toIso(r.cree_le) }));
}

module.exports = {
  listLabs, getLab, createLab, updateLab, setLabImage, deleteLab, labImpact, labNameTaken, labEmailTaken,
  listAnalyses, getAnalyse, analyseAdminRows, analyseNameTaken, createAnalyse, updateAnalyse, getAnalyseRow, deleteAnalyse, analyseImpact, analysesByIds, labPrices,
  toUser, publicUser, getUser, findUserByEmail, findUserByIdentifier, emailTaken, createUser, updateUser, deleteUser, countActiveAdmins, hasAdmin, userImpact, listUsersWithAppointments, getUserWithAppointments,
  listAppointments, listAppointmentsForUser, getAppointment, bookedMap, userHasSlot, countUserAppointmentsForDate, insertAppointment, setAppointmentItems, updateAppointment, deleteAppointment, syncCreneaux, generateCreneaux, markSeen, markAllSeen, newAppointments,
  createNotification, listNotificationsForUser, countUnreadNotifications, listNotificationsForRdv, markNotificationRead, markAllNotificationsRead,
  stats, createReset, findValidReset, consumeReset, purgeResets, audit, listAudit
};
