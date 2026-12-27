/* LabConnect – Pages publiques : résultat partagé avec un médecin (partage.html) et vérification d'un PDF (verifier.html) */
(function () {
  'use strict';
  var esc = LC.esc, R = LC.resultats;

  /* ---------- Partage : le jeton est après #, il ne part donc pas dans l'adresse demandée au serveur ---------- */
  var partage = LC.$('#partage');
  if (partage) {
    LC.api('/api/resultats/partage', { method: 'POST', body: { jeton: location.hash.slice(1) } }).then(function (d) {
      var r = d.resultat;
      partage.innerHTML = '<div class="alert info show">Partagé par le patient avec <strong>' + esc(r.destinataire) + '</strong>, jusqu’au ' + R.dateHeure(r.expireLe) + '. Lecture seule et confidentielle.</div>' +
        '<div class="card card-pad"><h2>' + esc(r.titre) + '</h2><dl class="detail-dl"><dt>Patient</dt><dd>' + esc(r.patient) + '</dd><dt>Analyse</dt><dd>' + esc(r.analyse) + '</dd><dt>Prélèvement</dt><dd>' + R.date(r.dateAnalyse) + '</dd>' +
        '<dt>Laboratoire</dt><dd>' + esc(r.labo) + '</dd><dt>Médecin responsable</dt><dd>' + esc(r.medecin) + '</dd></dl>' + R.tableauValeurs(r.valeurs) +
        '<h3 class="res-titre">Compte rendu</h3><p class="res-texte">' + esc(r.compteRendu) + '</p></div>';
    }).catch(function (err) { R.erreur(partage, err); });
  }

  /* ---------- Vérification ---------- */
  var form = LC.$('#verif-form');
  if (!form) return;
  var numero = LC.$('#verif-id'), code = LC.$('#verif-code'), sortie = LC.$('#verif-resultat');
  function verifier() {
    if (!/^\d{1,9}$/.test(numero.value.trim())) { R.erreur(sortie, new Error('Saisissez le numéro du résultat (chiffres).')); return; }
    if (code.value.replace(/[^0-9a-f]/gi, '').length !== 24) { R.erreur(sortie, new Error('Le code contient 24 caractères (chiffres et lettres de A à F).')); return; }
    LC.api('/api/resultats/verifier?id=' + Number(numero.value) + '&code=' + encodeURIComponent(code.value.trim())).then(function (d) {
      sortie.innerHTML = d.valide
        ? '<div class="alert okk show"><strong>Document authentique.</strong> Comparez ces informations avec le PDF.</div><dl class="detail-dl"><dt>Résultat</dt><dd>n° ' + d.numero + '</dd><dt>Patient</dt><dd>' + esc(d.patient) + ' (initiales)</dd><dt>Analyse</dt><dd>' + esc(d.analyse) + '</dd>' +
          '<dt>Médecin</dt><dd>' + esc(d.medecin) + '</dd><dt>Laboratoire</dt><dd>' + esc(d.labo) + '</dd><dt>Publié le</dt><dd>' + R.date(d.publieLe) + '</dd></dl>'
        : '<div class="alert err show"><strong>Document non reconnu.</strong> Le code est faux, le PDF a été modifié, ou une version corrigée l’a remplacé.</div>';
    }).catch(function (err) { R.erreur(sortie, err); });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); verifier(); });
  var q = new URLSearchParams(location.search);
  if (q.get('id') && q.get('code')) { numero.value = q.get('id'); code.value = q.get('code'); verifier(); }
})();
