<?php
$titrePage = "Intervention #" . (int)$i['id'];
$menuActif = "interventions";
require __DIR__ . "/../partials/header_front.php";

// Chronologie : en attente -> en cours -> terminee
$etapes = ['en_attente' => 'En attente', 'en_cours' => 'En cours', 'terminee' => 'Terminée'];
$ordre = array_keys($etapes);
$pos = array_search($i['statut'], $ordre);
?>
<h1>Intervention #<?= (int)$i['id'] ?></h1>

<?php if ($message === 'signale'): ?>
    <p class="ok">Signalement envoyé. Un responsable va le traiter.</p>
<?php endif; ?>

<ul class="suivi">
    <?php foreach ($etapes as $cle => $libelle):
        $p = array_search($cle, $ordre);
        if ($p < $pos || $i['statut'] === 'terminee') { $classe = 'fait'; }
        elseif ($p === $pos) { $classe = 'actuel'; }
        else { $classe = ''; }
    ?>
        <li class="<?= $classe ?>"><?= $libelle ?></li>
    <?php endforeach; ?>
</ul>

<table>
    <tr><th>Équipement</th><td><?= htmlspecialchars($i['eq_reference'] . ' - ' . $i['eq_nom']) ?> (<?= htmlspecialchars($i['eq_localisation']) ?>)</td></tr>
    <tr><th>Panne signalée</th><td><?= htmlspecialchars($i['description']) ?></td></tr>
    <tr><th>Urgence</th><td><span class="badge badge-<?= htmlspecialchars($i['urgence']) ?>"><?= htmlspecialchars($i['urgence']) ?></span></td></tr>
    <tr><th>Statut</th><td><span class="badge badge-<?= htmlspecialchars($i['statut']) ?>"><?= htmlspecialchars(Validateur::libelle($i['statut'])) ?></span></td></tr>
    <tr><th>Technicien</th><td><?= htmlspecialchars($i['technicien_nom'] ?? 'Pas encore affecté') ?></td></tr>
    <tr><th>Signalée le</th><td><?= htmlspecialchars($i['date_signalement']) ?></td></tr>
    <?php if (!empty($i['date_debut'])): ?>
        <tr><th>Début de l'intervention</th><td><?= htmlspecialchars($i['date_debut']) ?></td></tr>
    <?php endif; ?>
    <?php if (!empty($i['date_fin'])): ?>
        <tr><th>Terminée le</th><td><?= htmlspecialchars($i['date_fin']) ?></td></tr>
    <?php endif; ?>
    <?php if (!empty($i['rapport'])): ?>
        <tr><th>Rapport du technicien</th><td><?= htmlspecialchars($i['rapport']) ?></td></tr>
    <?php endif; ?>
</table>

<div class="actions">
    <a class="btn btn-sec" href="index.php?action=intervention_liste">Retour à la liste</a>
</div>

<?php require __DIR__ . "/../partials/footer_front.php"; ?>
