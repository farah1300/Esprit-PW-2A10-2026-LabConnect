/* LabConnect – Assistant de réservation (4 étapes) */
(function () {
  'use strict';
  var $ = LC.$, esc = LC.esc;
  if (!$('#wizard')) return;

  var state = { step: 1, labs: [], lab: null, sel: [], home: false, date: '', time: '', user: null, ordData: null, ordName: '' };
  var MAX_AN = 8;
  var ORD_MAX = 2 * 1024 * 1024;
  var ORD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
  function selected() { return state.lab ? state.lab.analyses.filter(function (a) { return state.sel.indexOf(a.id) !== -1; }) : []; }
  function total() { return selected().reduce(function (s, a) { return s + a.price; }, 0); }
  var maxDate = LC.todayStr(180);

  function showErr(msg) { var e = $('#book-err'); e.textContent = msg || ''; e.classList.toggle('show', !!msg); }

  function go(n) {
    state.step = n; showErr('');
    LC.$$('[data-step]').forEach(function (s) { s.hidden = Number(s.dataset.step) !== n; });
    LC.$$('#stepper .s').forEach(function (s, i) {
      s.classList.toggle('cur', i + 1 === n); s.classList.toggle('done', i + 1 < n);
    });
    $('#btn-prev').style.visibility = n === 1 || n === 5 ? 'hidden' : 'visible';
    $('#wizard-nav').hidden = n === 5;
    $('#btn-next').innerHTML = n === 4 ? '<i class="fa fa-check" aria-hidden="true"></i> Confirmer le rendez-vous' : 'Suivant <i class="fa fa-arrow-right" aria-hidden="true"></i>';
    if (n === 4) fillSummary($('#summary'));
    window.scrollTo({ top: $('#wizard').offsetTop - 120, behavior: 'smooth' });
  }

  /* --- Étape 1 : laboratoires --- */
  function renderLabs() {
    $('#pick-labs').innerHTML = state.labs.map(function (l) {
      return '<button type="button" class="pick' + (state.lab && state.lab.id === l.id ? ' on' : '') + '" data-id="' + l.id + '"><strong>' + esc(l.name) + '</strong>' +
        '<small><i class="fa fa-map-marker" aria-hidden="true"></i> ' + esc(l.city) + ' · ' + esc(l.address) + '</small><small><i class="fa fa-clock-o" aria-hidden="true"></i> ' + esc(LC.hoursSummary(l.hours)) + '</small></button>';
    }).join('');
  }
  $('#pick-labs').addEventListener('click', function (e) {
    var b = e.target.closest('.pick'); if (!b) return;
    var lab = state.labs.filter(function (l) { return l.id === Number(b.dataset.id); })[0];
    if (!state.lab || state.lab.id !== lab.id) { state.lab = lab; state.sel = []; state.home = false; state.time = ''; }
    renderLabs(); showErr('');
  });

  /* --- Étape 2 : analyses (sélection multiple, prix du laboratoire) --- */
  function renderExams() {
    var l = state.lab;
    $('#pick-exams').innerHTML = l.analyses.map(function (a) {
      return '<button type="button" class="pick multi' + (state.sel.indexOf(a.id) !== -1 ? ' on' : '') + '" data-an="' + a.id + '"><span class="price">' + LC.money(a.price) + '</span><strong>' + esc(a.name) + '</strong><small>' + esc(a.category) + '</small></button>';
    }).join('');
    $('#total-val').textContent = LC.money(total());
    $('#home-wrap').hidden = !l.homeCollection;
    $('#f-home').checked = state.home && l.homeCollection;
  }
  $('#pick-exams').addEventListener('click', function (e) {
    var b = e.target.closest('.pick'); if (!b) return;
    var id = Number(b.dataset.an), i = state.sel.indexOf(id);
    if (i === -1) { if (state.sel.length >= MAX_AN) { showErr('Maximum ' + MAX_AN + ' analyses par rendez-vous.'); return; } state.sel.push(id); } else state.sel.splice(i, 1);
    renderExams(); showErr('');
  });
  $('#f-home').addEventListener('change', function () { state.home = this.checked; });

  /* --- Étape 3 : date + créneaux (à partir d'aujourd'hui, dimanches bloqués) --- */
  function isSundayDate(dateStr) {
    if (window.LCDate) return window.LCDate.isSunday(dateStr);
    if (!dateStr) return false;
    var d = new Date(dateStr + 'T12:00:00');
    return !isNaN(d) && d.getDay() === 0;
  }

  function toggleSundayAlert(show, customMsg) {
    var el = $('#date-sunday-alert');
    if (!el) return;
    el.hidden = !show;
    if (customMsg) {
      var span = el.querySelector('span');
      if (span) span.textContent = customMsg;
    }
  }

  function refreshDayStrip() {
    var strip = $('#date-strip');
    if (!strip || !window.LCDate) return;
    window.LCDate.renderDayStrip(strip, {
      days: 14,
      selected: state.date,
      onSelect: function (iso) {
        $('#f-date').value = iso;
        state.date = iso;
        state.time = '';
        showErr('');
        toggleSundayAlert(false);
        loadSlots();
      }
    });
  }

  function loadSlots() {
    var box = $('#slots'), msg = $('#slot-msg');
    box.innerHTML = ''; msg.textContent = '';
    toggleSundayAlert(false);
    if (!state.date) { msg.textContent = 'Sélectionnez une date pour voir les créneaux.'; return Promise.resolve(); }
    if (state.date < LC.todayStr()) {
      state.date = ''; state.time = ''; $('#f-date').value = '';
      toggleSundayAlert(true, 'Impossible de sélectionner une date passée.');
      refreshDayStrip();
      return Promise.resolve();
    }
    if (isSundayDate(state.date)) {
      state.date = ''; state.time = ''; $('#f-date').value = '';
      toggleSundayAlert(true, 'Non disponible le dimanche. Veuillez sélectionner une date du lundi au samedi.');
      msg.innerHTML = '';
      refreshDayStrip();
      return Promise.resolve();
    }
    msg.textContent = 'Chargement des créneaux…';
    return LC.api('/api/labs/' + state.lab.id + '/slots?date=' + state.date).then(function (d) {
      if (d.sunday) {
        state.date = ''; state.time = ''; $('#f-date').value = '';
        toggleSundayAlert(true, 'Non disponible le dimanche. Veuillez sélectionner une date du lundi au samedi.');
        msg.textContent = '';
        refreshDayStrip();
        return;
      }
      if (!d.slots.length) { msg.innerHTML = '<span class="alert info show" style="display:block">Le laboratoire est fermé ce jour-là. Choisissez une autre date.</span>'; state.time = ''; return; }
      var free = d.slots.filter(function (s) { return s.available; });
      msg.textContent = free.length ? free.length + ' créneau(x) disponible(s)' : 'Plus aucun créneau disponible ce jour-là.';
      if (!free.some(function (s) { return s.time === state.time; })) state.time = '';
      box.innerHTML = d.slots.map(function (s) {
        return '<button type="button" class="slot' + (s.time === state.time ? ' on' : '') + '" data-time="' + s.time + '"' + (s.available ? '' : ' disabled') + '>' + s.time + '</button>';
      }).join('');
    }).catch(function (err) { msg.textContent = ''; showErr(err.message); });
  }
  $('#f-date').addEventListener('change', function () {
    state.date = this.value;
    state.time = '';
    showErr('');
    loadSlots();
    refreshDayStrip();
  });
  $('#slots').addEventListener('click', function (e) {
    var b = e.target.closest('.slot'); if (!b || b.disabled) return;
    state.time = b.dataset.time;
    LC.$$('.slot', $('#slots')).forEach(function (x) { x.classList.toggle('on', x === b); }); showErr('');
  });

  /* --- Étape 4 : récapitulatif + envoi --- */
  function fillSummary(host) {
    host.innerHTML = '<dl><dt>Laboratoire</dt><dd>' + esc(state.lab.name) + '</dd><dt>Adresse</dt><dd>' + esc(state.lab.address) + ', ' + esc(state.lab.city) + '</dd>' +
      '<dt>Analyses</dt><dd>' + selected().map(function (x) { return esc(x.name) + ' <small class="muted">(' + LC.money(x.price) + ')</small>'; }).join('<br>') + '</dd><dt>Total estimé</dt><dd>' + LC.money(total()) + '</dd><dt>Date</dt><dd>' + esc(LC.fmtDate(state.date, true)) + '</dd><dt>Heure</dt><dd>' + esc(state.time) + '</dd>' +
      '<dt>Lieu</dt><dd>' + (state.home ? 'Prélèvement à domicile' : 'Au laboratoire') + '</dd>' +
      (state.ordName ? '<dt>Ordonnance</dt><dd>' + esc(state.ordName) + '</dd>' : '') + '</dl>';
  }

  if ($('#f-ord')) {
    $('#f-ord').addEventListener('change', function () {
      var file = this.files && this.files[0];
      state.ordData = null; state.ordName = '';
      if (!file) { $('#f-ord-hint').textContent = 'PDF, JPG ou PNG, 2 Mo maximum.'; return; }
      if (file.size > ORD_MAX) { showErr("L'ordonnance dépasse 2 Mo."); this.value = ''; return; }
      if (ORD_TYPES.indexOf(file.type) === -1 && !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
        showErr("L'ordonnance doit être un PDF, un JPG ou un PNG."); this.value = ''; return;
      }
      showErr('');
      var reader = new FileReader();
      reader.onload = function () {
        state.ordData = reader.result;
        state.ordName = file.name;
        $('#f-ord-hint').textContent = 'Fichier prêt : ' + file.name;
        fillSummary($('#summary'));
      };
      reader.readAsDataURL(file);
    });
  }

  function validate(n) {
    if (n === 1 && !state.lab) return 'Veuillez choisir un laboratoire.';
    if (n === 2 && !state.sel.length) return 'Veuillez choisir au moins une analyse.';
    if (n === 3) {
      if (!state.date) return 'Veuillez choisir une date.';
      if (state.date < LC.todayStr() || state.date > maxDate) return 'Date hors de la période de réservation.';
      if (isSundayDate(state.date)) return 'Non disponible le dimanche. Veuillez choisir un jour du lundi au samedi.';
      if (!state.time) return 'Veuillez choisir un créneau horaire.';
    }
    if (n === 4) {
      if ($('#f-name').value.trim().length < 2) return 'Veuillez saisir votre nom complet.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($('#f-email').value.trim())) return 'Adresse e-mail invalide.';
      if (!/^[0-9+\s().-]{6,20}$/.test($('#f-phone').value.trim())) return 'Numéro de téléphone invalide (6 chiffres minimum).';
    }
    return '';
  }

  function submit() {
    var btn = $('#btn-next'); btn.disabled = true;
    LC.api('/api/appointments', {
      method: 'POST',
      body: {
        labId: state.lab.id, analyseIds: state.sel, expectedTotal: Math.round(total() * 100) / 100, domicile: state.home, date: state.date, time: state.time,
        name: $('#f-name').value.trim(), email: $('#f-email').value.trim(), phone: $('#f-phone').value.trim(), message: $('#f-msg').value.trim(),
        ordonnanceData: state.ordData || undefined, ordonnanceName: state.ordName || undefined
      }
    }).then(function () {
      fillSummary($('#done-summary')); go(5); LC.toast('Rendez-vous enregistré', 'ok');
    }).catch(function (err) {
      if (err.status === 401) { location.href = 'connexion.html?next=rendez-vous.html'; return; }
      showErr(err.message);
      /* Tarif modifié entre-temps : on recharge les prix et on montre le nouveau total */
      if (err.status === 409) {
        return LC.api('/api/labs/' + state.lab.id).then(function (d) { state.lab = d.lab; fillSummary($('#summary')); }).catch(function () {});
      }
      /* Conflit de créneau : retour à l'étape 3 avec disponibilités rafraîchies */
      if (/disponible|fermé|créneau|déjà/i.test(err.message)) { go(3); showErr(err.message); loadSlots(); }
    }).then(function () { btn.disabled = false; });
  }

  $('#btn-prev').addEventListener('click', function () { if (state.step > 1) go(state.step - 1); });
  $('#btn-next').addEventListener('click', function () {
    var err = validate(state.step);
    if (err) { showErr(err); return; }
    if (state.step === 4) return submit();
    if (state.step === 1) renderExams();
    if (state.step === 2) { var d = $('#f-date'); d.min = LC.todayStr(); d.max = maxDate; if (!state.date) d.value = ''; else d.value = state.date; refreshDayStrip(); loadSlots(); }
    go(state.step + 1);
  });

  /* --- Initialisation --- */
  document.addEventListener('lc:ready', function () {
    LC.me().then(function (u) {
      if (!u) { $('#gate-link').href = 'connexion.html?next=rendez-vous.html'; $('#book-gate').hidden = false; return; }
      state.user = u;
      $('#f-name').value = u.name || ''; $('#f-email').value = u.email || ''; $('#f-phone').value = u.phone || '';
      return LC.api('/api/labs').then(function (d) {
        state.labs = d.labs;
        var pre = Number(new URLSearchParams(location.search).get('lab'));
        if (pre) state.lab = state.labs.filter(function (l) { return l.id === pre; })[0] || null;
        /* ?a=1&a=3 : une analyse (catalogue) ou plusieurs (panier) */
        var preA = new URLSearchParams(location.search).getAll('a').map(Number);
        if (state.lab) state.sel = state.lab.analyses.filter(function (x) { return preA.indexOf(x.id) !== -1; }).map(function (x) { return x.id; }).slice(0, MAX_AN);
        $('#wizard').hidden = false;
        renderLabs();
        if (state.lab) { renderExams(); go(2); } else go(1);
      });
    }).catch(function () { $('#book-gate').hidden = false; });
  });
})();
