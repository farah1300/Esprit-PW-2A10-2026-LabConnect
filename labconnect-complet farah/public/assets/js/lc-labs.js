/* LabConnect – Laboratoires : accueil, liste (filtres, prix, carte, « près de moi »), détail */
(function () {
  'use strict';
  var $ = LC.$, esc = LC.esc;

  /* ---------- Accueil ---------- */
  function initHome() {
    var box = $('#featured-labs'); if (!box) return;
    LC.api('/api/labs').then(function (d) {
      $('#stat-labs').textContent = d.labs.length;
      box.innerHTML = d.labs.length ? d.labs.slice(0, 3).map(function (l) { return LC.labCard(l); }).join('') :
        '<div class="empty" style="grid-column:1/-1"><i class="fa fa-flask" aria-hidden="true"></i>Aucun laboratoire pour le moment.</div>';
    }).catch(function () { box.innerHTML = '<div class="alert err show" style="grid-column:1/-1">Impossible de charger les laboratoires. Réessayez plus tard.</div>'; });
    LC.api('/api/exams').then(function (d) { $('#stat-exams').textContent = d.exams.length; }).catch(function () {});
  }

  /* ---------- Liste ---------- */
  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371, rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function initList() {
    var list = $('#lab-list'); if (!list) return;
    var all = [], city = '', view = 'list', pos = null, map = null, layer = null;
    var els = { q: $('#lab-q'), an: $('#lab-an'), max: $('#lab-max'), sort: $('#lab-sort') };
    var params = new URLSearchParams(location.search);
    els.q.value = params.get('q') || '';
    function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function priceOf(l, anId) {
      if (!anId) return l.minPrice;
      var a = l.analyses.filter(function (x) { return x.id === anId; })[0]; return a ? a.price : null;
    }
    function filtered() {
      var term = norm(els.q.value.trim()), anId = Number(els.an.value) || 0, max = parseFloat(els.max.value);
      var res = all.filter(function (l) {
        if (city && l.city !== city) return false;
        if (term && norm([l.name, l.city, l.address, l.services.join(' ')].join(' ')).indexOf(term) === -1) return false;
        var p = priceOf(l, anId);
        if (anId && p == null) return false;
        if (!isNaN(max) && (p == null || p > max)) return false;
        return true;
      }).map(function (l) {
        return { lab: l, price: priceOf(l, anId), dist: pos && l.lat != null ? haversine(pos.lat, pos.lng, l.lat, l.lng) : null };
      });
      var s = els.sort.value;
      res.sort(function (a, b) {
        if (s === 'price') return (a.price == null) - (b.price == null) || a.price - b.price;
        if (s === 'dist') return (a.dist == null) - (b.dist == null) || a.dist - b.dist;
        return a.lab.name.localeCompare(b.lab.name, 'fr');
      });
      return res;
    }
    function render() {
      var res = filtered();
      $('#lab-empty').hidden = res.length > 0;
      $('#lab-count').textContent = res.length + ' laboratoire' + (res.length > 1 ? 's' : '') + ' trouvé' + (res.length > 1 ? 's' : '');
      list.hidden = view !== 'list'; $('#map-wrap').hidden = view !== 'map';
      list.innerHTML = res.map(function (r) { return LC.labCard(r.lab, { distance: r.dist }); }).join('');
      if (view === 'map') renderMap(res);
    }
    function renderChips() {
      var cities = all.map(function (l) { return l.city; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).sort();
      $('#city-chips').innerHTML = ['Toutes'].concat(cities).map(function (c) {
        var v = c === 'Toutes' ? '' : c; return '<button type="button" class="chip' + (v === city ? ' on' : '') + '" data-city="' + esc(v) + '">' + esc(c) + '</button>';
      }).join('');
    }
    function renderMap(res) {
      if (typeof L === 'undefined') { $('#lab-map').innerHTML = '<div class="empty">La carte n’a pas pu être chargée.</div>'; return; }
      if (!map) { map = L.map('lab-map').setView([34.0, 9.5], 6); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' }).addTo(map); layer = L.layerGroup().addTo(map); }
      setTimeout(function () { map.invalidateSize(); }, 50);
      layer.clearLayers();
      var pts = [], missing = [];
      res.forEach(function (r) {
        var l = r.lab;
        if (l.lat == null || l.lng == null) { missing.push(l.name); return; }
        pts.push([l.lat, l.lng]);
        L.marker([l.lat, l.lng]).addTo(layer).bindPopup('<strong>' + esc(l.name) + '</strong><br>' + esc(l.address) + ', ' + esc(l.city) + '<br>' + esc(l.phone) + '<br>' + esc(LC.hoursSummary(l.hours)) +
          (l.minPrice != null ? '<br>Dès ' + LC.money(l.minPrice) : '') + '<br><a href="laboratoire.html?id=' + l.id + '">Détails</a> · <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + l.lat + ',' + l.lng + '">Itinéraire</a>');
      });
      if (pos) { pts.push([pos.lat, pos.lng]); L.circleMarker([pos.lat, pos.lng], { radius: 8, color: '#4A1E56', fillColor: '#A6CFF7', fillOpacity: 1 }).addTo(layer).bindPopup('Vous êtes ici'); }
      if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 13 });
      $('#unlocated').textContent = missing.length ? 'Non localisés sur la carte : ' + missing.join(', ') : '';
    }

    ['input', 'change'].forEach(function (ev) { [els.q, els.an, els.max, els.sort].forEach(function (e) { e.addEventListener(ev, render); }); });
    $('#city-chips').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; city = b.dataset.city; renderChips(); render(); });
    LC.$$('.view-switch button').forEach(function (b) { b.addEventListener('click', function () {
      view = b.dataset.view; LC.$$('.view-switch button').forEach(function (x) { x.classList.toggle('on', x === b); }); render(); }); });
    $('#lab-reset').addEventListener('click', function () { els.q.value = ''; els.an.value = ''; els.max.value = ''; els.sort.value = 'name'; city = ''; renderChips(); render(); });
    $('#lab-near').addEventListener('click', function () {
      var msg = $('#near-msg');
      if (!navigator.geolocation) { msg.textContent = 'La géolocalisation n’est pas disponible sur cet appareil : filtrez par ville.'; msg.classList.add('show'); return; }
      msg.textContent = 'Localisation en cours… (votre position reste dans votre navigateur, elle n’est pas envoyée au serveur)'; msg.classList.add('show');
      navigator.geolocation.getCurrentPosition(function (p) {
        pos = { lat: p.coords.latitude, lng: p.coords.longitude }; els.sort.value = 'dist';
        msg.textContent = 'Laboratoires classés par distance depuis votre position.'; render();
      }, function () { msg.textContent = 'Localisation refusée ou indisponible : utilisez le filtre par ville.'; msg.classList.add('show'); }, { timeout: 10000 });
    });

    LC.api('/api/labs').then(function (d) {
      all = d.labs;
      var seen = {}, opts = [];
      all.forEach(function (l) { l.analyses.forEach(function (a) { if (!seen[a.id]) { seen[a.id] = 1; opts.push(a); } }); });
      opts.sort(function (a, b) { return a.name.localeCompare(b.name, 'fr'); });
      els.an.innerHTML = '<option value="">Toutes les analyses</option>' + opts.map(function (a) { return '<option value="' + a.id + '">' + esc(a.name) + '</option>'; }).join('');
      var pre = params.get('analyse'); if (pre) els.an.value = pre;
      renderChips(); render();
    }).catch(function () { list.innerHTML = '<div class="alert err show" style="grid-column:1/-1">Impossible de charger les laboratoires.</div>'; });
  }

  /* ---------- Détail ---------- */
  function initDetail() {
    var host = $('#lab-detail'); if (!host || !$('#lab-title')) return;
    var id = new URLSearchParams(location.search).get('id');
    LC.api('/api/labs/' + encodeURIComponent(id || 0)).then(function (d) {
      var l = d.lab;
      document.title = l.name + ' – LabConnect';
      $('#lab-title').textContent = l.name; $('#crumb-name').textContent = l.name; $('#lab-sub').textContent = l.city + ' · ' + l.address;
      var todayKey = LC.dayKey(LC.todayStr());
      var hoursRows = LC.DAYS.map(function (day) {
        var h = l.hours[day[0]];
        return '<tr class="' + (day[0] === todayKey ? 'today' : '') + '"><td>' + day[1] + '</td><td class="' + (h ? '' : 'closed') + '">' + LC.hoursText(h) + '</td></tr>';
      }).join('');
      var open = LC.isOpenNow(l.hours), hasGeo = l.lat != null && l.lng != null, map;
      if (hasGeo) {
        var bbox = [l.lng - 0.012, l.lat - 0.007, l.lng + 0.012, l.lat + 0.007].join('%2C');
        map = '<div class="card card-pad" style="margin-top:24px"><h3>Localisation</h3><iframe class="map-frame" style="min-height:300px" title="Carte – ' + esc(l.name) + '" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&amp;layer=mapnik&amp;marker=' + l.lat + '%2C' + l.lng + '"></iframe>' +
          '<p style="margin:14px 0 0"><a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + l.lat + ',' + l.lng + '"><i class="fa fa-location-arrow" aria-hidden="true"></i> Itinéraire</a></p></div>';
      } else map = '<div class="card card-pad" style="margin-top:24px"><h3>Localisation</h3><p>' + esc(l.address) + ', ' + esc(l.city) + '</p><a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.name + ' ' + l.address + ' ' + l.city) + '"><i class="fa fa-location-arrow" aria-hidden="true"></i> Voir sur la carte</a></div>';

      var cats = {}; l.analyses.forEach(function (a) { (cats[a.category] = cats[a.category] || []).push(a); });
      var priceBlock = Object.keys(cats).map(function (c) {
        return '<div class="cat-title">' + esc(c) + '</div><table class="price-table"><tbody>' + cats[c].map(function (a) {
          return '<tr><td><strong>' + esc(a.name) + '</strong>' + (a.fasting ? ' <span class="tag">À jeun</span>' : '') + (a.description ? '<br><small class="muted">' + esc(a.description) + '</small>' : '') + '</td><td class="p">' + LC.money(a.price) + '</td><td style="text-align:right"><button class="btn btn-ghost btn-sm" type="button" data-cart="' + a.id + '" aria-label="Ajouter ' + esc(a.name) + ' au panier" title="Ajouter au panier"><i class="fa fa-shopping-basket" aria-hidden="true"></i></button> <a class="btn btn-outline btn-sm" style="margin-left:0" href="rendez-vous.html?lab=' + l.id + '&a=' + a.id + '">Réserver</a></td></tr>';
        }).join('') + '</tbody></table>';
      }).join('');

      host.innerHTML = '<div class="detail-layout"><div>' +
        '<div class="detail-img' + (l.image ? '' : ' noimg') + '" role="img" aria-label="Illustration – ' + esc(l.name) + '"' + (l.image ? ' style="background-image:url(\'' + esc(l.image) + '\')"' : '') + '></div>' +
        '<div class="card card-pad"><h3>À propos</h3><p>' + esc(l.description || 'Laboratoire d’analyses médicales partenaire de LabConnect.') + '</p>' +
        (l.homeCollection ? '<span class="tag ok"><i class="fa fa-home" aria-hidden="true"></i> Prélèvement à domicile disponible</span>' : '') + '</div>' +
        '<div class="card card-pad" style="margin-top:24px"><h3>Analyses et tarifs</h3>' + (priceBlock || '<p class="muted">Aucune analyse renseignée.</p>') + '</div>' + map + '</div>' +
        '<aside class="sticky"><div class="card card-pad"><p><span class="open-badge ' + (open ? 'open' : 'closed') + '"><i class="fa fa-circle" aria-hidden="true"></i> ' + (open ? 'Ouvert maintenant' : 'Fermé actuellement') + '</span></p>' +
        '<ul class="contact-list"><li><i class="fa fa-map-marker" aria-hidden="true"></i><div>' + esc(l.address) + '<br>' + esc(l.city) + '</div></li>' +
        '<li><i class="fa fa-phone" aria-hidden="true"></i><div><a href="tel:' + esc(l.phone.replace(/[^\d+]/g, '')) + '">' + esc(l.phone) + '</a></div></li>' +
        (l.email ? '<li><i class="fa fa-envelope-o" aria-hidden="true"></i><div><a href="mailto:' + esc(l.email) + '">' + esc(l.email) + '</a></div></li>' : '') + '</ul>' +
        '<h3>Horaires d’ouverture</h3><table class="hours"><tbody>' + hoursRows + '</tbody></table>' +
        '<a class="btn btn-primary btn-block" style="margin-top:20px" href="rendez-vous.html?lab=' + l.id + '"><i class="fa fa-calendar-check-o" aria-hidden="true"></i> Prendre rendez-vous</a></div></aside></div>';
    }).catch(function (err) {
      $('#lab-title').textContent = 'Laboratoire introuvable';
      host.innerHTML = '<div class="empty"><i class="fa fa-exclamation-circle" aria-hidden="true"></i><p>' + esc(err.message) + '</p><a class="btn btn-primary" href="laboratoires.html">Voir tous les laboratoires</a></div>';
    });
  }

  document.addEventListener('lc:ready', function () { initHome(); initList(); initDetail(); });
})();
