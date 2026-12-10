'use strict';

/* ============================================================
   LabConnect – Assistant résultats (espace patient)
   Le patient pose une question en français, à l'écrit ou à la voix
   (« ma glycémie est-elle normale ? », « combien je dois payer ? »),
   et l'assistant répond à partir de SES résultats.

   - Compréhension du langage : normalisation (accents, majuscules), détection
     d'intention par mots-clés pondérés, reconnaissance des paramètres avec
     synonymes et tolérance aux fautes (distance de Levenshtein).
   - Données : uniquement les API du patient connecté (cloisonnement côté serveur).
   - Voix : dictée (reconnaissance vocale du navigateur) et lecture des réponses.
   - Aucune donnée n'est envoyée à un service externe ; aucune réponse n'est un diagnostic.
   ============================================================ */
(() => {
  const racine = document.getElementById('lc-assistant');
  if (!racine) return;

  const base = '/api/resultats/patient';
  const etat = { rows: null, series: null, dernierParametre: null, ecoute: null };

  /* ---------- Outils texte ---------- */
  const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const nombre = (x) => Number(x).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const euros = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const date = (iso, opt = { day: '2-digit', month: 'long', year: 'numeric' }) => {
    const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
    return new Intl.DateTimeFormat('fr-FR', opt).format(new Date(a, m - 1, j));
  };
  const u = (s) => (s.unite ? ' ' + s.unite : '');

  function levenshtein(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[a.length][b.length];
  }

  /* ---------- Connaissances ---------- */
  const SYNONYMES = {
    glycemie: ['glycemie', 'glucose', 'sucre', 'diabete', 'glyc'],
    hemoglobine: ['hemoglobine', 'hb', 'anemie', 'globules rouges'],
    'cholesterol total': ['cholesterol total', 'cholesterol'],
    ldl: ['ldl', 'mauvais cholesterol'],
    hdl: ['hdl', 'bon cholesterol'],
    triglycerides: ['triglycerides', 'triglyceride', 'graisses'],
    tsh: ['tsh', 'thyroide'],
    creatinine: ['creatinine', 'reins', 'rein'],
    ferritine: ['ferritine', 'fer'],
    plaquettes: ['plaquettes', 'plaquette'],
    leucocytes: ['leucocytes', 'globules blancs']
  };
  const GLOSSAIRE = {
    glycemie: 'le taux de sucre dans le sang. Mesurée à jeun, elle aide à dépister le diabète.',
    hemoglobine: 'la protéine des globules rouges qui transporte l’oxygène. Un taux bas peut signaler une anémie.',
    'cholesterol total': 'l’ensemble des graisses de type cholestérol transportées dans le sang. En excès, il augmente le risque cardiovasculaire.',
    ldl: 'le « mauvais » cholestérol, qui peut se déposer dans les artères.',
    hdl: 'le « bon » cholestérol, qui aide à nettoyer les artères.',
    triglycerides: 'des graisses qui proviennent surtout de l’alimentation (sucres, alcool).',
    tsh: 'l’hormone qui pilote la glande thyroïde.',
    creatinine: 'un déchet éliminé par les reins : elle reflète leur bon fonctionnement.',
    ferritine: 'le reflet des réserves de fer de l’organisme.',
    plaquettes: 'les cellules qui participent à la coagulation du sang.',
    leucocytes: 'les globules blancs, acteurs de la défense contre les infections.'
  };
  const CONSEILS = {
    glycemie: 'limiter les sucres rapides et les boissons sucrées, bouger 30 minutes par jour.',
    'cholesterol total': 'privilégier fruits, légumes, poisson et huile d’olive ; limiter fritures et charcuterie.',
    ldl: 'privilégier fibres, poisson et huile d’olive ; limiter les graisses saturées.',
    hemoglobine: 'consommer des aliments riches en fer (lentilles, viande rouge, épinards) avec de la vitamine C.',
    triglycerides: 'réduire sucres, alcool et produits très gras.'
  };

  /* Intentions : mots-clés pondérés (le score le plus élevé gagne) */
  const INTENTIONS = {
    aide: [['aide', 3], ['bonjour', 2], ['salut', 2], ['quoi faire', 2], ['que peux', 3], ['tu sais', 2], ['comment marche', 3]],
    paiement: [['payer', 3], ['paye', 2], ['paiement', 3], ['frais', 3], ['combien', 2], ['dois', 1], ['facture', 3], ['prix', 3], ['euros', 2], ['impaye', 3]],
    pdf: [['pdf', 4], ['telecharger', 3], ['imprimer', 2], ['document', 1], ['compte rendu', 2], ['qr', 2]],
    dernier: [['dernier resultat', 4], ['derniers resultats', 4], ['nouveau', 2], ['recent', 2], ['publie', 2], ['mes resultats', 2], ['liste', 1]],
    anormaux: [['hors norme', 4], ['anormal', 4], ['probleme', 3], ['inquiet', 3], ['grave', 3], ['mauvais', 2], ['alerte', 2], ['critique', 3], ['risque', 2]],
    resume: [['resume', 4], ['bilan global', 4], ['global', 2], ['en general', 3], ['etat de sante', 4], ['comment je vais', 4], ['score', 3], ['indice', 3]],
    controle: [['prochain', 3], ['refaire', 4], ['controle', 3], ['quand', 2], ['rendez vous', 2], ['rdv', 2]],
    tendance: [['evolue', 4], ['evolution', 4], ['tendance', 4], ['ameliore', 4], ['augmente', 3], ['baisse', 3], ['diminue', 3], ['prevision', 4], ['futur', 3], ['dans 3 mois', 4], ['monte', 2]],
    comparer: [['compar', 4], ['avant', 2], ['precedent', 3], ['difference', 3], ['change', 2], ['depuis', 1]],
    definition: [['c est quoi', 4], ['definition', 4], ['signifie', 4], ['veut dire', 4], ['a quoi sert', 4], ['explique', 3], ['qu est ce', 3]],
    conseil: [['conseil', 4], ['faire pour', 3], ['ameliorer', 3], ['baisser', 3], ['manger', 3], ['alimentation', 3], ['regime', 3]],
    partage: [['partag', 4], ['envoyer', 3], ['medecin traitant', 3], ['docteur', 2], ['lien', 2]],
    valeur: [['normal', 3], ['valeur', 2], ['taux', 2], ['niveau', 2], ['resultat', 1], ['bon', 1], ['eleve', 2], ['bas', 2], ['combien', 1]]
  };

  function detecterParametre(texte) {
    const t = ' ' + norm(texte) + ' ';
    const series = etat.series || [];
    // 1) synonymes exacts (les plus longs d'abord, ex. « mauvais cholestérol » avant « cholestérol »)
    const candidats = [];
    for (const s of series) {
      const k = norm(s.parametre);
      for (const syn of [k, ...(SYNONYMES[k] || [])]) candidats.push([syn, s]);
    }
    candidats.sort((a, b) => b[0].length - a[0].length);
    for (const [syn, s] of candidats) if (t.includes(' ' + syn + ' ') || t.includes(' ' + syn)) return s;
    // 2) tolérance aux fautes : « glycemi », « colesterol », « hemoglobin »
    let meilleur = null;
    for (const mot of t.trim().split(' ').filter((m) => m.length >= 4)) {
      for (const [syn, s] of candidats) {
        for (const morceau of syn.split(' ').filter((m) => m.length >= 4)) {
          const d = levenshtein(mot, morceau);
          if (d <= (morceau.length > 7 ? 2 : 1) && (!meilleur || d < meilleur[0])) meilleur = [d, s];
        }
      }
    }
    return meilleur ? meilleur[1] : null;
  }

  /* Terme du glossaire cité dans la question, même si le patient n'a pas ce paramètre */
  function termeGlossaire(texte) {
    const t = ' ' + norm(texte) + ' ';
    const paires = Object.entries(SYNONYMES).flatMap(([k, syns]) => syns.map((x) => [x, k])).sort((a, b) => b[0].length - a[0].length);
    const trouve = paires.find(([x]) => t.includes(' ' + x + ' '));
    return trouve ? trouve[1] : null;
  }

  function detecterIntention(texte) {
    const t = norm(texte);
    let gagnante = null;
    let max = 0;
    for (const [nom, mots] of Object.entries(INTENTIONS)) {
      const score = mots.reduce((s, [m, p]) => s + (t.includes(m) ? p : 0), 0);
      if (score > max) { max = score; gagnante = nom; }
    }
    return gagnante;
  }

  /* ---------- Réponses (éléments DOM : aucun HTML injecté) ---------- */
  const el = (tag, texte, classe) => { const e = document.createElement(tag); if (texte !== undefined) e.textContent = texte; if (classe) e.className = classe; return e; };
  function lien(texte, href) { const a = el('a', texte, 'lca-lien'); a.href = href; return a; }
  function reponse(lignes, liens = [], suggestions = []) { return { lignes, liens, suggestions }; }

  const etatTexte = (p) => p.etat === 'critique' ? 'critique' : p.etat === 'normal' ? 'dans la norme' : p.niveau === 'faible' ? 'en dessous de la référence' : 'au-dessus de la référence';
  const reference = (s) => s.refMin !== null && s.refMax !== null ? nombre(s.refMin) + ' – ' + nombre(s.refMax) + u(s)
    : s.refMin !== null ? '≥ ' + nombre(s.refMin) + u(s) : s.refMax !== null ? '≤ ' + nombre(s.refMax) + u(s) : 'non précisée';
  const derniere = (s) => s.points[s.points.length - 1];
  const precedente = (s) => s.points.length > 1 ? s.points[s.points.length - 2] : null;
  const lienResultat = (id) => routeUrl('/resultats/?ouvrir=' + id);
  const lienEvolution = routeUrl('/resultats/evolution');

  function repValeur(s) {
    const p = derniere(s);
    const lignes = [`${s.parametre} : ${nombre(p.valeur)}${u(s)} à votre dernière analyse (${date(p.date)}), soit ${etatTexte(p)}. Référence : ${reference(s)}.`];
    const av = precedente(s);
    if (av) {
      const diff = p.valeur - av.valeur;
      const pct = av.valeur ? Math.round((diff / av.valeur) * 1000) / 10 : 0;
      lignes.push(diff === 0 ? 'C’est la même valeur qu’à la mesure précédente.'
        : `Par rapport au ${date(av.date, { day: '2-digit', month: 'long' })} (${nombre(av.valeur)}${u(s)}) : ${diff > 0 ? 'hausse' : 'baisse'} de ${nombre(Math.abs(diff))}${u(s)} (${pct > 0 ? '+' : ''}${nombre(pct)} %).`);
    }
    if (p.etat === 'critique') lignes.push('⚠ Cette valeur est critique : contactez rapidement votre médecin.');
    else if (p.etat !== 'normal') lignes.push('Parlez-en à votre médecin lors de votre prochaine consultation.');
    return reponse(lignes, [['Ouvrir le compte rendu', lienResultat(p.resultatId)], ['Voir la courbe', lienEvolution]],
      [`Évolution de ${s.parametre} ?`, `C’est quoi ${s.parametre} ?`]);
  }

  function repTendance(s) {
    const pr = s.prevision;
    if (!pr || !pr.disponible) {
      return reponse([`${s.parametre} : je ne peux pas encore estimer la tendance, il faut au moins 3 mesures (vous en avez ${s.points.length}).`],
        [['Voir la courbe', lienEvolution]], [`${s.parametre} : est-ce normal ?`]);
    }
    const sens = pr.sens === 'hausse' ? 'à la hausse' : pr.sens === 'baisse' ? 'à la baisse' : 'stable';
    const lignes = [`${s.parametre} : tendance ${sens} sur vos ${pr.nbPoints} dernières mesures${pr.pente30j ? ` (environ ${pr.pente30j > 0 ? '+' : ''}${nombre(pr.pente30j)}${u(s)} par mois)` : ''}.`,
      pr.message, `Fiabilité de l’estimation : ${pr.fiabilite} (régression linéaire sur vos mesures). Ce n’est pas un diagnostic.`];
    return reponse(lignes, [['Voir la courbe et la projection', lienEvolution]], [`Conseils pour ${s.parametre} ?`, 'Quand refaire mes analyses ?']);
  }

  function repComparer(s) {
    const p = derniere(s);
    const av = precedente(s);
    if (!av) return reponse([`${s.parametre} : une seule mesure pour l’instant, ${nombre(p.valeur)}${u(s)} le ${date(p.date)}.`], [], []);
    const lignes = [`Historique ${s.parametre} :`];
    for (const pt of s.points.slice(-5)) lignes.push(`• ${date(pt.date, { day: '2-digit', month: 'short', year: 'numeric' })} : ${nombre(pt.valeur)}${u(s)} (${etatTexte(pt)})`);
    const ecart = (pt) => (s.refMin !== null && pt.valeur < s.refMin ? s.refMin - pt.valeur : s.refMax !== null && pt.valeur > s.refMax ? pt.valeur - s.refMax : 0);
    const e1 = ecart(av);
    const e2 = ecart(p);
    const premier = s.points[Math.max(0, s.points.length - 5)];
    const variation = p.valeur - premier.valeur;
    if (variation !== 0) lignes.push(`Depuis le ${date(premier.date, { day: '2-digit', month: 'short', year: 'numeric' })} : ${variation > 0 ? 'hausse' : 'baisse'} de ${nombre(Math.abs(variation))}${u(s)}.`);
    lignes.push(e2 < e1 ? '➜ Vous vous rapprochez de la référence : c’est une amélioration.' : e2 > e1 ? '➜ Vous vous éloignez de la référence : à surveiller.'
      : e2 === 0 ? '➜ Toujours dans la norme.' + (variation !== 0 ? ' Votre médecin pourra juger de cette ' + (variation > 0 ? 'hausse.' : 'baisse.') : '') : '➜ Écart à la référence inchangé.');
    return reponse(lignes, [['Voir la courbe', lienEvolution]], [`Évolution de ${s.parametre} ?`]);
  }

  function repDefinition(s, texte) {
    const k = s ? norm(s.parametre) : termeGlossaire(texte);
    if (!k || !GLOSSAIRE[k]) return reponse(['Je connais : glycémie, hémoglobine, cholestérol (total, LDL, HDL), triglycérides, TSH, créatinine, ferritine, plaquettes et leucocytes. Lequel vous intéresse ?'], [], ['C’est quoi le LDL ?', 'C’est quoi la glycémie ?']);
    const noms = { 'cholesterol total': 'Cholestérol total', glycemie: 'Glycémie', hemoglobine: 'Hémoglobine', triglycerides: 'Triglycérides', creatinine: 'Créatinine' };
    const affiche = s ? s.parametre : noms[k] || k.toUpperCase();
    return reponse([`${affiche} : c’est ${GLOSSAIRE[k]}`], [], s ? [`${s.parametre} : est-ce normal ?`] : []);
  }

  function repConseil(s) {
    const k = s ? norm(s.parametre) : null;
    const lignes = k && CONSEILS[k] ? [`${s.parametre} : les recommandations générales sont de ${CONSEILS[k]}`]
      : ['Conseils généraux : alimentation variée, activité physique régulière, sommeil suffisant, et respect du jeûne avant certaines analyses.'];
    lignes.push('Ces conseils sont généraux : votre médecin reste le mieux placé pour les adapter à votre situation.');
    return reponse(lignes, [['Conseils avant une prise de sang', routeUrl('/conseil')]], []);
  }

  function repAnormaux() {
    const hors = etat.series.filter((s) => derniere(s).etat !== 'normal');
    const tendances = etat.series.filter((s) => s.prevision?.disponible && s.prevision.risque !== 'aucun');
    if (!hors.length && !tendances.length) return reponse(['Bonne nouvelle : toutes vos dernières valeurs sont dans la norme et aucune tendance inquiétante n’est détectée. 👍'], [], ['Quand refaire mes analyses ?']);
    const lignes = [];
    if (hors.length) {
      lignes.push(`${hors.length} paramètre${hors.length > 1 ? 's sont' : ' est'} hors norme à la dernière mesure :`);
      for (const s of hors) lignes.push(`• ${s.parametre} : ${nombre(derniere(s).valeur)}${u(s)} (${etatTexte(derniere(s))}, référence ${reference(s)})`);
    }
    if (tendances.length) {
      lignes.push('Tendances à surveiller :');
      for (const s of tendances) lignes.push(`• ${s.parametre} : ${s.prevision.risque === 'alerte' ? 'alerte' : 'surveillance'}`);
    }
    if (hors.some((s) => derniere(s).etat === 'critique')) lignes.push('⚠ Au moins une valeur est critique : contactez rapidement votre médecin.');
    else lignes.push('Rien d’urgent, mais parlez-en à votre médecin.');
    return reponse(lignes, [['Voir mes courbes', lienEvolution]], hors.slice(0, 2).map((s) => `Évolution de ${s.parametre} ?`));
  }

  function repResume() {
    const derniers = etat.series.map(derniere);
    if (!derniers.length) return reponse(['Votre résumé apparaîtra dès votre premier résultat publié et réglé.'], [], []);
    const normaux = derniers.filter((p) => p.etat === 'normal').length;
    const critiques = derniers.filter((p) => p.etat === 'critique').length;
    const score = Math.round((normaux * 100 + (derniers.length - normaux - critiques) * 40) / derniers.length);
    const aPayer = etat.rows.filter((r) => r.paiement === 'à payer');
    const lignes = [`Votre indice de suivi est de ${score} / 100 : ${normaux} paramètre${normaux > 1 ? 's' : ''} dans la norme, ${derniers.length - normaux - critiques} hors norme, ${critiques} critique${critiques > 1 ? 's' : ''}.`,
      `Vous avez ${etat.rows.length} compte${etat.rows.length > 1 ? 's' : ''} rendu${etat.rows.length > 1 ? 's' : ''}${aPayer.length ? `, dont ${aPayer.length} à régler` : ''}.`];
    lignes.push(score >= 80 ? 'Très bon suivi dans l’ensemble.' : score >= 50 ? 'Quelques valeurs méritent l’attention de votre médecin.' : 'Plusieurs valeurs sont hors norme : parlez-en à votre médecin.');
    return reponse(lignes, [['Mon tableau de bord', routeUrl('/resultats/')]], ['Quelles valeurs sont hors norme ?', 'Combien je dois payer ?']);
  }

  function repPaiement() {
    const aPayer = etat.rows.filter((r) => r.paiement === 'à payer');
    if (!aPayer.length) return reponse(['Tout est réglé : vous n’avez aucun frais en attente. ✔'], [], ['Comment télécharger mon PDF ?']);
    const total = aPayer.reduce((s, r) => s + r.montantCentimes, 0);
    const lignes = [`Vous avez ${aPayer.length} résultat${aPayer.length > 1 ? 's' : ''} à régler, pour un total de ${euros(total)} :`];
    for (const r of aPayer) lignes.push(`• ${r.titre} : ${euros(r.montantCentimes)}`);
    lignes.push('Après paiement, vos valeurs, le compte rendu et le PDF signé sont débloqués.');
    return reponse(lignes, aPayer.slice(0, 3).map((r) => ['Payer « ' + r.titre + ' »', routeUrl('/resultats/paiement?id=' + r.id)]), []);
  }

  function repPdf() {
    const payes = etat.rows.filter((r) => r.paiement === 'payé');
    if (!payes.length) return reponse(['Le PDF devient disponible après le paiement du résultat.'], [], ['Combien je dois payer ?']);
    const lignes = ['Vos PDF signés (vérifiables par QR code) :'];
    return reponse(lignes, payes.slice(0, 4).map((r) => ['PDF – ' + r.titre, routeUrl(base + '/' + r.id + '/pdf')]), ['Comment partager avec mon médecin ?']);
  }

  function repDernier() {
    const tries = [...etat.rows].sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
    if (!tries.length) return reponse(['Vous n’avez pas encore de résultat publié.'], [], []);
    const r = tries[0];
    const lignes = [`Votre dernier résultat est « ${r.titre} » (${r.analyse}), publié le ${date(r.publishedAt)} par ${r.medecin}.`,
      r.paiement === 'à payer' ? `Il reste ${euros(r.montantCentimes)} à régler pour l’ouvrir.` : 'Il est réglé : vous pouvez consulter vos valeurs et le PDF.'];
    return reponse(lignes, [[r.paiement === 'à payer' ? 'Payer' : 'Ouvrir', r.paiement === 'à payer' ? routeUrl('/resultats/paiement?id=' + r.id) : lienResultat(r.id)]], ['Quelles valeurs sont hors norme ?']);
  }

  function repControle() {
    if (!etat.series.length) return reponse(['Votre calendrier de suivi apparaîtra après votre premier résultat.'], [], []);
    const plans = etat.series.map((s) => {
      const p = derniere(s);
      const alerte = s.prevision?.disponible && s.prevision.risque === 'alerte';
      const jours = p.etat === 'critique' ? 14 : p.etat !== 'normal' || alerte ? 90 : 365;
      const [a, m, j] = p.date.split('-').map(Number);
      return { s, d: new Date(a, m - 1, j + jours) };
    }).sort((x, y) => x.d - y.d);
    const fmt = (d) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(d);
    const lignes = [`Votre prochain contrôle conseillé : ${plans[0].s.parametre} vers le ${fmt(plans[0].d)}${plans[0].d < new Date() ? ' (déjà en retard)' : ''}.`];
    for (const p of plans.slice(1, 4)) lignes.push(`• ${p.s.parametre} : vers le ${fmt(p.d)}`);
    return reponse(lignes, [['Prendre rendez-vous', 'index.php?route=%2Faccueil#appointment'], ['Ajouter à mon agenda', routeUrl('/resultats/')]], []);
  }

  function repPartage() {
    return reponse(['Ouvrez un résultat réglé, puis l’onglet « Partager » : indiquez le nom du médecin et la durée (24 h, 3 jours ou 7 jours). Vous obtenez un lien et un QR code, consultables sans compte, que vous pouvez révoquer à tout moment.'],
      [['Mes comptes rendus', routeUrl('/resultats/')]], []);
  }

  function repAide() {
    return reponse(['Je réponds à vos questions sur VOS résultats. Par exemple :'], [],
      ['Ma glycémie est-elle normale ?', 'Comment évolue ma glycémie ?', 'Quelles valeurs sont hors norme ?', 'Combien je dois payer ?', 'Quand refaire mes analyses ?', 'Fais-moi un résumé']);
  }

  async function chargerDonnees() {
    if (etat.rows) return;
    const [rows, evolution] = await Promise.all([api(base + '?q='), api(base + '/evolution')]);
    etat.rows = rows;
    etat.series = evolution.series || [];
  }

  async function repondre(question) {
    await chargerDonnees();
    let s = detecterParametre(question);
    let intention = detecterIntention(question);
    // « et le LDL ? » : réutilise l'intention précédente ; « et maintenant ? » : réutilise le paramètre précédent
    if (s && (!intention || intention === 'valeur') && /^\s*et\b/i.test(question) && etat.derniereIntention) intention = etat.derniereIntention;
    if (!s && ['valeur', 'tendance', 'comparer', 'definition', 'conseil'].includes(intention) && etat.dernierParametre) s = etat.dernierParametre;
    if (s) etat.dernierParametre = s;
    etat.derniereIntention = intention;

    if (intention === 'definition') {
      // un terme du glossaire cité explicitement (ex. HDL) passe avant le paramètre de la question précédente
      const terme = termeGlossaire(question);
      if (terme && (!s || norm(s.parametre) !== terme)) return repDefinition(etat.series.find((x) => norm(x.parametre) === terme) || null, question);
      return repDefinition(s, question);
    }
    if (intention === 'conseil') return repConseil(s);
    if (s && intention === 'tendance') return repTendance(s);
    if (s && intention === 'comparer') return repComparer(s);
    if (s) return repValeur(s);
    const table = { paiement: repPaiement, pdf: repPdf, dernier: repDernier, anormaux: repAnormaux, resume: repResume, controle: repControle,
      partage: repPartage, aide: repAide, tendance: repAnormaux, comparer: repResume, valeur: repResume };
    if (intention && table[intention]) return table[intention]();
    return reponse(['Je n’ai pas bien compris. Je peux parler de vos valeurs (glycémie, cholestérol…), de leur évolution, de vos paiements ou de vos prochains contrôles.'], [],
      ['Fais-moi un résumé', 'Quelles valeurs sont hors norme ?', 'Combien je dois payer ?']);
  }

  /* ---------- Interface ---------- */
  const fil = document.getElementById('lca-fil');
  const form = document.getElementById('lca-form');
  const champ = document.getElementById('lca-q');
  const erreur = document.getElementById('lca-erreur');

  function bulle(auteur, contenu) {
    const li = el('li', undefined, 'lca-msg ' + auteur);
    li.append(contenu);
    fil.append(li);
    fil.scrollTop = fil.scrollHeight;
    return li;
  }

  function lire(texte, bouton) {
    if (!('speechSynthesis' in window)) return;
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); bouton?.classList.remove('actif'); return; }
    const voix = new SpeechSynthesisUtterance(texte.replace(/[•➜⚠✔👍]/g, ''));
    voix.lang = 'fr-FR';
    voix.rate = 1;
    bouton?.classList.add('actif');
    voix.onend = () => bouton?.classList.remove('actif');
    speechSynthesis.speak(voix);
  }

  function afficherReponse(r) {
    const bloc = el('div');
    for (const l of r.lignes) bloc.append(el('p', l));
    if (r.liens.length) {
      const zone = el('div', undefined, 'lca-liens');
      for (const [t, h] of r.liens) zone.append(lien(t, h));
      bloc.append(zone);
    }
    if ('speechSynthesis' in window) {
      const haut = el('button', undefined, 'lca-ecouter');
      haut.type = 'button';
      haut.setAttribute('aria-label', 'Écouter la réponse');
      haut.title = 'Écouter la réponse';
      haut.innerHTML = '<i class="fa fa-volume-up" aria-hidden="true"></i>';
      haut.addEventListener('click', () => lire(r.lignes.join(' '), haut));
      bloc.append(haut);
    }
    bulle('bot', bloc);
    suggestions(r.suggestions);
  }

  function suggestions(liste) {
    const zone = document.getElementById('lca-suggestions');
    zone.replaceChildren(...liste.map((q) => {
      const b = el('button', q, 'lca-sugg');
      b.type = 'button';
      b.addEventListener('click', () => envoyer(q));
      return b;
    }));
  }

  async function envoyer(question) {
    const q = question.trim();
    erreur.textContent = '';
    if (q === '') { erreur.textContent = 'Écrivez une question.'; return; }
    if (q.length > 200) { erreur.textContent = 'Votre question est limitée à 200 caractères.'; return; }
    bulle('moi', el('p', q));
    champ.value = '';
    const attente = bulle('bot attente', el('p', '…'));
    try {
      const r = await repondre(q);
      attente.remove();
      afficherReponse(r);
    } catch (e) {
      attente.remove();
      bulle('bot', el('p', 'Impossible de lire vos résultats pour le moment : ' + e.message));
    }
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); envoyer(champ.value); });

  /* Dictée vocale (Chrome / Edge) */
  const Reconnaissance = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micro = document.getElementById('lca-micro');
  if (Reconnaissance) {
    micro.hidden = false;
    micro.addEventListener('click', () => {
      if (etat.ecoute) { etat.ecoute.stop(); return; }
      const rec = new Reconnaissance();
      rec.lang = 'fr-FR';
      rec.interimResults = true;
      etat.ecoute = rec;
      micro.classList.add('actif');
      champ.placeholder = 'Je vous écoute…';
      rec.onresult = (e) => {
        champ.value = [...e.results].map((x) => x[0].transcript).join(' ');
        if (e.results[e.results.length - 1].isFinal) envoyer(champ.value);
      };
      rec.onerror = () => { erreur.textContent = 'Micro indisponible : autorisez-le dans le navigateur ou écrivez votre question.'; };
      rec.onend = () => { etat.ecoute = null; micro.classList.remove('actif'); champ.placeholder = 'Posez votre question…'; };
      rec.start();
    });
  }

  /* Ouverture / fermeture */
  const bouton = document.getElementById('lca-ouvrir');
  const panneau = document.getElementById('lca-panneau');
  let accueilFait = false;
  function basculer(ouvrir) {
    panneau.hidden = !ouvrir;
    bouton.setAttribute('aria-expanded', String(ouvrir));
    racine.classList.toggle('ouvert', ouvrir);
    if (ouvrir) {
      if (!accueilFait) {
        accueilFait = true;
        const prenom = (document.getElementById('nav-user-name')?.textContent || '').trim().split(' ')[0];
        afficherReponse(reponse([`Bonjour${prenom ? ' ' + prenom : ''} ! Je suis l’assistant de vos résultats. Posez-moi une question, à l’écrit ou au micro.`,
          'Mes réponses viennent uniquement de vos analyses et ne remplacent pas l’avis de votre médecin.'], [], repAide().suggestions));
        chargerDonnees().catch(() => {});
      }
      champ.focus();
    } else if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
    }
  }
  bouton.addEventListener('click', () => basculer(panneau.hidden));
  document.getElementById('lca-fermer').addEventListener('click', () => basculer(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panneau.hidden) basculer(false); });

  // Exposé pour les autres scripts (ex. ouvrir l'assistant depuis un bouton)
  window.LabAssistant = { ouvrir: () => basculer(true), demander: (q) => { basculer(true); envoyer(q); } };
})();
