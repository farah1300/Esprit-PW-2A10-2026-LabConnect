/* ============================================================
   LabConnect – Noyau front office (vanilla JS, sans dépendance)
   En-tête / pied de page partagés, API, session, toasts, modales
   ============================================================ */
(function () {
  'use strict';

  var LC = window.LC = {};
  var DAYS = [['mon', 'Lundi'], ['tue', 'Mardi'], ['wed', 'Mercredi'], ['thu', 'Jeudi'], ['fri', 'Vendredi'], ['sat', 'Samedi'], ['sun', 'Dimanche']];
  var JS_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  /* ---------- Utilitaires ---------- */
  LC.$ = function (sel, root) { return (root || document).querySelector(sel); };
  LC.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  LC.esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  LC.DAYS = DAYS;
  LC.pad = function (n) { return String(n).padStart(2, '0'); };
  LC.todayStr = function (offset) {
    var d = new Date(); d.setDate(d.getDate() + (offset || 0));
    return d.getFullYear() + '-' + LC.pad(d.getMonth() + 1) + '-' + LC.pad(d.getDate());
  };
  LC.fmtDate = function (s, long) {
    if (!s) return '—';
    var d = new Date(s + 'T12:00:00');
    return isNaN(d) ? s : d.toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  LC.money = function (n) { return n == null ? '—' : Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' DT'; };
  LC.defaultImg = 'assets/images/laboratoire-default.svg';
  LC.safeNext = function () {
    var n = new URLSearchParams(location.search).get('next') || '';
    return /^[a-z0-9_-]+\.html(\?[\w=&%.-]*)?(#[\w-]*)?$/i.test(n) ? n : '';
  };

  /* ---------- API ---------- */
  LC.api = function (url, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(url, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error((data.errors && data.errors.join(' ')) || data.error || 'Erreur serveur');
          err.status = r.status; err.data = data;
          throw err;
        }
        return data;
      });
    });
  };

  /* ---------- Session ---------- */
  var mePromise = null;
  LC.me = function (force) {
    if (!mePromise || force) {
      mePromise = fetch('/api/auth/me', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
        .then(function (d) { return d && d.authenticated ? d.user : null; }).catch(function () { return null; });
    }
    return mePromise;
  };
  LC.logout = function () {
    return LC.api('/api/auth/logout', { method: 'POST' }).catch(function () {}).then(function () {
      if (window.LCSidebar) window.LCSidebar.remove();
      if (window.LCTransition) window.LCTransition.navigate('index.html');
      else location.href = 'index.html';
    });
  };

  /* ---------- Toasts & modales ---------- */
  LC.toast = function (msg, type) {
    var box = LC.$('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    var t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 4500);
  };
  LC.confirm = function (title, text, okLabel, danger) {
    return new Promise(function (resolve) {
      var bg = document.createElement('div');
      bg.className = 'modal-bg';
      bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + LC.esc(title) + '"><h3>' + LC.esc(title) + '</h3><p class="muted">' + LC.esc(text) +
        '</p><div class="modal-foot"><button class="btn btn-ghost" data-r="0">Retour</button><button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-r="1">' + LC.esc(okLabel || 'Confirmer') + '</button></div></div>';
      document.body.appendChild(bg);
      function done(v) { bg.remove(); document.removeEventListener('keydown', key); resolve(v); }
      function key(e) { if (e.key === 'Escape') done(false); }
      document.addEventListener('keydown', key);
      bg.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); else if (e.target === bg) done(false); });
      bg.querySelector('[data-r="1"]').focus();
    });
  };

  /* ---------- Aides laboratoires ---------- */
  LC.dayKey = function (dateStr) { return JS_DAY[new Date(dateStr + 'T12:00:00').getDay()]; };
  LC.hoursText = function (h) { return h ? h.open.replace(':', 'h') + ' – ' + h.close.replace(':', 'h') : 'Fermé'; };
  /* Résumé compact : « Lun – Ven : 7h – 17h · Sam : … » */
  LC.hoursSummary = function (hours) {
    var groups = [];
    DAYS.forEach(function (d) {
      var h = hours && hours[d[0]]; if (!h) return;
      var fm = function (t) { return t.replace(/^0/, '').replace(':00', 'h').replace(':', 'h'); }, txt = fm(h.open) + ' – ' + fm(h.close);
      var last = groups[groups.length - 1];
      if (last && last.txt === txt && last.end === DAYS.indexOf(d) - 1) { last.end = DAYS.indexOf(d); last.to = d[1]; }
      else groups.push({ txt: txt, from: d[1], to: d[1], end: DAYS.indexOf(d) });
    });
    if (!groups.length) return 'Horaires non communiqués';
    return groups.map(function (g) { return (g.from === g.to ? g.from.slice(0, 3) : g.from.slice(0, 3) + ' – ' + g.to.slice(0, 3)) + ' : ' + g.txt; }).join(' · ');
  };
  LC.isOpenNow = function (hours) {
    var h = hours && hours[JS_DAY[new Date().getDay()]]; if (!h) return false;
    var now = LC.pad(new Date().getHours()) + ':' + LC.pad(new Date().getMinutes());
    return now >= h.open && now < h.close;
  };
  LC.labCard = function (l, extra) {
    var img = l.image ? ' style="background-image:url(\'' + LC.esc(l.image) + '\')"' : '';
    return '<article class="card lab-card"><div class="img' + (l.image ? '' : ' noimg') + '"' + img + ' role="img" aria-label="Illustration – ' + LC.esc(l.name) + '"><span class="city">' + LC.esc(l.city) + '</span>' +
      (extra && extra.distance != null ? '<span class="dist">' + extra.distance.toFixed(1).replace('.', ',') + ' km</span>' : '') + '</div>' +
      '<div class="body"><h3>' + LC.esc(l.name) + '</h3><ul>' +
      '<li><i class="fa fa-map-marker" aria-hidden="true"></i><span>' + LC.esc(l.address) + '</span></li>' +
      '<li><i class="fa fa-phone" aria-hidden="true"></i><a href="tel:' + LC.esc(l.phone.replace(/[^\d+]/g, '')) + '">' + LC.esc(l.phone) + '</a></li>' +
      '<li><i class="fa fa-clock-o" aria-hidden="true"></i><span>' + LC.esc(LC.hoursSummary(l.hours)) + '</span></li>' +
      '<li><i class="fa fa-flask" aria-hidden="true"></i><span>' + l.analyses.length + ' analyse' + (l.analyses.length > 1 ? 's' : '') + (l.minPrice != null ? ' · dès <strong>' + LC.money(l.minPrice) + '</strong>' : '') + '</span></li></ul>' +
      (l.homeCollection ? '<div><span class="tag ok"><i class="fa fa-home" aria-hidden="true"></i> Prélèvement à domicile</span></div>' : '') +
      '<div class="actions"><a class="btn btn-outline btn-sm" href="laboratoire.html?id=' + l.id + '">Détails</a>' +
      '<a class="btn btn-primary btn-sm" href="rendez-vous.html?lab=' + l.id + '">Réserver</a></div></div></article>';
  };
  LC.statusBadge = function (s) {
    var c = { 'en attente': 'attente', 'confirmé': 'confirme', 'refusé': 'refuse', 'annulé': 'annule' }[s] || '';
    return '<span class="badge ' + c + '">' + LC.esc(s) + '</span>';
  };

  /* ---------- En-tête & pied de page partagés ---------- */
  function renderHeader(page) {
    var host = LC.$('#lc-header'); if (!host) return;
    var links = [['index.html', 'Accueil', 'home'], ['laboratoires.html', 'Laboratoires', 'labs'], ['analyses.html', 'Analyses', 'catalog'], ['index.html#service', 'Services', ''], ['conseil.html', 'Conseils', 'tips'], ['index.html#contact', 'Contact', '']];
    host.innerHTML =
      '<div class="topbar"><div class="container"><span><i class="fa fa-heartbeat" aria-hidden="true"></i>Vos analyses médicales, simplifiées.</span>' +
      '<span class="hide-sm"><i class="fa fa-phone" aria-hidden="true"></i>+216 70 000 000<span><i class="fa fa-clock-o" aria-hidden="true"></i>Lun – Sam : 7h30 – 18h</span>' +
      '<span><i class="fa fa-envelope-o" aria-hidden="true"></i><a href="mailto:contact@labconnect.tn">contact@labconnect.tn</a></span></span></div></div>' +
      '<header class="site-header"><div class="container"><a class="brand" href="index.html"><img src="assets/images/logo.png" alt=""><strong>Lab<span>Connect</span></strong></a>' +
      '<button class="burger" id="lc-burger" aria-label="Ouvrir le menu" aria-expanded="false"><i class="fa fa-bars" aria-hidden="true"></i></button>' +
      '<nav class="nav" id="lc-nav" aria-label="Navigation principale">' +
      links.map(function (l) { return '<a href="' + l[0] + '"' + (l[2] && l[2] === page ? ' class="active" aria-current="page"' : '') + '>' + l[1] + '</a>'; }).join('') +
      '<span id="lc-auth" style="display:contents"></span></nav></div></header>';

    var burger = LC.$('#lc-burger'), nav = LC.$('#lc-nav');
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) nav.classList.remove('open'); });

    LC.me().then(function (u) {
      var box = LC.$('#lc-auth');
      if (!u) {
        if (window.LCSidebar) window.LCSidebar.remove();
        box.innerHTML = '<a href="connexion.html"' + (page === 'auth' ? ' class="active"' : '') + '><i class="fa fa-sign-in" aria-hidden="true"></i> Connexion</a><a class="btn btn-primary" href="rendez-vous.html">Prendre rendez-vous</a>';
      } else {
        box.innerHTML = (u.role === 'admin' ? '<a href="/admin/"><i class="fa fa-tachometer" aria-hidden="true"></i> Admin</a>' : '') +
          '<a href="compte.html" class="nav-user' + (page === 'account' ? ' active' : '') + '" id="lc-nav-account"><i class="fa fa-user-circle-o" aria-hidden="true"></i> ' + LC.esc(u.name.split(' ')[0]) + '</a>' +
          '<a href="#" id="lc-logout"><i class="fa fa-sign-out" aria-hidden="true"></i> Déconnexion</a>' +
          '<a class="btn btn-primary" href="rendez-vous.html">Prendre rendez-vous</a>';
        LC.$('#lc-logout').addEventListener('click', function (e) { e.preventDefault(); LC.logout(); });

        /* Utilisateur connecté : transformation de la navigation en Sidebar verticale à gauche */
        if (window.LCSidebar) {
          window.LCSidebar.mount(u, { unreadCount: 0, onLogout: LC.logout });
        }

        LC.api('/api/panier').then(function (c) {
          if (window.LCSidebar) window.LCSidebar.setCartCount(c.count);
        }).catch(function () {});

        LC.api('/api/notifications').then(function (n) {
          var unread = (n && n.unreadCount) || 0;
          if (window.LCSidebar) window.LCSidebar.setUnreadCount(unread);
          var link = LC.$('#lc-nav-account');
          if (link && unread > 0) {
            var badge = document.createElement('span');
            badge.className = 'notif-pill';
            badge.textContent = unread;
            badge.title = unread + ' notification(s) non lue(s)';
            link.appendChild(badge);
          }
        }).catch(function () {});
      }
    });
  }

  function renderFooter() {
    var host = LC.$('#lc-footer'); if (!host) return;
    host.innerHTML =
      '<footer class="site-footer"><div class="container"><div class="footer-grid">' +
      '<div><a class="brand" href="index.html"><img src="assets/images/logo.png" alt=""><strong>Lab<span>Connect</span></strong></a><p>LabConnect met en relation les patients et les laboratoires d’analyses médicales en Tunisie : trouvez un laboratoire, réservez en ligne et gagnez du temps.</p></div>' +
      '<div><h4>Navigation</h4><ul><li><a href="index.html">Accueil</a></li><li><a href="laboratoires.html">Laboratoires</a></li><li><a href="analyses.html">Catalogue d’analyses</a></li><li><a href="rendez-vous.html">Prendre rendez-vous</a></li><li><a href="conseil.html">Conseils</a></li></ul></div>' +
      '<div><h4>Mon espace</h4><ul><li><a href="connexion.html">Connexion / Inscription</a></li><li><a href="mot-de-passe-oublie.html">Mot de passe oublié</a></li><li><a href="compte.html">Mes rendez-vous</a></li><li><a href="resultats.html">Mes résultats</a></li><li><a href="compte.html#profil">Mon profil</a></li><li><a href="verifier.html">Vérifier un PDF</a></li></ul></div>' +
      '<div><h4>Contact</h4><ul><li><i class="fa fa-phone" aria-hidden="true"></i> +216 70 000 000</li><li><i class="fa fa-envelope-o" aria-hidden="true"></i> <a href="mailto:contact@labconnect.tn">contact@labconnect.tn</a></li><li><i class="fa fa-clock-o" aria-hidden="true"></i> Lun – Ven 7h30 – 18h · Sam 7h30 – 13h</li></ul></div>' +
      '</div><div class="footer-bottom"><span>&copy; ' + new Date().getFullYear() + ' LabConnect · Tous droits réservés</span><a href="#top">Retour en haut <i class="fa fa-angle-up" aria-hidden="true"></i></a></div></div></footer>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.dataset.page || '';
    renderHeader(page);
    renderFooter();
    document.dispatchEvent(new CustomEvent('lc:ready'));
  });
})();
