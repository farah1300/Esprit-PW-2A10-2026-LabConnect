/* LabConnect – tests d'intégration du module Résultats (SQLite en mémoire) */
'use strict';
process.env.DB_DRIVER = process.env.DB_DRIVER || 'sqlite';
process.env.ADMIN_PASSWORD = 'AdminPass123';
process.env.NODE_ENV = 'test';

const { app, init, db } = require('../server');
const { localDateStr } = require('../utils/domain');

const PORT = 3996, BASE = `http://localhost:${PORT}`, jar = {};
let pass = 0, fail = 0;
const t = (nom, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${nom}${ok ? '' : ` -> ${JSON.stringify(extra)}`}`); };

async function call(method, url, body, who = 'anon', brut = false) {
  const r = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const sc = r.headers.get('set-cookie');
  if (sc && /lc_session=[^;]/.test(sc)) jar[who] = sc.split(';')[0];
  return { s: r.status, r, j: brut ? await r.text() : await r.json().catch(() => null) };
}
const ilYa = (n) => localDateStr(new Date(Date.now() - n * 86400000));
const glycemie = (valeur, plus = {}) => ({ parametre: 'Glycémie', unite: 'g/L', valeur, refMin: 0.7, refMax: 1.1, critiqueMin: 0.4, critiqueMax: 2.5, ...plus });
const carte = (plus = {}) => ({ carte: { nom: 'Amine Test', numero: '4242 4242 4242 4242', expiration: '12/40', cvc: '123', ...plus } });

(async () => {
  await init();
  const srv = app.listen(PORT);
  for (const [who, name] of [['pa', 'Amine Test'], ['pb', 'Sarra Test']]) {
    await call('POST', '/api/auth/register', { name, email: `${who}@test.tn`, phone: '20123456', password: 'Passw0rd1' });
    await call('POST', '/api/auth/login', { email: `${who}@test.tn`, password: 'Passw0rd1' }, who);
  }
  await call('POST', '/api/admin/login', { username: 'admin', password: 'AdminPass123' }, 'adm');

  /* Rendez-vous réels, puis reculés dans le passé : un résultat suit toujours un prélèvement */
  const lab = (await call('GET', '/api/labs')).j.labs.find((l) => l.name.includes('Avicenne'));
  const gly = lab.analyses.find((a) => a.name.startsWith('Glycémie')), tsh = lab.analyses.find((a) => a.name === 'TSH');
  async function rdv(who, jour, joursPasses, ids = [gly.id]) {
    const d = new Date(Date.now() + jour * 86400000);
    if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    const c = await call('POST', '/api/appointments', { labId: lab.id, analyseIds: ids, date: localDateStr(d), time: `${String(8 + (jour % 8)).padStart(2, '0')}:00` }, who);
    if (joursPasses === null) return c.j.id;
    await call('PATCH', `/api/admin/appointments/${c.j.id}`, { status: 'confirmé' }, 'adm');
    if (joursPasses >= 0) await db.exec('UPDATE rendez_vous SET date_rdv = ? WHERE id_rdv = ?', [ilYa(joursPasses), c.j.id]);
    return c.j.id;
  }
  const r1 = await rdv('pa', 2, 120), r2 = await rdv('pa', 5, 60), r3 = await rdv('pa', 8, 1, [gly.id, tsh.id]);
  const nonConfirme = await rdv('pa', 11, null), futur = await rdv('pa', 14, -1), rb = await rdv('pb', 3, 2);
  const base = (rdvId, valeurs, plus = {}) => ({ rdvId, analyseId: gly.id, titre: 'Glycémie de contrôle', medecin: 'Dr Leila Trabelsi', compteRendu: 'Glycémie mesurée à jeun.', montant: 5.5, valeurs, ...plus });
  const creer = (b) => call('POST', '/api/admin/resultats', b, 'adm');

  /* Une balise </div> oubliée cacherait les fenêtres de l'administration */
  const page = require('fs').readFileSync(require('path').join(__dirname, '..', 'views', 'admin', 'index.html'), 'utf8');
  t('page admin: toutes les balises div sont fermées', page.match(/<div\b/g).length === page.match(/<\/div>/g).length);

  /* Accès */
  t('accès: visiteur refusé', (await call('GET', '/api/resultats')).s === 401);
  t('accès: patient refusé sur l’administration', (await call('GET', '/api/admin/resultats', undefined, 'pa')).s === 401);
  t('accès: patient ne peut pas publier', (await call('POST', '/api/admin/resultats/1/publier', {}, 'pa')).s === 401);

  /* Création : règles */
  let l = await call('GET', '/api/admin/resultats', undefined, 'adm');
  t('en attente: analyses confirmées et passées, avec leur prix', l.j.enAttente.length === 5 && l.j.enAttente[0].prix === gly.price, l.j.enAttente);
  t('création: rendez-vous non confirmé refusé', (await creer(base(nonConfirme, []))).s === 400);
  t('création: prélèvement futur refusé', (await creer(base(futur, []))).s === 400);
  t('création: analyse hors rendez-vous refusée', (await creer(base(r1, [], { analyseId: tsh.id }))).s === 400);
  for (const [nom, plus] of [['montant trop bas', { montant: 0.4 }], ['montant trop haut', { montant: 1000.5 }], ['montant texte', { montant: 'abc' }], ['montant vide', { montant: '' }], ['montant à 3 décimales', { montant: 5.555 }],
    ['titre court', { titre: 'ab' }], ['médecin vide', { medecin: '' }], ['compte rendu vide', { compteRendu: ' ' }],
    ['valeur non numérique', { valeurs: [glycemie('x')] }], ['référence inversée', { valeurs: [glycemie(1, { refMin: 2, refMax: 1 })] }], ['paramètre en double', { valeurs: [glycemie(1), glycemie(2)] }]]) {
    t(`validation: ${nom}`, (await creer(base(r1, [], plus))).s === 400);
  }
  const c1 = await creer(base(r1, [glycemie('0,95')]));
  const id1 = c1.j.resultat && c1.j.resultat.id;
  t('création: brouillon, virgule acceptée, montant en DT', c1.s === 201 && c1.j.resultat.statut === 'brouillon' && c1.j.resultat.valeurs[0].valeur === 0.95 && c1.j.resultat.montant === 5.5, c1.j);
  t('création: pas de deuxième résultat pour la même analyse', (await creer(base(r1, []))).s === 409);

  /* Médecins */
  const medecin = (b, who = 'adm') => call('POST', '/api/admin/medecins', b, who);
  const medecins = async () => (await call('GET', '/api/admin/resultats', undefined, 'adm')).j.medecins;
  const m1 = await medecin({ nom: 'Dr Sami Gharbi', specialite: 'Biologiste' });
  t('médecin: ajouté à la liste', m1.s === 201 && (await medecins()).some((m) => m.nom === 'Dr Sami Gharbi' && m.specialite === 'Biologiste' && m.resultats === 0));
  t('médecin: doublon, nom invalide et patient refusés', (await medecin({ nom: 'dr sami gharbi' })).s === 409 && (await medecin({ nom: '12' })).s === 400 && (await medecin({ nom: 'Dr Autre' }, 'pa')).s === 401);
  const m2 = await medecin({ nom: 'Dr Leila Trabelsi', specialite: 'Hématologue' });
  t('médecin: déjà cité, une seule ligne', (await medecins()).filter((m) => m.nom === 'Dr Leila Trabelsi').length === 1 && (await medecins()).find((m) => m.nom === 'Dr Leila Trabelsi').resultats === 1);
  t('médecin: retrait refusé s’il a des résultats, accepté sinon', (await call('DELETE', `/api/admin/medecins/${m2.j.medecin.id}`, {}, 'adm')).s === 409 && (await call('DELETE', `/api/admin/medecins/${m1.j.medecin.id}`, {}, 'adm')).s === 200);

  /* Laboratoire modifiable, avec le rendez-vous */
  const labs = (await call('GET', '/api/admin/labs', undefined, 'adm')).j.labs, autre = labs.find((x) => x.id !== lab.id);
  const lb = (await creer(base(rb, [], { labId: autre.id }))).j.resultat;
  const rdvLabo = async (id) => (await db.query('SELECT id_laboratoire AS l FROM rendez_vous WHERE id_rdv = ?', [id]))[0].l;
  t('laboratoire: changé à la création, rendez-vous mis à jour', lb.labo === autre.name && (await rdvLabo(rb)) === autre.id, lb);
  const lm = await call('PATCH', `/api/admin/resultats/${lb.id}`, base(rb, [], { labId: lab.id }), 'adm');
  t('laboratoire: changé à la modification', lm.j.resultat.labo === lab.name && (await rdvLabo(rb)) === lab.id, lm.j);
  t('laboratoire: inconnu refusé', (await call('PATCH', `/api/admin/resultats/${lb.id}`, base(rb, [], { labId: 9999 }), 'adm')).s === 400);
  await call('DELETE', `/api/admin/resultats/${lb.id}`, { confirm: 'SUPPRIMER' }, 'adm');
  const multi = (await creer(base(r3, []))).j.resultat;
  t('laboratoire: bloqué si le rendez-vous a un autre résultat', (await creer(base(r3, [], { analyseId: tsh.id, labId: autre.id }))).s === 409 && (await rdvLabo(r3)) === lab.id);
  await call('DELETE', `/api/admin/resultats/${multi.id}`, { confirm: 'SUPPRIMER' }, 'adm');

  /* Analyse du catalogue, sans rendez-vous : une nouvelle analyse est utilisable aussitôt */
  const pbId = (await call('GET', '/api/admin/users', undefined, 'adm')).j.find((u) => u.email === 'pb@test.tn').id;
  await call('POST', '/api/admin/analyses', { name: 'Magnésium', category: 'Biochimie', description: 'Dosage du magnésium' }, 'adm');
  const mag = (await call('GET', '/api/admin/analyses', undefined, 'adm')).j.analyses.find((a) => a.name === 'Magnésium');
  const direct = (plus = {}) => creer({ analyseId: mag.id, patientId: pbId, labId: lab.id, date: ilYa(3), titre: 'Magnésium', medecin: 'Dr Leila Trabelsi', compteRendu: 'Dosage normal.', montant: '18,50', valeurs: [], ...plus });
  const nbRdv = async () => Number((await db.query('SELECT COUNT(*) AS c FROM rendez_vous'))[0].c), rdvAvant = await nbRdv();
  t('catalogue: champs invalides refusés, aucun rendez-vous créé', (await direct({ patientId: 0 })).s === 400 && (await direct({ labId: 0 })).s === 400 && (await direct({ analyseId: 0 })).s === 400 && (await direct({ date: ilYa(-2) })).s === 400 && (await direct({ montant: 'x' })).s === 400 && (await nbRdv()) === rdvAvant);
  const dir = await direct();
  t('catalogue: résultat créé avec son prix', dir.s === 201 && dir.j.resultat.analyse === 'Magnésium' && dir.j.resultat.montant === 18.5 && dir.j.resultat.patient === 'Sarra Test' && (await nbRdv()) === rdvAvant + 1, dir.j);
  t('catalogue: pas deux fois le même jour', (await direct()).s === 409 && (await nbRdv()) === rdvAvant + 1);
  await call('DELETE', `/api/admin/resultats/${dir.j.resultat.id}`, { confirm: 'SUPPRIMER' }, 'adm');

  /* Aide à la saisie et priorité */
  const ap = await call('POST', '/api/admin/resultats/apercu', { valeurs: [glycemie(1.3), glycemie(0.9, { parametre: 'Glycémie 2' })] }, 'adm');
  t('aperçu: états et compte rendu proposé', ap.j.etats[0].etat === 'anormal' && ap.j.etats[1].etat === 'normal' && ap.j.compteRendu.includes('Conclusion : Glycémie hors de la référence'), ap.j);
  t('aperçu: rien n’est enregistré', (await db.query('SELECT * FROM resultats')).length === 1);
  t('aperçu: saisie invalide et patient refusés', (await call('POST', '/api/admin/resultats/apercu', { valeurs: [glycemie('x')] }, 'adm')).s === 400 && (await call('POST', '/api/admin/resultats/apercu', {}, 'pa')).s === 401);

  /* Circuit */
  t('patient: brouillon invisible', (await call('GET', `/api/resultats/${id1}`, undefined, 'pa')).s === 404);
  t('circuit: publier un brouillon refusé', (await call('POST', `/api/admin/resultats/${id1}/publier`, {}, 'adm')).s === 409);
  t('circuit: valider', (await call('POST', `/api/admin/resultats/${id1}/valider`, {}, 'adm')).j.resultat.statut === 'valide');
  const m = await call('PATCH', `/api/admin/resultats/${id1}`, base(r1, [glycemie(0.95)], { titre: 'Glycémie du mois' }), 'adm');
  t('circuit: une modification redemande la validation', m.j.resultat.statut === 'brouillon' && m.j.resultat.valideLe === null);
  await call('POST', `/api/admin/resultats/${id1}/valider`, {}, 'adm');
  t('circuit: publier', (await call('POST', `/api/admin/resultats/${id1}/publier`, {}, 'adm')).j.resultat.statut === 'publie');

  /* Rendez-vous protégé par son résultat */
  t('rdv: annulation refusée', (await call('PATCH', `/api/admin/appointments/${r1}`, { status: 'annulé' }, 'adm')).s === 409);
  t('rdv: téléphone toujours modifiable', (await call('PATCH', `/api/admin/appointments/${r1}`, { phone: '22123456' }, 'adm')).s === 200);
  t('rdv: suppression refusée', (await call('DELETE', `/api/admin/appointments/${r1}`, { confirm: 'SUPPRIMER' }, 'adm')).s === 409);

  /* Paiement */
  const n = await call('GET', '/api/notifications', undefined, 'pa');
  t('notification: publication, liée au résultat', n.j.notifications.some((x) => x.resultId === id1 && x.message.includes('5,50 DT')), n.j.notifications);
  const avant = await call('GET', `/api/resultats/${id1}`, undefined, 'pa');
  t('paiement: valeurs cachées avant paiement', avant.s === 200 && !avant.j.resultat.valeurs && !avant.j.resultat.compteRendu && !JSON.stringify(avant.j).includes('0.95'));
  const ligneP = async () => (await call('GET', '/api/resultats', undefined, 'pa')).j.resultats.find((r) => r.id === id1);
  t('paiement: valeurs hors norme non révélées avant paiement', (await ligneP()).horsNorme === null);
  t('paiement: PDF bloqué (402)', (await call('GET', `/api/resultats/${id1}/pdf`, undefined, 'pa')).s === 402);
  t('paiement: partage bloqué (402)', (await call('POST', `/api/resultats/${id1}/partager`, { destinataire: 'Dr Ali', duree: 24 }, 'pa')).s === 402);
  t('paiement: évolution vide', (await call('GET', '/api/resultats/evolution', undefined, 'pa')).j.series.length === 0);
  t('isolation: autre patient', (await call('GET', `/api/resultats/${id1}`, undefined, 'pb')).s === 404 && (await call('POST', `/api/resultats/${id1}/payer`, carte(), 'pb')).s === 404);
  for (const [nom, plus, s] of [['numéro court', { numero: '4242' }, 400], ['carte expirée', { expiration: '01/20' }, 400], ['mois 13', { expiration: '13/40' }, 400], ['CVC', { cvc: '12' }, 400], ['nom', { nom: '1' }, 400], ['carte refusée', { numero: '4000000000000002' }, 402], ['vraie carte', { numero: '5555555555554444' }, 400]]) {
    t(`paiement: ${nom}`, (await call('POST', `/api/resultats/${id1}/payer`, carte(plus), 'pa')).s === s);
  }
  t('relance: envoyée', (await call('POST', `/api/admin/paiements/${id1}/relancer`, {}, 'adm')).s === 200);
  t('relance: une seule par 24 h', (await call('POST', `/api/admin/paiements/${id1}/relancer`, {}, 'adm')).s === 409);
  const prix = (montant, id = id1, who = 'adm') => call('PATCH', `/api/admin/paiements/${id}`, { montant }, who);
  t('prix: valeurs invalides, patient et résultat inconnu refusés', (await prix('0,2')).s === 400 && (await prix('abc')).s === 400 && (await prix(5.5)).s === 400 && (await prix(7, id1, 'pa')).s === 401 && (await prix(7, 9999)).s === 404);
  await prix('7,25');
  const change = (await call('GET', `/api/admin/resultats/${id1}`, undefined, 'adm')).j.resultat;
  t('prix: seul le prix change', change.montant === 7.25 && change.statut === 'publie' && change.titre === 'Glycémie du mois' && change.valeurs[0].valeur === 0.95, change);
  t('prix: patient prévenu', (await call('GET', '/api/notifications', undefined, 'pa')).j.notifications.some((x) => x.message.includes('7,25 DT au lieu de 5,50 DT')));
  t('prix: paiement refusé si le prix affiché est dépassé', (await call('POST', `/api/resultats/${id1}/payer`, { ...carte(), montant: 5.5 }, 'pa')).s === 409 && (await db.query('SELECT * FROM paiements')).length === 0);
  await prix(5.5);
  const [p1, p2] = await Promise.all([call('POST', `/api/resultats/${id1}/payer`, carte(), 'pa'), call('POST', `/api/resultats/${id1}/payer`, carte(), 'pa')]);
  t('paiement: double clic, un seul paiement', p1.s === 200 && p2.s === 200 && (await db.query('SELECT * FROM paiements')).length === 1);
  t('paiement: aucune donnée de carte en base', !JSON.stringify(await db.query('SELECT * FROM paiements')).includes('4242'));
  t('prix: bloqué après paiement', (await prix(9)).s === 409);
  t('relance: refusée après paiement', (await call('POST', `/api/admin/paiements/${id1}/relancer`, {}, 'adm')).s === 409);
  const apres = (await call('GET', `/api/resultats/${id1}`, undefined, 'pa')).j.resultat;
  t('liste: valeurs hors norme connues après paiement', (await ligneP()).horsNorme === 0);
  t('paiement: valeurs visibles', apres.valeurs[0].etat === 'normal' && apres.compteRendu.length > 5);

  /* PDF et vérification */
  const pdf = await call('GET', `/api/resultats/${id1}/pdf`, undefined, 'pa', true);
  t('pdf: fichier complet', pdf.s === 200 && pdf.r.headers.get('content-type') === 'application/pdf' && pdf.j.startsWith('%PDF-1.4') && pdf.j.trimEnd().endsWith('%%EOF'));
  const code = (/Subject \(Code ([0-9A-F-]+)\)/.exec(pdf.j) || [])[1];
  const verif = (c, id = id1) => call('GET', `/api/resultats/verifier?id=${id}&code=${c}`);
  const v = await verif(code);
  t('vérification: PDF authentique, patient anonymisé', v.j.valide && v.j.patient === 'A. T.' && !JSON.stringify(v.j).includes('Amine'), v.j);
  t('vérification: code faux ou vide', !(await verif('0000-0000')).j.valide && !(await verif('')).j.valide && !(await verif(code, 999)).j.valide);

  /* Partage */
  t('partage: durée invalide', (await call('POST', `/api/resultats/${id1}/partager`, { destinataire: 'Dr Ali', duree: 9999 }, 'pa')).s === 400);
  const part = await call('POST', `/api/resultats/${id1}/partager`, { destinataire: 'Dr Ali', duree: 24 }, 'pa');
  const jeton = part.j.url.split('#')[1];
  t('partage: lien et QR code, jeton haché en base', part.s === 201 && part.j.qr.length > 20 && !JSON.stringify(await db.query('SELECT * FROM partages_resultat')).includes(jeton));
  const vu = await call('POST', '/api/resultats/partage', { jeton });
  t('partage: lecture sans compte, sans e-mail', vu.s === 200 && vu.j.resultat.valeurs.length === 1 && !JSON.stringify(vu.j).includes('@'));
  const liste = (await call('GET', '/api/resultats/partages', undefined, 'pa')).j.partages;
  t('partage: consultation comptée', liste[0].consultations === 1 && liste[0].etat === 'actif');
  t('partage: révocation par un autre patient refusée', (await call('POST', `/api/resultats/partages/${liste[0].id}/revoquer`, {}, 'pb')).s === 404);
  await call('POST', `/api/resultats/partages/${liste[0].id}/revoquer`, {}, 'pa');
  t('partage: lien révoqué', (await call('POST', '/api/resultats/partage', { jeton })).s === 410);
  t('partage: jeton inventé', (await call('POST', '/api/resultats/partage', { jeton: 'a'.repeat(64) })).s === 404);

  /* Correction après publication */
  const cor = base(r1, [glycemie(9)], { titre: 'Glycémie corrigée', montant: 900 });
  const corr = await call('PATCH', `/api/admin/resultats/${id1}`, cor, 'adm');
  t('correction: version publiée inchangée', corr.j.resultat.titre === 'Glycémie du mois' && corr.j.resultat.correction.titre === 'Glycémie corrigée' && corr.j.resultat.montant === 5.5 && corr.j.resultat.valeurs[0].valeur === 0.95);
  const etapeDe = async (id) => (await call('GET', '/api/admin/resultats', undefined, 'adm')).j.resultats.find((r) => r.id === id);
  t('correction: revient dans le circuit à l’étape à valider', (await etapeDe(id1)).etape === 'brouillon');
  t('correction: publier sans valider refusé', (await call('POST', `/api/admin/resultats/${id1}/publier`, {}, 'adm')).s === 409);
  await call('POST', `/api/admin/resultats/${id1}/valider`, {}, 'adm');
  await call('POST', `/api/admin/resultats/${id1}/publier`, {}, 'adm');
  t('correction: nouvelle version visible, toujours payée', (await call('GET', `/api/resultats/${id1}`, undefined, 'pa')).j.resultat.titre === 'Glycémie corrigée');
  t('correction: ancien PDF refusé', !(await verif(code)).j.valide);

  /* Valeur critique et contrôle qualité */
  const c2 = (await creer(base(r2, [glycemie(3)]))).j.resultat;
  l = await call('GET', '/api/admin/resultats', undefined, 'adm');
  const vue2 = l.j.resultats.find((r) => r.id === c2.id);
  t('qualité: forte variation signalée', vue2.critique && vue2.alertes.some((a) => a.type === 'delta'), vue2);
  await call('POST', `/api/admin/resultats/${c2.id}/valider`, {}, 'adm');
  t('critique: publication bloquée', (await call('POST', `/api/admin/resultats/${c2.id}/publier`, {}, 'adm')).s === 409);
  t('priorité: valeur critique en tête', vue2.priorite.score >= 100 && vue2.priorite.raisons[0] === 'valeur critique à confirmer' && (await etapeDe(id1)).priorite.score === 0, vue2.priorite);
  await call('POST', `/api/admin/resultats/${c2.id}/confirmer-critique`, {}, 'adm');
  t('critique: publication après confirmation', (await call('POST', `/api/admin/resultats/${c2.id}/publier`, {}, 'adm')).s === 200);

  /* Évolution */
  const c3 = (await creer(base(r3, [glycemie(3.4)]))).j.resultat;
  for (const a of ['valider', 'confirmer-critique', 'publier']) await call('POST', `/api/admin/resultats/${c3.id}/${a}`, {}, 'adm');
  await call('POST', `/api/resultats/${c3.id}/payer`, carte(), 'pa');
  const d3 = (await call('GET', `/api/resultats/${c3.id}`, undefined, 'pa')).j.resultat;
  t('comparaison: ne révèle pas un résultat impayé', d3.valeurs[0].precedent.valeur === 0.95, d3.valeurs[0].precedent);
  await call('POST', `/api/resultats/${c2.id}/payer`, carte(), 'pa');
  const evo = (await call('GET', '/api/resultats/evolution', undefined, 'pa')).j.series;
  t('évolution: 3 points et projection', evo.length === 1 && evo[0].points.length === 3 && evo[0].prevision.disponible && evo[0].prevision.risque === 'alerte', evo);
  t('évolution: rien pour l’autre patient', (await call('GET', '/api/resultats/evolution', undefined, 'pb')).j.series.length === 0);

  /* Suppression, statistiques, journal */
  const cb = (await creer(base(rb, []))).j.resultat;
  t('suppression: confirmation exigée', (await call('DELETE', `/api/admin/resultats/${cb.id}`, {}, 'adm')).s === 400);
  t('suppression: résultat payé conservé', (await call('DELETE', `/api/admin/resultats/${id1}`, { confirm: 'SUPPRIMER' }, 'adm')).s === 409);
  t('suppression: brouillon', (await call('DELETE', `/api/admin/resultats/${cb.id}`, { confirm: 'SUPPRIMER' }, 'adm')).s === 200);
  const st = (await call('GET', '/api/admin/resultats/stats', undefined, 'adm')).j.stats;
  t('statistiques: étapes et patients à suivre', st.statuts.publie === 3 && st.patientsASuivre.length === 1, st);
  const cf = (await creer(base(rb, [], { montant: 12.5 }))).j.resultat;
  const pay = (await call('GET', '/api/admin/paiements', undefined, 'adm')).j, sp = pay.stats;
  t('paiements: encaissé, à facturer, recouvrement, moyenne', sp.paye.montant === 16.5 && sp.paye.nombre === 3 && sp.impaye.nombre === 0 && sp.facturer.montant === 12.5 && sp.recouvrement === 100 && sp.panierMoyen === 5.5, sp);
  t('paiements: encaissements par mois', sp.parMois.length === 1 && sp.parMois[0].label === localDateStr().slice(0, 7) && sp.parMois[0].count === 16.5, sp.parMois);
  t('paiements: brouillon jamais relançable', pay.paiements.find((x) => x.id === cf.id).etat === 'facturer' && (await call('POST', `/api/admin/paiements/${cf.id}/relancer`, {}, 'adm')).s === 409);
  await call('DELETE', `/api/admin/resultats/${cf.id}`, { confirm: 'SUPPRIMER' }, 'adm');
  t('statistiques: taux hors norme, médecins, mois', st.anormal.anormaux === 2 && st.anormal.total === 3 && st.anormal.taux === 66.7 && st.parMedecin[0].count === 3 && st.parMois.reduce((s, m) => s + m.count, 0) === 3, st);
  t('statistiques: état des valeurs et paramètres hors norme', st.valeurs.normal === 1 && st.valeurs.critique === 2 && st.horsNormeParParametre[0].label === 'Glycémie' && st.horsNormeParParametre[0].count === 2 && st.horsNormeParParametre[0].total === 3, st);
  t('statistiques: résultats seulement, critiques à confirmer', st.frais === undefined && st.critiquesAConfirmer.length === 0, st);
  const paId = st.patientsASuivre[0].patientId, dos = await call('GET', `/api/admin/resultats/dossier/${paId}`, undefined, 'adm');
  t('dossier patient: coordonnées, rendez-vous et évolution', dos.s === 200 && dos.j.patient.email === 'pa@test.tn' && dos.j.patient.appointments.length === 5 && dos.j.series[0].points.length === 3 && !JSON.stringify(dos.j).toLowerCase().includes('hash'), dos.j);
  t('dossier patient: inconnu ou non administrateur refusé', (await call('GET', '/api/admin/resultats/dossier/99999', undefined, 'adm')).s === 404 && (await call('GET', `/api/admin/resultats/dossier/${paId}`, undefined, 'pa')).s === 401);
  const stf = async (q) => (await call('GET', `/api/admin/resultats/stats?${q}`, undefined, 'adm'));
  t('statistiques: filtre par période', (await stf(`du=${ilYa(70)}&au=${ilYa(10)}`)).j.stats.total === 1);
  t('statistiques: filtre par analyse et médecin', (await stf('analyse=TSH')).j.stats.total === 0 && (await stf(`medecin=${encodeURIComponent('Dr Leila Trabelsi')}`)).j.stats.total === 3);
  t('statistiques: dates invalides', (await stf('du=2026-13-45')).s === 400 && (await stf('du=2026-12-02&au=2026-12-01')).s === 400);
  t('statistiques: patient refusé', (await call('GET', '/api/admin/resultats/stats', undefined, 'pa')).s === 401);
  const cmp = (await call('GET', `/api/admin/resultats/${c2.id}`, undefined, 'adm')).j.comparaison[0];
  t('statistiques: valeur comparée aux autres', cmp.effectif === 3 && cmp.mediane === 3 && cmp.min === 0.95 && cmp.max === 3.4 && cmp.moyenne === 2.45 && cmp.centile === 50, cmp);
  const h = (await call('GET', `/api/admin/resultats/${id1}`, undefined, 'adm')).j.historique.map((x) => x.action);
  t('historique: toutes les étapes tracées', ['result_created', 'result_updated', 'result_validated', 'result_published', 'result_paid', 'result_shared', 'result_correction', 'payment_reminder'].every((a) => h.includes(a)), h);
  const users = (await call('GET', '/api/admin/users', undefined, 'adm')).j;
  await db.exec("UPDATE rendez_vous SET statut = 'annulé' WHERE id_rdv IN (?, ?)", [nonConfirme, futur]);
  t('utilisateur: dossier médical conservé', (await call('DELETE', `/api/admin/users/${users.find((u) => u.email === 'pa@test.tn').id}`, { confirm: 'SUPPRIMER' }, 'adm')).s === 409);

  srv.close();
  await db.close();
  console.log(`\n${pass} réussis, ${fail} échoués`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
