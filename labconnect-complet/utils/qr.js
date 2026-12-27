/* ============================================================
   LabConnect – Générateur de QR Code, sans bibliothèque
   Mode octets (UTF-8), correction M, versions 1 à 10 (213 octets au maximum).
   ============================================================ */
'use strict';

/* version : [octets de correction par bloc, [[nombre de blocs, octets de données par bloc], …]] */
const BLOCS = {
  1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]],
  7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]]
};
const ALIGNEMENT = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
};
const capacite = (version) => BLOCS[version][1].reduce((s, [n, d]) => s + n * d, 0);
const grille = (n) => Array.from({ length: n }, () => Array(n).fill(false));

function choisirVersion(longueur) {
  for (let v = 1; v <= 10; v++) if (4 + (v <= 9 ? 8 : 16) + 8 * longueur <= capacite(v) * 8) return v;
  throw new RangeError('Texte trop long pour le QR code.');
}

function motsDonnees(octets, version) {
  const max = capacite(version), bits = [];
  const ajouter = (valeur, nb) => { for (let i = nb - 1; i >= 0; i--) bits.push((valeur >> i) & 1); };
  ajouter(0b0100, 4);
  ajouter(octets.length, version <= 9 ? 8 : 16);
  octets.forEach((o) => ajouter(o, 8));
  ajouter(0, Math.min(4, max * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const mots = [];
  for (let i = 0; i < bits.length; i += 8) mots.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xEC; mots.length < max; pad ^= 0xEC ^ 0x11) mots.push(pad);
  return mots;
}

/* ---------- Correction d'erreurs de Reed-Solomon ---------- */
function multiplier(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >> 7) * 0x11D); z ^= ((y >> i) & 1) * x; }
  return z;
}
function diviseur(degre) {
  const r = Array(degre).fill(0);
  r[degre - 1] = 1;
  let racine = 1;
  for (let i = 0; i < degre; i++) {
    for (let j = 0; j < degre; j++) { r[j] = multiplier(r[j], racine); if (j + 1 < degre) r[j] ^= r[j + 1]; }
    racine = multiplier(racine, 2);
  }
  return r;
}
function reste(donnees, div) {
  const r = Array(div.length).fill(0);
  for (const octet of donnees) {
    const facteur = octet ^ r.shift();
    r.push(0);
    div.forEach((c, i) => { r[i] ^= multiplier(c, facteur); });
  }
  return r;
}
function entrelacer(mots, version) {
  const [ec, groupes] = BLOCS[version], blocs = [], sortie = [];
  let position = 0;
  for (const [nombre, taille] of groupes) for (let i = 0; i < nombre; i++) { blocs.push(mots.slice(position, position + taille)); position += taille; }
  const div = diviseur(ec), corrections = blocs.map((b) => reste(b, div));
  for (let i = 0; i < Math.max(...blocs.map((b) => b.length)); i++) for (const b of blocs) if (i < b.length) sortie.push(b[i]);
  for (let i = 0; i < ec; i++) for (const c of corrections) sortie.push(c[i]);
  return sortie;
}

/* ---------- Dessin ---------- */
function dessinerFormat(m, masque, n, fonction = null) {
  let r = masque;                                  /* niveau M = 00 */
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
  const bits = ((masque << 10) | r) ^ 0x5412;
  const bit = (i) => ((bits >> i) & 1) === 1;
  const poser = (x, y, noir) => { m[y][x] = noir; if (fonction) fonction[y][x] = true; };
  for (let i = 0; i <= 5; i++) poser(8, i, bit(i));
  poser(8, 7, bit(6)); poser(8, 8, bit(7)); poser(7, 8, bit(8));
  for (let i = 9; i < 15; i++) poser(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) poser(n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) poser(8, n - 15 + i, bit(i));
  poser(8, n - 8, true);
}
function dessinerFonctions(m, f, version, n) {
  const fixer = (x, y, noir) => { m[y][x] = noir; f[y][x] = true; };
  for (let i = 0; i < n; i++) { fixer(6, i, i % 2 === 0); fixer(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < n && y >= 0 && y < n) fixer(x, y, d !== 2 && d !== 4);
    }
  }
  const pos = ALIGNEMENT[version], fin = pos.length - 1;
  pos.forEach((px, i) => pos.forEach((py, j) => {
    if ((i === 0 && (j === 0 || j === fin)) || (i === fin && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fixer(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  dessinerFormat(m, 0, n, f);
  if (version >= 7) {
    let r = version;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1F25);
    const bits = (version << 12) | r;
    for (let i = 0; i < 18; i++) {
      const noir = ((bits >> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3);
      fixer(a, b, noir); fixer(b, a, noir);
    }
  }
}
function placerDonnees(m, f, mots, n) {
  let i = 0;
  for (let droite = n - 1; droite >= 1; droite -= 2) {
    if (droite === 6) droite = 5;
    for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
      const x = droite - j, y = ((droite + 1) & 2) === 0 ? n - 1 - v : v;
      if (!f[y][x] && i < mots.length * 8) { m[y][x] = ((mots[i >> 3] >> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
}
const MASQUES = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];
function penalite(m, n) {
  let score = 0, noirs = 0;
  const colonnes = m[0].map((_, x) => m.map((l) => l[x]));
  for (const ligne of [...m, ...colonnes]) {
    let serie = 1;
    for (let i = 1; i < n; i++) {
      serie = ligne[i] === ligne[i - 1] ? serie + 1 : 1;
      if (serie === 5) score += 3; else if (serie > 5) score++;
    }
    const t = ligne.map((b) => (b ? '1' : '0')).join('');
    score += 40 * ((t.split('000010111010').length - 1) + (t.split('010111010000').length - 1));
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
  m.forEach((l) => l.forEach((b) => { if (b) noirs++; }));
  return score + Math.floor(Math.abs(noirs * 20 - n * n * 10) / (n * n)) * 10;
}

/* Matrice [ligne][colonne] ; true = module noir */
function matrice(texte) {
  const octets = [...Buffer.from(texte, 'utf8')];
  const version = choisirVersion(octets.length), n = 17 + 4 * version;
  const m = grille(n), f = grille(n);
  dessinerFonctions(m, f, version, n);
  placerDonnees(m, f, entrelacer(motsDonnees(octets, version), version), n);
  let meilleur = null, min = Infinity;
  MASQUES.forEach((masque, k) => {
    const essai = m.map((l, y) => l.map((b, x) => (f[y][x] ? b : b !== masque(x, y))));
    dessinerFormat(essai, k, n);
    const p = penalite(essai, n);
    if (p < min) { min = p; meilleur = essai; }
  });
  return meilleur;
}

/* Une chaîne de 0/1 par ligne : dessinée en SVG par le navigateur */
const lignes = (texte) => matrice(texte).map((l) => l.map((b) => (b ? '1' : '0')).join(''));

module.exports = { matrice, lignes };
