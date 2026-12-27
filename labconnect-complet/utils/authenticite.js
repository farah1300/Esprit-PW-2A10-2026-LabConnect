/* ============================================================
   LabConnect – Code d'authenticité des PDF de résultats
   HMAC du contenu publié avec la clé du serveur : un PDF modifié, ou remplacé par une correction, est refusé.
   ============================================================ */
'use strict';

const { sign, safeEq } = require('./crypto');

/* r : ligne de ResultatModel.lire() ; valeurs : ResultatModel.valeursDe() */
function code(r, valeurs) {
  const lignes = valeurs.map((v) => [v.parametre, v.valeur, v.unite, v.refMin ?? '', v.refMax ?? ''].join('|'));
  const contenu = ['LC1', r.id_resultat, r.id_rdv, r.publie_le, r.titre, r.medecin, r.compte_rendu, ...lignes].join('\n');
  return sign(contenu).slice(0, 24).toUpperCase();
}
const formater = (c) => c.match(/.{4}/g).join('-');
const nettoyer = (c) => String(c || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
const verifier = (attendu, recu) => safeEq(attendu, nettoyer(recu));
/* « Amine Ben Salah » → « A. B. S. » : la page publique ne révèle pas l'identité du patient */
const initiales = (nom) => String(nom || '').trim().split(/\s+/).map((m) => `${m.charAt(0).toUpperCase()}.`).join(' ');

module.exports = { code, formater, verifier, initiales };
