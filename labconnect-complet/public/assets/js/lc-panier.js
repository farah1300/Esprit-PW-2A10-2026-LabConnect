/* LabConnect – Panier d'analyses : boutons « Ajouter au panier » + page panier.html
   Utilise uniquement les classes CSS existantes du template. */
(function () {
  'use strict';
  var $ = LC.$, esc = LC.esc;

  /* ---------- Boutons [data-cart="id"] (catalogue, fiche laboratoire) ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cart]'); if (!b) return;
    b.disabled = true;
    LC.api('/api/panier', { method: 'POST', body: { analyseIds: [Number(b.dataset.cart)] } }).then(function (d) {
      LC.toast(d.message, 'ok');
      if (window.LCSidebar) window.LCSidebar.setCartCount(d.count);
    }).catch(function (err) {
      if (err.status === 401) {
        location.href = 'connexion.html?next=' + encodeURIComponent((location.pathname.split('/').pop() || 'analyses.html') + location.search);
        return;
      }
      LC.toast(err.message, 'err');
    }).then(function () { b.disabled = false; });
  });

  /* ---------- Page panier ---------- */
  var host = $('#cart'); if (!host) return;

  function bookUrl(d, lab) {
    return 'rendez-vous.html?lab=' + lab.id + d.items.map(function (i) { return '&a=' + i.id; }).join('');
  }

  function render(d) {
    if (window.LCSidebar) window.LCSidebar.setCartCount(d.count);
    if (!d.items.length) {
      host.innerHTML = '<div class="empty"><i class="fa fa-shopping-basket" aria-hidden="true"></i><h3>Votre panier est vide</h3><p>Ajoutez des analyses depuis le catalogue ou la fiche d’un laboratoire.</p><a class="btn btn-primary" href="analyses.html">Voir les analyses</a></div>';
      return;
    }
    var fasting = d.items.filter(function (i) { return i.fasting; }).map(function (i) { return i.name; });
    var complete = d.labs.some(function (l) { return l.complete; });

    var items = '<div class="card card-pad"><h3>Vos analyses (' + d.items.length + ' / ' + d.max + ')</h3><table class="price-table"><tbody>' + d.items.map(function (i) {
      return '<tr><td><strong>' + esc(i.name) + '</strong><br><small class="muted">' + esc(i.category) + '</small>' +
        (i.fasting ? ' <span class="tag">À jeun</span>' : '') + (i.available ? '' : '<br><small class="refusal-note">Plus disponible : retirez-la du panier.</small>') +
        '</td><td style="text-align:right"><button class="btn btn-ghost btn-sm" type="button" data-remove="' + i.id + '" aria-label="Retirer ' + esc(i.name) + '"><i class="fa fa-times" aria-hidden="true"></i> Retirer</button></td></tr>';
    }).join('') + '</tbody></table>' +
      (fasting.length ? '<div class="alert info show" style="margin-top:16px">À faire à jeun : ' + esc(fasting.join(', ')) + '. Demandez au laboratoire la durée de jeûne à respecter.</div>' : '') +
      '<p style="margin:16px 0 0"><a class="btn btn-outline btn-sm" href="analyses.html"><i class="fa fa-plus" aria-hidden="true"></i> Ajouter une analyse</a> <button class="btn btn-ghost btn-sm" type="button" id="cart-clear">Vider le panier</button></p></div>';

    var labs = '<div class="card card-pad" style="margin-top:24px"><h3>Choisissez un laboratoire</h3><p class="muted">Un rendez-vous se fait dans un seul laboratoire, qui doit proposer toutes vos analyses.</p>' +
      (complete ? '' : '<div class="alert info show">Aucun laboratoire ne propose toutes ces analyses ensemble. Retirez celles qui manquent, réservez, puis refaites un panier pour les autres.</div>') +
      '<table class="price-table"><tbody>' + d.labs.map(function (l) {
        return '<tr><td><a href="laboratoire.html?id=' + l.id + '">' + esc(l.name) + '</a><br><small class="muted">' + esc(l.city) + '</small>' +
          (l.complete ? '' : '<br><small class="muted">Manque : ' + esc(l.missing.join(', ')) + '</small>') + '</td>' +
          '<td class="p">' + (l.complete ? LC.money(l.total) : '<span class="muted">' + l.offered.length + ' / ' + d.items.length + '</span>') + (l.cheapest ? '<br><span class="tag ok">Le moins cher</span>' : '') +
          (l.complete ? '<br><a class="btn btn-primary btn-sm" style="margin-top:6px" href="' + bookUrl(d, l) + '">Réserver</a>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    host.innerHTML = items + labs;
  }

  function call(url, method) {
    LC.api(url, { method: method }).then(render).catch(function (err) { LC.toast(err.message, 'err'); });
  }
  host.addEventListener('click', function (e) {
    var b = e.target.closest('[data-remove]');
    if (b) { call('/api/panier/' + b.dataset.remove, 'DELETE'); return; }
    if (e.target.closest('#cart-clear')) {
      LC.confirm('Vider le panier', 'Toutes les analyses seront retirées.', 'Vider', true).then(function (ok) { if (ok) call('/api/panier', 'DELETE'); });
    }
  });

  document.addEventListener('lc:ready', function () {
    LC.api('/api/panier').then(render).catch(function (err) {
      if (err.status === 401) { location.href = 'connexion.html?next=panier.html'; return; }
      host.innerHTML = '<div class="alert err show">' + esc(err.message) + '</div>';
    });
  });
})();
