/* ============================================================
   LabConnect – Modèle Statistiques (tableau de bord, résultats, paiements)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { uMeta } = require('./UserModel');
const ResultatModel = require('./ResultatModel');
const V = require('../utils/valeurs');
const { localDateStr, parseDateOnly } = require('../utils/domain');
const { httpError, normText } = require('../utils/helpers');

async function stats(dateFrom, dateTo, today) {
  const one = async (sql, p) => Number((await db.query(sql, p))[0].c);
  const byStatus = async (s) => one('SELECT COUNT(*) AS c FROM rendez_vous WHERE statut = ?', [s]);
  const perDayRows = await db.query(
    "SELECT date_rdv AS d, COUNT(*) AS c FROM rendez_vous WHERE date_rdv BETWEEN ? AND ? AND statut NOT IN ('annulé', 'refusé') GROUP BY date_rdv",
    [dateFrom, dateTo]
  );
  const perLab = await db.query(
    'SELECT l.nom AS label, COUNT(*) AS cnt FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire GROUP BY l.id_laboratoire, l.nom ORDER BY cnt DESC LIMIT 8'
  );
  const perExam = await db.query(
    'SELECT nom AS label, COUNT(*) AS cnt FROM rendez_vous_analyses GROUP BY nom ORDER BY cnt DESC LIMIT 6'
  );
  const perCity = await db.query(
    'SELECT ville AS label, COUNT(*) AS cnt FROM laboratoires GROUP BY ville ORDER BY cnt DESC LIMIT 6'
  );
  const rev = await db.query(
    "SELECT COALESCE(SUM(i.prix), 0) AS c FROM rendez_vous_analyses i JOIN rendez_vous r ON r.id_rdv = i.id_rdv WHERE r.statut = 'confirmé'"
  );
  const totalAppts = await one('SELECT COUNT(*) AS c FROM rendez_vous');
  const cancelled = await byStatus('annulé');
  const refused = await byStatus('refusé');
  const m = uMeta();
  const patientsCount = m.hasIdRole
    ? await one("SELECT COUNT(*) AS c FROM utilisateurs u JOIN roles rl ON rl.id = u.id_role WHERE LOWER(rl.nom) = 'patient'")
    : await one("SELECT COUNT(*) AS c FROM utilisateurs WHERE role = 'patient'");
  return {
    totals: {
      patients: patientsCount,
      appointments: totalAppts,
      pending: await byStatus('en attente'),
      confirmed: await byStatus('confirmé'),
      refused,
      cancelled,
      cancellationRate: totalAppts > 0 ? Math.round((cancelled * 100) / totalAppts) : 0,
      labs: await one('SELECT COUNT(*) AS c FROM laboratoires'),
      analyses: await one('SELECT COUNT(*) AS c FROM analyses'),
      today: await one("SELECT COUNT(*) AS c FROM rendez_vous WHERE date_rdv = ? AND statut NOT IN ('annulé', 'refusé')", [today]),
      revenue: Math.round(Number(rev[0].c) * 100) / 100
    },
    perDayMap: Object.fromEntries(perDayRows.map((r) => [r.d, Number(r.c)])),
    perLab: perLab.map((r) => ({ label: r.label, count: Number(r.cnt) })),
    perExam: perExam.map((r) => ({ label: r.label, count: Number(r.cnt) })),
    perCity: perCity.map((r) => ({ label: r.label, count: Number(r.cnt) }))
  };
}

/* ---------- Statistiques des résultats ---------- */
const arrondi = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;
const pourcent = (part, total) => (total ? arrondi((part * 100) / total) : null);

/* Filtres reçus dans l'adresse : période (date du prélèvement), analyse, médecin */
function filtresResultats(q) {
  const jour = (v, nom) => {
    if (!v) return '';
    const d = parseDateOnly(String(v));
    if (!d) throw httpError(400, `${nom} invalide.`);
    return d.str;
  };
  const f = { du: jour(q.du, 'Date de début'), au: jour(q.au, 'Date de fin'), analyse: String(q.analyse || '').trim(), medecin: String(q.medecin || '').trim() };
  if (f.du && f.au && f.du > f.au) throw httpError(400, 'La date de début doit précéder la date de fin.');
  if (f.analyse.length > 120 || f.medecin.length > 100) throw httpError(400, 'Filtre trop long.');
  return f;
}

function compter(liste, cle) {
  const m = new Map();
  liste.forEach((r) => m.set(cle(r), (m.get(cle(r)) || 0) + 1));
  return [...m].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

async function statsResultats(query = {}) {
  const f = filtresResultats(query);
  const [tous, mesures] = await Promise.all([ResultatModel.listAdmin(), ResultatModel.mesures()]);
  const liste = tous.filter((r) => (!f.du || r.dateAnalyse >= f.du) && (!f.au || r.dateAnalyse <= f.au)
    && (!f.analyse || r.analyse === f.analyse) && (!f.medecin || r.medecin === f.medecin));
  const ids = new Set(liste.map((r) => r.id));
  const valeurs = mesures.filter((v) => ids.has(v.resultatId));
  const avecValeurs = new Set(valeurs.map((v) => v.resultatId));
  const etats = compter(valeurs, V.etat), nbEtat = (e) => (etats.find((x) => x.label === e) || { count: 0 }).count;
  const horsNorme = valeurs.filter((v) => V.etat(v) !== 'normal');
  const parStatut = (s) => liste.filter((r) => r.statut === s).length;
  const valides = liste.filter((r) => r.valideLe && r.valideLe >= r.creeLe);
  const minutes = valides.reduce((s, r) => s + (Date.parse(r.valideLe) - Date.parse(r.creeLe)), 0) / 60000;
  const anormaux = liste.filter((r) => r.horsNorme).length;
  const unique = (cle) => [...new Set(tous.map((r) => r[cle]))].sort((a, b) => a.localeCompare(b));
  return {
    filtres: { analyses: unique('analyse'), medecins: unique('medecin') },
    total: liste.length,
    statuts: { brouillon: parStatut('brouillon'), valide: parStatut('valide'), publie: parStatut('publie') },
    delaiMinutes: valides.length ? arrondi(minutes / valides.length) : null,
    valides: valides.length,
    anormal: { anormaux, total: avecValeurs.size, taux: pourcent(anormaux, avecValeurs.size) },
    parMois: compter(liste, (r) => r.dateAnalyse.slice(0, 7)).sort((a, b) => a.label.localeCompare(b.label)).slice(-12),
    valeurs: { normal: nbEtat('normal'), anormal: nbEtat('anormal'), critique: nbEtat('critique') },
    /* Paramètres le plus souvent hors norme : nombre de mesures concernées sur le total */
    horsNormeParParametre: compter(horsNorme, (v) => v.parametre).slice(0, 6).map((x) => ({ ...x, total: valeurs.filter((v) => v.parametre === x.label).length })),
    critiquesAConfirmer: liste.filter((r) => r.critique && !r.critiqueConfirmee && r.statut !== 'publie').map((r) => ({
      id: r.id, titre: r.titre, patient: r.patient, valeurs: valeurs.filter((v) => v.resultatId === r.id && V.etat(v) === 'critique').map((v) => `${v.parametre} : ${V.nb(v.valeur)} ${v.unite}`.trim())
    })),
    parMedecin: compter(valides, (r) => r.medecin).slice(0, 8),
    patientsASuivre: ResultatModel.series(valeurs.filter((v) => v.publie)).filter((s) => s.prevision.risque !== 'aucun')
      .map((s) => ({ patientId: s.patientId, patient: s.patient, parametre: s.parametre, risque: s.prevision.risque, message: s.prevision.message }))
      .sort((a, b) => a.risque.localeCompare(b.risque)).slice(0, 10)
  };
}

/* Place de chaque valeur d'un résultat parmi toutes les valeurs publiées du même paramètre et de la même unité */
async function statsResultat(id) {
  const mesures = await ResultatModel.mesures();
  return mesures.filter((v) => v.resultatId === id).map((v) => {
    const groupe = mesures.filter((m) => m.publie && normText(m.parametre) === normText(v.parametre) && normText(m.unite) === normText(v.unite));
    const xs = groupe.map((m) => m.valeur).sort((a, b) => a - b), n = xs.length;
    const base = { parametre: v.parametre, unite: v.unite, effectif: n, patients: new Set(groupe.map((m) => m.patientId)).size };
    if (!n) return base;
    const moyenne = xs.reduce((s, x) => s + x, 0) / n, milieu = Math.floor(n / 2);
    const rang = xs.filter((x) => x < v.valeur).length + xs.filter((x) => x === v.valeur).length / 2;
    return {
      ...base, moyenne: arrondi(moyenne, 3), mediane: arrondi(n % 2 ? xs[milieu] : (xs[milieu - 1] + xs[milieu]) / 2, 3), min: xs[0], max: xs[n - 1],
      ecartType: arrondi(Math.sqrt(xs.reduce((s, x) => s + (x - moyenne) ** 2, 0) / n), 3), centile: Math.round((rang * 100) / n),
      tauxHorsNorme: pourcent(groupe.filter((m) => V.etat(m) !== 'normal').length, n)
    };
  });
}

/* Synthèse des frais, à partir de PaiementModel.lister() */
function statsPaiements(paiements) {
  const groupe = (etat) => {
    const l = paiements.filter((p) => p.etat === etat);
    return { nombre: l.length, montant: arrondi(l.reduce((s, p) => s + p.montant, 0), 2) };
  };
  const paye = groupe('paye'), impaye = groupe('impaye'), mois = new Map();
  paiements.filter((p) => p.payeLe).forEach((p) => {
    const m = localDateStr(new Date(p.payeLe)).slice(0, 7);
    mois.set(m, arrondi((mois.get(m) || 0) + p.montant, 2));
  });
  return {
    paye, impaye, facturer: groupe('facturer'), recouvrement: pourcent(paye.montant, paye.montant + impaye.montant),
    panierMoyen: paye.nombre ? arrondi(paye.montant / paye.nombre, 2) : null,
    parMois: [...mois].map(([label, count]) => ({ label, count })).sort((a, b) => a.label.localeCompare(b.label)).slice(-12)
  };
}

module.exports = { stats, statsResultats, statsResultat, statsPaiements };
