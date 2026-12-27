/* ============================================================
   LabConnect – Outils partagés par les pages Résultats
   (liste, suivi, paiement, évolution, carte santé, partage, vérification, assistant)
   ============================================================ */
(function () {
  'use strict';
  var esc = LC.esc, R = LC.resultats = {};

  R.nombre = function (x) { return Number(x).toLocaleString('fr-FR', { maximumFractionDigits: 3 }); };
  R.unite = function (v) { return v.unite ? ' ' + v.unite : ''; };
  /* Accepte « 2026-12-01 » (jour du prélèvement) et une date complète ISO */
  R.date = function (iso, options) {
    if (!iso) return '—';
    var d = iso.length === 10 ? new Date(iso + 'T12:00:00') : new Date(iso);
    return d.toLocaleDateString('fr-FR', options || { day: '2-digit', month: 'long', year: 'numeric' });
  };
  R.dateHeure = function (iso) { return iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'; };
  R.reference = function (v) {
    if (v.refMin !== null && v.refMax !== null) return R.nombre(v.refMin) + ' – ' + R.nombre(v.refMax) + R.unite(v);
    if (v.refMin !== null) return '≥ ' + R.nombre(v.refMin) + R.unite(v);
    return v.refMax !== null ? '≤ ' + R.nombre(v.refMax) + R.unite(v) : 'non précisée';
  };
  R.badge = function (texte, classe) { return '<span class="badge ' + classe + '">' + esc(texte) + '</span>'; };
  R.badgeEtat = function (v) {
    if (v.etat === 'normal') return R.badge('Normal', 'confirme');
    var sens = v.niveau === 'faible' ? 'faible' : 'élevé';
    return v.etat === 'critique' ? R.badge('Critique ' + sens, 'annule') : R.badge(sens, 'attente');
  };
  R.id = function () { return Number(new URLSearchParams(location.search).get('id')) || 0; };
  R.erreur = function (hote, err) {
    hote.innerHTML = '<div class="alert err show" role="alert">' + esc(err.message) + '</div>';
  };
  R.vide = function (icone, titre, texte, lien) {
    return '<div class="empty"><i class="fa ' + icone + '" aria-hidden="true"></i><h3>' + esc(titre) + '</h3><p>' + esc(texte) + '</p>' +
      (lien ? '<a class="btn btn-primary" href="' + esc(lien[0]) + '">' + esc(lien[1]) + '</a>' : '') + '</div>';
  };

  /* ---------- Menu des pages Résultats ---------- */
  var PAGES = [['resultats', 'Mes résultats'], ['suivi', 'Mon suivi'], ['evolution', 'Évolution'], ['carte', 'Carte santé']];
  var menu = LC.$('.res-nav'), page = location.pathname.split('/').pop().replace('.html', '');
  if (menu) menu.innerHTML = PAGES.map(function (p) { return '<a href="' + p[0] + '.html"' + (p[0] === page ? ' class="on" aria-current="page"' : '') + '>' + p[1] + '</a>'; }).join('');

  /* ---------- Explication simple des paramètres : « C’est … » ---------- */
  R.cle = function (t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); };
  R.GLOSSAIRE = {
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

  /* ---------- Suivi : même calcul pour la page « Mon suivi » et pour l’assistant ---------- */
  R.dernier = function (s) { return s.points[s.points.length - 1]; };
  R.enAlerte = function (s) { return !!(s.prevision && s.prevision.disponible && s.prevision.risque === 'alerte'); };
  /* Indice sur 100, d’après la dernière mesure de chaque paramètre : normal 100, hors norme 40, critique 0 */
  R.indice = function (series) {
    var n = { normal: 0, anormal: 0, critique: 0 };
    series.forEach(function (s) { n[R.dernier(s).etat]++; });
    n.score = series.length ? Math.round((n.normal * 100 + n.anormal * 40) / series.length) : null;
    n.message = n.score === null ? 'Disponible après votre premier résultat réglé.' : n.score >= 80 ? 'Très bon suivi dans l’ensemble.'
      : n.score >= 50 ? 'Quelques valeurs méritent l’attention de votre médecin.' : 'Plusieurs valeurs sont hors norme : parlez-en à votre médecin.';
    return n;
  };
  /* Prochain contrôle conseillé : critique 2 semaines, hors norme ou tendance en alerte 3 mois, sinon 12 mois */
  R.planSuivi = function (series) {
    return series.map(function (s) {
      var p = R.dernier(s), alerte = R.enAlerte(s), m = p.date.split('-').map(Number);
      var jours = p.etat === 'critique' ? 14 : p.etat !== 'normal' || alerte ? 90 : 365;
      return {
        serie: s, point: p, date: new Date(m[0], m[1] - 1, m[2] + jours),
        raison: p.etat === 'critique' ? 'valeur critique' : p.etat !== 'normal' ? (p.niveau === 'faible' ? 'valeur basse' : 'valeur élevée') : alerte ? 'tendance en alerte' : 'valeur dans la norme'
      };
    }).sort(function (a, b) { return a.date - b.date; });
  };

  /* Position d’une valeur par rapport à sa référence (zone verte) */
  R.jauge = function (v, valeur) {
    var bas = v.refMin === null ? 0 : v.refMin, haut = v.refMax !== null ? v.refMax : v.refMin !== null ? v.refMin * 2 : valeur * 1.5 || 1;
    var marge = (haut - bas) * 0.6 || 1, min = Math.max(0, bas - marge), max = haut + marge;
    var pos = function (x) { return Math.min(100, Math.max(0, (x - min) / (max - min) * 100)); };
    return '<div class="carte-jauge" aria-hidden="true"><span class="zone" style="left:' + pos(bas) + '%;width:' + (pos(haut) - pos(bas)) + '%"></span><span class="curseur" style="left:' + pos(valeur) + '%"></span></div>';
  };

  R.telecharger = function (nom, contenu, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenu], { type: type + ';charset=utf-8' }));
    a.download = nom;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };

  /* Tableau des valeurs : page patient et page de partage */
  var BILANS = { amelioration: ['Amélioration', 'confirme'], degradation: ['Dégradation', 'attente'] };
  R.bilan = function (evaluation) { return BILANS[evaluation] ? R.badge(BILANS[evaluation][0], BILANS[evaluation][1]) : ''; };
  R.tableauValeurs = function (valeurs) {
    if (!valeurs.length) return '';
    return '<div class="table-scroll"><table class="res-table"><thead><tr><th scope="col">Paramètre</th><th scope="col">Résultat</th><th scope="col">Référence</th><th scope="col">État</th><th scope="col">Précédent</th></tr></thead><tbody>' +
      valeurs.map(function (v) {
        var p = v.precedent;
        var sens = R.GLOSSAIRE[R.cle(v.parametre)];
        return '<tr><th scope="row">' + esc(v.parametre) + (sens ? '<details class="res-def"><summary>C’est quoi ?</summary><p>C’est ' + sens + '</p></details>' : '') + '</th><td><strong>' + R.nombre(v.valeur) + esc(R.unite(v)) + '</strong>' + R.jauge(v, v.valeur) + '</td><td>' + esc(R.reference(v)) + '</td><td>' + R.badgeEtat(v) + '</td>' +
          '<td>' + (p ? R.nombre(p.valeur) + '<small>' + (p.variation > 0 ? '+' : '') + R.nombre(p.variation) + ' depuis le ' + R.date(p.date, { day: '2-digit', month: '2-digit', year: 'numeric' }) + '</small>' + R.bilan(p.evaluation) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (valeurs.some(function (v) { return v.etat === 'critique'; }) ? '<div class="alert err show">Une valeur est critique : contactez rapidement votre médecin.</div>' : '');
  };

  /* QR code reçu du serveur : une chaîne de 0 et de 1 par ligne */
  R.qr = function (lignes) {
    var n = lignes.length, d = '';
    lignes.forEach(function (l, y) { for (var x = 0; x < n; x++) if (l[x] === '1') d += 'M' + x + ' ' + y + 'h1v1h-1z'; });
    return '<svg class="res-qr" viewBox="-3 -3 ' + (n + 6) + ' ' + (n + 6) + '" role="img" aria-label="QR code du lien de partage"><path fill="#fff" d="M-3-3h' + (n + 6) + 'v' + (n + 6) + 'h-' + (n + 6) + 'z"/><path d="' + d + '"/></svg>';
  };

  /* Exécute callback si le visiteur est connecté, sinon l'envoie se connecter puis revenir ici */
  R.connecte = function (callback) {
    document.addEventListener('lc:ready', function () {
      LC.me().then(function (user) {
        if (user) return callback(user);
        location.replace('connexion.html?next=' + encodeURIComponent((location.pathname.split('/').pop() || 'resultats').replace(/(\.html)?$/, '.html') + location.search));
      });
    });
  };
})();
