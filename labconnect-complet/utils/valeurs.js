/* ============================================================
   LabConnect – Règles médicales pures sur les valeurs mesurées
   (état, niveau, contrôle qualité, projection). Aucun accès à la base.
   Une valeur : { parametre, valeur, unite, refMin, refMax, critiqueMin, critiqueMax }
   ============================================================ */
'use strict';

const { httpError, normText } = require('./helpers');

const MAX_VALEURS = 20;

const nb = (v) => String(Math.round(Number(v) * 1000) / 1000).replace('.', ',');
const dinars = (v) => `${Number(v).toFixed(2).replace('.', ',')} DT`;
const dateFr = (iso) => String(iso).slice(0, 10).split('-').reverse().join('/');
const joursEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const ajouterJours = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const arrondi = (v, d = 3) => Number(v.toFixed(d));

/* ---------- État d'une valeur ---------- */

/* 'normal', 'anormal' (hors référence) ou 'critique'. Sans seuil critique saisi, une valeur est critique
   au-delà de 50 % de la largeur de l'intervalle de référence. */
function etat(v) {
  let { critiqueMin: cMin, critiqueMax: cMax } = v;
  if (v.refMin !== null && v.refMax !== null) {
    const marge = (v.refMax - v.refMin) * 0.5;
    cMin ??= v.refMin - marge;
    cMax ??= v.refMax + marge;
  }
  if ((cMin !== null && v.valeur < cMin) || (cMax !== null && v.valeur > cMax)) return 'critique';
  if ((v.refMin !== null && v.valeur < v.refMin) || (v.refMax !== null && v.valeur > v.refMax)) return 'anormal';
  return 'normal';
}

/* 'faible', 'eleve' ou 'normal' */
function niveau(v) {
  if ([v.refMin, v.critiqueMin].some((b) => b !== null && v.valeur < b)) return 'faible';
  if ([v.refMax, v.critiqueMax].some((b) => b !== null && v.valeur > b)) return 'eleve';
  return 'normal';
}

const ecart = (x, min, max) => (min !== null && x < min ? min - x : max !== null && x > max ? x - max : 0);

/* Comparaison avec la mesure précédente du même paramètre */
function comparer(v, avant) {
  if (!avant) return null;
  const difference = arrondi(v.valeur - avant.valeur);
  const e1 = ecart(v.valeur, v.refMin, v.refMax);
  const e0 = ecart(avant.valeur, v.refMin, v.refMax);
  return {
    resultatId: avant.resultatId, date: avant.date, valeur: avant.valeur, etat: etat(avant), niveau: niveau(avant),
    variation: difference,
    variationPct: Math.abs(avant.valeur) > 1e-9 ? arrondi((difference / Math.abs(avant.valeur)) * 100, 1) : null,
    evaluation: e1 < e0 - 1e-9 ? 'amelioration' : e1 > e0 + 1e-9 ? 'degradation' : 'stable'
  };
}

/* ---------- Validation d'une saisie ---------- */
function nombre(brut, nom, requis) {
  if (brut === null || brut === undefined || String(brut).trim() === '') {
    if (requis) throw httpError(400, `${nom} est obligatoire.`);
    return null;
  }
  const n = typeof brut === 'number' ? brut : Number(String(brut).trim().replace(',', '.'));
  if (!Number.isFinite(n)) throw httpError(400, `${nom} doit être un nombre.`);
  if (Math.abs(n) > 1000000) throw httpError(400, `${nom} est hors limites.`);
  return n;
}

function validerValeurs(brut) {
  if (brut === undefined || brut === null) return [];
  if (!Array.isArray(brut)) throw httpError(400, 'Les valeurs mesurées sont invalides.');
  if (brut.length > MAX_VALEURS) throw httpError(400, `Un résultat contient au maximum ${MAX_VALEURS} valeurs mesurées.`);
  const vus = new Set();
  return brut.map((l) => {
    const ligne = l && typeof l === 'object' ? l : {};
    const parametre = String(ligne.parametre || '').trim();
    if (parametre.length < 2 || parametre.length > 80) throw httpError(400, 'Le paramètre doit contenir de 2 à 80 caractères.');
    if (vus.has(normText(parametre))) throw httpError(400, `Le paramètre « ${parametre} » est saisi deux fois.`);
    vus.add(normText(parametre));
    const unite = String(ligne.unite || '').trim();
    if (unite.length > 20) throw httpError(400, 'L’unité est limitée à 20 caractères.');
    const v = {
      parametre, unite,
      valeur: nombre(ligne.valeur, `La valeur de « ${parametre} »`, true),
      refMin: nombre(ligne.refMin, 'La référence minimale', false),
      refMax: nombre(ligne.refMax, 'La référence maximale', false),
      critiqueMin: nombre(ligne.critiqueMin, 'Le seuil critique bas', false),
      critiqueMax: nombre(ligne.critiqueMax, 'Le seuil critique haut', false)
    };
    if (v.refMin !== null && v.refMax !== null && v.refMin > v.refMax) throw httpError(400, `${parametre} : la référence minimale dépasse la maximale.`);
    if (v.critiqueMin !== null && v.critiqueMax !== null && v.critiqueMin > v.critiqueMax) throw httpError(400, `${parametre} : le seuil critique bas dépasse le seuil haut.`);
    return v;
  });
}

/* ---------- Projection à 90 jours (régression linéaire) : indicative, jamais un diagnostic ---------- */
const HORIZON_JOURS = 90, MIN_POINTS = 3, MIN_JOURS = 30;

function prevision(points, refMin, refMax, parametre, unite) {
  const n = points.length;
  const indisponible = (message) => ({ disponible: false, nbPoints: n, risque: 'aucun', message });
  if (n < MIN_POINTS) return indisponible(`Au moins ${MIN_POINTS} mesures sont nécessaires pour estimer une tendance.`);
  const xs = points.map((p) => joursEntre(points[0].date, p.date));
  const ys = points.map((p) => p.valeur);
  const dernierX = xs[n - 1], dernier = ys[n - 1];
  if (dernierX < MIN_JOURS) return indisponible(`Les mesures sont trop rapprochées (moins de ${MIN_JOURS} jours) pour estimer une tendance.`);

  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, tot = 0, res = 0;
  xs.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[i] - my); });
  const pente = sxx > 0 ? sxy / sxx : 0, origine = my - pente * mx;
  xs.forEach((x, i) => { tot += (ys[i] - my) ** 2; res += (ys[i] - (origine + pente * x)) ** 2; });
  const r2 = tot > 1e-12 ? Math.max(0, 1 - res / tot) : 1;

  const prevue = origine + pente * (dernierX + HORIZON_JOURS);
  const echelle = refMin !== null && refMax !== null && refMax > refMin ? refMax - refMin : Math.max(Math.abs(my), 1e-9);
  const sens = Math.abs(pente * HORIZON_JOURS) < 0.05 * echelle ? 'stable' : pente > 0 ? 'hausse' : 'baisse';
  const u = unite ? ` ${unite}` : '';
  const environ = `(environ ${nb(prevue)}${u} dans ${HORIZON_JOURS} jours)`;
  const haut = refMax !== null && dernier > refMax, bas = refMin !== null && dernier < refMin;
  const prevuHaut = refMax !== null && prevue > refMax, prevuBas = refMin !== null && prevue < refMin;

  let risque = 'aucun', dateFranchissement = null;
  let message = `${parametre} reste stable : aucune évolution significative n’est attendue.`;
  if (sens !== 'stable') {
    const verbe = sens === 'hausse' ? 'augmente' : 'diminue';
    if (haut || bas) {
      const position = haut ? 'au-dessus' : 'en dessous';
      const aggrave = (haut && pente > 0) || (bas && pente < 0);
      risque = aggrave ? 'alerte' : 'surveillance';
      message = aggrave
        ? `${parametre} est déjà ${position} de la référence et continue de s’en éloigner ${environ}.`
        : `${parametre} est ${position} de la référence mais tend à s’en rapprocher ${environ}.`;
    } else if (prevuHaut || prevuBas) {
      risque = 'alerte';
      const seuil = prevuHaut ? refMax : refMin;
      const jours = (seuil - origine) / pente;
      if (jours > dernierX) dateFranchissement = ajouterJours(points[0].date, Math.round(jours));
      message = `${parametre} ${verbe} : selon la tendance, la valeur pourrait passer ${prevuHaut ? 'au-dessus de' : 'sous'} ${nb(seuil)}${u}`
        + `${dateFranchissement ? ` vers le ${dateFr(dateFranchissement)}` : ''} ${environ}.`;
    } else {
      const marge = 0.1 * echelle;
      const proche = (refMax !== null && prevue > refMax - marge) || (refMin !== null && prevue < refMin + marge);
      if (proche) risque = 'surveillance';
      message = proche
        ? `${parametre} ${verbe} et se rapproche d’une limite de la référence ${environ}.`
        : `${parametre} ${verbe} légèrement mais reste dans la référence ${environ}.`;
    }
  }
  return {
    disponible: true, nbPoints: n, sens, risque, message, pente30j: arrondi(pente * 30, 4), horizonJours: HORIZON_JOURS,
    dateHorizon: ajouterJours(points[n - 1].date, HORIZON_JOURS), valeurPrevue: arrondi(prevue), r2: arrondi(r2),
    fiabilite: r2 >= 0.8 ? 'bonne' : r2 >= 0.5 ? 'moyenne' : 'faible', dateFranchissement
  };
}

/* ---------- Contrôle qualité : fautes de saisie probables, à vérifier avant validation ---------- */
/* Variation maximale attendue entre deux analyses (en %) */
const DELTA = { glycemie: 40, hemoglobine: 20, creatinine: 50, cholesterol: 30, ldl: 35, hdl: 35, triglycer: 60, tsh: 100, plaquette: 50, leucocyte: 60, ferritine: 60 };
const DELTA_DEFAUT = 50;
/* Limites physiologiquement possibles : [min, max, unité] */
const PLAUSIBLE = {
  glycemie: [0.2, 8, 'g/L'], hemoglobine: [3, 25, 'g/dL'], cholesterol: [0.5, 8, 'g/L'], ldl: [0.1, 6, 'g/L'], hdl: [0.1, 3, 'g/L'],
  triglycer: [0.1, 30, 'g/L'], creatinine: [1, 150, 'mg/L'], tsh: [0.001, 150, 'mUI/L']
};
const regle = (table, parametre) => {
  const cle = Object.keys(table).find((mot) => normText(parametre).includes(mot));
  return cle ? table[cle] : null;
};
const memeUnite = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* Alertes d'une valeur, comparée à la mesure précédente du même patient ({ …valeur, date }) */
function controler(v, date, avant) {
  const alertes = [];
  const ajouter = (type, gravite, message) => alertes.push({ type, gravite, parametre: v.parametre, message });
  const p = regle(PLAUSIBLE, v.parametre);
  if (p && memeUnite(v.unite, p[2]) && (v.valeur < p[0] || v.valeur > p[1])) {
    ajouter('improbable', 'haute', `${v.parametre} = ${nb(v.valeur)} ${v.unite} : valeur improbable (attendu entre ${nb(p[0])} et ${nb(p[1])} ${p[2]}). Vérifiez la saisie ou l’unité.`);
  }
  if (!avant) return alertes;
  if (!memeUnite(avant.unite, v.unite)) {
    ajouter('unite', 'haute', `${v.parametre} : unité « ${v.unite} » différente de l’analyse précédente (« ${avant.unite} »). Risque d’erreur de conversion.`);
    return alertes;
  }
  if (avant.refMin !== v.refMin || avant.refMax !== v.refMax) {
    ajouter('reference', 'moyenne', `${v.parametre} : intervalle de référence différent de l’analyse précédente. Vérifiez la méthode ou la saisie.`);
  }
  const jours = joursEntre(avant.date, date);
  if (jours <= 365 && avant.valeur !== 0) {
    const variation = ((v.valeur - avant.valeur) / Math.abs(avant.valeur)) * 100;
    const seuil = regle(DELTA, v.parametre) || DELTA_DEFAUT;
    if (Math.abs(variation) > seuil) {
      ajouter('delta', Math.abs(variation) > 2 * seuil ? 'haute' : 'moyenne',
        `${v.parametre} : ${nb(avant.valeur)} → ${nb(v.valeur)} ${v.unite} (${variation > 0 ? '+' : ''}${Math.round(variation)} % en ${jours} j, seuil ± ${seuil} %). Vérifiez l’échantillon et l’identité du patient.`);
    }
  }
  return alertes;
}

/* ---------- Ordre de traitement : plus le score est haut, plus le dossier est urgent ---------- */
function priorite({ ouvert, critique, critiqueConfirmee, horsNorme, alertes, creeLe }) {
  if (!ouvert) return { score: 0, raisons: [] };
  const raisons = [];
  let score = 0;
  if (critique && !critiqueConfirmee) { score += 100; raisons.push('valeur critique à confirmer'); }
  if (alertes.length) { score += alertes.reduce((s, a) => s + (a.gravite === 'haute' ? 50 : 20), 0); raisons.push(`${alertes.length} alerte(s) qualité`); }
  if (horsNorme) { score += 10 * horsNorme; raisons.push(`${horsNorme} valeur(s) hors norme`); }
  const jours = Math.max(0, Math.floor((Date.now() - Date.parse(creeLe)) / 86400000));
  score += Math.min(60, 3 * jours);
  if (jours >= 2) raisons.push(`en attente depuis ${jours} j`);
  return { score, raisons };
}

/* ---------- Compte rendu proposé à partir des valeurs (le médecin le relit et le modifie) ---------- */
function compteRendu(valeurs) {
  const noms = (l) => l.map((v) => v.parametre).join(', ');
  const lignes = valeurs.map((v) => {
    const ref = v.refMin !== null && v.refMax !== null ? ` (référence ${nb(v.refMin)} – ${nb(v.refMax)})` : '';
    const e = etat(v), sens = niveau(v) === 'faible' ? 'faible' : 'élevé';
    return `• ${v.parametre} : ${nb(v.valeur)}${v.unite ? ` ${v.unite}` : ''}${ref} – ${e === 'normal' ? 'normal' : e === 'critique' ? `critique, ${sens}` : sens}.`;
  });
  const critiques = valeurs.filter((v) => etat(v) === 'critique'), hors = valeurs.filter((v) => etat(v) !== 'normal');
  lignes.push('', critiques.length ? `Conclusion : valeur(s) critique(s) (${noms(critiques)}). Contacter le patient sans délai.`
    : hors.length ? `Conclusion : ${noms(hors)} hors de la référence. Contrôle conseillé.` : 'Conclusion : toutes les valeurs sont dans la référence.');
  return lignes.join('\n');
}

module.exports = { nb, dinars, dateFr, etat, niveau, comparer, validerValeurs, prevision, controler, priorite, compteRendu };
