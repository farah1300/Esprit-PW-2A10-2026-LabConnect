/* LabConnect – tests d'intégration de l'API (Node >= 22.5 : SQLite intégré, aucune base MySQL requise)
   Lancer :  npm test   */
'use strict';
process.env.DB_DRIVER = 'sqlite';
process.env.ADMIN_PASSWORD = 'AdminPass123';
process.env.APP_URL = 'http://localhost:3999';
process.env.NODE_ENV = 'test';

const path = require('path'), fs = require('fs');
const mailer = require('../utils/mailer');
const sent = [];
mailer.sendMail = async (m) => { sent.push(m); return { delivered: false }; };   /* capture des e-mails */
const { app, init, db, resetRateLimits } = require('../server');

const PORT = 3999, BASE = `http://localhost:${PORT}`;
const jar = {};
let pass = 0, failN = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : failN++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra)); };
async function call(method, p, body, who = 'anon', headers = {}) {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc && /lc_session=[^;]/.test(sc)) jar[who] = sc.split(';')[0];
  let j = null; try { j = await r.json(); } catch { /* pas de JSON */ }
  return { s: r.status, j };
}
const nextWeekday = (wd, minDays = 1) => { const d = new Date(); d.setDate(d.getDate() + minDays); while (d.getDay() !== wd) d.setDate(d.getDate() + 1); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const register = async (name, email) => { await call('POST', '/api/auth/register', { name, email, phone: '20123456', password: 'Passw0rdX' }); return call('POST', '/api/auth/login', { email, password: 'Passw0rdX' }, email); };

(async () => {
  await init();
  const srv = app.listen(PORT);
  const monday = nextWeekday(1), sunday = nextWeekday(0), tuesday = nextWeekday(2);
  let r;

  /* ---------- Public : laboratoires, analyses, créneaux (lus depuis la base) ---------- */
  r = await call('GET', '/api/labs'); t('labs: 4 laboratoires lus dans la base', r.j.labs.length === 4);
  const avicenne = r.j.labs.find((l) => l.name.includes('Avicenne'));
  t('labs: horaires structurés déduits du texte PHP', avicenne.hours.mon.open === '07:30' && avicenne.hours.sun === null);
  t('labs: analyses avec prix', avicenne.analyses.length === 4 && avicenne.minPrice === 5.5);
  r = await call('GET', '/api/labs?q=sfax'); t('labs: recherche par ville', r.j.labs.length === 1);
  r = await call('GET', '/api/labs/999'); t('labs: 404 inconnu', r.s === 404);
  r = await call('GET', '/api/analyses'); const analyses = r.j.analyses;
  const an = (name) => analyses.find((a) => a.name.startsWith(name)).id;
  t('analyses: catalogue avec prix par laboratoire', analyses.length === 7 && r.j.categories.includes('Biochimie'));
  r = await call('GET', `/api/analyses/${an('Glycémie')}`); t('analyses: comparaison de prix triée', r.j.analyse.labs.length === 3 && r.j.analyse.labs[0].price <= r.j.analyse.labs[1].price);
  r = await call('GET', `/api/labs/${avicenne.id}/slots?date=${monday}`); t('slots: lundi 7h30-17h par pas de 30 min', r.j.slots.length === 19 && r.j.slots[0].time === '07:30');
  r = await call('GET', `/api/labs/${avicenne.id}/slots?date=${sunday}`); t('slots: dimanche fermé', r.j.slots.length === 0 && r.j.sunday === true && /dimanche/i.test(r.j.message));

  /* ---------- Inscription / connexion ---------- */
  r = await call('POST', '/api/auth/register', { name: 'A', email: 'bad', password: 'x' }); t('register: validation', r.s === 400 && r.j.errors.length >= 3);
  r = await call('POST', '/api/auth/register', { name: 'Test Patient', email: 'Test@Mail.com', phone: '20123456', password: 'Passw0rdX', confirmPassword: 'Passw0rdX' });
  t('register: ok + e-mail normalisé + pas de hash exposé', r.s === 201 && r.j.user.email === 'test@mail.com' && !r.j.user.passwordHash);
  const stored = (await db.query('SELECT mot_de_passe FROM utilisateurs WHERE email = ?', ['test@mail.com']))[0];
  t('register: mot de passe haché (scrypt) en base', /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored.mot_de_passe));
  r = await call('POST', '/api/auth/register', { name: 'Dup', email: 'test@mail.com', password: 'Passw0rdX' }); t('register: e-mail en double refusé', r.s === 400);
  r = await call('POST', '/api/auth/login', { email: 'test@mail.com', password: 'Passw0rdX' }, 'p1'); t('login patient', r.s === 200 && r.j.redirect === '/compte.html');
  r = await call('GET', '/api/auth/me', undefined, 'p1'); t('me: authentifié', r.j.authenticated && r.j.user.role === 'user');
  r = await call('GET', '/api/admin/stats', undefined, 'p1'); t('patient bloqué sur l’API admin', r.s === 401);
  r = await call('POST', '/api/admin/login', { email: 'test@mail.com', password: 'Passw0rdX' }); t('patient ne peut pas utiliser le login admin', r.s === 403);

  /* ---------- Réservation : enregistrée dans la base ---------- */
  const ids2 = [an('Glycémie'), an('Bilan lipidique')];
  const base = { labId: avicenne.id, analyseIds: ids2, date: monday, time: '09:00', phone: '20123456', message: 'RAS' };
  r = await call('POST', '/api/appointments', base); t('réservation: connexion requise', r.s === 401);
  r = await call('POST', '/api/appointments', { ...base, date: '2020-01-01' }, 'p1'); t('réservation: date passée refusée', r.s === 400);
  r = await call('POST', '/api/appointments', { ...base, date: sunday }, 'p1'); t('réservation: jour fermé refusé', r.s === 400 && /fermé/.test(r.j.error) && /dimanche/i.test(r.j.error));
  r = await call('POST', '/api/appointments', { ...base, time: '03:00' }, 'p1'); t('réservation: créneau inexistant refusé', r.s === 400);
  r = await call('POST', '/api/appointments', { ...base, analyseIds: [] }, 'p1'); t('réservation: au moins une analyse', r.s === 400);
  r = await call('POST', '/api/appointments', { ...base, analyseIds: [an('Ferritine')] }, 'p1'); t('réservation: analyse non proposée par le labo refusée', r.s === 400 && /proposée/.test(r.j.error));
  r = await call('POST', '/api/appointments', { ...base, labId: 3, analyseIds: [an('Ferritine')], domicile: true }, 'p1'); t('réservation: domicile refusé si non proposé', r.s === 400 && /domicile/.test(r.j.error), r.j && r.j.error);
  r = await call('POST', '/api/appointments', { ...base, phone: 'abc' }, 'p1'); t('réservation: téléphone invalide', r.s === 400);
  r = await call('POST', '/api/appointments', base, 'p1');
  t('réservation créée (en attente) avec total des prix', r.s === 201 && r.j.appointment.status === 'en attente' && r.j.appointment.analyses.length === 2 && r.j.appointment.total === 30.5, JSON.stringify(r.j));
  const apptId = r.j.id;
  const row = (await db.query('SELECT * FROM rendez_vous WHERE id_rdv = ?', [apptId]))[0];
  const items = await db.query('SELECT * FROM rendez_vous_analyses WHERE id_rdv = ?', [apptId]);
  t('BASE : le rendez-vous est enregistré dans la table rendez_vous', row && row.statut === 'en attente' && row.date_rdv === monday && row.heure === '09:00' && row.id_utilisateur && row.id_laboratoire === avicenne.id);
  t('BASE : analyses et prix du rendez-vous enregistrés (snapshot)', items.length === 2 && items.reduce((s, i) => s + Number(i.prix), 0) === 30.5);
  r = await call('POST', '/api/appointments', { ...base, labId: 2 }, 'p1'); t('réservation: même patient, même horaire ailleurs refusé', r.s === 400 && /déjà/.test(r.j.error), r.j && r.j.error);

  /* capacité du créneau (2) + course de réservations simultanées */
  await register('User Two', 'two@mail.com'); await register('User Three', 'three@mail.com');
  r = await call('POST', '/api/appointments', { ...base, phone: '22111222' }, 'two@mail.com'); t('capacité: 2e réservation acceptée', r.s === 201);
  r = await call('POST', '/api/appointments', { ...base, phone: '22111222' }, 'three@mail.com'); t('capacité: 3e refusée (créneau complet)', r.s === 400 && /disponible/.test(r.j.error));
  const racers = []; for (let i = 0; i < 5; i++) { await register('Racer ' + i, `racer${i}@mail.com`); racers.push(`racer${i}@mail.com`); }
  const race = await Promise.all(racers.map((who) => call('POST', '/api/appointments', { labId: avicenne.id, analyseIds: [an('TSH')], date: tuesday, time: '10:00', phone: '20123456' }, who)));
  t('concurrence: 5 demandes simultanées, 2 places => exactement 2 acceptées', race.filter((x) => x.s === 201).length === 2, race.map((x) => x.s).join(','));
  r = await call('GET', '/api/appointments/my', undefined, 'p1'); t('historique patient', r.j.appointments.length === 1 && r.j.appointments[0].canCancel);
  r = await call('GET', '/api/appointments/my', undefined, 'three@mail.com'); t('historique privé', r.j.appointments.length === 0);
  r = await call('PATCH', `/api/appointments/${apptId}`, { time: '10:30' }, 'three@mail.com'); t('modification d’un rdv d’autrui refusée', r.s === 404);
  r = await call('PATCH', `/api/appointments/${apptId}`, { time: '10:30', analyseIds: [an('Glycémie')] }, 'p1'); t('patient reprogramme + change les analyses', r.s === 200 && r.j.appointment.time === '10:30' && r.j.appointment.total === 5.5);

  /* ---------- Administrateur ---------- */
  r = await call('POST', '/api/admin/login', { username: 'admin', password: 'nope' }); t('admin: mauvais mot de passe', r.s === 401);
  r = await call('POST', '/api/admin/login', { username: 'admin', password: 'AdminPass123' }, 'adm'); t('admin: connexion', r.s === 200 && r.j.redirect === '/admin/');
  r = await call('GET', '/api/admin/stats', undefined, 'adm');
  t('stats depuis la base', r.j.totals.labs === 4 && r.j.totals.analyses === 7 && r.j.totals.appointments >= 4 && r.j.perDay.length === 14 && r.j.totals.patients >= 8, JSON.stringify(r.j.totals));
  r = await call('GET', '/api/admin/notifications', undefined, 'adm'); t('notifications: nouveaux rdv', r.j.count >= 4);
  await call('POST', '/api/admin/notifications/read', {}, 'adm'); r = await call('GET', '/api/admin/notifications', undefined, 'adm'); t('notifications: marquées lues', r.j.count === 0);
  r = await call('PATCH', `/api/admin/appointments/${apptId}`, { status: 'confirmé' }, 'adm'); t('admin confirme le rdv', r.s === 200 && r.j.appointment.status === 'confirmé');
  t('BASE : statut confirmé persisté', (await db.query('SELECT statut FROM rendez_vous WHERE id_rdv = ?', [apptId]))[0].statut === 'confirmé');
  r = await call('GET', `/api/appointments/${apptId}`, undefined, 'p1'); t('rdv confirmé: canCancel=false côté patient', r.s === 200 && r.j.appointment.canCancel === false);
  r = await call('POST', `/api/appointments/${apptId}/cancel`, {}, 'p1'); t('sécurité: patient ne peut plus annuler un rdv confirmé (403)', r.s === 403 && /confirmé/i.test(r.j.error));
  r = await call('PATCH', `/api/admin/appointments/${apptId}`, { status: 'bogus' }, 'adm'); t('statut invalide refusé', r.s === 400);
  r = await call('PATCH', `/api/appointments/${apptId}`, { time: '11:00' }, 'p1'); t('modif patient d’un rdv confirmé => repasse en attente', r.s === 200 && r.j.appointment.status === 'en attente');
  r = await call('GET', '/api/admin/audit', undefined, 'adm'); t('journal de sécurité alimenté', r.j.items.some((i) => i.action === 'login_success') && r.j.items.some((i) => i.action === 'appointment_created'));

  /* ---------- Vérification de suppression ---------- */
  r = await call('DELETE', `/api/admin/appointments/${apptId}`, undefined, 'adm'); t('suppression rdv: sans confirmation => refusée', r.s === 400 && r.j.needsConfirm);
  r = await call('DELETE', `/api/admin/appointments/${apptId}`, { confirm: 'oui' }, 'adm'); t('suppression rdv: mauvaise phrase => refusée', r.s === 400);
  r = await call('GET', `/api/admin/labs/${avicenne.id}/impact`, undefined, 'adm'); t('impact laboratoire (rdv liés)', r.j.impact.appointments >= 4 && r.j.impact.analyses === 4);
  r = await call('DELETE', `/api/admin/labs/${avicenne.id}`, { confirm: 'SUPPRIMER' }, 'adm'); t('suppression labo avec rdv => bloquée (409), historique protégé', r.s === 409 && /désactivez/.test(r.j.error));
  const uid = (await call('GET', '/api/admin/users', undefined, 'adm')).j.find((u) => u.email === 'test@mail.com').id;
  r = await call('GET', `/api/admin/users/${uid}/impact`, undefined, 'adm'); t('impact patient', r.j.impact.upcoming >= 1);
  r = await call('DELETE', `/api/admin/users/${uid}`, { confirm: 'SUPPRIMER' }, 'adm'); t('suppression patient avec rdv à venir => bloquée', r.s === 409);
  r = await call('DELETE', `/api/admin/analyses/${an('Glycémie')}`, { confirm: 'SUPPRIMER' }, 'adm'); t('suppression analyse utilisée par rdv à venir => bloquée', r.s === 409);
  r = await call('DELETE', '/api/admin/users/1', { confirm: 'SUPPRIMER' }, 'adm'); t('l’admin ne peut pas se supprimer', r.s === 400);
  r = await call('POST', `/api/appointments/${apptId}/cancel`, {}, 'p1'); t('patient annule', r.s === 200 && r.j.appointment.status === 'annulé');
  r = await call('PATCH', `/api/appointments/${apptId}`, { time: '12:00' }, 'p1'); t('rdv annulé non modifiable', r.s === 400);
  r = await call('DELETE', `/api/admin/appointments/${apptId}`, { confirm: 'SUPPRIMER' }, 'adm'); t('suppression rdv avec confirmation', r.s === 200);
  t('BASE : rdv et ses lignes d’analyses supprimés (cascade)', (await db.query('SELECT 1 FROM rendez_vous WHERE id_rdv = ?', [apptId])).length === 0 && (await db.query('SELECT 1 FROM rendez_vous_analyses WHERE id_rdv = ?', [apptId])).length === 0);

  /* ---------- Analyses & laboratoires (CRUD) ---------- */
  r = await call('POST', '/api/admin/analyses', { name: 'Test Z', category: 'Divers' }, 'adm'); t('analyse créée', r.s === 201); const zId = r.j.id;
  r = await call('POST', '/api/admin/analyses', { name: 'Test Z', category: 'Divers' }, 'adm'); t('analyse en double refusée', r.s === 400);
  const newLab = { name: 'Labo Test Sfax', city: 'Sfax', address: 'Rue X', phone: '74 000 000', email: 'test@labo.tn', analyses: [{ id: zId, price: 18.5 }], hours: { mon: { open: '08:00', close: '12:00' } }, homeCollection: true };
  r = await call('POST', '/api/admin/labs', { ...newLab, phone: 'abc' }, 'adm'); t('labo: validation téléphone', r.s === 400);
  r = await call('POST', '/api/admin/labs', { ...newLab, analyses: [{ id: zId, price: 0 }] }, 'adm'); t('labo: prix doit être > 0', r.s === 400);
  r = await call('POST', '/api/admin/labs', { ...newLab, analyses: [] }, 'adm'); t('labo: au moins une analyse', r.s === 400);
  r = await call('POST', '/api/admin/labs', { ...newLab, email: 'info@elmanar-labo.tn' }, 'adm'); t('labo: e-mail unique', r.s === 400);
  r = await call('POST', '/api/admin/labs', newLab, 'adm'); t('labo créé avec prix', r.s === 201 && r.j.lab.analyses[0].price === 18.5 && r.j.lab.hoursText.startsWith('Lun')); const labId = r.j.lab.id;
  t('BASE : labo + association prix enregistrés', (await db.query('SELECT prix FROM laboratoire_analyse WHERE id_laboratoire = ?', [labId]))[0].prix == 18.5);
  r = await call('GET', '/api/labs'); t('nouveau labo visible côté patient', r.j.labs.length === 5);
  r = await call('PATCH', `/api/admin/labs/${labId}`, { hours: { mon: { open: '09:00', close: '08:00' } } }, 'adm'); t('horaires invalides refusés', r.s === 400);
  r = await call('PATCH', `/api/admin/labs/${labId}`, { name: 'Labo Sfax Centre', analyses: [{ id: zId, price: 20 }, { id: an('CRP'), price: 14 }] }, 'adm'); t('labo modifié (analyses/prix remplacés)', r.s === 200 && r.j.lab.analyses.length === 2 && r.j.lab.name === 'Labo Sfax Centre');
  r = await call('PATCH', `/api/admin/labs/${labId}`, { active: false }, 'adm'); r = await call('GET', '/api/labs'); t('labo désactivé masqué', r.j.labs.length === 4);
  r = await call('POST', '/api/appointments', { labId, analyseIds: [zId], date: monday, time: '08:00', phone: '20123456' }, 'p1'); t('labo désactivé non réservable', r.s === 400);
  await call('PATCH', `/api/admin/labs/${labId}`, { active: true }, 'adm');

  /* upload d'image sécurisé */
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]);
  r = await call('POST', `/api/admin/labs/${labId}/image`, { data: 'data:image/png;base64,' + png.toString('base64') }, 'adm');
  t('upload: image PNG valide acceptée', r.s === 200 && /^assets\/uploads\/laboratoires\/lab-\d+-[a-f0-9]+\.png$/.test(r.j.image));
  const up = path.join(__dirname, '..', 'public', r.j.image); t('upload: fichier écrit', fs.existsSync(up));
  r = await call('POST', `/api/admin/labs/${labId}/image`, { data: 'data:image/png;base64,' + Buffer.from('<?php echo 1; ?>').toString('base64') }, 'adm'); t('upload: faux fichier (script) refusé', r.s === 400);
  r = await call('POST', `/api/admin/labs/${labId}/image`, { data: 'data:image/png;base64,' + Buffer.concat([png, Buffer.alloc(2.2 * 1024 * 1024)]).toString('base64') }, 'adm'); t('upload: > 2 Mo refusé', r.s === 400);
  r = await call('DELETE', `/api/admin/labs/${labId}/image`, undefined, 'adm'); await new Promise((x) => setTimeout(x, 50)); t('upload: suppression de l’image', r.s === 200 && !fs.existsSync(up));

  r = await call('DELETE', `/api/admin/labs/${labId}`, undefined, 'adm'); t('suppression labo: sans confirmation refusée', r.s === 400 && r.j.needsConfirm);
  r = await call('DELETE', `/api/admin/labs/${labId}`, { confirm: 'SUPPRIMER' }, 'adm'); t('suppression labo (sans rdv) avec confirmation', r.s === 200);
  r = await call('DELETE', `/api/admin/analyses/${zId}`, { confirm: 'SUPPRIMER' }, 'adm'); t('suppression analyse avec confirmation', r.s === 200);

  /* ---------- Gestion des patients ---------- */
  r = await call('GET', '/api/admin/users', undefined, 'adm'); t('admin liste les patients (sans hash)', r.j.length >= 8 && r.j.every((u) => !u.passwordHash && !u.mot_de_passe));
  const two = r.j.find((u) => u.email === 'two@mail.com');
  r = await call('PATCH', `/api/admin/users/${two.id}`, { phone: '55 555 555', active: false }, 'adm'); t('admin désactive un patient', r.s === 200);
  r = await call('GET', '/api/appointments/my', undefined, 'two@mail.com'); t('session du patient désactivé révoquée immédiatement', r.s === 401);
  r = await call('POST', '/api/auth/login', { email: 'two@mail.com', password: 'Passw0rdX' }); t('patient désactivé ne peut plus se connecter', r.s === 403);

  /* ---------- Profil / mots de passe ---------- */
  r = await call('PATCH', '/api/auth/profile', { name: 'Nouveau Nom', phone: '99 999 999' }, 'p1'); t('profil modifié', r.s === 200 && r.j.user.name === 'Nouveau Nom');
  await call('POST', '/api/auth/login', { email: 'test@mail.com', password: 'Passw0rdX' }, 'p1b');
  r = await call('PATCH', '/api/auth/profile', { newPassword: 'NewPass123', currentPassword: 'bad' }, 'p1'); t('changement de mot de passe: ancien requis', r.s === 400);
  r = await call('PATCH', '/api/auth/profile', { newPassword: 'NewPass123', currentPassword: 'Passw0rdX' }, 'p1'); t('mot de passe changé', r.s === 200);
  r = await call('GET', '/api/auth/me', undefined, 'p1'); t('… la session courante reste valide (nouveau cookie)', r.j.authenticated);
  r = await call('GET', '/api/auth/me', undefined, 'p1b'); t('… les AUTRES sessions sont révoquées', !r.j.authenticated);

  /* ---------- Mot de passe oublié ---------- */
  r = await call('POST', '/api/auth/forgot-password', { email: 'nobody@nowhere.tn' }); const generic = r.j && r.j.message;
  t('forgot: compte inconnu => même réponse (pas de fuite)', r.s === 200 && sent.length === 0);
  r = await call('POST', '/api/auth/forgot-password', { email: 'not-an-email' }); t('forgot: e-mail invalide refusé', r.s === 400);
  r = await call('POST', '/api/auth/forgot-password', { email: 'Test@Mail.com' }); await new Promise((x) => setTimeout(x, 30));
  t('forgot: compte connu => même message + e-mail envoyé', r.s === 200 && r.j.message === generic && sent.length === 1 && /reinitialiser-mot-de-passe\.html\?token=[a-f0-9]{64}/.test(sent[0].text));
  const token = /token=([a-f0-9]{64})/.exec(sent[0].text)[1];
  const tokRow = (await db.query('SELECT * FROM reinitialisations_mdp'))[0];
  t('BASE : seul le HASH du jeton est stocké (jamais le jeton)', tokRow.token_hash.length === 64 && tokRow.token_hash !== token && !JSON.stringify(tokRow).includes(token));
  r = await call('POST', '/api/auth/reset-password', { token: 'a'.repeat(64), password: 'Brand1New99' }); t('reset: jeton inconnu refusé', r.s === 400);
  r = await call('POST', '/api/auth/reset-password', { token, password: 'short' }); t('reset: mot de passe faible refusé', r.s === 400);
  r = await call('POST', '/api/auth/reset-password', { token, password: 'Brand1New99', confirmPassword: 'Different1' }); t('reset: confirmation différente refusée', r.s === 400);
  r = await call('POST', '/api/auth/reset-password', { token, password: 'Brand1New99', confirmPassword: 'Brand1New99' }); t('reset: succès', r.s === 200);
  r = await call('POST', '/api/auth/reset-password', { token, password: 'Another1Pass9' }); t('reset: jeton à usage unique', r.s === 400);
  r = await call('GET', '/api/auth/me', undefined, 'p1'); t('reset: anciennes sessions révoquées', !r.j.authenticated);
  r = await call('POST', '/api/auth/login', { email: 'test@mail.com', password: 'NewPass123' }); t('reset: ancien mot de passe invalide', r.s === 401);
  r = await call('POST', '/api/auth/login', { email: 'test@mail.com', password: 'Brand1New99' }, 'p1'); t('reset: connexion avec le nouveau mot de passe', r.s === 200);
  await call('POST', '/api/auth/forgot-password', { email: 'two@mail.com' });                     /* compte désactivé : pas d'e-mail */
  await call('POST', '/api/auth/forgot-password', { email: 'three@mail.com' }); await new Promise((x) => setTimeout(x, 30));
  const tok3 = /token=([a-f0-9]{64})/.exec(sent[sent.length - 1].text)[1];
  await db.exec('UPDATE reinitialisations_mdp SET expire_le = ? WHERE token_hash = ?', ['2000-01-01 00:00:00', require('crypto').createHash('sha256').update(tok3).digest('hex')]);
  r = await call('POST', '/api/auth/reset-password', { token: tok3, password: 'Brand1New99' }); t('reset: jeton expiré refusé', r.s === 400);
  t('forgot: pas d’e-mail pour un compte désactivé', sent.length === 2);

  /* ---------- Verrouillage de compte ---------- */
  resetRateLimits();
  await register('Lock Me', 'lock@mail.com');
  for (let i = 0; i < 5; i++) r = await call('POST', '/api/auth/login', { email: 'lock@mail.com', password: 'wrong' + i });
  r = await call('POST', '/api/auth/login', { email: 'lock@mail.com', password: 'Passw0rdX' }); t('verrouillage: 5 échecs => compte bloqué même avec le bon mot de passe', r.s === 429);
  r = await call('GET', '/api/admin/audit?limit=200', undefined, 'adm'); t('verrouillage journalisé', r.j.items.some((i) => i.action === 'account_locked'));
  await call('POST', '/api/auth/forgot-password', { email: 'lock@mail.com' }); await new Promise((x) => setTimeout(x, 30));
  const tokL = /token=([a-f0-9]{64})/.exec(sent[sent.length - 1].text)[1];
  await call('POST', '/api/auth/reset-password', { token: tokL, password: 'Unlocked123' });
  r = await call('POST', '/api/auth/login', { email: 'lock@mail.com', password: 'Unlocked123' }); t('verrouillage levé par la réinitialisation du mot de passe', r.s === 200);

  /* ---------- Sécurité HTTP ---------- */
  r = await call('POST', '/api/auth/login', { email: 'test@mail.com', password: 'Brand1New99' }, 'anon', { Origin: 'http://evil.com' }); t('CSRF: requête d’un autre site refusée', r.s === 403);
  const raw = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' }); t('JSON invalide => 400', raw.status === 400);
  r = await call('GET', '/api/nope'); t('route API inconnue => 404 JSON', r.s === 404 && r.j.ok === false);
  const h = await fetch(BASE + '/api/labs'); t('en-têtes de sécurité (CSP, nosniff)', h.headers.get('x-content-type-options') === 'nosniff' && /default-src/.test(h.headers.get('content-security-policy')));
  resetRateLimits();
  const inj = await call('GET', "/api/labs?q=' OR 1=1 --"); t('injection SQL: paramètres préparés (aucun effet)', inj.s === 200 && inj.j.labs.length === 0);
  const inj2 = await call('POST', '/api/auth/login', { email: "admin' --", password: 'x' }); t('injection SQL sur login => simple échec', inj2.s === 401);
  const adm = await fetch(BASE + '/admin/', { redirect: 'manual' }); t('/admin redirige si non connecté', adm.status === 302);
  for (let i = 0; i < 8; i++) await call('POST', '/api/auth/login', { email: 'x@x.com', password: 'bad' });
  r = await call('POST', '/api/auth/login', { email: 'x@x.com', password: 'bad' }); t('limitation de débit par IP (429)', r.s === 429);

  console.log(`\n${pass} réussis, ${failN} échoués`);
  srv.close(); await db.close(); process.exit(failN ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
