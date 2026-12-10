<?php
/**
 * Carte santé interactive (espace patient).
 * Silhouette dont chaque organe prend la couleur de ses analyses, avec un curseur
 * « voyage dans le temps » (état à chaque date d'analyse + projection à 90 jours).
 * Logique : public/js/front/carte.js ; données : GET /api/resultats/patient/evolution.
 */
$titrePage = 'Ma carte santé';
$sousTitrePage = 'Vos analyses organe par organe, dans le temps et projetées à 90 jours';
$actif = 'carte';
$espacePatient = true;
$scripts = ['front/carte.js'];
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <p id="notice" role="status" aria-live="polite" class="espace-notice" hidden></p>

  <div class="carte-page" id="carte-page" hidden>
    <!-- Silhouette -->
    <section class="espace-card carte-corps" aria-labelledby="carte-titre">
      <div class="card-title-row">
        <h2 id="carte-titre"><i class="fa fa-street-view" aria-hidden="true"></i> Carte santé</h2>
        <span class="carte-date" id="carte-date">—</span>
      </div>

      <div class="carte-svg-zone">
        <svg class="carte-svg" viewBox="0 0 300 520" role="group" aria-label="Silhouette : choisissez un organe">
          <defs>
            <linearGradient id="peau" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#efe7f3"/><stop offset="1" stop-color="#e2d6ea"/>
            </linearGradient>
          </defs>
          <!-- corps (décor) -->
          <g class="carte-silhouette" fill="url(#peau)" aria-hidden="true">
            <circle cx="150" cy="58" r="40"/>
            <rect x="136" y="92" width="28" height="26" rx="8"/>
            <path d="M88 122 Q150 104 212 122 L222 300 Q150 318 78 300 Z"/>
            <path d="M88 126 L52 250 L66 256 L104 150 Z"/>
            <path d="M212 126 L248 250 L234 256 L196 150 Z"/>
            <path d="M92 296 L104 500 L138 500 L146 312 Z"/>
            <path d="M208 296 L196 500 L162 500 L154 312 Z"/>
          </g>
          <!-- organes (zones cliquables, accessibles au clavier) -->
          <g class="organe" data-organe="thyroide" tabindex="0" role="button" aria-label="Thyroïde">
            <path d="M138 104 q12 -10 24 0 q-2 12 -12 12 q-10 0 -12 -12 Z"/>
          </g>
          <g class="organe" data-organe="foie" tabindex="0" role="button" aria-label="Foie">
            <path d="M98 204 q20 -14 50 -6 q6 4 2 12 q-18 16 -48 10 q-8 -6 -4 -16 Z"/>
          </g>
          <g class="organe" data-organe="coeur" tabindex="0" role="button" aria-label="Cœur et vaisseaux">
            <path d="M160 160 c-6 -16 -30 -12 -28 6 c2 16 28 30 28 30 c0 0 26 -14 28 -30 c2 -18 -22 -22 -28 -6 Z"/>
          </g>
          <g class="organe" data-organe="sang" tabindex="0" role="button" aria-label="Sang">
            <path d="M74 196 c0 0 -18 22 -18 34 a18 18 0 0 0 36 0 c0 -12 -18 -34 -18 -34 Z"/>
          </g>
          <g class="organe" data-organe="pancreas" tabindex="0" role="button" aria-label="Pancréas et métabolisme du sucre">
            <path d="M130 236 q30 -16 62 -4 q8 6 0 12 q-30 10 -62 4 q-8 -6 0 -12 Z"/>
          </g>
          <g class="organe" data-organe="reins" tabindex="0" role="button" aria-label="Reins">
            <path d="M120 262 q-14 2 -12 18 q2 16 16 14 q6 -2 4 -10 q-4 -6 0 -12 q2 -8 -8 -10 Z"/>
            <path d="M180 262 q14 2 12 18 q-2 16 -16 14 q-6 -2 -4 -10 q4 -6 0 -12 q-2 -8 8 -10 Z"/>
          </g>
        </svg>
        <ul class="carte-legende" aria-label="Légende">
          <li><span class="pt ok"></span> Normal</li>
          <li><span class="pt warn"></span> Hors norme</li>
          <li><span class="pt crit"></span> Critique</li>
          <li><span class="pt vide"></span> Pas d’analyse</li>
          <li><span class="pt pulse"></span> Tendance en alerte</li>
        </ul>
      </div>

      <!-- Voyage dans le temps -->
      <div class="carte-temps">
        <div class="carte-temps-tete">
          <label for="carte-curseur"><i class="fa fa-history" aria-hidden="true"></i> Voyage dans le temps</label>
          <button type="button" class="link-btn" id="carte-lecture" aria-pressed="false"><i class="fa fa-play" aria-hidden="true"></i> Lecture</button>
        </div>
        <input type="range" id="carte-curseur" min="0" max="0" value="0" step="1" aria-describedby="carte-date">
        <div class="carte-graduations" id="carte-graduations" aria-hidden="true"></div>
      </div>
    </section>

    <!-- Détail de l'organe -->
    <section class="espace-card carte-detail" aria-live="polite" id="carte-detail">
      <p class="espace-kicker" id="detail-kicker">Organe</p>
      <h2 id="detail-titre">Choisissez un organe</h2>
      <p class="muted-line" id="detail-texte">Cliquez sur un organe de la silhouette (ou utilisez la touche Tab puis Entrée) pour voir les analyses qui le concernent.</p>
      <ul class="carte-params" id="detail-params"></ul>
    </section>

    <!-- Synthèse texte (accessibilité + lecture rapide) -->
    <section class="espace-card carte-synthese" aria-labelledby="synthese-titre">
      <h2 id="synthese-titre"><i class="fa fa-list-ul" aria-hidden="true"></i> Bilan par organe</h2>
      <ul class="carte-synthese-liste" id="carte-synthese"></ul>
      <p class="plan-note"><i class="fa fa-info-circle" aria-hidden="true"></i> Le regroupement par organe et la projection à 90 jours (régression linéaire) sont indicatifs : ils ne remplacent pas l’avis de votre médecin.</p>
    </section>
  </div>
</main>
<?php require __DIR__ . '/partials/pied.php'; ?>
