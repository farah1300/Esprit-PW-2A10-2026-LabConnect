/* ============================================================
   LabConnect – Sidebar verticale fixe (Espace connecté Patient / Admin)
   - Visiteur non connecté (Accueil et pages publiques) : navbar en haut inchangée.
   - Utilisateur connecté : la navigation bascule en barre latérale verticale à gauche.
   ============================================================ */
(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function currentFile() {
    var p = (window.location.pathname || '/').split('/').pop();
    return p || 'index.html';
  }

  function initials(name) {
    var parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  var STORAGE_KEY = 'lc_nav_hint';

  function saveHint(user) {
    try {
      if (user) {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
          name: user.name || '',
          email: user.email || '',
          role: user.role || 'user'
        }));
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch (e) { /* silencieux */ }
  }

  function loadHint() {
    try {
      var raw = window.sessionStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function removeSidebar() {
    saveHint(null);
    document.documentElement.classList.remove('lc-boot-sidebar');
    document.body.classList.remove('has-lc-sidebar');
    var sb = document.getElementById('lc-sidebar');
    var mb = document.getElementById('lc-mobile-bar');
    var bd = document.getElementById('lc-sidebar-backdrop');
    if (sb) sb.remove();
    if (mb) mb.remove();
    if (bd) bd.remove();
  }

  function mountSidebar(user, opts) {
    opts = opts || {};
    if (!user) {
      removeSidebar();
      return;
    }
    saveHint(user);
    document.documentElement.classList.remove('lc-boot-sidebar');

    var onLogout = opts.onLogout || function () {
      fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
        .catch(function () {})
        .then(function () {
          if (window.LCTransition) window.LCTransition.navigate('/index.html');
          else window.location.href = '/index.html';
        });
    };

    var file = currentFile().toLowerCase();
    var hash = (window.location.hash || '').toLowerCase();
    var isAdmin = user.role === 'admin';
    var unread = Number(opts.unreadCount || 0);

    var isHome = file === '' || file === 'index.html';
    var isLabs = file === 'laboratoires.html' || file === 'laboratoire.html';
    var isCatalog = file === 'analyses.html';
    var isCart = file === 'panier.html';
    var isBook = file === 'rendez-vous.html';
    var isAccount = file === 'compte.html' && hash !== '#profil';
    var isProfile = file === 'compte.html' && hash === '#profil';
    var isResults = /^(resultats|suivi|paiement|evolution|carte)(\.html)?$/.test(file);
    var isTips = file === 'conseil.html';

    removeSidebar();

    var backdrop = document.createElement('div');
    backdrop.id = 'lc-sidebar-backdrop';
    backdrop.className = 'lc-sidebar-backdrop';

    var mobileBar = document.createElement('div');
    mobileBar.id = 'lc-mobile-bar';
    mobileBar.className = 'lc-mobile-bar';
    mobileBar.innerHTML =
      '<a href="/index.html" class="lc-mobile-bar-brand"><img src="/assets/images/logo.png" alt="">Lab<span>Connect</span></a>' +
      '<button type="button" class="lc-mobile-bar-btn" id="lc-sidebar-open" aria-label="Ouvrir le menu">' +
      '<i class="fa fa-bars" aria-hidden="true"></i> Menu</button>';

    var sidebar = document.createElement('aside');
    sidebar.id = 'lc-sidebar';
    sidebar.className = 'lc-sidebar';
    sidebar.setAttribute('aria-label', 'Navigation de l’espace connecté');

    var linksHtml =
      '<div class="lc-sidebar-section-label">Navigation</div>' +
      '<a href="/index.html" class="lc-sidebar-link' + (isHome ? ' active' : '') + '"' + (isHome ? ' aria-current="page"' : '') + '>' +
        '<i class="fa fa-home" aria-hidden="true"></i><span>Accueil</span></a>' +
      '<a href="/laboratoires.html" class="lc-sidebar-link' + (isLabs ? ' active' : '') + '"' + (isLabs ? ' aria-current="page"' : '') + '>' +
        '<i class="fa fa-building-o" aria-hidden="true"></i><span>Laboratoires</span></a>' +
      '<a href="/analyses.html" class="lc-sidebar-link' + (isCatalog ? ' active' : '') + '"' + (isCatalog ? ' aria-current="page"' : '') + '>' +
        '<i class="fa fa-flask" aria-hidden="true"></i><span>Analyses</span></a>' +
      '<a href="/conseil.html" class="lc-sidebar-link' + (isTips ? ' active' : '') + '"' + (isTips ? ' aria-current="page"' : '') + '>' +
        '<i class="fa fa-lightbulb-o" aria-hidden="true"></i><span>Conseils</span></a>' +

      '<div class="lc-sidebar-section-label">Mon espace</div>' +
      '<a href="/panier.html" class="lc-sidebar-link' + (isCart ? ' active' : '') + '"' + (isCart ? ' aria-current="page"' : '') + ' id="lc-sb-cart">' +
        '<i class="fa fa-shopping-basket" aria-hidden="true"></i><span>Mon panier</span></a>' +
      '<a href="/compte.html" class="lc-sidebar-link' + (isAccount ? ' active' : '') + '"' + (isAccount ? ' aria-current="page"' : '') + ' id="lc-sb-account">' +
        '<i class="fa fa-calendar-check-o" aria-hidden="true"></i><span>Mes rendez-vous</span>' +
        (unread > 0 ? '<span class="lc-sidebar-badge alert-pill" id="lc-sb-notif">' + unread + '</span>' : '') +
      '</a>' +
      '<a href="/resultats.html" class="lc-sidebar-link' + (isResults ? ' active' : '') + '"' + (isResults ? ' aria-current="page"' : '') + '>' +
        '<i class="fa fa-file-text-o" aria-hidden="true"></i><span>Mes résultats</span></a>' +
      '<a href="/compte.html#profil" class="lc-sidebar-link' + (isProfile ? ' active' : '') + '"' + (isProfile ? ' aria-current="page"' : '') + ' id="lc-sb-profile">' +
        '<i class="fa fa-user-o" aria-hidden="true"></i><span>Mon profil</span></a>' +
      '<a href="/rendez-vous.html" class="lc-sidebar-link lc-sidebar-cta' + (isBook ? ' active' : '') + '"' + (isBook ? ' aria-current="page"' : '') + '>' +
        '<i class="fa fa-plus-circle" aria-hidden="true"></i><span>Prendre rendez-vous</span></a>';

    if (isAdmin) {
      linksHtml +=
        '<div class="lc-sidebar-section-label">Gestion</div>' +
        '<a href="/admin/" class="lc-sidebar-link">' +
          '<i class="fa fa-tachometer" aria-hidden="true"></i><span>Admin</span></a>';
    }

    sidebar.innerHTML =
      '<div class="lc-sidebar-head">' +
        '<div>' +
          '<a href="/index.html" class="lc-sidebar-brand">' +
            '<img src="/assets/images/logo.png" alt="LabConnect">Lab<span>Connect</span>' +
          '</a>' +
          '<span class="lc-sidebar-role">' + (isAdmin ? 'Admin' : 'Espace Patient') + '</span>' +
        '</div>' +
        '<button type="button" class="lc-sidebar-close" id="lc-sidebar-close" aria-label="Fermer le menu">&times;</button>' +
      '</div>' +
      '<nav class="lc-sidebar-nav">' + linksHtml + '</nav>' +
      '<div class="lc-sidebar-footer">' +
        '<div class="lc-sidebar-user">' +
          '<div class="lc-sidebar-avatar">' + esc(initials(user.name)) + '</div>' +
          '<div class="lc-sidebar-user-meta">' +
            '<span class="lc-sidebar-user-name">' + esc(user.name) + '</span>' +
            '<span class="lc-sidebar-user-email">' + esc(user.email) + '</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="lc-sidebar-logout" id="lc-sidebar-logout">' +
          '<i class="fa fa-sign-out" aria-hidden="true"></i> Déconnexion</button>' +
      '</div>';

    document.body.insertBefore(mobileBar, document.body.firstChild);
    document.body.insertBefore(sidebar, document.body.firstChild);
    document.body.insertBefore(backdrop, document.body.firstChild);
    document.body.classList.add('has-lc-sidebar');

    function closeMenu() {
      sidebar.classList.remove('open');
      backdrop.classList.remove('show');
    }
    function openMenu() {
      sidebar.classList.add('open');
      backdrop.classList.add('show');
    }

    mobileBar.querySelector('#lc-sidebar-open').addEventListener('click', openMenu);
    sidebar.querySelector('#lc-sidebar-close').addEventListener('click', closeMenu);
    backdrop.addEventListener('click', closeMenu);
    sidebar.querySelector('#lc-sidebar-logout').addEventListener('click', function (e) {
      e.preventDefault();
      onLogout();
    });
    sidebar.addEventListener('click', function (e) {
      if (e.target.closest('a.lc-sidebar-link')) closeMenu();
    });
  }

  /* Pastille d'un lien de la sidebar (notifications, panier) */
  function setBadge(linkId, badgeId, count) {
    var link = document.getElementById(linkId);
    if (!link) return;
    var existing = document.getElementById(badgeId);
    if (count > 0) {
      if (!existing) {
        existing = document.createElement('span');
        existing.id = badgeId;
        existing.className = 'lc-sidebar-badge alert-pill';
        link.appendChild(existing);
      }
      existing.textContent = count;
    } else if (existing) {
      existing.remove();
    }
  }

  function setUnreadCount(count) { setBadge('lc-sb-account', 'lc-sb-notif', count); }
  function setCartCount(count) { setBadge('lc-sb-cart', 'lc-sb-cart-count', count); }

  /* Synchronise l'état actif entre Mes rendez-vous et Mon profil sur compte.html */
  window.addEventListener('hashchange', function () {
    if (currentFile().toLowerCase() !== 'compte.html') return;
    var acc = document.getElementById('lc-sb-account');
    var prof = document.getElementById('lc-sb-profile');
    if (!acc || !prof) return;
    var onProf = (window.location.hash || '').toLowerCase() === '#profil';
    acc.classList.toggle('active', !onProf);
    prof.classList.toggle('active', onProf);
    if (onProf) {
      prof.setAttribute('aria-current', 'page');
      acc.removeAttribute('aria-current');
    } else {
      acc.setAttribute('aria-current', 'page');
      prof.removeAttribute('aria-current');
    }
  });

  /* Rendu immédiat depuis le cache UI pour éliminer tout saut/flash au changement de page */
  var cachedUser = loadHint();
  if (cachedUser && !/^\/admin(\/|$)/i.test(window.location.pathname || '')) {
    if (document.body) {
      mountSidebar(cachedUser, { unreadCount: 0 });
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        var latest = loadHint();
        if (latest) mountSidebar(latest, { unreadCount: 0 });
      });
    }
  }

  window.LCSidebar = {
    mount: mountSidebar,
    remove: removeSidebar,
    setUnreadCount: setUnreadCount,
    setCartCount: setCartCount
  };
})();
