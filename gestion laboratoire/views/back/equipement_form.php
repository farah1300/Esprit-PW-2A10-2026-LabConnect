<?php
$titrePage = $titre;
$menuActif = "equipements";
require __DIR__ . "/../partials/header_back.php";
?>
<h1><?= htmlspecialchars($titre) ?></h1>

<form id="formEquipement" class="formulaire" method="post" action="<?= $formAction ?>" novalidate>

    <label for="reference">Référence</label>
    <input type="text" id="reference" name="reference" placeholder="EQ-007"
           value="<?= htmlspecialchars($data['reference']) ?>">
    <span class="erreur" id="err_reference"><?= $erreurs['reference'] ?? '' ?></span>

    <label for="nom">Nom</label>
    <input type="text" id="nom" name="nom" placeholder="Centrifugeuse"
           value="<?= htmlspecialchars($data['nom']) ?>">
    <span class="erreur" id="err_nom"><?= $erreurs['nom'] ?? '' ?></span>

    <label for="categorie">Catégorie</label>
    <input type="text" id="categorie" name="categorie" placeholder="Analyse"
           value="<?= htmlspecialchars($data['categorie']) ?>">
    <span class="erreur" id="err_categorie"><?= $erreurs['categorie'] ?? '' ?></span>

    <label for="localisation">Localisation</label>
    <input type="text" id="localisation" name="localisation" placeholder="Laboratoire A - Salle 1"
           value="<?= htmlspecialchars($data['localisation']) ?>">
    <span class="erreur" id="err_localisation"><?= $erreurs['localisation'] ?? '' ?></span>

    <label for="date_acquisition">Date d'acquisition (AAAA-MM-JJ)</label>
    <input type="text" id="date_acquisition" name="date_acquisition" placeholder="2024-05-20"
           value="<?= htmlspecialchars($data['date_acquisition']) ?>">
    <span class="erreur" id="err_date_acquisition"><?= $erreurs['date_acquisition'] ?? '' ?></span>

    <label for="etat">État</label>
    <select id="etat" name="etat">
        <option value="">-- Choisir --</option>
        <?php foreach ($etats as $s): ?>
            <option value="<?= $s ?>" <?= ($data['etat'] === $s) ? 'selected' : '' ?>><?= htmlspecialchars(Validateur::libelle($s)) ?></option>
        <?php endforeach; ?>
    </select>
    <span class="erreur" id="err_etat"><?= $erreurs['etat'] ?? '' ?></span>

    <label for="description">Description (facultatif)</label>
    <textarea id="description" name="description"><?= htmlspecialchars($data['description']) ?></textarea>
    <span class="erreur" id="err_description"><?= $erreurs['description'] ?? '' ?></span>

    <div class="actions">
        <button type="submit">Enregistrer</button>
        <a class="btn btn-sec" href="index.php?action=back_equipement_liste">Annuler</a>
    </div>
</form>

<?php
$scripts = ["public/js/equipement.js"];
require __DIR__ . "/../partials/footer_back.php";
?>
