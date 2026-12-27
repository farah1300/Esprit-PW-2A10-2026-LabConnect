/* LabConnect – Paiement d'un résultat en dinars (démonstration) : mêmes règles que models/PaiementModel.js */
(function () {
  'use strict';
  var R = LC.resultats, hote = LC.$('#paiement'), id = R.id();

  function verifier(c) {
    var exp = /^(\d{2})\/(\d{2})$/.exec(c.expiration);
    if (!/^[\p{L}' -]{2,60}$/u.test(c.nom)) return ['nom', 'Saisissez le nom du titulaire (lettres uniquement).'];
    if (!/^\d{16}$/.test(c.numero.replace(/\s/g, ''))) return ['numero', 'Le numéro de carte doit contenir 16 chiffres.'];
    if (!exp || Number(exp[1]) < 1 || Number(exp[1]) > 12) return ['expiration', 'Date d’expiration invalide (exemple : 12/28).'];
    if (new Date(2000 + Number(exp[2]), Number(exp[1]), 1) <= new Date()) return ['expiration', 'Cette carte est expirée.'];
    if (!/^\d{3}$/.test(c.cvc)) return ['cvc', 'Le code de sécurité (CVC) doit contenir 3 chiffres.'];
    return null;
  }

  function afficher(r) {
    if (r.paye) { location.replace('resultats.html?id=' + id); return; }
    hote.innerHTML = '<div class="res-paiement"><div class="card card-pad"><h3>Récapitulatif</h3><dl class="detail-dl"><dt>Résultat</dt><dd>' + LC.esc(r.titre) + '</dd><dt>Analyse</dt><dd>' + LC.esc(r.analyse) + '</dd>' +
      '<dt>Laboratoire</dt><dd>' + LC.esc(r.labo) + '</dd><dt>Publié le</dt><dd>' + R.date(r.publieLe) + '</dd></dl><p class="res-montant"><span>Total à payer</span><strong>' + LC.money(r.montant) + '</strong></p>' +
      '<div class="alert info show"><strong>Mode démonstration.</strong> Aucune somme n’est débitée et la carte n’est pas enregistrée. Carte de test : 4242 4242 4242 4242, une date future et 3 chiffres. N’utilisez pas de vraie carte.</div></div>' +
      '<form class="card card-pad" id="pay-form" novalidate><h3>Carte de test</h3>' +
      '<div class="field"><label for="pay-nom">Nom du titulaire</label><input class="input" id="pay-nom" maxlength="60" autocomplete="off"></div>' +
      '<div class="field"><label for="pay-numero">Numéro de carte</label><input class="input" id="pay-numero" inputmode="numeric" maxlength="19" placeholder="4242 4242 4242 4242" autocomplete="off"></div>' +
      '<div class="res-form deux"><div class="field"><label for="pay-expiration">Expiration (MM/AA)</label><input class="input" id="pay-expiration" inputmode="numeric" maxlength="5" placeholder="12/28" autocomplete="off"></div>' +
      '<div class="field"><label for="pay-cvc">CVC</label><input class="input" id="pay-cvc" inputmode="numeric" maxlength="3" placeholder="123" autocomplete="off"></div></div>' +
      '<div class="alert err" id="pay-err" role="alert"></div><button type="submit" class="btn btn-primary btn-block">Payer ' + LC.money(r.montant) + '</button></form></div>';

    var champ = function (n) { return LC.$('#pay-' + n); };
    champ('numero').addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1 '); });
    champ('expiration').addEventListener('input', function () { var c = this.value.replace(/\D/g, '').slice(0, 4); this.value = c.length > 2 ? c.slice(0, 2) + '/' + c.slice(2) : c; });
    champ('cvc').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); });

    LC.$('#pay-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var carte = {}, alerte = LC.$('#pay-err'), bouton = e.target.querySelector('[type=submit]');
      ['nom', 'numero', 'expiration', 'cvc'].forEach(function (n) { carte[n] = champ(n).value.trim(); champ(n).removeAttribute('aria-invalid'); });
      var faute = verifier(carte);
      alerte.textContent = faute ? faute[1] : '';
      alerte.classList.toggle('show', !!faute);
      if (faute) { champ(faute[0]).setAttribute('aria-invalid', 'true'); champ(faute[0]).focus(); return; }
      bouton.disabled = true;
      LC.api('/api/resultats/' + id + '/payer', { method: 'POST', body: { carte: carte, montant: r.montant } }).then(function () {
        LC.toast('Paiement accepté.', 'ok');
        setTimeout(function () { location.replace('resultats.html?id=' + id); }, 700);
      }).catch(function (err) { alerte.textContent = err.message; alerte.classList.add('show'); bouton.disabled = false; });
    });
  }

  R.connecte(function () {
    LC.api('/api/resultats/' + id).then(function (d) { afficher(d.resultat); }).catch(function (err) { R.erreur(hote, err); });
  });
})();
