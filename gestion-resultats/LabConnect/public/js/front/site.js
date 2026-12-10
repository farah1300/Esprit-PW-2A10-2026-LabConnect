'use strict';

/* ============================================================
   Éléments communs des pages PHP du Front Office :
   menu mobile, session (nom + déconnexion), cloche de notifications.
   Expose window.Espace pour patient.js et evolution.js.
   ============================================================ */
const Espace = (() => {
  const notifBase = '/api/resultats/patient/notifications';
  const bellButtons = [...document.querySelectorAll('[data-bell]')];
  const panel = $('bell-panel');

  /* Menu mobile (sans jQuery) */
  const toggle = $('nav-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const open = $('navbar-collapse').classList.toggle('in');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }
  /* Espace patient : clic sur le voile = fermer le menu latéral */
  const voile = $('ps-overlay');
  if (voile) {
    voile.addEventListener('click', () => {
      $('navbar-collapse').classList.remove('in');
      toggle.setAttribute('aria-expanded', 'false');
    });
  }

  const session = api('/api/auth/me').catch(() => ({ authenticated: false }));

  function dateCourte(iso) {
    const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(a, m - 1, j));
  }

  async function chargerNotifications() {
    if (!panel) return { nonLues: 0, notifications: [] };
    const data = await api(notifBase);
    document.querySelectorAll('[data-bell-count]').forEach((badge) => {
      badge.hidden = data.nonLues === 0;
      badge.textContent = data.nonLues > 9 ? '9+' : String(data.nonLues);
    });
    $('notifs-read').hidden = data.nonLues === 0;
    $('notifs-empty').hidden = data.notifications.length !== 0;
    $('notifs-list').replaceChildren(...data.notifications.map((n) => {
      const li = element('li', undefined, n.lue ? 'lue' : 'non-lue');
      const types = { publication: ['pub', 'fa-file-text-o', 'Publication'], validation: ['val', 'fa-check', 'Validation'], paiement: ['pay', 'fa-credit-card', 'Paiement'] };
      const [classe, fa, libelleType] = types[n.type] || types.validation;
      const icone = element('span', undefined, 'bell-icon ' + classe);
      icone.append(element('i', undefined, 'fa ' + fa));
      icone.firstChild.setAttribute('aria-hidden', 'true');
      const texte = element('div');
      texte.append(element('span', n.message), element('small', dateCourte(n.date) + ' · ' + libelleType));
      li.append(icone, texte);
      if (n.resultatId && n.type !== 'validation') {
        const ouvrir = element('a', n.type === 'paiement' ? 'Payer' : 'Ouvrir', 'link-btn');
        ouvrir.href = routeUrl('/resultats/?ouvrir=' + n.resultatId);
        ouvrir.addEventListener('click', async (event) => {
          if (n.lue) return;
          event.preventDefault();
          await api(notifBase + '/lire', 'POST', { id: n.id }).catch(() => {});
          location.assign(ouvrir.href);
        });
        li.append(ouvrir);
      }
      return li;
    }));
    return data;
  }

  function ouvrirPanneau(ouvert) {
    panel.hidden = !ouvert;
    bellButtons.forEach((b) => b.setAttribute('aria-expanded', String(ouvert)));
  }

  if (panel) {
    bellButtons.forEach((b) => b.addEventListener('click', (event) => {
      event.stopPropagation();
      ouvrirPanneau(panel.hidden);
    }));
    document.addEventListener('click', (event) => {
      if (!panel.hidden && !panel.contains(event.target)) ouvrirPanneau(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) ouvrirPanneau(false);
    });
    $('notifs-read').addEventListener('click', async () => {
      await api(notifBase + '/lire', 'POST', {}).catch(() => {});
      await chargerNotifications();
    });
  }

  const logout = $('logout');
  if (logout) {
    logout.addEventListener('click', async (event) => {
      event.preventDefault();
      await api('/api/auth/logout', 'POST').catch(() => {});
      location.assign(routeUrl('/connexion'));
    });
  }

  session.then((s) => {
    if (!s.authenticated || !$('nav-user')) return;
    $('nav-user-name').textContent = s.user.name;
    const initiales = $('nav-user-initiales');
    if (initiales) initiales.textContent = s.user.name.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
    $('nav-user').hidden = false;
    $('nav-logout').hidden = false;
    if (s.user.role === 'user') chargerNotifications().catch(() => {});
    else bellButtons.forEach((b) => { b.hidden = true; });
  });

  /* ---------- Préférences d'affichage : mode sombre et grand texte (mémorisés sur cet appareil) ---------- */
  const lire = (cle) => { try { return localStorage.getItem(cle) === '1'; } catch { return false; } };
  const ecrire = (cle, oui) => { try { localStorage.setItem(cle, oui ? '1' : '0'); } catch { /* stockage indisponible */ } };
  function preference(bouton, cle, classe, libelles) {
    if (!bouton) return;
    const appliquer = (oui) => {
      document.body.classList.toggle(classe, oui);
      bouton.setAttribute('aria-pressed', String(oui));
      bouton.setAttribute('aria-label', libelles[oui ? 1 : 0]);
      bouton.title = libelles[oui ? 1 : 0];
    };
    appliquer(lire(cle));
    bouton.addEventListener('click', () => {
      const oui = !document.body.classList.contains(classe);
      appliquer(oui);
      ecrire(cle, oui);
      window.dispatchEvent(new Event('resize')); // redessine les graphiques avec les bonnes couleurs / tailles
    });
  }
  preference($('ps-theme'), 'lc_sombre', 'theme-sombre', ['Activer le mode sombre', 'Revenir au mode clair']);
  preference($('ps-texte'), 'lc_grand_texte', 'grand-texte', ['Agrandir le texte', 'Taille de texte normale']);
  if ($('ps-theme')) {
    const majIcone = () => { $('ps-theme').firstElementChild.className = 'fa ' + (document.body.classList.contains('theme-sombre') ? 'fa-sun-o' : 'fa-moon-o'); };
    majIcone();
    $('ps-theme').addEventListener('click', majIcone);
  }

  /* ---------- Recherche rapide Ctrl + K ---------- */
  const palette = $('ps-palette');
  if (palette) {
    const pages = [
      { titre: 'Mes résultats', sous: 'Tableau de bord et comptes rendus', icone: 'fa-file-text-o', url: routeUrl('/resultats/') },
      { titre: 'Mon évolution', sous: 'Courbes et tendance à 90 jours', icone: 'fa-line-chart', url: routeUrl('/resultats/evolution') },
      { titre: 'Ma carte santé', sous: 'Organes, voyage dans le temps et projection', icone: 'fa-street-view', url: routeUrl('/resultats/carte') },
      { titre: 'Prendre rendez-vous', sous: 'Laboratoire ou domicile', icone: 'fa-calendar-plus-o', url: 'index.php?route=%2Faccueil#appointment' },
      { titre: 'Vérifier un PDF', sous: 'Authenticité par QR code', icone: 'fa-qrcode', url: routeUrl('/verifier') },
      { titre: 'Conseils santé', sous: 'Préparer son prélèvement', icone: 'fa-lightbulb-o', url: routeUrl('/conseil') },
      { titre: 'Mon profil', sous: 'Informations, mot de passe, compte', icone: 'fa-user-circle-o', url: routeUrl('/profil') }
    ];
    let donnees = null;
    let choix = [];
    let index = 0;
    const normaliser = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    async function charger() {
      if (donnees) return donnees;
      const [resultats, evolution] = await Promise.all([
        api('/api/resultats/patient?q=').catch(() => []),
        api('/api/resultats/patient/evolution').catch(() => ({ series: [] }))
      ]);
      donnees = [
        ...resultats.map((r) => ({ titre: r.titre, sous: r.analyse + (r.paiement === 'à payer' ? ' · à payer' : ' · réglé'), icone: 'fa-flask',
          url: routeUrl('/resultats/?ouvrir=' + r.id), groupe: 'Résultats' })),
        ...(evolution.series || []).map((s) => {
          const p = s.points.at(-1);
          return { titre: s.parametre, sous: 'Dernière valeur : ' + p.valeur.toLocaleString('fr-FR') + (s.unite ? ' ' + s.unite : ''), icone: 'fa-heartbeat',
            url: routeUrl('/resultats/evolution'), groupe: 'Paramètres' };
        })
      ];
      return donnees;
    }

    function afficher() {
      const q = normaliser($('ps-palette-q').value.trim());
      const tous = [...pages.map((p) => ({ ...p, groupe: 'Pages' })), ...(donnees || [])];
      choix = tous.filter((c) => !q || normaliser(c.titre + ' ' + c.sous).includes(q)).slice(0, 12);
      index = Math.min(index, Math.max(choix.length - 1, 0));
      const liste = $('ps-palette-list');
      if (!choix.length) {
        liste.replaceChildren(element('li', 'Aucun résultat pour cette recherche.', 'ps-palette-vide'));
        return;
      }
      let groupe = '';
      const items = [];
      choix.forEach((c, i) => {
        if (c.groupe !== groupe) { groupe = c.groupe; items.push(element('li', groupe, 'ps-palette-groupe')); }
        const li = element('li', undefined, 'ps-palette-item' + (i === index ? ' actif' : ''));
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === index));
        const ic = element('i', undefined, 'fa ' + c.icone);
        ic.setAttribute('aria-hidden', 'true');
        const txt = element('div');
        txt.append(element('strong', c.titre), element('small', c.sous));
        li.append(ic, txt);
        li.addEventListener('click', () => location.assign(c.url));
        li.addEventListener('mousemove', () => { if (index !== i) { index = i; afficher(); } });
        items.push(li);
      });
      liste.replaceChildren(...items);
      liste.querySelector('.actif')?.scrollIntoView({ block: 'nearest' });
    }

    async function ouvrir() {
      if (palette.open) return;
      $('ps-palette-q').value = '';
      index = 0;
      afficher();
      palette.showModal();
      $('ps-palette-q').focus();
      await charger();
      afficher();
    }
    $('ps-search-open').addEventListener('click', ouvrir);
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); ouvrir(); }
    });
    $('ps-palette-q').addEventListener('input', () => { index = 0; afficher(); });
    $('ps-palette-q').addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!choix.length) return;
        index = (index + (event.key === 'ArrowDown' ? 1 : choix.length - 1)) % choix.length;
        afficher();
      } else if (event.key === 'Enter' && choix[index]) {
        event.preventDefault();
        location.assign(choix[index].url);
      }
    });
    palette.addEventListener('click', (event) => { if (event.target === palette) palette.close(); });
  }

  return { session, chargerNotifications };
})();
