/* LabConnect – tests du module Laboratoires intégré : panier + règles avancées
   Lancer : npm run test:labo   (SQLite en mémoire, aucune base MySQL requise) */
'use strict';
process.env.DB_DRIVER = process.env.DB_DRIVER || 'sqlite';
process.env.ADMIN_PASSWORD = 'AdminPass123';
process.env.NODE_ENV = 'test';

const { app, init, db } = require('../server');
const PORT = 3998, BASE = `http://localhost:${PORT}`;
const jar = {};
let pass = 0, failN = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : failN++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + JSON.stringify(extra))); };
async function call(method, p, body, who = 'anon') {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc && /lc_session=[^;]/.test(sc)) jar[who] = sc.split(';')[0];
  return { s: r.status, j: await r.json().catch(() => null) };
}
const nextMonday = () => { const d = new Date(); do d.setDate(d.getDate() + 1); while (d.getDay() !== 1); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const one = async (sql, p) => Number(Object.values((await db.query(sql, p))[0])[0]);

(async () => {
  await init();
  const srv = app.listen(PORT);
  let r;
  for (const who of ['p1', 'p2']) {
    await call('POST', '/api/auth/register', { name: 'Patient ' + who, email: who + '@test.tn', phone: '20123456', password: 'Passw0rdX' });
    await call('POST', '/api/auth/login', { email: who + '@test.tn', password: 'Passw0rdX' }, who);
  }
  await call('POST', '/api/admin/login', { email: 'admin@labconnect.tn', password: 'AdminPass123' }, 'adm');
  const labs = (await call('GET', '/api/labs')).j.labs;
  const lab = (n) => labs.find((l) => l.name.includes(n));
  const analyses = (await call('GET', '/api/analyses')).j.analyses;
  const an = (n) => analyses.find((a) => a.name.startsWith(n)).id;
  const [avicenne, manar, sina] = [lab('Avicenne'), lab('Manar'), lab('Sina')];
  const [NFS, GLY, FER, CRP] = [an('NFS'), an('Glycémie'), an('Ferritine'), an('CRP')];

  /* ---------- Panier ---------- */
  r = await call('GET', '/api/panier'); t('panier: visiteur refusé (401)', r.s === 401);
  r = await call('POST', '/api/panier', { analyseIds: [NFS, GLY, GLY, 999] }, 'p1'); t('panier: 2 analyses ajoutées, inconnue et doublon ignorés', r.s === 200 && r.j.count === 2, r.j);
  r = await call('POST', '/api/panier', { analyseIds: [NFS] }, 'p1'); t('panier: jamais deux fois la même analyse', r.j.count === 2 && r.j.added === 0);
  r = await call('POST', '/api/panier', { analyseIds: ['x', -1] }, 'p1'); t('panier: identifiants invalides refusés', r.s === 400);
  r = await call('GET', '/api/panier', undefined, 'p1'); t('panier: analyse à jeun signalée', r.j.items.find((i) => i.id === GLY).fasting && !r.j.items.find((i) => i.id === NFS).fasting);
  t('panier: laboratoires complets d’abord, moins cher en tête', r.j.labs[0].name === manar.name && r.j.labs[0].total === 16 && r.j.labs[0].cheapest && r.j.labs[1].name === avicenne.name && r.j.labs[1].total === 17.5, r.j.labs);
  t('panier: analyses manquantes listées', r.j.labs.find((l) => l.id === sina.id).missing[0].startsWith('Glycémie'));
  r = await call('GET', '/api/panier', undefined, 'p2'); t('panier: invisible pour un autre patient', r.j.count === 0);
  await call('DELETE', '/api/panier/' + NFS, undefined, 'p2');
  r = await call('GET', '/api/panier', undefined, 'p1'); t('panier: un autre patient ne peut rien retirer', r.j.count === 2);
  await call('POST', '/api/panier', { analyseIds: [CRP] }, 'p1');
  r = await call('DELETE', '/api/panier/' + CRP, undefined, 'p1'); t('panier: retirer une analyse', r.j.count === 2);
  const many = [];
  for (let i = 0; i < 8; i++) many.push((await call('POST', '/api/admin/analyses', { name: 'Extra ' + i, category: 'Test' }, 'adm')).j.id);
  r = await call('POST', '/api/panier', { analyseIds: [many[0]] }, 'p2'); t('panier: analyse proposée par aucun laboratoire refusée', r.s === 400);
  r = await call('POST', '/api/admin/labs', { name: 'Labo Extra', city: 'Gabès', address: '1 rue Extra', phone: '75123456', email: 'extra@labo.tn', hours: { mon: { open: '08:00', close: '16:00' } }, analyses: many.map((id) => ({ id, price: 10 })) }, 'adm');
  const extra = r.j.lab;
  r = await call('POST', '/api/panier', { analyseIds: many }, 'p2'); t('panier: 8 analyses acceptées', r.j.count === 8);
  r = await call('POST', '/api/panier', { analyseIds: [NFS] }, 'p2'); t('panier: 9e analyse refusée (limite d’un rendez-vous)', r.s === 400 && /8 analyses/.test(r.j.error));
  r = await call('DELETE', '/api/panier', undefined, 'p2'); t('panier: vider', r.j.count === 0);

  /* ---------- Du panier au rendez-vous ---------- */
  const book = (body) => call('POST', '/api/appointments', { labId: manar.id, analyseIds: [NFS, GLY], date: nextMonday(), time: '09:00', ...body }, 'p1');
  const prices = (l, over = {}) => l.analyses.map((a) => ({ id: a.id, price: over[a.id] || a.price }));
  await call('POST', '/api/panier', { analyseIds: [CRP] }, 'p1');
  await call('PATCH', '/api/admin/labs/' + manar.id, { analyses: prices(manar, { [NFS]: 12 }) }, 'adm');
  r = await book({ expectedTotal: 16 }); t('rendez-vous: tarif changé depuis l’affichage => 409', r.s === 409 && /tarifs/.test(r.j.error));
  t('rendez-vous refusé: panier intact', (await call('GET', '/api/panier', undefined, 'p1')).j.count === 3);
  r = await book({ expectedTotal: 18 }); t('rendez-vous: accepté au nouveau tarif', r.s === 201 && r.j.appointment.total === 18, r.j);
  const rdv = r.j.id;
  r = await call('GET', '/api/panier', undefined, 'p1'); t('rendez-vous: seules les analyses réservées quittent le panier', r.j.count === 1 && r.j.items[0].id === CRP);
  await call('PATCH', '/api/admin/labs/' + manar.id, { analyses: prices(manar, { [NFS]: 13 }) }, 'adm');
  r = await call('GET', '/api/appointments/' + rdv, undefined, 'p1'); t('rendez-vous: prix figé après une hausse', r.j.appointment.total === 18);

  /* ---------- Règles admin ---------- */
  r = await call('GET', '/api/admin/checks', undefined, 'p1'); t('admin: patient refusé', r.s === 401);
  const get = async (id) => (await call('GET', '/api/admin/labs', undefined, 'adm')).j.labs.find((l) => l.id === id);
  const patch = (id, body) => call('PATCH', '/api/admin/labs/' + id, body, 'adm');
  let a = await get(avicenne.id);
  r = await patch(a.id, { analyses: prices(a, { [NFS]: 120 }) }); t('tarif 12 -> 120: confirmation demandée', r.s === 409 && r.j.needsConfirm === 'variation' && /12 DT → 120 DT/.test(r.j.error), r.j);
  t('tarif non confirmé: rien enregistré', (await get(a.id)).analyses.find((x) => x.id === NFS).price === 12);
  r = await patch(a.id, { analyses: prices(a, { [NFS]: 18 }) }); t('tarif +50 % pile: accepté', r.s === 200);
  r = await patch(a.id, { analyses: prices(a, { [NFS]: 120 }), confirmVariation: true }); t('tarif confirmé: enregistré', r.j.lab.analyses.find((x) => x.id === NFS).price === 120);
  r = await call('GET', `/api/admin/labs/${a.id}/price-history`, undefined, 'adm'); t('historique: 2 changements, du plus récent au plus ancien', r.j.items.length === 2 && r.j.items[0].oldPrice === 18 && r.j.items[0].newPrice === 120, r.j.items);
  a = await get(a.id);
  await patch(a.id, { analyses: prices(a).filter((x) => x.id !== NFS) });
  r = await call('GET', `/api/admin/labs/${a.id}/price-history`, undefined, 'adm'); t('historique: retrait tracé, tarifs inchangés non tracés', r.j.items.length === 3 && r.j.items[0].newPrice === null);

  a = await get(a.id);
  r = await patch(a.id, { address: 'Admin 1', version: a.version }); t('deux admins: premier enregistrement accepté', r.s === 200);
  r = await patch(a.id, { address: 'Admin 2', version: a.version }); t('deux admins: second refusé, premier conservé', r.s === 409 && (await get(a.id)).address === 'Admin 1');

  for (const id of many) await call('PATCH', '/api/admin/analyses/' + id, { active: false }, 'adm');
  r = await call('GET', '/api/analyses'); t('analyse désactivée: absente du catalogue patient', !r.j.analyses.some((x) => many.includes(x.id)));
  r = await call('GET', '/api/labs/' + extra.id); t('analyse désactivée: absente de la fiche laboratoire', r.j.lab.analyses.length === 0);
  r = await call('POST', '/api/panier', { analyseIds: [many[0]] }, 'p2'); t('analyse désactivée: refusée au panier', r.s === 400);
  r = await call('POST', '/api/appointments', { labId: extra.id, analyseIds: [many[0]], date: nextMonday(), time: '09:00' }, 'p2'); t('analyse désactivée: non réservable', r.s === 400);
  r = await call('GET', '/api/admin/checks', undefined, 'adm'); t('à vérifier: laboratoire actif sans analyse réservable', r.j.checks.emptyLabs.includes('Labo Extra') && r.j.checks.unlocatedLabs.includes('Labo Extra'));
  r = await patch(extra.id, { active: false }); t('laboratoire vide: désactivation possible', r.s === 200);
  r = await patch(extra.id, { active: true }); t('laboratoire sans analyse active: activation refusée', r.s === 400 && /analyse active/.test(r.j.error));
  r = await patch(manar.id, { active: false }); t('désactivation: rendez-vous à venir signalés', r.s === 200 && r.j.upcoming === 1);
  r = await call('POST', '/api/panier', { analyseIds: [FER] }, 'p1'); t('laboratoire désactivé: absent de la comparaison', !r.j.labs.some((l) => l.id === manar.id));
  r = await call('GET', '/api/admin/audit', undefined, 'adm'); const acts = r.j.items.map((i) => i.action);
  t('journal: actions laboratoires et analyses tracées', ['lab_created', 'lab_updated', 'lab_deactivated', 'analyse_created', 'analyse_deactivated'].every((x) => acts.includes(x)));

  /* ---------- Suppressions en cascade ---------- */
  await call('DELETE', '/api/admin/analyses/' + FER, { confirm: 'SUPPRIMER' }, 'adm');
  t('analyse supprimée: retirée des paniers', (await one('SELECT COUNT(*) AS c FROM panier_analyses WHERE id_analyse = ?', [FER])) === 0);

  console.log(`\n${pass} réussis, ${failN} échoués`);
  srv.close(); await db.close();
  process.exit(failN ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
