<?php
$titrePage = "Planifier une maintenance";
$menuActif = "interventions";
require __DIR__ . "/../partials/header_back.php";
?>
<h1>Planifier une maintenance préventive</h1>

<form id="formPlanification" class="formulaire" method="post" action="index.php?action=back_intervention_planifier" novalidate>

    <label for="id_equipement">Équipement</label>
    <select id="id_equipement" name="id_equipement">
        <option value="">-- Choisir un équipement --</option>
        <?php foreach ($equipements as $e): ?>
            <option value="<?= (int)$e['id'] ?>" <?= ((int)$data['id_equipement'] === (int)$e['id']) ? 'selected' : '' ?>>
                <?= htmlspecialchars($e['reference'] . ' - ' . $e['nom']) ?>
            </option>
        <?php endforeach; ?>
    </select>
    <span class="erreur" id="err_id_equipement"><?= $erreurs['id_equipement'] ?? '' ?></span>

    <label for="description">Travaux à effectuer</label>
    <textarea id="description" name="description" placeholder="Ex : calibrage, nettoyage, remplacement des filtres..."><?= htmlspecialchars($data['description']) ?></textarea>
    <span class="erreur" id="err_description"><?= $erreurs['description'] ?? '' ?></span>

    <label for="date_planifiee">Date prévue (AAAA-MM-JJ)</label>
    <input type="text" id="date_planifiee" name="date_planifiee" placeholder="2026-12-20"
           value="<?= htmlspecialchars($data['date_planifiee']) ?>">
    <span class="erreur" id="err_date_planifiee"><?= $erreurs['date_planifiee'] ?? '' ?></span>

    <label for="urgence">Priorité</label>
    <select id="urgence" name="urgence">
        <option value="">-- Choisir --</option>
        <?php foreach ($urgences as $u): ?>
            <option value="<?= $u ?>" <?= ($data['urgence'] === $u) ? 'selected' : '' ?>><?= htmlspecialchars($u) ?></option>
        <?php endforeach; ?>
    </select>
    <span class="erreur" id="err_urgence"><?= $erreurs['urgence'] ?? '' ?></span>

    <label for="id_technicien">Technicien (facultatif, modifiable plus tard)</label>
    <select id="id_technicien" name="id_technicien">
        <option value="0">-- Non affecté --</option>
        <?php foreach ($techniciens as $t): ?>
            <option value="<?= (int)$t['id'] ?>" <?= ((int)$data['id_technicien'] === (int)$t['id']) ? 'selected' : '' ?>>
                <?= htmlspecialchars($t['nom'] . ' (' . $t['specialite'] . ')') ?>
            </option>
        <?php endforeach; ?>
    </select>
    <span class="erreur" id="err_id_technicien"><?= $erreurs['id_technicien'] ?? '' ?></span>

    <div class="actions">
        <button type="submit">Planifier</button>
        <a class="btn btn-sec" href="index.php?action=back_intervention_liste">Annuler</a>
    </div>
</form>

<?php
$scripts = ["public/js/intervention.js"];
require __DIR__ . "/../partials/footer_back.php";
?>
