/* LabConnect – tests d'intégration des fonctionnalités du module rendez_vous */
'use strict';
process.env.DB_DRIVER = 'sqlite';
process.env.ADMIN_PASSWORD = 'AdminPass123';
process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const { app, init, db } = require('../server');

const PORT = 3997;
const BASE = `http://localhost:${PORT}`;
const jar = {};
let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' -> ' + extra)); };

async function call(method, p, body, who = 'anon') {
  const r = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const sc = r.headers.get('set-cookie');
  if (sc && /lc_session=[^;]/.test(sc)) jar[who] = sc.split(';')[0];
  let j = null;
  try { j = await r.json(); } catch {}
  return { s: r.status, j, r };
}

const nextWeekday = (wd) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() !== wd) d.setDate(d.getDate() + 1);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

(async () => {
  await init();
  const srv = app.listen(PORT);
  const monday = nextWeekday(1);

  await call('POST', '/api/auth/register', { name: 'Patient A', email: 'pa@test.tn', phone: '20123456', password: 'Passw0rd1' });
  await call('POST', '/api/auth/login', { email: 'pa@test.tn', password: 'Passw0rd1' }, 'pa');
  await call('POST', '/api/auth/register', { name: 'Patient B', email: 'pb@test.tn', phone: '20654321', password: 'Passw0rd1' });
  await call('POST', '/api/auth/login', { email: 'pb@test.tn', password: 'Passw0rd1' }, 'pb');
  await call('POST', '/api/admin/login', { username: 'admin', password: 'AdminPass123' }, 'adm');

  const labs = (await call('GET', '/api/labs')).j.labs;
  const avicenne = labs.find((l) => l.name.includes('Avicenne'));
  const gly = avicenne.analyses[0].id;

  // 1. Ordonnance upload validation + persistence
  const fakeOrd = 'data:application/pdf;base64,' + Buffer.from('not-a-pdf').toString('base64');
  let r = await call('POST', '/api/appointments', { labId: avicenne.id, analyseIds: [gly], date: monday, time: '08:00', phone: '20123456', ordonnanceData: fakeOrd, ordonnanceName: 'fake.pdf' }, 'pa');
  t('ordonnance: faux PDF refusé', r.s === 400);

  const validPdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 test content').toString('base64');
  r = await call('POST', '/api/appointments', { labId: avicenne.id, analyseIds: [gly], date: monday, time: '08:00', phone: '20123456', ordonnanceData: validPdf, ordonnanceName: 'ord.pdf' }, 'pa');
  t('ordonnance: PDF valide accepté et RDV créé', r.s === 201 && !!r.j.appointment.ordonnanceUrl, JSON.stringify(r.j));
  const rdv1 = r.j.id;

  const ordResOwn = await fetch(BASE + r.j.appointment.ordonnanceUrl, { headers: { Cookie: jar.pa } });
  t('ordonnance: accessible par le patient propriétaire', ordResOwn.status === 200);
  const ordResOther = await fetch(BASE + r.j.appointment.ordonnanceUrl, { headers: { Cookie: jar.pb } });
  t('ordonnance: bloquée pour un autre patient (404)', ordResOther.status === 404);
  const ordResAdm = await fetch(BASE + r.j.appointment.ordonnanceUrl, { headers: { Cookie: jar.adm } });
  t('ordonnance: accessible par admin', ordResAdm.status === 200);

  // 2. Limite max 2 RDV actifs par jour
  r = await call('POST', '/api/appointments', { labId: avicenne.id, analyseIds: [gly], date: monday, time: '08:30', phone: '20123456' }, 'pa');
  t('règle jour: 2e RDV accepté', r.s === 201);
  const rdv2 = r.j.id;
  r = await call('POST', '/api/appointments', { labId: avicenne.id, analyseIds: [gly], date: monday, time: '09:00', phone: '20123456' }, 'pa');
  t('règle jour: 3e RDV le même jour refusé', r.s === 400 && /Maximum/.test(r.j.error), JSON.stringify(r.j));

  // 3. Refus avec motif obligatoire + notification persistée en base
  r = await call('PATCH', `/api/admin/appointments/${rdv1}`, { status: 'refusé' }, 'adm');
  t('refus: motif obligatoire', r.s === 400);
  r = await call('PATCH', `/api/admin/appointments/${rdv1}`, { status: 'refusé', motifRefus: 'Ordonnance illisible' }, 'adm');
  t('refus: statut refusé + motif persistés', r.s === 200 && r.j.appointment.status === 'refusé' && r.j.appointment.motifRefus === 'Ordonnance illisible');

  const row1 = (await db.query('SELECT statut, motif_refus FROM rendez_vous WHERE id_rdv = ?', [rdv1]))[0];
  t('BASE : statut refusé et motif_refus en table rendez_vous', row1.statut === 'refusé' && row1.motif_refus === 'Ordonnance illisible');
  r = await call('POST', `/api/appointments/${rdv1}/cancel`, {}, 'pa');
  t('sécurité: patient ne peut plus annuler un rdv refusé (403)', r.s === 403 && /refusé/i.test(r.j.error));

  // 4. Déplacement d'horaire par admin + notification
  r = await call('PATCH', `/api/admin/appointments/${rdv2}`, { date: monday, time: '10:30' }, 'adm');
  t('admin déplace horaire du RDV', r.s === 200 && r.j.appointment.time === '10:30');

  // 5. Notifications patient + détails RDV timeline
  r = await call('GET', '/api/notifications', undefined, 'pa');
  t('notifications patient: 2 notifications non lues créées en base', r.s === 200 && r.j.unreadCount === 2 && r.j.notifications.length === 2);

  r = await call('GET', `/api/appointments/${rdv1}`, undefined, 'pa');
  t('détails RDV: contient le suivi chronologique', r.s === 200 && r.j.notifications.length === 1 && /Ordonnance illisible/.test(r.j.notifications[0].message));

  await call('POST', '/api/notifications/read', {}, 'pa');
  r = await call('GET', '/api/notifications', undefined, 'pa');
  t('notifications patient: marquées lues', r.j.unreadCount === 0);

  // Clean uploaded ordonnance file created during test
  const dbRow = (await db.query('SELECT ordonnance FROM rendez_vous WHERE id_rdv = ?', [rdv1]))[0];
  if (dbRow && dbRow.ordonnance) {
    const p = path.join(__dirname, '..', 'uploads', 'ordonnances', dbRow.ordonnance);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  console.log(`\n${pass} réussis, ${fail} échoués`);
  srv.close();
  await db.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
