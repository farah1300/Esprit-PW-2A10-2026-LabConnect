<?php
/**
 * Résultat partagé par un patient avec son médecin (lien temporaire, lecture seule).
 * Variable : $partage (Model/Partages::consulter).
 */
$titrePage = 'Résultat partagé';
$actif = 'partage';
$espacePatient = false;
$scripts = [];
$nombre = fn (?float $x): string => $x === null ? '' : rtrim(rtrim(number_format($x, 3, ',', ' '), '0'), ',');
$reference = function (array $v) use ($nombre): string {
    if ($v['refMin'] !== null && $v['refMax'] !== null) return $nombre($v['refMin']) . ' – ' . $nombre($v['refMax']);
    if ($v['refMin'] !== null) return '≥ ' . $nombre($v['refMin']);
    if ($v['refMax'] !== null) return '≤ ' . $nombre($v['refMax']);
    return '—';
};
$etats = [
    'normal' => ['Normal', 'ok'],
    'faible' => ['Faible', 'warn'],
    'eleve' => ['Élevé', 'warn'],
];
$dateFr = fn (?string $d): string => $d ? date('d/m/Y', strtotime($d)) : '—';
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <section class="espace-hero">
    <div class="container">
      <div class="espace-hero-inner">
        <div>
          <p class="espace-kicker"><i class="fa fa-share-alt" aria-hidden="true"></i> Partage sécurisé · lecture seule</p>
          <h1><?= $partage['ok'] ? escape($partage['titre']) : 'Lien indisponible' ?></h1>
<?php if ($partage['ok']): ?>
          <p class="espace-sub">Partagé par <?= escape($partage['patient']) ?> avec <?= escape($partage['destinataire']) ?> · accès valable jusqu’au <?= escape(date('d/m/Y à H:i', strtotime($partage['expireLe']))) ?></p>
<?php endif; ?>
        </div>
      </div>
    </div>
  </section>

  <div class="container espace-body">
<?php if (!$partage['ok']): ?>
    <section class="espace-card verif-result verif-ko" role="alert">
      <span class="feature-icon"><i class="fa fa-lock" aria-hidden="true"></i></span>
      <div>
        <h2><?= escape($partage['motif']) ?></h2>
        <p>Pour des raisons de confidentialité, les liens de partage LabConnect sont limités dans le temps et peuvent être révoqués à tout moment par le patient. Demandez-lui un nouveau lien.</p>
      </div>
    </section>
<?php else: ?>
    <section class="espace-card partage-doc">
      <dl class="partage-meta">
        <div><dt>Patient</dt><dd><?= escape($partage['patient']) ?></dd></div>
        <div><dt>Analyse</dt><dd><?= escape($partage['analyse']) ?></dd></div>
        <div><dt>Date de l’analyse</dt><dd><?= escape($dateFr($partage['dateAnalyse'])) ?></dd></div>
        <div><dt>Biologiste</dt><dd><?= escape((string) $partage['medecin']) ?></dd></div>
      </dl>

<?php if ($partage['valeurs']): ?>
      <h2>Valeurs mesurées</h2>
      <div class="table-responsive">
        <table class="partage-table">
          <thead><tr><th scope="col">Paramètre</th><th scope="col">Valeur</th><th scope="col">Référence</th><th scope="col">Interprétation</th></tr></thead>
          <tbody>
<?php foreach ($partage['valeurs'] as $v):
    [$texteEtat, $classe] = $v['etat'] === 'critique' ? ['Critique (' . ($v['niveau'] === 'faible' ? 'faible' : 'élevé') . ')', 'crit'] : $etats[$v['niveau']] ?? ['—', 'ok']; ?>
            <tr>
              <th scope="row"><?= escape($v['parametre']) ?></th>
              <td><strong><?= escape($nombre($v['valeur'])) ?></strong> <?= escape($v['unite']) ?></td>
              <td><?= escape($reference($v)) ?> <?= escape($v['unite']) ?></td>
              <td><span class="partage-etat <?= $classe ?>"><?= escape($texteEtat) ?></span></td>
            </tr>
<?php endforeach; ?>
          </tbody>
        </table>
      </div>
<?php endif; ?>

<?php if ($partage['compteRendu'] !== ''): ?>
      <h2>Compte rendu</h2>
      <div class="report-text"><?= nl2br(escape($partage['compteRendu'])) ?></div>
<?php endif; ?>
      <p class="partage-pied"><i class="fa fa-shield" aria-hidden="true"></i> Document consulté via un lien de partage LabConnect. Chaque consultation est enregistrée et le patient peut révoquer ce lien à tout moment.</p>
    </section>
<?php endif; ?>
  </div>
</main>
<?php require __DIR__ . '/partials/pied.php'; ?>
