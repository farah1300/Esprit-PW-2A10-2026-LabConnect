'use strict';

// Graphiques dessinés sur <canvas>, sans bibliothèque externe : la politique de sécurité
// du site (script-src 'self') interdit les scripts hébergés ailleurs, et XAMPP fonctionne hors ligne.
const Charts = (() => {
  const theme = {
    clair: { primaire: '#4a1e56', clair: '#c9a9d4', grille: '#e9e1ed', texte: '#6b5b71', ok: '#2e8b57', alerte: '#d98a00', critique: '#c0392b', bande: 'rgba(46, 139, 87, 0.13)' },
    sombre: { primaire: '#d7b4e6', clair: '#7d5a8c', grille: '#3a2d42', texte: '#b3a6bb', ok: '#4cc283', alerte: '#f0a830', critique: '#ff6b5e', bande: 'rgba(76, 194, 131, 0.16)' }
  };
  // Couleurs lues au moment du dessin : le mode sombre de l'espace patient est pris en compte.
  const couleur = new Proxy({}, { get: (_, cle) => theme[document.body.classList.contains('theme-sombre') ? 'sombre' : 'clair'][cle] });
  const police = '12px Poppins, system-ui, sans-serif';

  function preparer(canvas, hauteur) {
    const dpr = window.devicePixelRatio || 1;
    const largeur = Math.max(canvas.parentElement.clientWidth, 260);
    canvas.width = Math.round(largeur * dpr);
    canvas.height = Math.round(hauteur * dpr);
    canvas.style.width = largeur + 'px';
    canvas.style.height = hauteur + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, largeur, hauteur);
    ctx.font = police;
    return { ctx, largeur, hauteur };
  }

  function vide(canvas, message = 'Aucune donnée pour ces filtres.') {
    const { ctx, largeur, hauteur } = preparer(canvas, 120);
    ctx.fillStyle = couleur.texte;
    ctx.textAlign = 'center';
    ctx.fillText(message, largeur / 2, hauteur / 2);
  }

  function echelle(min, max, graduations = 4) {
    if (min === max) max = min + 1;
    const brut = (max - min) / graduations;
    const ordre = 10 ** Math.floor(Math.log10(brut));
    const normal = brut / ordre;
    const pas = (normal <= 1 ? 1 : normal <= 2 ? 2 : normal <= 5 ? 5 : 10) * ordre;
    return { bas: Math.floor(min / pas) * pas, haut: Math.ceil(max / pas) * pas, pas };
  }

  function tronquer(ctx, texte, largeurMax) {
    if (ctx.measureText(texte).width <= largeurMax) return texte;
    let coupe = texte;
    while (coupe.length > 1 && ctx.measureText(coupe + '…').width > largeurMax) coupe = coupe.slice(0, -1);
    return coupe + '…';
  }

  // options : labels[], values[], colors[] (par point), band {min, max}, zero (axe à partir de 0), unit
  function line(canvas, options) {
    const { colors = [], band = null, zero = false, unit = '', forecast = null } = options;
    // La prévision est ajoutée comme dernier point : trait pointillé et point creux.
    const labels = forecast ? [...options.labels, forecast.label] : options.labels;
    const values = forecast ? [...options.values, forecast.value] : options.values;
    const reels = options.values.length;
    if (!values.length) return vide(canvas);
    const { ctx, largeur, hauteur } = preparer(canvas, options.height ?? 280);
    const marge = { g: 52, d: forecast ? 64 : 16, h: 18, b: 36 };
    const bornes = [...values];  // inclut la valeur prévue
    if (band) bornes.push(...[band.min, band.max].filter((valeur) => valeur != null));
    const { bas, haut, pas } = echelle(zero ? Math.min(0, ...bornes) : Math.min(...bornes), Math.max(...bornes));
    const zoneL = largeur - marge.g - marge.d;
    const zoneH = hauteur - marge.h - marge.b;
    const x = (i) => marge.g + (values.length === 1 ? zoneL / 2 : (zoneL * i) / (values.length - 1));
    const y = (valeur) => marge.h + zoneH - ((valeur - bas) / (haut - bas)) * zoneH;

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    for (let tick = bas; tick <= haut + pas / 2; tick += pas) {
      ctx.strokeStyle = couleur.grille;
      ctx.beginPath();
      ctx.moveTo(marge.g, y(tick));
      ctx.lineTo(largeur - marge.d, y(tick));
      ctx.stroke();
      ctx.fillStyle = couleur.texte;
      ctx.fillText(nombreFr(Math.round(tick * 1000) / 1000), marge.g - 8, y(tick));
    }
    if (band) {
      const haute = band.max ?? haut;
      const basse = band.min ?? bas;
      ctx.fillStyle = couleur.bande;
      ctx.fillRect(marge.g, y(Math.min(haute, haut)), zoneL, y(Math.max(basse, bas)) - y(Math.min(haute, haut)));
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const saut = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor(zoneL / 70))));
    labels.forEach((label, i) => {
      if (i % saut === 0 || i === labels.length - 1) {
        ctx.fillStyle = couleur.texte;
        ctx.fillText(label, x(i), hauteur - marge.b + 10);
      }
    });
    if (reels > 1) {
      ctx.strokeStyle = couleur.primaire;
      ctx.lineWidth = 2;
      ctx.beginPath();
      values.slice(0, reels).forEach((valeur, i) => (i ? ctx.lineTo(x(i), y(valeur)) : ctx.moveTo(x(i), y(valeur))));
      ctx.stroke();
    }
    if (forecast) {
      ctx.strokeStyle = couleur.alerte;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(x(reels - 1), y(values[reels - 1]));
      ctx.lineTo(x(reels), y(forecast.value));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.textBaseline = 'bottom';
    values.forEach((valeur, i) => {
      if (i >= reels) {
        ctx.strokeStyle = couleur.alerte;
        ctx.lineWidth = 2;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x(i), y(valeur), 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = couleur.alerte;
        ctx.fillText('≈ ' + nombreFr(valeur) + (unit ? ' ' + unit : ''), x(i), y(valeur) - 9);
        return;
      }
      ctx.fillStyle = colors[i] ?? couleur.primaire;
      ctx.beginPath();
      ctx.arc(x(i), y(valeur), 5, 0, Math.PI * 2);
      ctx.fill();
      if (values.length <= 12) {
        ctx.fillStyle = couleur.texte;
        ctx.fillText(nombreFr(valeur) + (unit ? ' ' + unit : ''), x(i), y(valeur) - 9);
      }
    });
  }

  // Barres horizontales : labels[], values[], format(valeur)
  function bars(canvas, { labels, values, format = nombreFr }) {
    if (!values.length) return vide(canvas);
    const ligne = 34;
    const { ctx, largeur, hauteur } = preparer(canvas, values.length * ligne + 16);
    const max = Math.max(...values, 1);
    const largeurLibelles = Math.min(180, largeur * 0.38);
    const zone = largeur - largeurLibelles - 70;
    ctx.textBaseline = 'middle';
    values.forEach((valeur, i) => {
      const milieu = 8 + i * ligne + ligne / 2;
      ctx.textAlign = 'right';
      ctx.fillStyle = couleur.texte;
      ctx.fillText(tronquer(ctx, labels[i], largeurLibelles - 10), largeurLibelles, milieu);
      const longueur = Math.max(2, (valeur / max) * zone);
      ctx.fillStyle = i === 0 ? couleur.primaire : couleur.clair;
      ctx.fillRect(largeurLibelles + 8, milieu - 10, longueur, 20);
      ctx.textAlign = 'left';
      ctx.fillStyle = couleur.primaire;
      ctx.fillText(format(valeur), largeurLibelles + 14 + longueur, milieu);
    });
    return hauteur;
  }

  // Anneau : items [{label, value, color}], format(valeur)
  function donut(canvas, { items, format = nombreFr }) {
    const total = items.reduce((somme, item) => somme + item.value, 0);
    if (!total) return vide(canvas);
    const { ctx, largeur, hauteur } = preparer(canvas, 200);
    const rayon = 78;
    const cx = rayon + 16;
    const cy = hauteur / 2;
    let angle = -Math.PI / 2;
    for (const item of items) {
      if (!item.value) continue;
      const part = (item.value / total) * Math.PI * 2;
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, rayon, angle, angle + part);
      ctx.fill();
      angle += part;
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, rayon * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.textBaseline = 'middle';
    items.forEach((item, i) => {
      const y = cy - (items.length * 24) / 2 + i * 24 + 12;
      const x = cx + rayon + 28;
      ctx.fillStyle = item.color;
      ctx.fillRect(x, y - 6, 12, 12);
      ctx.fillStyle = couleur.texte;
      ctx.textAlign = 'left';
      ctx.fillText(tronquer(ctx, item.label + ' · ' + format(item.value), Math.max(80, largeur - x - 24)), x + 20, y);
    });
  }

  return { couleur, line, bars, donut };
})();
