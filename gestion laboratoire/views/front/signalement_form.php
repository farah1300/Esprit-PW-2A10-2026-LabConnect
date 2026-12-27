<?php
$titrePage = "Signaler une panne";
$menuActif = "signaler";
require __DIR__ . "/../partials/header_front.php";
?>
<h1>Signaler un équipement défectueux</h1>

<form id="formSignalement" class="formulaire" method="post" action="index.php?action=equipement_signaler" novalidate>

    <label for="id_equipement">Équipement</label>
    <select id="id_equipement" name="id_equipement">
        <option value="">-- Choisir un équipement --</option>
        <?php foreach ($equipements as $e): ?>
            <option value="<?= (int)$e['id'] ?>" <?= ((int)$data['id_equipement'] === (int)$e['id']) ? 'selected' : '' ?>>
                <?= htmlspecialchars($e['reference'] . ' - ' . $e['nom']) ?>
            </option>
        <?php endforeach; ?>
    </select>
    <span class="erreur" id="err_id_equipement"><?= htmlspecialchars($erreurs['id_equipement'] ?? '') ?></span>

    <label for="description">Description de la panne</label>
    <textarea id="description" name="description" placeholder="Ex : l'appareil ne démarre plus, message d'erreur E12..."><?= htmlspecialchars($data['description']) ?></textarea>
    <span class="erreur" id="err_description"><?= $erreurs['description'] ?? '' ?></span>

    <label for="urgence">Urgence</label>
    <select id="urgence" name="urgence">
        <option value="">-- Choisir --</option>
        <?php foreach ($urgences as $u): ?>
            <option value="<?= $u ?>" <?= ($data['urgence'] === $u) ? 'selected' : '' ?>><?= htmlspecialchars($u) ?></option>
        <?php endforeach; ?>
    </select>
    <span class="erreur" id="err_urgence"><?= $erreurs['urgence'] ?? '' ?></span>

    <div class="actions">
        <button type="submit">Envoyer le signalement</button>
        <a class="btn btn-sec" href="index.php?action=equipement_liste">Annuler</a>
    </div>
</form>

<?php
$scripts = ["public/js/signalement.js"];
require __DIR__ . "/../partials/footer_front.php";
?>
