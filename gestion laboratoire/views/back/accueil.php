<?php
$titrePage = "Tableau de bord";
$menuActif = "accueil";
require __DIR__ . "/../partials/header_back.php";
?>
<h1>Tableau de bord</h1>

<h2>Équipements par état</h2>
<div class="cartes">
    <?php foreach ($parEtat as $etat => $n): ?>
        <div class="carte">
            <strong><?= (int)$n ?></strong>
            <span class="badge badge-<?= htmlspecialchars($etat) ?>"><?= htmlspecialchars(Validateur::libelle($etat)) ?></span>
        </div>
    <?php endforeach; ?>
</div>

<h2>Interventions par statut</h2>
<div class="cartes">
    <?php foreach ($parStatut as $statut => $n): ?>
        <div class="carte">
            <strong><?= (int)$n ?></strong>
            <span class="badge badge-<?= htmlspecialchars($statut) ?>"><?= htmlspecialchars(Validateur::libelle($statut)) ?></span>
        </div>
    <?php endforeach; ?>
</div>

<div class="actions">
    <a class="btn" href="index.php?action=back_equipement_ajouter">+ Ajouter un équipement</a>
    <a class="btn" href="index.php?action=back_intervention_planifier">+ Planifier une maintenance</a>
    <a class="btn btn-sec" href="index.php?action=back_intervention_liste&statut=en_attente">Interventions en attente</a>
</div>

<?php require __DIR__ . "/../partials/footer_back.php"; ?>
