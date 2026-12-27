/* ============================================================
   LabConnect – PDF signé d'un résultat, sans bibliothèque
   En-tête, patient, tableau des valeurs, compte rendu, signature du médecin, code d'authenticité et QR code.
   ============================================================ */
'use strict';

const Qr = require('./qr');
const { nb, dateFr } = require('./valeurs');

const L = 595, H = 842, M = 42, BAS = 78;
const VIOLET = [0.290, 0.118, 0.337], GRIS = [0.40, 0.36, 0.43], NOIR = [0.12, 0.09, 0.14], BLANC = [1, 1, 1], LILAS = [0.87, 0.80, 0.91], TRAIT = [0.86, 0.80, 0.89];

/* Largeurs Helvetica (1/1000 em), caractères 32 à 126 : normal puis gras */
const LARGEURS = [
  [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
    278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
    611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
    556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584
  ],
  [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
    333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
    611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
    611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584
  ]
];

/* ---------- Texte : encodage Windows-1252 des polices PDF standard ---------- */
const CP1252 = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‹': 0x8B, 'Œ': 0x8C, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '›': 0x9B, 'œ': 0x9C };
const octets = (t) => [...String(t).normalize('NFC')].filter((c) => c >= ' ')
  .map((c) => CP1252[c] || (c.charCodeAt(0) <= 0x7E || (c.charCodeAt(0) >= 0xA0 && c.charCodeAt(0) <= 0xFF && c.length === 1) ? c.charCodeAt(0) : 0x3F));
const hex = (t) => Buffer.from(octets(t)).toString('hex');
const f = (v) => String(Math.round(v * 1000) / 1000);
const rgb = (c, trait) => `${c.map(f).join(' ')} ${trait ? 'RG' : 'rg'}\n`;

function largeur(texte, gras, taille) {
  return octets(texte).reduce((s, c) => s + (c <= 126 ? LARGEURS[gras ? 1 : 0][c - 32]
    : c === 0x97 ? 1000 : c >= 0xC0 && c <= 0xDF ? 700 : c === 0xB7 || c === 0xA0 ? 278 : 556), 0) * taille / 1000;
}

/* Lignes ne dépassant pas max points ; les paragraphes sont conservés */
function couper(texte, taille, max, gras = false) {
  const lignes = [];
  for (const paragraphe of String(texte).split(/\r?\n/)) {
    let courante = '';
    for (let mot of paragraphe.trim().split(/\s+/)) {
      while (largeur(mot, gras, taille) > max) {
        if (courante) { lignes.push(courante); courante = ''; }
        const n = Math.max(1, Math.floor(mot.length * max / largeur(mot, gras, taille)));
        lignes.push(mot.slice(0, n));
        mot = mot.slice(n);
      }
      const essai = courante ? `${courante} ${mot}` : mot;
      if (courante && largeur(essai, gras, taille) > max) { lignes.push(courante); courante = mot; } else courante = essai;
    }
    lignes.push(courante);
  }
  return lignes;
}

const jourHeure = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' à') : '—');
const jour = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');

function etatTexte(v) {
  const sens = v.niveau === 'eleve' ? 'élevé' : 'faible';
  if (v.etat === 'critique') return [`Critique ${sens}`, [0.65, 0.17, 0.12]];
  if (v.etat === 'anormal') return [v.niveau === 'eleve' ? 'Élevé' : 'Faible', [0.62, 0.38, 0]];
  return ['Normal', [0.12, 0.45, 0.27]];
}

/* r : ResultatModel.detail() ; code : code formaté ; url : adresse de vérification (QR code) */
function resultatPdf(r, { code, url }) {
  const numero = `Résultat n° ${String(r.id).padStart(4, '0')}`;
  const pages = [];
  let flux = '', y = 0;

  /* police : 1 normal, 2 gras, 3 italique, 4 Courier gras ; align : 'g', 'd' (droite) ou 'c' (centre) */
  const ecrire = (x, yy, t, { police = 1, taille = 10, couleur = NOIR, align = 'g' } = {}) => {
    const w = align === 'g' ? 0 : largeur(t, police === 2, taille) / (align === 'c' ? 2 : 1);
    flux += `BT /F${police} ${f(taille)} Tf ${rgb(couleur)}${f(x - w)} ${f(yy)} Td <${hex(t)}> Tj ET\n`;
  };
  const rect = (x, yy, w, h, c) => { flux += `${rgb(c)}${f(x)} ${f(yy)} ${f(w)} ${f(h)} re f\n`; };
  const ligne = (x1, yy, x2, c = TRAIT, e = 0.6) => { flux += `${rgb(c, true)}${e} w ${f(x1)} ${f(yy)} m ${f(x2)} ${f(yy)} l S\n`; };

  const entete = (premiere) => {
    if (premiere) {
      rect(0, H - 86, L, 86, VIOLET);
      ecrire(M, H - 44, 'LabConnect', { police: 2, taille: 25, couleur: BLANC });
      ecrire(M, H - 63, 'Compte rendu de résultats d’analyses médicales', { couleur: LILAS });
      ecrire(L - M, H - 40, numero, { police: 2, taille: 12, couleur: BLANC, align: 'd' });
      ecrire(L - M, H - 57, `Édité le ${jourHeure(new Date().toISOString())}`, { taille: 9, couleur: LILAS, align: 'd' });
      y = H - 110;
    } else {
      rect(0, H - 40, L, 40, VIOLET);
      ecrire(M, H - 25, 'LabConnect', { police: 2, taille: 13, couleur: BLANC });
      ecrire(L - M, H - 25, `${numero} · ${r.patient}`, { taille: 9, couleur: BLANC, align: 'd' });
      y = H - 68;
    }
  };
  const nouvellePage = () => { pages.push(flux); flux = ''; entete(false); };
  const assurer = (h) => { if (y - h < BAS) nouvellePage(); };
  const titre = (t, taille = 12) => {
    couper(t, taille, L - 2 * M, true).forEach((l) => { assurer(40); ecrire(M, y - taille, l, { police: 2, taille, couleur: VIOLET }); y -= taille + 4; });
    y -= 6;
  };

  /* Patient et analyse */
  entete(true);
  rect(M, y - 98, L - 2 * M, 98, [0.973, 0.957, 0.980]);
  rect(M, y - 98, 4, 98, VIOLET);
  [[M + 18, 'PATIENT', r.patient, 'E-MAIL', r.patientEmail], [M + 270, 'ANALYSE', r.analyse, 'DATE DU PRÉLÈVEMENT', dateFr(r.dateAnalyse)]].forEach(([x, e1, v1, e2, v2]) => {
    ecrire(x, y - 20, e1, { police: 2, taille: 7.5, couleur: GRIS });
    ecrire(x, y - 33, couper(v1, 11, 225, true)[0], { police: 2, taille: 11 });
    ecrire(x, y - 60, e2, { police: 2, taille: 7.5, couleur: GRIS });
    ecrire(x, y - 73, couper(v2, 10, 225)[0]);
  });
  y -= 116;
  couper(`${r.labo}   ·   Médecin responsable : ${r.medecin}   ·   Publié le ${jour(r.publieLe)}`, 9, L - 2 * M)
    .forEach((l) => { ecrire(M, y - 9, l, { taille: 9, couleur: GRIS }); y -= 13; });
  y -= 14;
  titre(r.titre, 14);

  /* Valeurs mesurées */
  if (r.valeurs.length) {
    titre('Résultats mesurés');
    const cols = [0, 120, 200, 295, 377, 439].map((c) => M + 8 + c);
    const enteteTableau = () => {
      rect(M, y - 20, L - 2 * M, 20, [0.933, 0.898, 0.949]);
      ['Paramètre', 'Résultat', 'Référence', 'État', 'Précédent', 'Variation'].forEach((t, i) => ecrire(cols[i], y - 14, t, { police: 2, taille: 8.5, couleur: VIOLET }));
      y -= 20;
    };
    assurer(60);
    enteteTableau();
    r.valeurs.forEach((v, i) => {
      if (y - 22 < BAS) { nouvellePage(); enteteTableau(); }
      if (i % 2) rect(M, y - 22, L - 2 * M, 22, [0.985, 0.975, 0.99]);
      const u = v.unite ? ` ${v.unite}` : '', p = v.precedent, [etat, couleur] = etatTexte(v), b = y - 15;
      const ref = v.refMin !== null && v.refMax !== null ? `${nb(v.refMin)} – ${nb(v.refMax)}` : v.refMin !== null ? `min ${nb(v.refMin)}` : v.refMax !== null ? `max ${nb(v.refMax)}` : '—';
      const signe = p && p.variation > 0 ? '+' : '';
      ecrire(cols[0], b, v.parametre.length > 22 ? `${v.parametre.slice(0, 21)}…` : v.parametre, { police: 2, taille: 9 });
      ecrire(cols[1], b, nb(v.valeur) + u, { police: 2, taille: 9.5 });
      ecrire(cols[2], b, ref, { taille: 8.5, couleur: GRIS });
      rect(cols[3], b - 0.5, 5, 5, couleur);
      ecrire(cols[3] + 9, b, etat, { police: 2, taille: 8.5, couleur });
      ecrire(cols[4], b, p ? nb(p.valeur) : '—', { taille: 8.5, couleur: GRIS });
      ecrire(cols[5], b, p ? `${signe}${nb(p.variation)}${p.variationPct !== null ? ` (${signe}${nb(p.variationPct)} %)` : ''}` : '—', { taille: 8, couleur: GRIS });
      ligne(M, y - 22, L - M);
      y -= 22;
    });
    y -= 8;
    couper('Les valeurs de référence sont indicatives. Seul le médecin peut interpréter ces résultats. « Précédent » : mesure précédente du même paramètre dans le dossier du patient.', 7.5, L - 2 * M)
      .forEach((l) => { assurer(12); ecrire(M, y - 8, l, { police: 3, taille: 7.5, couleur: GRIS }); y -= 11; });
    y -= 14;
  }

  /* Compte rendu */
  titre('Compte rendu du médecin');
  couper(r.compteRendu, 10, L - 2 * M).forEach((l) => { assurer(16); if (l) ecrire(M, y - 10, l); y -= 14.5; });
  y -= 16;

  /* Signature et QR code */
  const cadre = 176, x = M + 16;
  assurer(cadre + 26);
  titre('Validation et signature électronique');
  flux += `${rgb([0.78, 0.68, 0.83], true)}0.8 w ${M} ${f(y - cadre)} ${L - 2 * M} ${cadre} re S\n`;
  ecrire(x, y - 22, 'SIGNÉ ÉLECTRONIQUEMENT PAR', { police: 2, taille: 7.5, couleur: GRIS });
  ecrire(x, y - 46, couper(r.medecin, 17, 300)[0], { police: 3, taille: 17, couleur: VIOLET });
  ligne(x, y - 52, x + 210, VIOLET, 0.9);
  ecrire(x, y - 72, `Validé le ${jourHeure(r.valideLe)}`, { taille: 8.5 });
  ecrire(x, y - 85, `Publié le ${jourHeure(r.publieLe)}`, { taille: 8.5 });
  ecrire(x, y - 106, 'CODE D’AUTHENTICITÉ', { police: 2, taille: 7.5, couleur: GRIS });
  ecrire(x, y - 120, code, { police: 4, taille: 10.5, couleur: VIOLET });
  const qr = Qr.matrice(url), module = Math.min(3, 125 / qr.length), taille = qr.length * module;
  const qx = L - M - 18 - taille, qy = y - 16 - taille;
  flux += rgb([0, 0, 0]);
  qr.forEach((l, i) => l.forEach((noir, c) => { if (noir) flux += `${f(qx + c * module)} ${f(qy + (qr.length - 1 - i) * module)} ${f(module)} ${f(module)} re\n`; }));
  flux += 'f\n';
  ecrire(qx + taille / 2, qy - 14, 'Scannez pour vérifier', { police: 2, taille: 7.5, couleur: GRIS, align: 'c' });
  ecrire(qx + taille / 2, qy - 23, 'l’authenticité du document', { taille: 7.5, couleur: GRIS, align: 'c' });
  pages.push(flux);

  /* Pieds de page */
  const contenus = pages.map((page, i) => {
    flux = '';
    ligne(M, 58, L - M);
    ecrire(M, 46, `LabConnect · Document confidentiel destiné au patient · ${numero} · Code ${code}`, { taille: 7.5, couleur: GRIS });
    ecrire(M, 35, 'Document signé électroniquement : son authenticité se vérifie avec le QR code de la dernière page.', { taille: 7.5, couleur: GRIS });
    ecrire(L - M, 46, `Page ${i + 1} / ${pages.length}`, { taille: 7.5, couleur: GRIS, align: 'd' });
    return page + flux;
  });

  /* Assemblage du fichier : tout le contenu est en ASCII, donc longueur en caractères = longueur en octets */
  const police = (nom, encodage = ' /Encoding /WinAnsiEncoding') => `<< /Type /Font /Subtype /Type1 /BaseFont /${nom}${encodage} >>`;
  const objets = ['<< /Type /Catalog /Pages 2 0 R >>', '', police('Helvetica'), police('Helvetica-Bold'), police('Helvetica-Oblique'), police('Courier-Bold')];
  const enfants = contenus.map((contenu) => {
    const n = objets.length + 1;
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${n + 1} 0 R >>`);
    objets.push(`<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`);
    return `${n} 0 R`;
  });
  objets[1] = `<< /Type /Pages /Kids [${enfants.join(' ')}] /Count ${enfants.length} >>`;
  objets.push(`<< /Title (LabConnect - Resultat ${r.id}) /Author (LabConnect) /Subject (Code ${code}) >>`);
  let pdf = '%PDF-1.4\n', table = '';
  objets.forEach((o, i) => { table += `${String(pdf.length).padStart(10, '0')} 00000 n \n`; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const debut = pdf.length, n = objets.length + 1;
  pdf += `xref\n0 ${n}\n0000000000 65535 f \n${table}trailer\n<< /Size ${n} /Root 1 0 R /Info ${n - 1} 0 R >>\nstartxref\n${debut}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

module.exports = { resultatPdf };
