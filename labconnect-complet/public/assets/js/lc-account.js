/* LabConnect – Espace patient : profil + historique des rendez-vous */
(function () {
  'use strict';
  var $ = LC.$, esc = LC.esc;
  if (!$('#acc')) return;

  var appts = [], notifs = [], filter = '', user = null, editing = null, labCache = {}, editState = {}, editLab = null;

  function renderEditAnalyses() {
    if (!editLab) return;
    var sum = 0;
    $('#e-an').innerHTML = editLab.analyses.map(function (x) {
      var on = editState.sel.indexOf(x.id) !== -1; if (on) sum += x.price;
      return '<button type="button" class="pick multi' + (on ? ' on' : '') + '" data-an="' + x.id + '"><span class="price">' + LC.money(x.price) + '</span><strong>' + esc(x.name) + '</strong></button>';
    }).join('');
    $('#e-total').textContent = LC.money(sum);
  }

  function setErr(id, msg) { var e = $(id); e.textContent = msg || ''; e.classList.toggle('show', !!msg); }

  /* ---------- Onglets ---------- */
  function tab(name) {
    $('#tab-rdv').hidden = name !== 'rdv';
    $('#tab-notifs').hidden = name !== 'notifs';
    $('#tab-profil').hidden = name !== 'profil';
    LC.$$('.tabs button').forEach(function (b) { var on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  }
  LC.$$('.tabs button').forEach(function (b) { b.addEventListener('click', function () { tab(b.dataset.tab); }); });
  if ($('#notif-banner-btn')) $('#notif-banner-btn').addEventListener('click', function () { tab('notifs'); });

  /* ---------- Rendez-vous ---------- */
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function renderAppts() {
    var list = appts.filter(function (a) { return !filter || a.status === filter; });
    $('#appt-empty').hidden = list.length > 0;
    $('#appt-list').innerHTML = list.map(function (a) {
      var d = new Date(a.date + 'T12:00:00');
      var closed = a.status === 'annulé' || a.status === 'refusé';
      var cancelTitle = a.status === 'confirmé'
        ? 'Rendez-vous confirmé par l’administrateur : annulation impossible'
        : a.status === 'refusé'
          ? 'Rendez-vous refusé par l’administrateur : annulation impossible'
          : a.status === 'annulé'
            ? 'Ce rendez-vous est déjà annulé'
            : 'Annuler ce rendez-vous';
      var cancelBtn = a.canCancel
        ? '<button type="button" class="btn btn-danger btn-sm" data-act="cancel" data-id="' + a.id + '" title="' + esc(cancelTitle) + '"><i class="fa fa-times" aria-hidden="true"></i> Annuler</button>'
        : '<button type="button" class="btn btn-danger btn-sm btn-cancel-locked" data-act="cancel" disabled aria-disabled="true" title="' + esc(cancelTitle) + '"><i class="fa fa-lock" aria-hidden="true"></i> Annuler</button>';
      return '<article class="card appt' + (closed ? ' cancelled' : '') + '"><div class="date"><b>' + d.getDate() + '</b><span>' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + '</span></div>' +
        '<div><h3>' + esc(a.exam) + '</h3><div class="meta"><span><i class="fa fa-flask" aria-hidden="true"></i>' + esc(a.labo) + '</span>' +
        '<span><i class="fa fa-clock-o" aria-hidden="true"></i>' + (a.time ? esc(a.time) : 'Heure non précisée') + '</span>' +
        (a.total ? '<span><i class="fa fa-money" aria-hidden="true"></i>' + LC.money(a.total) + '</span>' : '') +
        (a.ordonnanceUrl ? '<span><i class="fa fa-file-text-o" aria-hidden="true"></i><a href="' + esc(a.ordonnanceUrl) + '" target="_blank" rel="noopener">Ordonnance</a></span>' : '') +
        '<span><i class="fa fa-' + (a.domicile ? 'home' : 'building-o') + '" aria-hidden="true"></i>' + (a.domicile ? 'À domicile' : 'Au laboratoire') + '</span></div>' +
        (a.message ? '<div class="meta" style="margin-top:4px"><span><i class="fa fa-comment-o" aria-hidden="true"></i>' + esc(a.message) + '</span></div>' : '') +
        (a.status === 'refusé' && a.motifRefus ? '<div class="refusal-note"><strong>Motif du refus :</strong> ' + esc(a.motifRefus) + '</div>' : '') + '</div>' +
        '<div class="acts">' + LC.statusBadge(a.status) +
        '<div><button type="button" class="btn btn-ghost btn-sm" data-act="details" data-id="' + a.id + '"><i class="fa fa-eye" aria-hidden="true"></i> Détails</button>' +
        (a.canEdit ? '<button type="button" class="btn btn-ghost btn-sm" data-act="edit" data-id="' + a.id + '"><i class="fa fa-pencil" aria-hidden="true"></i> Modifier</button>' : '') +
        cancelBtn + '</div>' +
        '</div></article>';
    }).join('');
  }
  function loadAppts() {
    return LC.api('/api/appointments/my').then(function (d) { appts = d.appointments; renderAppts(); loadNotifs(); })
      .catch(function (e) { $('#appt-list').innerHTML = '<div class="alert err show">' + esc(e.message) + '</div>'; });
  }
  function loadNotifs() {
    return LC.api('/api/notifications').then(function (d) {
      notifs = d.notifications || [];
      var unread = d.unreadCount || 0;
      var badge = $('#notif-badge');
      badge.textContent = unread; badge.hidden = unread === 0;
      if (window.LCSidebar) window.LCSidebar.setUnreadCount(unread);
      $('#notif-banner').hidden = unread === 0;
      $('#notif-banner-txt').textContent = 'Vous avez ' + unread + ' nouvelle(s) notification(s) du laboratoire.';
      $('#notif-title').textContent = unread > 0 ? unread + ' notification(s) non lue(s)' : 'Notifications';
      $('#notif-read-all').hidden = unread === 0;
      $('#notif-empty').hidden = notifs.length > 0;
      $('#notif-list').innerHTML = notifs.map(function (n) {
        return '<li class="notif' + (n.read ? '' : ' unread') + '"><div>' +
          (!n.read ? '<span class="tag" style="margin-bottom:4px">Nouveau</span>' : '') +
          '<p>' + esc(n.message) + '</p>' +
          '<small>' + esc(n.labo) + ' · ' + esc(LC.fmtDate(n.date)) + (n.time ? ' à ' + esc(n.time) : '') + ' · ' +
          (n.resultId ? '<a href="resultats.html?id=' + n.resultId + '">Voir le résultat</a>' : '<a href="#" data-nrdv="' + n.rdvId + '">Voir le rendez-vous</a>') + '</small></div>' +
          (!n.read ? '<button type="button" class="btn btn-ghost btn-sm" data-nread="' + n.id + '">Marquer comme lu</button>' : '') + '</li>';
      }).join('');
    }).catch(function () {});
  }
  if ($('#notif-read-all')) {
    $('#notif-read-all').addEventListener('click', function () {
      LC.api('/api/notifications/read', { method: 'POST', body: {} }).then(function () { loadNotifs(); });
    });
  }
  if ($('#notif-list')) {
    $('#notif-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-nread]');
      if (btn) {
        LC.api('/api/notifications/read', { method: 'POST', body: { id: Number(btn.dataset.nread) } }).then(function () { loadNotifs(); });
        return;
      }
      var link = e.target.closest('[data-nrdv]');
      if (link) {
        e.preventDefault();
        openDetails(Number(link.dataset.nrdv));
      }
    });
  }
  $('#appt-filter').addEventListener('click', function (e) {
    var b = e.target.closest('.chip'); if (!b) return;
    filter = b.dataset.f;
    LC.$$('#appt-filter .chip').forEach(function (c) { c.classList.toggle('on', c === b); });
    renderAppts();
  });
  $('#appt-list').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b || b.disabled) return;
    var a = appts.filter(function (x) { return x.id === Number(b.dataset.id); })[0]; if (!a) return;
    if (b.dataset.act === 'cancel') cancelAppt(a);
    else if (b.dataset.act === 'details') openDetails(a.id);
    else openEdit(a);
  });
  function openDetails(id) {
    $('#detail-body').innerHTML = '<p class="muted">Chargement…</p>';
    $('#detail-modal').hidden = false;
    LC.api('/api/appointments/' + id).then(function (d) {
      var a = d.appointment, ns = d.notifications || [];
      var anHtml = (a.analyses || []).map(function (x) { return esc(x.name) + ' (' + LC.money(x.price) + ')'; }).join('<br>') || esc(a.exam);
      var tl = ns.length
        ? '<ul class="timeline">' + ns.map(function (n) { return '<li><small>' + esc(new Date(n.sentAt).toLocaleString('fr-FR')) + '</small><p>' + esc(n.message) + '</p></li>'; }).join('') + '</ul>'
        : '<p class="muted">Aucun message du laboratoire pour le moment.</p>';
      $('#detail-body').innerHTML =
        '<p>' + LC.statusBadge(a.status) + '</p>' +
        '<dl class="detail-dl">' +
        '<dt>Laboratoire</dt><dd>' + esc(a.labo) + '</dd>' +
        '<dt>Date &amp; heure</dt><dd>' + esc(LC.fmtDate(a.date, true)) + (a.time ? ' à ' + esc(a.time) : '') + '</dd>' +
        '<dt>Analyses</dt><dd>' + anHtml + '</dd>' +
        '<dt>Total estimé</dt><dd>' + LC.money(a.total) + '</dd>' +
        '<dt>Lieu</dt><dd>' + (a.domicile ? 'Prélèvement à domicile' : 'Au laboratoire') + '</dd>' +
        '<dt>Ordonnance</dt><dd>' + (a.ordonnanceUrl ? '<a href="' + esc(a.ordonnanceUrl) + '" target="_blank" rel="noopener">Voir le fichier</a>' : '—') + '</dd>' +
        (a.message ? '<dt>Message</dt><dd>' + esc(a.message) + '</dd>' : '') +
        (a.status === 'refusé' && a.motifRefus ? '<dt>Motif du refus</dt><dd class="refusal-note" style="margin:0">' + esc(a.motifRefus) + '</dd>' : '') +
        '</dl><h4>Suivi du rendez-vous</h4>' + tl;
    }).catch(function (err) { $('#detail-body').innerHTML = '<div class="alert err show">' + esc(err.message) + '</div>'; });
  }
  if ($('#detail-close')) $('#detail-close').addEventListener('click', function () { $('#detail-modal').hidden = true; });
  if ($('#detail-modal')) $('#detail-modal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });
  function cancelAppt(a) {
    /* Double sécurité côté client : seul un rendez-vous "en attente" peut être annulé */
    if (!a || !a.canCancel || a.status !== 'en attente') {
      LC.toast('Impossible d’annuler un rendez-vous déjà confirmé ou refusé.', 'err');
      return;
    }
    LC.confirm('Annuler ce rendez-vous ?', a.exam + ' – ' + LC.fmtDate(a.date) + (a.time ? ' à ' + a.time : '') + ' · ' + a.labo + '. Cette action est définitive.', 'Oui, annuler', true).then(function (ok) {
      if (!ok) return;
      LC.api('/api/appointments/' + a.id + '/cancel', { method: 'POST' }).then(function () { LC.toast('Rendez-vous annulé', 'ok'); return loadAppts(); })
        .catch(function (err) { LC.toast(err.message, 'err'); loadAppts(); });
    });
  }

  /* ---------- Modification ---------- */
  function openEdit(a) {
    editing = a; editState = { time: a.time || '', sel: (a.analyses || []).map(function (x) { return x.id; }), ordData: null, ordName: '' };
    if ($('#e-ord')) { $('#e-ord').value = ''; $('#e-ord-hint').textContent = 'PDF, JPG ou PNG, 2 Mo max.'; }
    setErr('#e-err', ''); $('#e-msg').textContent = '';
    $('#edit-lab').textContent = a.labo;
    $('#e-date').min = LC.todayStr(); $('#e-date').max = LC.todayStr(180); $('#e-date').value = a.date;
    $('#e-phone').value = a.phone || ''; $('#e-note').value = a.message || ''; $('#e-home').checked = !!a.domicile;
    $('#edit-modal').hidden = false;
    var labReq = labCache[a.labId] ? Promise.resolve(labCache[a.labId]) : LC.api('/api/labs/' + a.labId).then(function (d) { return (labCache[a.labId] = d.lab); });
    labReq.then(function (lab) {
      editLab = lab; renderEditAnalyses();
      $('#e-home-wrap').hidden = !lab.homeCollection;
      editSlots();
    }).catch(function (e) { setErr('#e-err', e.message); });
  }
  function editSlots() {
    var date = $('#e-date').value, box = $('#e-slots'), sunAlert = $('#e-sunday-alert');
    box.innerHTML = '';
    if (sunAlert) sunAlert.hidden = true;
    if (!date) return;
    if (date < LC.todayStr()) {
      $('#e-date').value = ''; editState.time = '';
      $('#e-msg').textContent = 'Impossible de sélectionner une date passée.';
      return;
    }
    if (window.LCDate && window.LCDate.isSunday(date)) {
      $('#e-date').value = ''; editState.time = '';
      $('#e-msg').textContent = '';
      if (sunAlert) sunAlert.hidden = false;
      return;
    }
    LC.api('/api/labs/' + editing.labId + '/slots?date=' + date + '&ignore=' + editing.id).then(function (d) {
      if (d.sunday) {
        $('#e-date').value = ''; editState.time = '';
        if (sunAlert) sunAlert.hidden = false;
        return;
      }
      if (!d.slots.length) { $('#e-msg').textContent = 'Le laboratoire est fermé ce jour-là.'; editState.time = ''; return; }
      $('#e-msg').textContent = '';
      if (!d.slots.some(function (s) { return s.time === editState.time && s.available; })) editState.time = '';
      box.innerHTML = d.slots.map(function (s) { return '<button type="button" class="slot' + (s.time === editState.time ? ' on' : '') + '" data-time="' + s.time + '"' + (s.available ? '' : ' disabled') + '>' + s.time + '</button>'; }).join('');
    }).catch(function (e) { setErr('#e-err', e.message); });
  }
  $('#e-an').addEventListener('click', function (e) {
    var b = e.target.closest('.pick'); if (!b) return; var id = Number(b.dataset.an), i = editState.sel.indexOf(id);
    if (i === -1) { if (editState.sel.length >= 8) return setErr('#e-err', 'Maximum 8 analyses.'); editState.sel.push(id); } else editState.sel.splice(i, 1);
    setErr('#e-err', ''); renderEditAnalyses();
  });
  $('#e-date').addEventListener('change', function () { editState.time = ''; editSlots(); });
  $('#e-slots').addEventListener('click', function (e) {
    var b = e.target.closest('.slot'); if (!b || b.disabled) return;
    editState.time = b.dataset.time; LC.$$('.slot', $('#e-slots')).forEach(function (x) { x.classList.toggle('on', x === b); });
  });
  $('#e-cancel').addEventListener('click', function () { $('#edit-modal').hidden = true; });
  $('#edit-modal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });
  if ($('#e-ord')) {
    $('#e-ord').addEventListener('change', function () {
      var file = this.files && this.files[0];
      editState.ordData = null; editState.ordName = '';
      if (!file) { $('#e-ord-hint').textContent = 'PDF, JPG ou PNG, 2 Mo max.'; return; }
      if (file.size > 2 * 1024 * 1024) { setErr('#e-err', "L'ordonnance dépasse 2 Mo."); this.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () { editState.ordData = reader.result; editState.ordName = file.name; $('#e-ord-hint').textContent = 'Nouveau fichier : ' + file.name; };
      reader.readAsDataURL(file);
    });
  }
  $('#e-save').addEventListener('click', function () {
    var nextDateVal = $('#e-date').value;
    if (!nextDateVal) return setErr('#e-err', 'Veuillez choisir une date.');
    if (nextDateVal < LC.todayStr()) return setErr('#e-err', 'Impossible de réserver dans le passé.');
    if (window.LCDate && window.LCDate.isSunday(nextDateVal)) return setErr('#e-err', 'Non disponible le dimanche.');
    if (!editState.time) return setErr('#e-err', 'Veuillez choisir un créneau horaire.');
    if (!editState.sel.length) return setErr('#e-err', 'Choisissez au moins une analyse.');
    var btn = this; btn.disabled = true; setErr('#e-err', '');
    LC.api('/api/appointments/' + editing.id, { method: 'PATCH', body: {
      analyseIds: editState.sel, date: $('#e-date').value, time: editState.time,
      domicile: !$('#e-home-wrap').hidden && $('#e-home').checked, phone: $('#e-phone').value.trim(), message: $('#e-note').value.trim(),
      ordonnanceData: editState.ordData || undefined, ordonnanceName: editState.ordName || undefined
    } }).then(function () { $('#edit-modal').hidden = true; LC.toast('Rendez-vous modifié', 'ok'); return loadAppts(); })
      .catch(function (err) { setErr('#e-err', err.message); editSlots(); })
      .then(function () { btn.disabled = false; });
  });

  /* ---------- Profil ---------- */
  function fillProfile() {
    $('#p-name').value = user.name || ''; $('#p-email').value = user.email || ''; $('#p-phone').value = user.phone || '';
    $('#acc-title').textContent = 'Bonjour, ' + user.name.split(' ')[0];
  }
  $('#profile-form').addEventListener('submit', function (e) {
    e.preventDefault(); setErr('#p-err', '');
    var name = $('#p-name').value.trim(), email = $('#p-email').value.trim();
    if (name.length < 2) return setErr('#p-err', 'Nom complet invalide (2 caractères minimum).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr('#p-err', 'Adresse e-mail invalide.');
    LC.api('/api/auth/profile', { method: 'PATCH', body: { name: name, email: email, phone: $('#p-phone').value.trim() } })
      .then(function (d) { user = d.user; fillProfile(); LC.toast('Profil mis à jour', 'ok'); LC.me(true); })
      .catch(function (err) { setErr('#p-err', err.message); });
  });
  $('#pwd-form').addEventListener('submit', function (e) {
    e.preventDefault(); setErr('#pw-err', '');
    var np = $('#pw-new').value;
    if (!$('#pw-cur').value) return setErr('#pw-err', 'Saisissez votre mot de passe actuel.');
    if (np.length < 8 || !/[A-Za-z]/.test(np) || !/\d/.test(np)) return setErr('#pw-err', 'Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.');
    if (np !== $('#pw-conf').value) return setErr('#pw-err', 'Les mots de passe ne correspondent pas.');
    LC.api('/api/auth/profile', { method: 'PATCH', body: { currentPassword: $('#pw-cur').value, newPassword: np } })
      .then(function () { this.reset(); LC.toast('Mot de passe mis à jour', 'ok'); }.bind(this))
      .catch(function (err) { setErr('#pw-err', err.message); });
  });
  $('#acc-logout').addEventListener('click', function () { LC.logout(); });

  document.addEventListener('lc:ready', function () {
    LC.me().then(function (u) {
      if (!u) { $('#acc-gate').hidden = false; return; }
      user = u; $('#acc').hidden = false; fillProfile(); loadAppts();
      if (location.hash === '#profil') tab('profil');
      else if (location.hash === '#notifs') tab('notifs');
    });
  });
})();
