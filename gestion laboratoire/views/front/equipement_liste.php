<?php
$titrePage = "Équipements";
$menuActif = "equipements";
require __DIR__ . "/../partials/header_front.php";
?>
<h1>Équipements du laboratoire</h1>

<p><a class="btn btn-danger" href="index.php?action=equipement_signaler">Signaler une panne</a></p>

<form id="formRecherche" class="recherche" method="get" action="index.php" novalidate>
    <input type="hidden" name="action" value="equipement_liste">

    <div>
        <label for="etat">État</label>
        <select id="etat" name="etat">
            <option value="">Tous</option>
            <?php foreach ($etats as $s): ?>
                <option value="<?= $s ?>" <?= ($filtres['etat'] === $s) ? 'selected' : '' ?>>
                    <?= htmlspecialchars(Validateur::libelle($s)) ?>
                </option>
            <?php endforeach; ?>
        </select>
        <span class="erreur" id="err_etat"><?= $erreursFiltre['etat'] ?? '' ?></span>
    </div>

    <div>
        <label for="categorie">Catégorie</label>
        <select id="categorie" name="categorie">
            <option value="">Toutes</option>
            <?php foreach ($categories as $c): ?>
                <option value="<?= htmlspecialchars($c) ?>" <?= ($filtres['categorie'] === $c) ? 'selected' : '' ?>>
                    <?= htmlspecialchars($c) ?>
                </option>
            <?php endforeach; ?>
        </select>
        <span class="erreur" id="err_categorie"><?= $erreursFiltre['categorie'] ?? '' ?></span>
    </div>

    <div>
        <label for="mot">Nom ou référence</label>
        <input type="text" id="mot" name="mot" placeholder="Microscope"
               value="<?= htmlspecialchars($filtres['mot']) ?>">
        <span class="erreur" id="err_mot"><?= $erreursFiltre['mot'] ?? '' ?></span>
    </div>

    <div>
        <button type="submit">Rechercher</button>
        <a class="btn btn-sec" href="index.php?action=equipement_liste">Réinitialiser</a>
    </div>
</form>

<table>
    <tr>
        <th>Référence</th><th>Nom</th><th>Catégorie</th><th>Localisation</th><th>État</th><th>Actions</th>
    </tr>
    <?php if (empty($equipements)): ?>
        <tr><td colspan="6">Aucun équipement trouvé.</td></tr>
    <?php endif; ?>
    <?php foreach ($equipements as $e): ?>
    <tr>
        <td><?= htmlspecialchars($e['reference']) ?></td>
        <td><?= htmlspecialchars($e['nom']) ?></td>
        <td><?= htmlspecialchars($e['categorie']) ?></td>
        <td><?= htmlspecialchars($e['localisation']) ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($e['etat']) ?>"><?= htmlspecialchars(Validateur::libelle($e['etat'])) ?></span></td>
        <td class="cell-actions">
            <a class="btn btn-sec ico" title="Détails" aria-label="Détails" href="index.php?action=equipement_detail&id=<?= (int)$e['id'] ?>"><?= icone('details') ?></a>
            <?php if ($e['etat'] !== 'hors_service'): ?>
                <a class="btn btn-sec ico" title="Signaler une panne" aria-label="Signaler une panne" href="index.php?action=equipement_signaler&id=<?= (int)$e['id'] ?>"><?= icone('signaler') ?></a>
            <?php endif; ?>
        </td>
    </tr>
    <?php endforeach; ?>
</table>

<?php
$scripts = ["public/js/recherche.js"];
require __DIR__ . "/../partials/footer_front.php";
?>
