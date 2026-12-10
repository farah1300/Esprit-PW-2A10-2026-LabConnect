'use strict';

/* ============================================================
   LabConnect – Cadre du Back Office (toutes les pages admin)
   Menu, session admin, compteurs, palette Ctrl + K, toasts, export CSV.
   Expose window.BO pour les scripts de page.
   ============================================================ */
const BO = (() => {
  const adminBase = '/api/resultats/admin';
  const PAGES = [
    { titre: 'Tableau de bord', route: '/admin/', icone: 'fa-tachometer' },
    { titre: 'Résultats', route: '/admin/resultats', icone: 'fa-flask' },
    { titre: 'Nouveau résultat', route: '/admin/resultats?nouveau=1', icone: 'fa-plus' },
    { titre: 'Statistiques', route: '/admin/statistiques', icone: 'fa-bar-chart' },
    { titre: 'Patients', route: '/admin/patients', icone: 'fa-users' },
    { titre: 'Paiements', route: '/admin/paiements', icone: 'fa-credit-card' },
    { titre: 'Journal d’audit', route: '/admin/journal', icone: 'fa-history' },
    { titre: 'Circuit de validation', route: '/admin/circuit', icone: 'fa-columns' },
    { titre: 'Utilisateurs', route: '/admin/utilisateurs', icone: 'fa-address-card-o' }
  ];

  /* ---------- Session : réservé aux administrateurs ---------- */
  const session = api('/api/auth/me').then((s) => {
    if (!s.authenticated || s.user.role !== 'admin') {
      location.href = routeUrl('/connexion');
      throw new Error('Session expirée.');
    }
    $('bo-user-name').textContent = s.user.name;
    $('bo-avatar').textContent = s.user.name.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
    return s;
  });

  $('logout').addEventListener('click', async () => {
    await api('/api/admin/logout', 'POST').catch(() => {});
    location.assign(routeUrl('/connexion'));
  });

  /* ---------- Menu mobile ---------- */
  function menu(ouvert) {
    document.body.classList.toggle('bo-menu-open', ouvert);
    $('bo-overlay').hidden = !ouvert;
    $('bo-burger').setAttribute('aria-expanded', String(ouvert));
  }
  $('bo-burger').addEventListener('click', () => menu(!document.body.classList.contains('bo-menu-open')));
  $('bo-overlay').addEventListener('click', () => menu(false));

  /* ---------- Horloge ---------- */
  const horloge = () => {
    $('bo-clock').textContent = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date());
  };
  horloge();
  setInterval(horloge, 30000);

  /* ---------- Toasts ---------- */
  function toast(message, type = 'ok') {
    const t = element('div', undefined, 'bo-toast ' + type);
    const i = element('i', undefined, 'fa ' + ({ ok: 'fa-check-circle', erreur: 'fa-exclamation-circle', info: 'fa-info-circle' }[type] || 'fa-info-circle'));
    i.setAttribute('aria-hidden', 'true');
    t.append(i, element('span', message));
    $('bo-toasts').append(t);
    setTimeout(() => t.classList.add('out'), 3600);
    setTimeout(() => t.remove(), 4000);
  }
  /* Les scripts existants écrivent dans #notice : on le transforme aussi en toast. */
  new MutationObserver(() => {
    const texte = $('notice').textContent.trim();
    if (texte) toast(texte, /impossible|erreur|refus|invalide|introuvable|bloqu/i.test(texte) ? 'erreur' : 'ok');
  }).observe($('notice'), { childList: true, characterData: true, subtree: true });

  /* ---------- Export CSV (séparateur ; et BOM pour Excel) ---------- */
  function csv(nom, lignes) {
    const texte = '﻿' + lignes.map((l) => l.map((c) => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = element('a');
    a.href = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
    a.download = nom;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------- Données partagées + compteurs du menu ---------- */
  let cache = null;
  async function resultats(forcer = false) {
    if (!cache || forcer) cache = api(adminBase);
    return cache;
  }
  async function compteurs() {
    const rows = await resultats(true);
    const aTraiter = rows.filter((r) => r.statut !== 'publie' || r.revisionStatut).length;
    const impayes = rows.filter((r) => r.statut === 'publie' && r.paiement === 'à payer').length;
    const pose = (id, n) => { $(id).hidden = n === 0; $(id).textContent = n; };
    pose('badge-traiter', aTraiter);
    pose('badge-impayes', impayes);
  }
  session.then(() => compteurs()).catch(() => {});

  /* ---------- Utilitaires de format ---------- */
  function dateFr(iso, options = { day: '2-digit', month: '2-digit', year: 'numeric' }) {
    if (!iso) return '—';
    const [d, h] = iso.split(' ');
    const [a, m, j] = d.split('-').map(Number);
    const date = new Date(a, m - 1, j, ...(h ? h.split(':').map(Number) : [0]));
    return new Intl.DateTimeFormat('fr-FR', options).format(date);
  }
  function depuis(iso) {
    if (!iso) return '';
    const [d, h = '00:00:00'] = iso.split(' ');
    const [a, m, j] = d.split('-').map(Number);
    const [hh, mm] = h.split(':').map(Number);
    const secondes = (Date.now() - new Date(a, m - 1, j, hh, mm).getTime()) / 1000;
    if (secondes < 60) return 'à l’instant';
    if (secondes < 3600) return 'il y a ' + Math.floor(secondes / 60) + ' min';
    if (secondes < 86400) return 'il y a ' + Math.floor(secondes / 3600) + ' h';
    if (secondes < 86400 * 30) return 'il y a ' + Math.floor(secondes / 86400) + ' j';
    return dateFr(iso);
  }
  function initiales(nom) {
    return (nom || '?').split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
  }
  function statutBadge(row) {
    const css = { brouillon: 'attente', valide: 'info', publie: 'confirme' };
    const zone = element('span', undefined, 'badges');
    zone.append(element('span', libelle[row.statut], 'badge ' + css[row.statut]));
    if (row.revisionStatut) zone.append(element('span', 'Correction · ' + libelle[row.revisionStatut], 'badge attente'));
    if (row.critique) zone.append(element('span', row.critiqueConfirmee ? 'Critique confirmée' : 'Critique', 'badge critique'));
    else if (row.nbHorsNorme) zone.append(element('span', row.nbHorsNorme + ' hors norme', 'badge alerte'));
    return zone;
  }
  function paiementBadge(row) {
    if (row.paiement === 'payé') return element('span', 'Payé' + (row.paiementSimule ? ' (test)' : ''), 'badge confirme');
    if (row.statut !== 'publie') return element('span', 'À facturer', 'badge neutre');
    return element('span', 'À payer', 'badge alerte');
  }

  /* ---------- Palette de recherche (Ctrl + K) ---------- */
  let elements = [];
  let index = 0;
  function rendrePalette() {
    const q = $('palette-q').value.trim();
    $('palette-error').textContent = q.length > 80 ? 'Recherche limitée à 80 caractères.' : '';
    const n = q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const pages = PAGES.filter((p) => !n || norm(p.titre).includes(n)).map((p) => ({ ...p, type: 'Page' }));
    resultats().then((rows) => {
      const res = n.length < 2 ? [] : rows.filter((r) => norm([r.titre, r.patient, r.analyse, r.patientEmail].join(' ')).includes(n)).slice(0, 7)
        .map((r) => ({ titre: r.titre, sous: r.patient + ' · ' + r.analyse, route: '/admin/resultats?ouvrir=' + r.id, icone: 'fa-file-text-o', type: 'Résultat' }));
      const patients = n.length < 2 ? [] : [...new Map(rows.filter((r) => norm(r.patient + ' ' + r.patientEmail).includes(n)).map((r) => [r.patientId, r])).values()].slice(0, 4)
        .map((r) => ({ titre: r.patient, sous: r.patientEmail, route: '/admin/patients?ouvrir=' + r.patientId, icone: 'fa-user', type: 'Patient' }));
      elements = [...pages, ...patients, ...res];
      index = 0;
      $('palette-list').replaceChildren(...elements.map((e, i) => {
        const li = element('li', undefined, i === 0 ? 'active' : '');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === 0));
        const ic = element('i', undefined, 'fa ' + e.icone);
        ic.setAttribute('aria-hidden', 'true');
        const txt = element('div');
        txt.append(element('strong', e.titre));
        if (e.sous) txt.append(element('small', e.sous));
        li.append(ic, txt, element('span', e.type, 'palette-type'));
        li.addEventListener('click', () => location.assign(routeUrl(e.route)));
        return li;
      }));
      if (!elements.length) $('palette-list').append(element('li', 'Aucun résultat.', 'palette-empty'));
    }).catch(() => {});
  }
  function deplacer(delta) {
    const items = [...$('palette-list').querySelectorAll('[role="option"]')];
    if (!items.length) return;
    index = (index + delta + items.length) % items.length;
    items.forEach((li, i) => { li.classList.toggle('active', i === index); li.setAttribute('aria-selected', String(i === index)); });
    items[index].scrollIntoView({ block: 'nearest' });
  }
  function ouvrirPalette() {
    $('palette-q').value = '';
    rendrePalette();
    $('palette').showModal();
    $('palette-q').focus();
  }
  $('palette-open').addEventListener('click', ouvrirPalette);
  $('palette-q').addEventListener('input', rendrePalette);
  $('palette-q').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); deplacer(1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); deplacer(-1); }
    if (e.key === 'Enter' && elements[index]) location.assign(routeUrl(elements[index].route));
  });
  $('palette').addEventListener('click', (e) => { if (e.target === $('palette')) $('palette').close(); });
  document.addEventListener('keydown', (e) => {
    const saisie = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ouvrirPalette(); }
    else if (e.key === '/' && !saisie && !document.querySelector('dialog[open]')) { e.preventDefault(); ouvrirPalette(); }
  });

  return { base: adminBase, session, toast, csv, resultats, compteurs, dateFr, depuis, initiales, statutBadge, paiementBadge };
})();
