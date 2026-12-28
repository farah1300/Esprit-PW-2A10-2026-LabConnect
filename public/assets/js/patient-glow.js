/* LabConnect – Cursor glow coordinates for patient theme surfaces */
(function () {
  'use strict';

  var SELECTOR = '.modal, .summary, .total-bar, .notif-banner, .appt, .gate, .auth-session-banner, .lc-day-chip';

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || !e.target || typeof e.target.closest !== 'function') return;
    var el = e.target.closest(SELECTOR);
    if (!el) return;
    var rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
    el.style.setProperty('--my', (e.clientY - rect.top) + 'px');
  }, { passive: true });
})();
