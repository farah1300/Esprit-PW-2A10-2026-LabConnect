/* LabConnect – Mon suivi : indice, points d'attention et calendrier des contrôles (calculs : lc-resultats-commun.js) */
(function () {
  'use strict';
  var esc = LC.esc, R = LC.resultats, hote = LC.$('#suivi'), plans = [];
  var COULEURS = { critique: 'crit', anormal: 'warn', normal: 'ok' };

  /* ---------- 1. Indice ---------- */
  function carteIndice(series, resultats) {
    var n = R.indice(series), aPayer = resultats.filter(function (r) { return !r.paye; }).length;
    var classe = n.score >= 80 ? 'ok' : n.score >= 50 ? 'warn' : 'crit';
    return '<section class="card card-pad suivi-indice"><h3>Indice de suivi</h3><div class="suivi-anneau ' + classe + '" style="--p:' + n.score + '" role="img" aria-label="Indice ' + n.score + ' sur 100"><strong>' + n.score + '</strong><small>/ 100</small></div>' +
      '<p>' + esc(n.message) + '</p><ul class="suivi-compte"><li><i class="pt ok"></i><b>' + n.normal + '</b> normal</li><li><i class="pt warn"></i><b>' + n.anormal + '</b> hors norme</li><li><i class="pt crit"></i><b>' + n.critique + '</b> critique</li></ul>' +
      '<p class="muted">Dernière mesure de ' + series.length + ' paramètre(s), ' + resultats.length + ' résultat(s)' + (aPayer ? ', dont ' + aPayer + ' à régler' : '') + '.</p></section>';
  }

  /* ---------- 2. À surveiller : une ligne par paramètre, puis les frais à régler ---------- */
  function pointsAttention(series, resultats) {
    var items = [];
    series.forEach(function (s) {
      var d = R.dernier(s), tendance = s.prevision && s.prevision.disponible && s.prevision.risque !== 'aucun' ? s.prevision.message : '';
      if (d.etat === 'normal' && !tendance) return;
      items.push({
        rang: d.etat === 'critique' ? 0 : d.etat === 'anormal' ? 1 : 2, classe: d.etat === 'normal' ? 'warn' : COULEURS[d.etat], titre: s.parametre,
        badge: d.etat === 'normal' ? R.badge('Tendance', 'attente') : R.badgeEtat(d),
        texte: R.nombre(d.valeur) + R.unite(s) + ' le ' + R.date(d.date) + ' (référence ' + R.reference(s) + ').' + (d.etat === 'critique' ? ' Contactez rapidement votre médecin.' : ''),
        tendance: tendance, lien: d.etat === 'normal' ? ['evolution.html', 'Voir la courbe'] : ['resultats.html?id=' + d.resultatId, 'Voir le résultat']
      });
    });
    resultats.filter(function (r) { return !r.paye; }).forEach(function (r) {
      items.push({ rang: 3, classe: 'info', titre: r.titre, badge: R.badge('À payer', 'attente'), texte: LC.money(r.montant) + ' à régler pour voir les valeurs et le PDF.', tendance: '', lien: ['paiement.html?id=' + r.id, 'Payer'] });
    });
    return items.sort(function (a, b) { return a.rang - b.rang; });
  }
  function carteAttention(items) {
    return '<section class="card card-pad"><h3>Ce qui demande votre attention</h3>' + (items.length ? '<ul class="suivi-liste">' + items.map(function (i) {
      return '<li class="' + i.classe + '"><div><strong>' + esc(i.titre) + '</strong> ' + i.badge + '<p>' + esc(i.texte) + '</p>' + (i.tendance ? '<p class="muted">' + esc(i.tendance) + '</p>' : '') + '</div><a class="btn btn-ghost btn-sm" href="' + i.lien[0] + '">' + i.lien[1] + '</a></li>';
    }).join('') + '</ul>' : '<div class="alert okk show"><strong>Tout est en ordre.</strong> Aucune valeur hors norme ni tendance inquiétante.</div>') + '</section>';
  }

  /* ---------- 3. Calendrier des contrôles ---------- */
  function delai(date) {
    var jours = Math.round((date - new Date(LC.todayStr() + 'T00:00:00')) / 86400000);
    if (jours < 0) return R.badge('En retard de ' + -jours + ' j', 'attente');
    return R.badge(jours === 0 ? 'Aujourd’hui' : jours < 60 ? 'Dans ' + jours + ' j' : 'Dans ' + Math.round(jours / 30) + ' mois', jours < 30 ? 'attente' : 'confirme');
  }
  function carteCalendrier() {
    return '<section class="card card-pad suivi-large"><div class="evo-tete"><h3>Mes prochains contrôles</h3><button type="button" class="btn btn-outline btn-sm" data-agenda="tous"><i class="fa fa-calendar-plus-o" aria-hidden="true"></i> Tout ajouter à mon agenda</button></div>' +
      '<ul class="suivi-plan">' + plans.map(function (p, i) {
        return '<li><div class="suivi-date"><b>' + LC.pad(p.date.getDate()) + '</b><span>' + p.date.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) + '</span></div><div><strong>' + esc(p.serie.parametre) + '</strong> ' + delai(p.date) +
          '<p class="muted">Dernière mesure : ' + R.nombre(p.point.valeur) + esc(R.unite(p.serie)) + ' le ' + R.date(p.point.date) + ', ' + p.raison + '</p></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-agenda="' + i + '" aria-label="Ajouter le contrôle ' + esc(p.serie.parametre) + ' à mon agenda">Agenda</button></li>';
      }).join('') + '</ul><p class="muted">Rythme indicatif : 2 semaines si la valeur est critique, 3 mois si elle est hors norme ou en alerte, 12 mois sinon. Votre médecin reste seul juge.</p>' +
      '<a class="btn btn-primary" href="rendez-vous.html">Prendre rendez-vous</a></section>';
  }

  /* Fichier .ics lu par Google Agenda, Outlook et Apple Calendrier */
  function agenda(liste) {
    var jour = function (d) { return d.getFullYear() + LC.pad(d.getMonth() + 1) + LC.pad(d.getDate()); };
    var txt = function (t) { return t.replace(/[\\;,]/g, '\\$&'); };
    var lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LabConnect//Mon suivi//FR'];
    liste.forEach(function (p) {
      var fin = new Date(p.date); fin.setDate(fin.getDate() + 1);
      lignes.push('BEGIN:VEVENT', 'UID:' + R.cle(p.serie.parametre).replace(/[^a-z0-9]/g, '') + '-' + jour(p.date) + '@labconnect.tn', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''),
        'DTSTART;VALUE=DATE:' + jour(p.date), 'DTEND;VALUE=DATE:' + jour(fin), 'SUMMARY:' + txt('Contrôle ' + p.serie.parametre + ' – LabConnect'),
        'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + txt('Contrôle ' + p.serie.parametre + ' demain'), 'END:VALARM', 'END:VEVENT');
    });
    R.telecharger('LabConnect-suivi.ics', lignes.concat('END:VCALENDAR').join('\r\n') + '\r\n', 'text/calendar');
  }
  hote.addEventListener('click', function (e) {
    var b = e.target.closest('[data-agenda]');
    if (b) agenda(b.dataset.agenda === 'tous' ? plans : [plans[b.dataset.agenda]]);
  });

  R.connecte(function () {
    Promise.all([LC.api('/api/resultats/evolution'), LC.api('/api/resultats')]).then(function (d) {
      var series = d[0].series, resultats = d[1].resultats, attention = pointsAttention(series, resultats);
      if (!series.length) {
        hote.innerHTML = attention.length ? carteAttention(attention) : R.vide('fa-heartbeat', 'Rien à suivre pour le moment', 'Votre suivi apparaît après votre premier résultat publié et réglé.', ['resultats.html', 'Voir mes résultats']);
        return;
      }
      plans = R.planSuivi(series);
      hote.innerHTML = '<div class="suivi-grille">' + carteIndice(series, resultats) + carteAttention(attention) + carteCalendrier() + '</div>';
    }).catch(function (err) { R.erreur(hote, err); });
  });
})();
