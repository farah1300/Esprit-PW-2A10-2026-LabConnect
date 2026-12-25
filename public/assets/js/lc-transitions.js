/* ============================================================
   LabConnect – JS minimal de transition clinique & barre de progression
   - View Transitions API native (@view-transition { navigation: auto; })
   - Cross-fade léger de secours (190ms) sans décalage ni effet gadget
   - Barre top 2.5px affichée UNIQUEMENT si chargement > 150ms
   - Prévention du flash de layout sidebar (lecture cache sessionStorage)
   - Helpers de dates (LCDate)
   ============================================================ */
(function () {
  'use strict';

  var STORAGE_KEY = 'lc_nav_hint';
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var supportsNativeVT = !!(
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('view-transition-name: none') &&
    'onpageswap' in window
  );
  var SLOW_DELAY_MS = 150;
  var FALLBACK_MS = reducedMotion ? 0 : 180;
  var progressTimer = null;
  var progressEl = null;

  /* ---------- 1. Évite le saut de sidebar avant le premier rendu ---------- */
  try {
    var isAdminPage = /^\/admin(\/|$)/i.test(window.location.pathname || '');
    if (isAdminPage) {
      document.documentElement.classList.add('lc-admin-html');
    } else if (window.sessionStorage && window.sessionStorage.getItem(STORAGE_KEY)) {
      document.documentElement.classList.add('lc-boot-sidebar');
    }
  } catch (e) { /* stockage indisponible */ }

  /* ---------- 2. Barre clinique de progression (> 150ms, non bloquante) ---------- */
  function ensureProgressBar() {
    if (progressEl) return progressEl;
    if (!document.body) return null;
    progressEl = document.createElement('div');
    progressEl.className = 'lc-progress-bar';
    progressEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progressEl);
    return progressEl;
  }

  function startProgress() {
    window.clearTimeout(progressTimer);
    progressTimer = window.setTimeout(function () {
      var bar = ensureProgressBar();
      if (bar) {
        bar.classList.remove('is-done');
        bar.classList.add('is-loading');
      }
    }, SLOW_DELAY_MS);
  }

  function stopProgress() {
    window.clearTimeout(progressTimer);
    if (!progressEl) return;
    progressEl.classList.remove('is-loading');
    progressEl.classList.add('is-done');
    window.setTimeout(function () {
      if (progressEl) progressEl.classList.remove('is-done');
    }, 240);
  }

  /* ---------- 3. Filtre des liens internes ---------- */
  function resolveInternalUrl(anchor) {
    if (!anchor) return null;
    if (anchor.hasAttribute('download') || anchor.hasAttribute('data-no-transition')) return null;
    var target = (anchor.getAttribute('target') || '').toLowerCase();
    if (target && target !== '_self') return null;
    var raw = (anchor.getAttribute('href') || '').trim();
    if (!raw || raw === '#' || raw.charAt(0) === '#' || /^(mailto:|tel:|javascript:|data:|blob:)/i.test(raw)) {
      return null;
    }
    var url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (e) {
      return null;
    }
    if (url.origin !== window.location.origin) return null;
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash !== '') {
      return null;
    }
    return url.href;
  }

  function navigateWithTransition(url) {
    if (!url) return;
    startProgress();
    if (reducedMotion || supportsNativeVT) {
      window.location.href = url;
      return;
    }
    if (document.body) {
      document.body.classList.add('lc-vt-fallback', 'lc-vt-leaving');
    }
    window.setTimeout(function () {
      window.location.href = url;
    }, FALLBACK_MS);
  }

  /* ---------- 4. Prefetch silencieux au survol (chargement quasi instantané) ---------- */
  var prefetched = Object.create(null);
  function prefetch(url) {
    if (!url || prefetched[url] || /\/api\//.test(url)) return;
    var conn = navigator.connection;
    if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) return;
    prefetched[url] = true;
    try {
      var link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'document';
      link.href = url;
      document.head.appendChild(link);
    } catch (e) { /* silencieux */ }
  }

  document.addEventListener('pointerenter', function (e) {
    if (!e.target || typeof e.target.closest !== 'function') return;
    var url = resolveInternalUrl(e.target.closest('a[href]'));
    if (url) prefetch(url);
  }, true);

  /* ---------- 5. Écouteurs globaux + Scroll Reveals fluides ---------- */
  var REVEAL_SELECTOR = [
    '.card', '.lab-card', '.feature', '.step', '.appt', '.tip-card',
    '.section-head', '.stat', '.dash-card', '.table-wrap', '.cta',
    '.footer-grid > div', '.auth-card', '.booking-step', '.panel'
  ].join(',');

  var revealObserver = null;
  var revealMutationTimer = null;

  function canReveal(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.classList.contains('lc-reveal') || el.classList.contains('is-visible')) return false;
    if (el.classList.contains('wow')) return false;
    if (el.closest('.modal, .modal-card, .modal-backdrop, .lc-sidebar, .admin-shell')) return false;
    return true;
  }

  function revealElement(el, delayMs) {
    if (!el) return;
    if (delayMs > 0) el.style.setProperty('--lc-delay', Math.min(delayMs, 360) + 'ms');
    el.classList.add('is-visible');
  }

  function scanReveals(root) {
    if (reducedMotion || isAdminPage) return;
    if (document.body && document.body.classList.contains('admin-shell')) return;
    if (!('IntersectionObserver' in window)) return;

    var scope = root && root.querySelectorAll ? root : document;
    var nodes = scope.querySelectorAll(REVEAL_SELECTOR);
    if (!nodes.length) return;

    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    var batchIdx = 0;

    nodes.forEach(function (el) {
      if (!canReveal(el)) return;
      var rect = el.getBoundingClientRect();
      el.classList.add('lc-reveal');

      if (rect.top < vh * 0.96 && rect.bottom > 0) {
        var delay = (batchIdx % 6) * 55;
        batchIdx++;
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            revealElement(el, delay);
          });
        });
      } else if (revealObserver) {
        revealObserver.observe(el);
      } else {
        revealElement(el, 0);
      }
    });
  }

  function initSmoothReveals() {
    if (reducedMotion || isAdminPage) return;
    if (document.body && document.body.classList.contains('admin-shell')) return;

    if ('IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver(function (entries) {
        var idx = 0;
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          revealElement(el, (idx % 6) * 55);
          idx++;
          revealObserver.unobserve(el);
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });

      scanReveals(document);

      // Observe les contenus chargés dynamiquement (labos, analyses, RDV…)
      if ('MutationObserver' in window && document.body) {
        var mo = new MutationObserver(function () {
          window.clearTimeout(revealMutationTimer);
          revealMutationTimer = window.setTimeout(function () {
            scanReveals(document);
          }, 90);
        });
        mo.observe(document.body, { childList: true, subtree: true });
      }
    }

    // Garde-fou : aucune carte ne doit jamais rester masquée
    window.setTimeout(function () {
      document.querySelectorAll('.lc-reveal:not(.is-visible)').forEach(function (el) {
        var rect = el.getBoundingClientRect();
        if (rect.top < (window.innerHeight || 900) * 1.15) {
          revealElement(el, 0);
        }
      });
    }, 1200);
  }

  function updateScrollState() {
    document.documentElement.classList.toggle('lc-scrolled', (window.scrollY || 0) > 12);
  }

  window.addEventListener('scroll', updateScrollState, { passive: true });

  document.addEventListener('DOMContentLoaded', function () {
    updateScrollState();
    if (!reducedMotion && !supportsNativeVT && document.body) {
      document.body.classList.add('lc-vt-fallback', 'lc-vt-entering');
      window.setTimeout(function () {
        document.body.classList.remove('lc-vt-entering');
      }, 240);
    }
    initSmoothReveals();
  });

  window.addEventListener('pageshow', function () {
    stopProgress();
    if (document.body) document.body.classList.remove('lc-vt-leaving');
  });

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
    var url = resolveInternalUrl(anchor);
    if (!url) return;

    if (supportsNativeVT) {
      startProgress(); // laisse la View Transitions API native agir sans bloquer le clic
      return;
    }
    e.preventDefault();
    navigateWithTransition(url);
  });

  window.LCTransition = {
    navigate: navigateWithTransition,
    show: startProgress,
    hide: stopProgress,
    prefetch: prefetch
  };

  /* ---------- 6. Helpers Dates (à partir d'aujourd'hui + dimanches désactivés) ---------- */
  var DAY_SHORT = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
  var MONTH_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  function pad(n) { return String(n).padStart(2, '0'); }

  function todayStr(offsetDays) {
    var d = new Date();
    d.setHours(12, 0, 0, 0);
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function isSunday(dateStr) {
    var s = String(dateStr || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T12:00:00');
    return !isNaN(d) && d.getDay() === 0;
  }

  function isPast(dateStr) {
    var s = String(dateStr || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && s < todayStr(0);
  }

  function renderDayStrip(container, opts) {
    if (!container) return;
    opts = opts || {};
    var daysCount = opts.days || 14;
    var selected = opts.selected || '';
    var onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;
    var html = '';

    for (var i = 0; i < daysCount; i++) {
      var d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + i);
      var iso = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      var sun = d.getDay() === 0;
      var cls = 'lc-day-chip' + (sun ? ' sunday' : '') + (!sun && iso === selected ? ' selected' : '');
      var labelDay = i === 0 ? 'Auj.' : DAY_SHORT[d.getDay()];
      html +=
        '<button type="button" class="' + cls + '" data-iso="' + iso + '"' +
        (sun ? ' disabled aria-disabled="true" title="Non disponible le dimanche"' : '') + '>' +
        '<span>' + labelDay + '</span>' +
        '<strong>' + d.getDate() + '</strong>' +
        '<span>' + MONTH_SHORT[d.getMonth()] + '</span>' +
        (sun ? '<em>Fermé</em>' : '') +
        '</button>';
    }
    container.innerHTML = html;

    if (onSelect && !container.dataset.lcBound) {
      container.dataset.lcBound = '1';
      container.addEventListener('click', function (e) {
        var btn = e.target.closest('.lc-day-chip');
        if (!btn || btn.disabled) return;
        var iso = btn.dataset.iso;
        container.querySelectorAll('.lc-day-chip').forEach(function (c) {
          c.classList.toggle('selected', c.dataset.iso === iso);
        });
        if (typeof container._lcOnSelect === 'function') container._lcOnSelect(iso);
      });
    }
    container._lcOnSelect = onSelect;
  }

  window.LCDate = {
    todayStr: todayStr,
    isSunday: isSunday,
    isPast: isPast,
    renderDayStrip: renderDayStrip,
    SUNDAY_MSG: 'Non disponible le dimanche. Veuillez sélectionner une date du lundi au samedi.'
  };
})();
