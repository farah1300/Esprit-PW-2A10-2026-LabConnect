/* ============================================================
   LabConnect – Modèle Médecins (`medecins`)
   Un résultat garde le nom du médecin en texte : retirer un médecin de la liste ne change aucun résultat.
   ============================================================ */
'use strict';

const db = require('../config/database');
const { httpError, normText } = require('../utils/helpers');

/* Médecins enregistrés, plus ceux déjà cités dans un résultat (id null), avec leur nombre de résultats */
async function lister() {
  const [medecins, cites] = await Promise.all([
    db.query('SELECT id_medecin, nom, specialite FROM medecins'), db.query('SELECT nom, COUNT(*) AS c FROM (SELECT medecin AS nom FROM resultats UNION ALL SELECT medecin AS nom FROM corrections_resultat) cites GROUP BY nom')
  ]);
  const map = new Map(medecins.map((m) => [normText(m.nom), { id: m.id_medecin, nom: m.nom, specialite: m.specialite, resultats: 0 }]));
  for (const x of cites) {
    const m = map.get(normText(x.nom)) || { id: null, nom: x.nom, specialite: '', resultats: 0 };
    m.resultats += Number(x.c);
    map.set(normText(x.nom), m);
  }
  return [...map.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

async function creer(d) {
  const nom = String(d.nom || '').trim().replace(/\s+/g, ' '), specialite = String(d.specialite || '').trim();
  if (!/^[\p{L}.' -]{3,100}$/u.test(nom)) throw httpError(400, 'Le nom doit contenir de 3 à 100 lettres (exemple : Dr Leila Trabelsi).');
  if (specialite.length > 100) throw httpError(400, 'La spécialité est limitée à 100 caractères.');
  const existant = (await lister()).find((m) => normText(m.nom) === normText(nom));
  if (existant && existant.id) throw httpError(409, 'Ce médecin est déjà dans la liste.');
  try {
    /* Un médecin déjà cité dans un résultat garde exactement le même nom */
    const r = await db.exec('INSERT INTO medecins (nom, specialite) VALUES (?, ?)', [existant ? existant.nom : nom, specialite]);
    return { id: r.insertId, nom: existant ? existant.nom : nom, specialite };
  } catch (e) {
    if (db.isDuplicate(e)) throw httpError(409, 'Ce médecin est déjà dans la liste.');
    throw e;
  }
}

async function supprimer(id) {
  const m = (await lister()).find((x) => x.id === id);
  if (!m) throw httpError(404, 'Médecin introuvable.');
  if (m.resultats) throw httpError(409, 'Ce médecin a des résultats : il reste dans la liste.');
  await db.exec('DELETE FROM medecins WHERE id_medecin = ?', [id]);
  return m.nom;
}

module.exports = { lister, creer, supprimer };
