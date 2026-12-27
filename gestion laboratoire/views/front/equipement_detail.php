<?php
$titrePage = "Équipement " . $e['reference'];
$menuActif = "equipements";
require __DIR__ . "/../partials/header_front.php";
?>
<h1><?= htmlspecialchars($e['nom']) ?></h1>

<table>
    <tr><th>Référence</th><td><?= htmlspecialchars($e['reference']) ?></td></tr>
    <tr><th>Catégorie</th><td><?= htmlspecialchars($e['categorie']) ?></td></tr>
    <tr><th>Localisation</th><td><?= htmlspecialchars($e['localisation']) ?></td></tr>
    <tr><th>Date d'acquisition</th><td><?= htmlspecialchars($e['date_acquisition']) ?></td></tr>
    <tr><th>État</th><td><span class="badge badge-<?= htmlspecialchars($e['etat']) ?>"><?= htmlspecialchars(Validateur::libelle($e['etat'])) ?></span></td></tr>
    <tr><th>Description</th><td><?= htmlspecialchars($e['description'] ?? '-') ?></td></tr>
</table>

<div class="actions">
    <a class="btn btn-sec" href="index.php?action=equipement_liste">Retour à la liste</a>
    <?php if ($e['etat'] !== 'hors_service'): ?>
        <a class="btn btn-danger" href="index.php?action=equipement_signaler&id=<?= (int)$e['id'] ?>">Signaler une panne</a>
    <?php endif; ?>
</div>

<h2>Historique de maintenance</h2>
<table>
    <tr><th>#</th><th>Type</th><th>Description</th><th>Statut</th><th>Date</th></tr>
    <?php if (empty($historique)): ?>
        <tr><td colspan="5">Aucune intervention pour cet équipement.</td></tr>
    <?php endif; ?>
    <?php foreach ($historique as $h): ?>
    <tr>
        <td><?= (int)$h['id'] ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($h['type']) ?>"><?= htmlspecialchars($h['type']) ?></span></td>
        <td><?= htmlspecialchars($h['description']) ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($h['statut']) ?>"><?= htmlspecialchars(Validateur::libelle($h['statut'])) ?></span></td>
        <td><?= htmlspecialchars(substr($h['date_signalement'], 0, 10)) ?></td>
    </tr>
    <?php endforeach; ?>
</table>

<?php require __DIR__ . "/../partials/footer_front.php"; ?>
