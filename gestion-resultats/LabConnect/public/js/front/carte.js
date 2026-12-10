'use strict';

/* ============================================================
   LabConnect – Carte santé interactive (espace patient)
   1. Chaque paramètre est rattaché à un organe (glycémie → pancréas, LDL → cœur…).
   2. Chaque organe prend la couleur de son paramètre le plus préoccupant.
   3. « Voyage dans le temps » : un curseur rejoue l'état du corps à chaque date
      d'analyse, puis affiche la PROJECTION à 90 jours (régression linéaire du serveur,
      Model/Previsions.php) pour montrer ce qui risque d'arriver.
   Données : GET /api/resultats/patient/evolution (uniquement le patient connecté).
   ============================================================ */
(() => {
  const ORGANES = {
    thyroide: { nom: 'Thyroïde', icone: 'fa-circle-o-notch', role: 'Règle le métabolisme (énergie, poids, température).', mots: ['tsh', 't4', 't3', 'thyro'] },
    coeur: { nom: 'Cœur et vaisseaux', icone: 'fa-heartbeat', role: 'Les graisses du sang influencent la santé des artères.', mots: ['cholesterol', 'ldl', 'hdl', 'triglycer', 'crp', 'troponine'] },
    sang: { nom: 'Sang', icone: 'fa-tint', role: 'Transport de l’oxygène, défense et coagulation.', mots: ['hemoglobine', 'plaquette', 'leucocyte', 'globule', 'hematocrite', 'ferritine', 'vgm', 'fer'] },
    foie: { nom: 'Foie', icone: 'fa-flask', role: 'Filtre le sang et transforme les nutriments.', mots: ['asat', 'alat', 'ggt', 'bilirubine', 'transaminase', 'phosphatase'] },
    pancreas: { nom: 'Pancréas et sucre', icone: 'fa-cube', role: 'Régule le sucre dans le sang grâce à l’insuline.', mots: ['glycemie', 'glucose', 'hba1c', 'glyquee', 'insuline'] },
    reins: { nom: 'Reins', icone: 'fa-filter', role: 'Éliminent les déchets du sang.', mots: ['creatinine', 'uree', 'urique', 'dfg'] }
  };
  const GRAVITE = { vide: 0, ok: 1, warn: 2, crit: 3 };
  const LIBELLE = { vide: 'Pas d’analyse', ok: 'Normal', warn: 'Hors norme', crit: 'Critique' };

  const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nombre = (x) => Number(x).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const u = (s) => (s.unite ? ' ' + s.unite : '');
  const fmt = (iso, opt = { day: '2-digit', month: 'long', year: 'numeric' }) => {
    const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
    return new Intl.DateTimeFormat('fr-FR', opt).format(new Date(a, m - 1, j));
  };
  const el = (tag, texte, classe) => { const e = document.createElement(tag); if (texte !== undefined) e.textContent = texte; if (classe) e.className = classe; return e; };

  const etat = { series: [], dates: [], index: 0, organe: null, minuteur: null };

  function organeDe(parametre) {
    const n = norm(parametre);
    // « hémoglobine glyquée » (HbA1c) concerne le sucre, pas le sang
    if (n.includes('glyquee')) return 'pancreas';
    for (const [cle, o] of Object.entries(ORGANES)) if (o.mots.some((m) => n.includes(m))) return cle;
    return null;
  }

  function classer(s, valeur) {
    if (s.refMin !== null && valeur < s.refMin) return 'warn';
    if (s.refMax !== null && valeur > s.refMax) return 'warn';
    return 'ok';
  }

  const estProjection = () => etat.index === etat.dates.length - 1 && etat.dates[etat.index].projection;

  /* Valeur d'un paramètre à la date choisie (dernière mesure connue à cette date, ou projection) */
  function valeurA(s) {
    const d = etat.dates[etat.index];
    if (d.projection) {
      const p = s.prevision;
      const dernier = s.points[s.points.length - 1];
      if (p && p.disponible) return { valeur: p.valeurPrevue, date: p.dateHorizon, statut: classer(s, p.valeurPrevue), projete: true, point: dernier };
      return { valeur: dernier.valeur, date: dernier.date, statut: statutPoint(dernier), projete: false, point: dernier, sansProjection: true };
    }
    const connus = s.points.filter((pt) => pt.date.slice(0, 10) <= d.date);
    if (!connus.length) return null;
    const pt = connus[connus.length - 1];
    const avant = connus.length > 1 ? connus[connus.length - 2] : null;
    return { valeur: pt.valeur, date: pt.date, statut: statutPoint(pt), projete: false, point: pt, avant };
  }
  const statutPoint = (pt) => (pt.etat === 'critique' ? 'crit' : pt.etat === 'normal' ? 'ok' : 'warn');

  function bilanOrgane(cle) {
    const params = etat.series.filter((s) => organeDe(s.parametre) === cle);
    const valeurs = params.map((s) => ({ s, v: valeurA(s) })).filter((x) => x.v);
    const statut = valeurs.reduce((m, x) => (GRAVITE[x.v.statut] > GRAVITE[m] ? x.v.statut : m), 'vide');
    const alerte = params.some((s) => s.prevision?.disponible && s.prevision.risque === 'alerte');
    return { params, valeurs, statut, alerte };
  }

  /* ---------- Rendu ---------- */
  function colorer() {
    const d = etat.dates[etat.index];
    $('carte-date').textContent = d.projection ? 'Projection au ' + fmt(d.date) : 'État au ' + fmt(d.date);
    $('carte-date').classList.toggle('projection', Boolean(d.projection));
    document.querySelector('.carte-svg').classList.toggle('mode-projection', Boolean(d.projection));
    const enDernier = etat.index >= etat.dates.length - (etat.dates.at(-1).projection ? 2 : 1);
    document.querySelectorAll('.organe').forEach((g) => {
      const b = bilanOrgane(g.dataset.organe);
      g.dataset.statut = b.statut;
      g.classList.toggle('pulse', b.alerte && enDernier);
      g.classList.toggle('choisi', etat.organe === g.dataset.organe);
      g.setAttribute('aria-label', ORGANES[g.dataset.organe].nom + ' : ' + LIBELLE[b.statut] + (b.alerte && enDernier ? ', tendance en alerte' : ''));
      g.setAttribute('aria-pressed', String(etat.organe === g.dataset.organe));
    });
    synthese();
    if (etat.organe) detail(etat.organe);
  }

  function synthese() {
    const items = Object.keys(ORGANES).map((cle) => ({ cle, ...bilanOrgane(cle) }))
      .sort((a, b) => GRAVITE[b.statut] - GRAVITE[a.statut] || Number(b.alerte) - Number(a.alerte));
    $('carte-synthese').replaceChildren(...items.map((it) => {
      const li = el('li', undefined, 'synth-' + it.statut);
      const b = el('button', undefined, 'carte-synth-btn');
      b.type = 'button';
      const ic = el('i', undefined, 'fa ' + ORGANES[it.cle].icone);
      ic.setAttribute('aria-hidden', 'true');
      const txt = el('div');
      txt.append(el('strong', ORGANES[it.cle].nom),
        el('small', it.valeurs.length ? it.valeurs.map((x) => x.s.parametre).join(', ') : 'Aucune analyse de cet organe'));
      b.append(ic, txt, el('span', LIBELLE[it.statut] + (it.alerte ? ' · tendance' : ''), 'mini-chip ' + (it.statut === 'crit' ? 'crit' : it.statut === 'warn' ? 'warn' : it.statut === 'ok' ? 'ok' : 'neutral')));
      b.addEventListener('click', () => choisir(it.cle, true));
      li.append(b);
      return li;
    }));
  }

  function jauge(s, valeur) {
    const bas = s.refMin ?? 0;
    const haut = s.refMax ?? (s.refMin !== null ? s.refMin * 2 : valeur * 1.5 || 1);
    const marge = (haut - bas) * 0.6 || 1;
    const min = Math.max(0, bas - marge);
    const max = haut + marge;
    const pos = (x) => Math.min(100, Math.max(0, ((x - min) / (max - min)) * 100));
    const g = el('div', undefined, 'carte-jauge');
    const zone = el('span', undefined, 'zone');
    zone.style.left = pos(bas) + '%';
    zone.style.width = (pos(haut) - pos(bas)) + '%';
    const curseur = el('span', undefined, 'curseur');
    curseur.style.left = pos(valeur) + '%';
    g.append(zone, curseur);
    return g;
  }

  function detail(cle) {
    const o = ORGANES[cle];
    const b = bilanOrgane(cle);
    $('detail-kicker').textContent = LIBELLE[b.statut] + (b.alerte ? ' · tendance en alerte' : '');
    $('detail-kicker').className = 'espace-kicker statut-' + b.statut;
    $('detail-titre').textContent = o.nom;
    $('detail-texte').textContent = o.role;
    if (!b.valeurs.length) {
      $('detail-params').replaceChildren(el('li', b.params.length ? 'Pas encore de mesure à cette date.' : 'Aucune de vos analyses ne concerne cet organe pour l’instant.', 'muted-line'));
      return;
    }
    $('detail-params').replaceChildren(...b.valeurs.map(({ s, v }) => {
      const li = el('li', undefined, 'carte-param ' + v.statut + (v.projete ? ' projete' : ''));
      const tete = el('div', undefined, 'carte-param-tete');
      tete.append(el('strong', s.parametre), el('span', (v.projete ? '≈ ' : '') + nombre(v.valeur) + u(s), 'carte-valeur'));
      li.append(tete, jauge(s, v.valeur));
      const ref = s.refMin !== null && s.refMax !== null ? nombre(s.refMin) + ' – ' + nombre(s.refMax) : s.refMin !== null ? '≥ ' + nombre(s.refMin) : s.refMax !== null ? '≤ ' + nombre(s.refMax) : '—';
      let ligne = 'Référence : ' + ref + u(s) + ' · ';
      if (v.projete) ligne += 'projection au ' + fmt(v.date) + ' (dernière mesure : ' + nombre(v.point.valeur) + u(s) + ')';
      else if (v.sansProjection) ligne += 'projection impossible (moins de 3 mesures), dernière mesure du ' + fmt(v.date);
      else {
        ligne += 'mesure du ' + fmt(v.date);
        if (v.avant) {
          const diff = v.valeur - v.avant.valeur;
          if (diff !== 0) ligne += ' · ' + (diff > 0 ? '▲ +' : '▼ ') + nombre(diff) + u(s) + ' depuis le ' + fmt(v.avant.date, { day: '2-digit', month: 'short' });
        }
      }
      li.append(el('small', ligne));
      if (s.prevision?.disponible && s.prevision.risque !== 'aucun') li.append(el('p', s.prevision.message, 'carte-prevision ' + s.prevision.risque));
      const ouvrir = el('a', 'Ouvrir le compte rendu', 'link-btn');
      ouvrir.href = routeUrl('/resultats/?ouvrir=' + v.point.resultatId);
      const courbe = el('a', 'Courbe', 'link-btn');
      courbe.href = routeUrl('/resultats/evolution');
      const liens = el('div', undefined, 'carte-liens');
      liens.append(ouvrir, courbe);
      li.append(liens);
      return li;
    }));
  }

  function choisir(cle, defiler) {
    etat.organe = cle;
    colorer();
    if (defiler && window.innerWidth < 992) $('carte-detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- Curseur temporel ---------- */
  function graduations() {
    const curseur = $('carte-curseur');
    curseur.max = String(etat.dates.length - 1);
    $('carte-graduations').replaceChildren(...etat.dates.map((d) =>
      el('span', d.projection ? '+90 j' : fmt(d.date, { month: 'short', year: '2-digit' }), d.projection ? 'proj' : '')));
  }

  function aller(index) {
    etat.index = Math.max(0, Math.min(etat.dates.length - 1, index));
    $('carte-curseur').value = String(etat.index);
    colorer();
    $('carte-curseur').setAttribute('aria-valuetext', $('carte-date').textContent);
  }

  function lecture() {
    const bouton = $('carte-lecture');
    if (etat.minuteur) {
      clearInterval(etat.minuteur);
      etat.minuteur = null;
      bouton.setAttribute('aria-pressed', 'false');
      bouton.firstElementChild.className = 'fa fa-play';
      bouton.lastChild.textContent = ' Lecture';
      return;
    }
    bouton.setAttribute('aria-pressed', 'true');
    bouton.firstElementChild.className = 'fa fa-pause';
    bouton.lastChild.textContent = ' Pause';
    aller(0);
    etat.minuteur = setInterval(() => {
      if (etat.index >= etat.dates.length - 1) { lecture(); return; }
      aller(etat.index + 1);
    }, 1300);
  }

  /* ---------- Démarrage ---------- */
  async function init() {
    const { series } = await api('/api/resultats/patient/evolution');
    etat.series = series || [];
    if (!etat.series.length) {
      $('notice').textContent = 'Votre carte santé apparaîtra dès votre premier résultat publié et réglé.';
      $('notice').hidden = false;
      return;
    }
    const jours = [...new Set(etat.series.flatMap((s) => s.points.map((p) => p.date.slice(0, 10))))].sort();
    etat.dates = jours.map((date) => ({ date }));
    const horizons = etat.series.filter((s) => s.prevision?.disponible).map((s) => s.prevision.dateHorizon).sort();
    if (horizons.length) etat.dates.push({ date: horizons[horizons.length - 1], projection: true });
    etat.index = jours.length - 1;
    graduations();
    $('carte-page').hidden = false;

    document.querySelectorAll('.organe').forEach((g) => {
      g.addEventListener('click', () => choisir(g.dataset.organe, true));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(g.dataset.organe, true); } });
    });
    $('carte-curseur').addEventListener('input', () => aller(Number($('carte-curseur').value)));
    $('carte-lecture').addEventListener('click', lecture);

    // Organe affiché d'emblée : le plus préoccupant
    const pire = Object.keys(ORGANES).map((cle) => ({ cle, ...bilanOrgane(cle) }))
      .sort((a, b) => GRAVITE[b.statut] - GRAVITE[a.statut] || Number(b.alerte) - Number(a.alerte))[0];
    etat.organe = pire.cle;
    aller(etat.index);
  }

  init().catch((e) => { $('notice').textContent = e.message; $('notice').hidden = false; });
})();
