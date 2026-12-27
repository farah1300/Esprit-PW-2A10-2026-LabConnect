/* LabConnect – Lumière qui suit le curseur sur les cartes du site patient (même effet que l'admin).
   Ce script donne seulement la position du curseur à la carte survolée (--mx, --my) ;
   le dessin de la lumière est dans lc-patient.css, section 16. */
(function () {
  'use strict';
  var CARTES = '.card, .auth-card, .lab-thumb, .service-thumb, .step-thumb, .appointment-auth-gate, .notif, .pick, .lc-sidebar';

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || !e.target || typeof e.target.closest !== 'function') return;
    var carte = e.target.closest(CARTES);
    if (!carte) return;
    var r = carte.getBoundingClientRect();
    carte.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    carte.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });
})();
