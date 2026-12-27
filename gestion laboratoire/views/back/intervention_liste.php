<?php
$titrePage = "Gestion des interventions";
$menuActif = "interventions";
require __DIR__ . "/../partials/header_back.php";
?>
<h1>Interventions de maintenance</h1>

<p><a class="btn" href="index.php?action=back_intervention_planifier">+ Planifier une maintenance</a></p>

<form id="formRecherche" class="recherche" method="get" action="index.php" novalidate>
    <input type="hidden" name="action" value="back_intervention_liste">

    <div>
        <label for="statut">Statut</label>
        <select id="statut" name="statut">
            <option value="">Tous</option>
            <?php foreach ($statuts as $s): ?>
                <option value="<?= $s ?>" <?= ($filtres['statut'] === $s) ? 'selected' : '' ?>>
                    <?= htmlspecialchars(Validateur::libelle($s)) ?>
                </option>
            <?php endforeach; ?>
        </select>
        <span class="erreur" id="err_statut"><?= $erreursFiltre['statut'] ?? '' ?></span>
    </div>

    <div>
        <label for="type">Type</label>
        <select id="type" name="type">
            <option value="">Tous</option>
            <?php foreach ($types as $t): ?>
                <option value="<?= $t ?>" <?= ($filtres['type'] === $t) ? 'selected' : '' ?>><?= htmlspecialchars($t) ?></option>
            <?php endforeach; ?>
        </select>
        <span class="erreur" id="err_type"><?= $erreursFiltre['type'] ?? '' ?></span>
    </div>

    <div>
        <label for="technicien">Technicien</label>
        <select id="technicien" name="technicien">
            <option value="">Tous</option>
            <?php foreach ($techniciens as $t): ?>
                <option value="<?= (int)$t['id'] ?>" <?= ($filtres['technicien'] === (string)$t['id']) ? 'selected' : '' ?>>
                    <?= htmlspecialchars($t['nom']) ?>
                </option>
            <?php endforeach; ?>
        </select>
        <span class="erreur" id="err_technicien"><?= $erreursFiltre['technicien'] ?? '' ?></span>
    </div>

    <div>
        <label for="mot">Équipement</label>
        <input type="text" id="mot" name="mot" placeholder="Microscope"
               value="<?= htmlspecialchars($filtres['mot']) ?>">
        <span class="erreur" id="err_mot"><?= $erreursFiltre['mot'] ?? '' ?></span>
    </div>

    <div>
        <button type="submit">Rechercher</button>
        <a class="btn btn-sec" href="index.php?action=back_intervention_liste">Réinitialiser</a>
    </div>
</form>

<table>
    <tr>
        <th>#</th><th>Équipement</th><th>Type</th><th>Description</th><th>Urgence</th>
        <th>Technicien</th><th>Date prévue</th><th>Statut</th><th>Actions</th>
    </tr>
    <?php if (empty($interventions)): ?>
        <tr><td colspan="9">Aucune intervention trouvée.</td></tr>
    <?php endif; ?>
    <?php foreach ($interventions as $i): ?>
    <tr>
        <td><?= (int)$i['id'] ?></td>
        <td><?= htmlspecialchars($i['eq_reference'] . ' - ' . $i['eq_nom']) ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($i['type']) ?>"><?= htmlspecialchars($i['type']) ?></span></td>
        <td><?= htmlspecialchars($i['description']) ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($i['urgence']) ?>"><?= htmlspecialchars($i['urgence']) ?></span></td>
        <td><?= htmlspecialchars($i['technicien_nom'] ?? '-') ?></td>
        <td><?= htmlspecialchars($i['date_planifiee'] ?? '-') ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($i['statut']) ?>"><?= htmlspecialchars(Validateur::libelle($i['statut'])) ?></span></td>
        <td class="cell-actions"><a class="btn btn-sec ico" title="Gérer" aria-label="Gérer" href="index.php?action=back_intervention_detail&id=<?= (int)$i['id'] ?>"><?= icone('gerer') ?></a></td>
    </tr>
    <?php endforeach; ?>
</table>

<?php
$scripts = ["public/js/recherche.js"];
require __DIR__ . "/../partials/footer_back.php";
?>
