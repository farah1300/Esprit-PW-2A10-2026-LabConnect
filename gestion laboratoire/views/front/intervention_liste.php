<?php
$titrePage = "Suivi des interventions";
$menuActif = "interventions";
require __DIR__ . "/../partials/header_front.php";
?>
<h1>Suivi de mes signalements</h1>

<form id="formRecherche" class="recherche" method="get" action="index.php" novalidate>
    <input type="hidden" name="action" value="intervention_liste">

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
        <label for="mot">Équipement (nom ou référence)</label>
        <input type="text" id="mot" name="mot" placeholder="Microscope"
               value="<?= htmlspecialchars($filtres['mot']) ?>">
        <span class="erreur" id="err_mot"><?= $erreursFiltre['mot'] ?? '' ?></span>
    </div>

    <div>
        <button type="submit">Rechercher</button>
        <a class="btn btn-sec" href="index.php?action=intervention_liste">Réinitialiser</a>
    </div>
</form>

<table>
    <tr>
        <th>N°</th><th>Équipement</th><th>Panne</th><th>Urgence</th><th>Statut</th><th>Signalée le</th><th>Actions</th>
    </tr>
    <?php if (empty($interventions)): ?>
        <tr><td colspan="7">Aucun signalement trouvé.</td></tr>
    <?php endif; ?>
    <?php foreach ($interventions as $i): ?>
    <tr>
        <td><?= (int)$i['id'] ?></td>
        <td><?= htmlspecialchars($i['eq_reference'] . ' - ' . $i['eq_nom']) ?></td>
        <td><?= htmlspecialchars($i['description']) ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($i['urgence']) ?>"><?= htmlspecialchars($i['urgence']) ?></span></td>
        <td><span class="badge badge-<?= htmlspecialchars($i['statut']) ?>"><?= htmlspecialchars(Validateur::libelle($i['statut'])) ?></span></td>
        <td><?= htmlspecialchars(substr($i['date_signalement'], 0, 10)) ?></td>
        <td class="cell-actions"><a class="btn btn-sec ico" title="Suivre" aria-label="Suivre" href="index.php?action=intervention_detail&id=<?= (int)$i['id'] ?>"><?= icone('details') ?></a></td>
    </tr>
    <?php endforeach; ?>
</table>

<?php
$scripts = ["public/js/recherche.js"];
require __DIR__ . "/../partials/footer_front.php";
?>
