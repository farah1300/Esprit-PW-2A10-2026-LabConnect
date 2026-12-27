/* LabConnect – Mes résultats : liste, comparaison (?comparer=1,2), détail (?id=), questions au médecin, partage */
(function () {
  'use strict';
  var esc = LC.esc, R = LC.resultats, hote = LC.$('#resultats'), resultats = [], filtre = '', choisis = [], courant = null;
  var FILTRES = {
    '': function () { return true; }, impaye: function (r) { return !r.paye; }, paye: function (r) { return r.paye; }, hors: function (r) { return r.horsNorme > 0; }
  };
  var TRIS = {
    recent: function (a, b) { return b.dateAnalyse.localeCompare(a.dateAnalyse); }, ancien: function (a, b) { return a.dateAnalyse.localeCompare(b.dateAnalyse); }, titre: function (a, b) { return a.titre.localeCompare(b.titre, 'fr'); }
  };

  /* ---------- Liste ---------- */
  function lignes() {
    var q = LC.$('#res-q').value.trim().toLowerCase();
    var liste = resultats.filter(function (r) {
      return FILTRES[filtre](r) && (!q || [r.titre, r.analyse, r.medecin, r.labo].join(' ').toLowerCase().indexOf(q) !== -1);
    }).sort(TRIS[LC.$('#res-tri').value]);
    LC.$('#res-liste').innerHTML = liste.map(function (r) {
      return '<article class="card card-pad res-ligne"><div><h3>' + esc(r.titre) + '</h3><div class="meta">' +
        '<span><i class="fa fa-flask" aria-hidden="true"></i>' + esc(r.analyse) + '</span><span><i class="fa fa-calendar" aria-hidden="true"></i>Prélevé le ' + R.date(r.dateAnalyse) + '</span>' +
        '<span><i class="fa fa-user-md" aria-hidden="true"></i>' + esc(r.medecin) + '</span><span><i class="fa fa-building-o" aria-hidden="true"></i>' + esc(r.labo) + '</span></div></div>' +
        '<div class="acts">' + (r.horsNorme ? R.badge(r.horsNorme + ' hors norme', 'attente') : '') + (r.paye ? R.badge('Payé', 'confirme') : R.badge('À payer', 'attente')) + '<strong>' + LC.money(r.montant) + '</strong>' +
        (r.paye ? '<a class="btn btn-primary btn-sm" href="resultats.html?id=' + r.id + '">Voir le résultat</a><a class="btn btn-ghost btn-sm" href="/api/resultats/' + r.id + '/pdf" target="_blank" rel="noopener">PDF</a><label class="res-choix"><input type="checkbox" data-choix="' + r.id + '"' + (choisis.indexOf(r.id) !== -1 ? ' checked' : '') + '> Comparer</label>'
          : '<a class="btn btn-primary btn-sm" href="paiement.html?id=' + r.id + '">Payer</a>') + '</div></article>';
    }).join('') || '<div class="empty"><p>Aucun résultat pour cette recherche.</p></div>';
  }

  /* Barre de comparaison : deux résultats réglés au maximum */
  function barreComparaison() {
    var n = choisis.length, barre = LC.$('#res-comparer');
    barre.hidden = !n;
    barre.innerHTML = '<span>' + (n < 2 ? '1 résultat choisi : cochez-en un deuxième.' : '2 résultats choisis.') + '</span><button type="button" class="btn btn-ghost btn-sm" id="res-annuler">Annuler</button>' +
      (n === 2 ? '<a class="btn btn-primary btn-sm" href="resultats.html?comparer=' + choisis.join(',') + '">Comparer</a>' : '');
  }
  hote.addEventListener('change', function (e) {
    var c = e.target.closest('[data-choix]'); if (!c) return;
    var id = Number(c.dataset.choix);
    if (!c.checked) choisis = choisis.filter(function (x) { return x !== id; });
    else if (choisis.length < 2) choisis.push(id);
    else { c.checked = false; LC.toast('Deux résultats au maximum : décochez-en un d’abord.', 'err'); }
    barreComparaison();
  });
  hote.addEventListener('click', function (e) {
    if (e.target.id === 'res-annuler') { choisis = []; barreComparaison(); lignes(); }
  });

  function afficherListe() {
    LC.api('/api/resultats').then(function (d) {
      resultats = d.resultats;
      if (!resultats.length) {
        hote.innerHTML = R.vide('fa-file-text-o', 'Aucun résultat pour le moment', 'Vous recevrez une notification dès que le laboratoire publiera un résultat.', ['compte.html', 'Voir mes rendez-vous']);
        return;
      }
      var impayes = resultats.filter(function (r) { return !r.paye; });
      hote.innerHTML = (impayes.length ? '<div class="alert info show">' + impayes.length + ' résultat(s) à régler, pour un total de <strong>' +
          LC.money(impayes.reduce(function (s, r) { return s + r.montant; }, 0)) + '</strong>. Le paiement débloque les valeurs, le compte rendu et le PDF.</div>' : '') +
        '<div class="toolbar"><div class="search"><i class="fa fa-search" aria-hidden="true"></i><input class="input" id="res-q" type="search" maxlength="100" placeholder="Titre, analyse, médecin…" aria-label="Rechercher un résultat"></div>' +
        '<div class="chips" id="res-filtres"><button type="button" class="chip on" data-f="">Tous</button><button type="button" class="chip" data-f="impaye">À payer</button><button type="button" class="chip" data-f="paye">Payés</button><button type="button" class="chip" data-f="hors">Hors norme</button></div>' +
        '<select class="input res-tri" id="res-tri" aria-label="Trier"><option value="recent">Plus récents</option><option value="ancien">Plus anciens</option><option value="titre">Titre A → Z</option></select></div>' +
        '<div class="res-liste" id="res-liste"></div><div class="res-comparer" id="res-comparer" role="status" hidden></div><div id="res-partages"></div>';
      lignes();
      LC.$('#res-q').addEventListener('input', lignes);
      LC.$('#res-tri').addEventListener('change', lignes);
      LC.$('#res-filtres').addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        filtre = b.dataset.f;
        LC.$$('#res-filtres .chip').forEach(function (c) { c.classList.toggle('on', c === b); });
        lignes();
      });
      return partages(null);
    }).catch(function (err) { R.erreur(hote, err); });
  }

  /* ---------- Comparaison de deux résultats ---------- */
  var RETOUR = '<p><a href="resultats.html"><i class="fa fa-arrow-left" aria-hidden="true"></i> Tous mes résultats</a></p>';
  function afficherComparaison(ids) {
    Promise.all(ids.map(function (id) { return LC.api('/api/resultats/' + id); })).then(function (d) {
      var deux = d.map(function (x) { return x.resultat; }).sort(TRIS.ancien), params = {};
      if (deux.some(function (r) { return !r.paye; })) throw new Error('Réglez les deux résultats pour les comparer.');
      LC.$('#res-h1').textContent = 'Comparer deux résultats';
      deux.forEach(function (r, i) { r.valeurs.forEach(function (v) { (params[R.cle(v.parametre)] = params[R.cle(v.parametre)] || [null, null])[i] = v; }); });
      var ecart = function (v) { return v.refMin !== null && v.valeur < v.refMin ? v.refMin - v.valeur : v.refMax !== null && v.valeur > v.refMax ? v.valeur - v.refMax : 0; };
      var cellule = function (v) { return v ? '<strong>' + R.nombre(v.valeur) + esc(R.unite(v)) + '</strong> ' + R.badgeEtat(v) : '<span class="muted">Non mesuré</span>'; };
      var corps = Object.keys(params).map(function (k) {
        var a = params[k][0], b = params[k][1], comparable = a && b && a.unite === b.unite, diff = comparable ? b.valeur - a.valeur : 0, e = comparable ? ecart(b) - ecart(a) : 0;
        return '<tr><th scope="row">' + esc((a || b).parametre) + '</th><td>' + cellule(a) + '</td><td>' + cellule(b) + '</td><td>' + (comparable ? (diff > 0 ? '+' : '') + R.nombre(diff) + esc(R.unite(b)) + (a.valeur ? '<small>' + (diff > 0 ? '+' : '') + R.nombre(Math.round(diff / Math.abs(a.valeur) * 1000) / 10) + ' %</small>' : '') : '—') + '</td><td>' +
          (!comparable ? '<span class="muted">Non comparable</span>' : e < -1e-9 ? R.bilan('amelioration') : e > 1e-9 ? R.bilan('degradation') : R.badge('Stable', 'confirme')) + '</td></tr>';
      }).join('');
      hote.innerHTML = RETOUR + '<div class="card card-pad">' + (corps ? '<div class="table-scroll"><table class="res-table"><thead><tr><th scope="col">Paramètre</th>' + deux.map(function (r) {
        return '<th scope="col"><a href="resultats.html?id=' + r.id + '">' + esc(r.titre) + '</a><small>' + R.date(r.dateAnalyse) + '</small></th>';
      }).join('') + '<th scope="col">Écart</th><th scope="col">Bilan</th></tr></thead><tbody>' + corps + '</tbody></table></div><p class="muted">Amélioration : la valeur se rapproche de la référence. Dégradation : elle s’en éloigne.</p>' : '<p>Ces résultats ne contiennent aucune valeur chiffrée.</p>') + '</div>';
    }).catch(function (err) { R.erreur(hote, err); });
  }

  /* ---------- Liens de partage ---------- */
  var ETATS = { actif: ['Actif', 'confirme'], expire: ['Expiré', 'attente'], revoque: ['Révoqué', 'annule'] };
  function partages(idResultat) {
    return LC.api('/api/resultats/partages').then(function (d) {
      var liste = d.partages.filter(function (p) { return !idResultat || p.resultatId === idResultat; });
      LC.$('#res-partages').innerHTML = !liste.length ? '' : '<h3 class="res-titre">Liens partagés</h3><ul class="res-partages">' + liste.map(function (p) {
        return '<li><div><strong>' + esc(p.destinataire) + '</strong> · ' + esc(p.titre) + '<small>Expire le ' + R.dateHeure(p.expireLe) + ' · ' +
          (p.consultations ? p.consultations + ' consultation(s), la dernière le ' + R.dateHeure(p.derniereConsultation) : 'jamais consulté') + '</small></div>' +
          R.badge(ETATS[p.etat][0], ETATS[p.etat][1]) + (p.etat === 'actif' ? '<button type="button" class="btn btn-danger btn-sm" data-revoquer="' + p.id + '">Révoquer</button>' : '') + '</li>';
      }).join('') + '</ul>';
    });
  }
  hote.addEventListener('click', function (e) {
    var b = e.target.closest('[data-revoquer]'); if (!b) return;
    LC.confirm('Révoquer ce lien ?', 'Le médecin ne pourra plus ouvrir le résultat avec ce lien.', 'Révoquer', true).then(function (ok) {
      if (!ok) return;
      return LC.api('/api/resultats/partages/' + b.dataset.revoquer + '/revoquer', { method: 'POST', body: {} })
        .then(function () { LC.toast('Lien révoqué.', 'ok'); return partages(courant); });
    }).catch(function (err) { LC.toast(err.message, 'err'); });
  });

  /* ---------- Questions à poser au médecin, d’après les valeurs ---------- */
  function questions(r) {
    var liste = [];
    r.valeurs.forEach(function (v) {
      var valeur = v.parametre + ' (' + R.nombre(v.valeur) + R.unite(v) + ')';
      if (v.etat === 'critique') liste.push('Ma valeur de ' + valeur + ' est critique : que dois-je faire dès maintenant ?');
      else if (v.etat === 'anormal') liste.push('Ma valeur de ' + valeur + ' est ' + (v.niveau === 'faible' ? 'basse' : 'élevée') + ' : faut-il un traitement ou un contrôle ?');
      if (v.precedent && v.precedent.evaluation === 'degradation') liste.push(v.parametre + ' s’éloigne de la référence depuis le ' + R.date(v.precedent.date) + ' : qu’est-ce qui peut l’expliquer ?');
    });
    return liste.concat('Dans combien de temps dois-je refaire ce bilan ?', 'Dois-je changer mon alimentation ou mon activité physique ?');
  }
  function copier(texte, message) {
    (navigator.clipboard ? navigator.clipboard.writeText(texte) : Promise.reject()).then(function () { LC.toast(message, 'ok'); }, function () { LC.toast('Copie impossible : sélectionnez le texte à la main.', 'err'); });
  }
  function exporterCsv(r) {
    var n = function (x) { return x === null ? '' : String(x).replace('.', ','); };
    var lignes = [['Paramètre', 'Valeur', 'Unité', 'Référence min', 'Référence max', 'État', 'Valeur précédente']].concat(r.valeurs.map(function (v) {
      return [v.parametre, n(v.valeur), v.unite, n(v.refMin), n(v.refMax), v.etat, v.precedent ? n(v.precedent.valeur) : ''];
    }));
    /* L’apostrophe empêche un tableur d’exécuter un texte commençant par = + - @ */
    R.telecharger('LabConnect-resultat-' + r.id + '.csv', '\uFEFF' + lignes.map(function (l) {
      return l.map(function (c) { return '"' + String(c).replace(/^(?=[=+@]|-\D)/, "'").replace(/"/g, '""') + '"'; }).join(';');
    }).join('\r\n'), 'text/csv');
  }

  /* ---------- Détail ---------- */
  function afficherDetail(id) {
    courant = id;
    LC.api('/api/resultats/' + id).then(function (d) {
      var r = d.resultat;
      LC.$('#res-h1').textContent = r.titre;
      document.title = r.titre + ' – LabConnect';
      if (!r.paye) {
        hote.innerHTML = R.vide('fa-lock', 'Résultat à régler', 'Frais : ' + LC.money(r.montant) + '. Le paiement débloque les valeurs, le compte rendu et le PDF signé.', ['paiement.html?id=' + id, 'Payer ' + LC.money(r.montant)]);
        return;
      }
      var aPoser = questions(r);
      hote.innerHTML = RETOUR +
        '<div class="card card-pad"><dl class="detail-dl"><dt>Analyse</dt><dd>' + esc(r.analyse) + '</dd><dt>Prélèvement</dt><dd>' + R.date(r.dateAnalyse) + '</dd><dt>Laboratoire</dt><dd>' + esc(r.labo) + '</dd>' +
        '<dt>Médecin</dt><dd>' + esc(r.medecin) + '</dd><dt>Publié le</dt><dd>' + R.dateHeure(r.publieLe) + '</dd><dt>Frais</dt><dd>' + LC.money(r.montant) + ' ' + R.badge('Payé', 'confirme') + '</dd></dl>' +
        R.tableauValeurs(r.valeurs) + '<h3 class="res-titre">Compte rendu</h3><p class="res-texte">' + esc(r.compteRendu) + '</p>' +
        '<div class="res-actions"><a class="btn btn-primary" href="/api/resultats/' + id + '/pdf" target="_blank" rel="noopener"><i class="fa fa-file-pdf-o" aria-hidden="true"></i> Ouvrir le PDF signé</a>' +
        (r.valeurs.length ? '<a class="btn btn-outline" href="evolution.html"><i class="fa fa-line-chart" aria-hidden="true"></i> Voir l’évolution</a><button type="button" class="btn btn-ghost" id="res-csv"><i class="fa fa-download" aria-hidden="true"></i> Valeurs (CSV)</button>' : '') + '</div></div>' +
        '<div class="card card-pad res-partager"><h3>Questions pour mon médecin</h3><p class="muted">Préparées à partir de vos valeurs, à emporter en consultation.</p><ol class="res-questions">' + aPoser.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol>' +
        '<button type="button" class="btn btn-outline btn-sm" id="res-copier-q">Copier les questions</button></div>' +
        '<div class="card card-pad res-partager"><h3>Partager avec un médecin</h3><p class="muted">Le médecin ouvre ce résultat sans compte, pendant la durée choisie. Vous pouvez révoquer le lien à tout moment.</p>' +
        '<form id="part-form" novalidate><div class="res-form"><div class="field"><label for="part-nom">Nom du médecin</label><input class="input" id="part-nom" maxlength="100" placeholder="Dr Prénom Nom" autocomplete="off"></div>' +
        '<div class="field"><label for="part-duree">Durée</label><select class="input" id="part-duree"><option value="24">24 heures</option><option value="72">3 jours</option><option value="168">7 jours</option></select></div>' +
        '<button type="submit" class="btn btn-primary">Créer le lien</button></div><div class="alert err" id="part-err" role="alert"></div></form><div id="part-lien"></div><div id="res-partages"></div></div>';
      if (LC.$('#res-csv')) LC.$('#res-csv').addEventListener('click', function () { exporterCsv(r); });
      LC.$('#res-copier-q').addEventListener('click', function () { copier(aPoser.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n'), 'Questions copiées.'); });
      LC.$('#part-form').addEventListener('submit', partager);
      return partages(id);
    }).catch(function (err) { R.erreur(hote, err); });
  }

  function partager(e) {
    e.preventDefault();
    var nom = LC.$('#part-nom').value.trim(), alerte = LC.$('#part-err'), bouton = e.target.querySelector('[type=submit]');
    var erreur = function (m) { alerte.textContent = m; alerte.classList.toggle('show', !!m); };
    erreur(/^[\p{L}.' -]{2,100}$/u.test(nom) ? '' : 'Indiquez le nom du médecin (2 à 100 lettres).');
    if (alerte.textContent) return;
    bouton.disabled = true;
    LC.api('/api/resultats/' + courant + '/partager', { method: 'POST', body: { destinataire: nom, duree: Number(LC.$('#part-duree').value) } }).then(function (d) {
      LC.$('#part-lien').innerHTML = '<div class="res-lien">' + R.qr(d.qr) + '<div><strong>Lien pour ' + esc(d.destinataire) + '</strong><p class="muted">Copiez-le maintenant : il ne sera plus affiché. Il expire le ' + R.dateHeure(d.expireLe) + '.</p>' +
        '<input class="input" id="part-url" readonly aria-label="Lien de partage" value="' + esc(d.url) + '"><button type="button" class="btn btn-outline btn-sm" id="part-copier">Copier le lien</button> <a class="btn btn-ghost btn-sm" href="mailto:?subject=' + encodeURIComponent('Résultat d’analyse') + '&body=' + encodeURIComponent('Bonjour Docteur,\n\nVoici le lien vers mon résultat :\n' + d.url + '\n\nCordialement.') + '">Envoyer par e-mail</a></div></div>';
      LC.$('#part-copier').addEventListener('click', function () {
        LC.$('#part-url').select();
        copier(d.url, 'Lien copié.');
      });
      e.target.reset();
      return partages(courant);
    }).catch(function (err) { erreur(err.message); }).then(function () { bouton.disabled = false; });
  }

  R.connecte(function () {
    var deux = (/^(\d+),(\d+)$/.exec(new URLSearchParams(location.search).get('comparer') || '') || []).slice(1).map(Number);
    if (R.id()) afficherDetail(R.id());
    else if (deux.length && deux[0] !== deux[1]) afficherComparaison(deux);
    else afficherListe();
  });
})();
