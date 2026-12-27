/* LabConnect – Évolution des valeurs : courbes SVG, zone de référence et tendance estimée à 90 jours */
(function () {
  'use strict';
  var esc = LC.esc, R = LC.resultats, hote = LC.$('#evolution'), series = [], filtre = '';
  var RISQUES = { aucun: ['Tendance rassurante', 'okk'], surveillance: ['À surveiller', 'info'], alerte: ['Alerte : tendance défavorable', 'err'] };
  var dernier = R.dernier;
  var jourMs = function (iso) { return new Date(iso + 'T12:00:00').getTime(); };
  var court = function (iso) { return R.date(iso, { day: '2-digit', month: 'short', year: '2-digit' }); };

  /* Abscisse proportionnelle au temps : deux mesures proches sont proches sur la courbe */
  function courbe(s) {
    var L = 640, H = 250, G = 50, D = 58, T = 24, B = 34, P = 28, p = s.prevision;
    var pts = s.points.map(function (x) { return { t: jourMs(x.date), v: x.valeur, date: x.date, etat: x.etat }; });
    if (p && p.disponible) pts.push({ t: jourMs(p.dateHorizon), v: p.valeurPrevue, date: p.dateHorizon, etat: 'prevu' });
    var vals = pts.map(function (x) { return x.v; }).concat([s.refMin, s.refMax].filter(function (x) { return x !== null; }));
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), marge = (max - min) * 0.12 || Math.abs(max) * 0.1 || 1;
    var bas = min >= 0 ? Math.max(0, min - marge) : min - marge, haut = max + marge, t0 = pts[0].t, duree = pts[pts.length - 1].t - t0;
    var x = function (t) { return duree ? G + P + (L - G - D - P) * (t - t0) / duree : (G + L - D) / 2; };
    var y = function (v) { return T + (H - T - B) * (haut - v) / (haut - bas); };
    var svg = '';
    if (s.refMin !== null || s.refMax !== null) {
      var h = y(s.refMax === null ? haut : s.refMax), b = y(s.refMin === null ? bas : s.refMin);
      svg += '<rect class="ref" x="' + G + '" y="' + h + '" width="' + (L - G - D) + '" height="' + (b - h) + '"/>';
    }
    var brut = (haut - bas) / 4, ordre = Math.pow(10, Math.floor(Math.log10(brut))), n = brut / ordre, pas = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * ordre, i;
    for (var g = Math.ceil(bas / pas) * pas; g <= haut; g += pas) {
      svg += '<line class="grille" x1="' + G + '" x2="' + (L - D) + '" y1="' + y(g) + '" y2="' + y(g) + '"/><text x="' + (G - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + Number(g.toPrecision(3)).toLocaleString('fr-FR') + '</text>';
    }
    for (i = 1; i < pts.length; i++) svg += '<line class="trait ' + (pts[i].etat === 'prevu' ? 'prevu' : '') + '" x1="' + x(pts[i - 1].t) + '" y1="' + y(pts[i - 1].v) + '" x2="' + x(pts[i].t) + '" y2="' + y(pts[i].v) + '"/>';
    var finDate = -99, finVal = -99;
    pts.forEach(function (q, k) {
      var cx = x(q.t), prevu = q.etat === 'prevu', fin = k === pts.length - 1;
      svg += '<circle class="pt-' + q.etat + '" cx="' + cx + '" cy="' + y(q.v) + '" r="5"><title>' + court(q.date) + ' : ' + R.nombre(q.v) + esc(R.unite(s)) + '</title></circle>';
      if (cx - finVal > 44) { svg += '<text class="val" x="' + cx + '" y="' + (y(q.v) - 11) + '" text-anchor="middle">' + (prevu ? '≈ ' : '') + R.nombre(q.v) + '</text>'; finVal = cx; }
      if (cx - finDate > 72 && (fin || x(pts[pts.length - 1].t) - cx > 72)) { svg += '<text x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle">' + court(q.date) + '</text>'; finDate = cx; }
    });
    return '<svg class="evo-svg" viewBox="0 0 ' + L + ' ' + H + '" role="img" aria-label="Évolution de ' + esc(s.parametre) + ' : ' + s.points.length + ' mesure(s)">' + svg + '</svg>';
  }

  function carte(s) {
    var d = dernier(s), p = s.prevision, bloc = '';
    if (p) {
      bloc = p.disponible
        ? '<div class="alert show ' + RISQUES[p.risque][1] + '"><strong>' + RISQUES[p.risque][0] + '.</strong> ' + esc(p.message) + '<small>Tendance linéaire sur ' + p.nbPoints + ' mesures, fiabilité ' + esc(p.fiabilite) + '. Elle ne remplace pas l’avis de votre médecin.</small></div>'
        : '<p class="muted">' + esc(p.message) + '</p>';
    }
    return '<section class="card card-pad"><div class="evo-tete"><h3>' + esc(s.parametre) + '</h3>' + R.badgeEtat(d) + '</div>' +
      '<p class="muted">Dernière valeur : <strong>' + R.nombre(d.valeur) + esc(R.unite(s)) + '</strong> le ' + R.date(d.date) + ' · référence : ' + esc(R.reference(s)) + '</p>' + courbe(s) + bloc +
      '<details><summary>Voir les ' + s.points.length + ' mesure(s)</summary><table class="res-table"><tbody>' + s.points.slice().reverse().map(function (q) {
        return '<tr><td><a href="resultats.html?id=' + q.resultatId + '">' + R.date(q.date) + '</a></td><td><strong>' + R.nombre(q.valeur) + esc(R.unite(s)) + '</strong></td><td>' + R.badgeEtat(q) + '</td></tr>';
      }).join('') + '</tbody></table></details></section>';
  }

  var aSurveiller = function (s) { return s.prevision && s.prevision.disponible && s.prevision.risque !== 'aucun'; };
  var horsNorme = function (s) { return dernier(s).etat !== 'normal'; };
  function afficher() {
    var liste = series.filter(function (s) { return filtre === 'hors' ? horsNorme(s) : filtre === 'tendance' ? aSurveiller(s) : true; });
    LC.$('#evo-liste').innerHTML = liste.map(carte).join('') || '<div class="empty"><p>Aucun paramètre pour ce filtre.</p></div>';
  }

  R.connecte(function () {
    LC.api('/api/resultats/evolution').then(function (d) {
      series = d.series;
      if (!series.length) {
        hote.innerHTML = R.vide('fa-line-chart', 'Aucune valeur disponible', 'Vos courbes apparaissent une fois un résultat publié et réglé.', ['resultats.html', 'Voir mes résultats']);
        return;
      }
      hote.innerHTML = '<div class="toolbar"><div class="chips" id="evo-filtres"><button type="button" class="chip on" data-f="">Tous (' + series.length + ')</button>' +
        '<button type="button" class="chip" data-f="hors">Hors norme (' + series.filter(horsNorme).length + ')</button><button type="button" class="chip" data-f="tendance">Tendance à surveiller (' + series.filter(aSurveiller).length + ')</button></div></div>' +
        '<p class="muted">Zone verte : valeurs de référence. Pointillés : estimation à 90 jours.</p><div class="evo-liste" id="evo-liste"></div>';
      LC.$('#evo-filtres').addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        filtre = b.dataset.f;
        LC.$$('#evo-filtres .chip').forEach(function (c) { c.classList.toggle('on', c === b); });
        afficher();
      });
      afficher();
    }).catch(function (err) { R.erreur(hote, err); });
  });
})();
