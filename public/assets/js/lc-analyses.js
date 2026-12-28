/* LabConnect – Catalogue d'analyses + comparaison des prix */
(function () {
  'use strict';
  var $ = LC.$, esc = LC.esc;
  if (!$('#an-list')) return;
  var all = [], cat = '';
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function render() {
    var term = norm($('#an-q').value.trim());
    var res = all.filter(function (a) { return (!cat || a.category === cat) && (!term || norm(a.name + ' ' + a.category + ' ' + a.description).indexOf(term) !== -1); });
    $('#an-empty').hidden = res.length > 0;
    $('#an-count').textContent = res.length + ' analyse' + (res.length > 1 ? 's' : '');
    $('#an-list').innerHTML = res.map(function (a) {
      var min = a.minPrice;
      return '<article class="card an-card" data-id="' + a.id + '"><span class="tag" style="align-self:flex-start">' + esc(a.category) + (a.fasting ? ' · À jeun' : '') + '</span><h3>' + esc(a.name) + '</h3>' +
        (a.description ? '<p class="muted" style="margin:0;font-size:.9rem">' + esc(a.description) + '</p>' : '') +
        '<div class="from">À partir de ' + LC.money(min) + ' <small class="muted" style="font-weight:400">· ' + a.labsCount + ' laboratoire' + (a.labsCount > 1 ? 's' : '') + '</small></div>' +
        '<button class="btn btn-outline btn-sm" type="button" data-toggle="' + a.id + '"><i class="fa fa-balance-scale" aria-hidden="true"></i> Comparer les prix</button>' +
        (a.labsCount ? '<button class="btn btn-ghost btn-sm" style="margin-left:0" type="button" data-cart="' + a.id + '"><i class="fa fa-shopping-basket" aria-hidden="true"></i> Ajouter au panier</button>' : '') +
        '<div class="labs"><table class="price-table"><tbody>' + a.labs.map(function (l, i) {
          return '<tr><td><a href="laboratoire.html?id=' + l.id + '">' + esc(l.name) + '</a><br><small class="muted">' + esc(l.city) + '</small></td><td class="p">' + LC.money(l.price) + (i === 0 && a.labs.length > 1 ? '<br><span class="tag ok">Le moins cher</span>' : '') + '</td>' +
            '<td style="text-align:right"><a class="btn btn-primary btn-sm" href="rendez-vous.html?lab=' + l.id + '&a=' + a.id + '">Réserver</a></td></tr>';
        }).join('') + '</tbody></table></div></article>';
    }).join('');
  }
  function chips(cats) {
    $('#cat-chips').innerHTML = ['Toutes'].concat(cats).map(function (c) { var v = c === 'Toutes' ? '' : c; return '<button type="button" class="chip' + (v === cat ? ' on' : '') + '" data-c="' + esc(v) + '">' + esc(c) + '</button>'; }).join('');
  }
  $('#an-q').addEventListener('input', render);
  $('#cat-chips').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; cat = b.dataset.c; chips(window.__cats); render(); });
  $('#an-list').addEventListener('click', function (e) { var b = e.target.closest('[data-toggle]'); if (b) b.closest('.an-card').classList.toggle('open'); });
  LC.api('/api/analyses').then(function (d) {
    all = d.analyses; window.__cats = d.categories; chips(d.categories); render();
    var q = new URLSearchParams(location.search).get('q'); if (q) { $('#an-q').value = q; render(); }
  }).catch(function (e) { $('#an-list').innerHTML = '<div class="alert err show" style="grid-column:1/-1">' + esc(e.message) + '</div>'; });
})();
