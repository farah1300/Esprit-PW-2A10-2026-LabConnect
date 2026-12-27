<?php
$titrePage = "Gestion des équipements";
$menuActif = "equipements";
require __DIR__ . "/../partials/header_back.php";
?>
<h1>Gestion des équipements</h1>

<?php if ($message === 'ajoute'): ?><p class="ok">Équipement ajouté.</p><?php endif; ?>
<?php if ($message === 'modifie'): ?><p class="ok">Équipement modifié.</p><?php endif; ?>
<?php if ($message === 'supprime'): ?><p class="ok">Équipement supprimé.</p><?php endif; ?>
<?php if ($message === 'introuvable'): ?><p class="ko">Équipement introuvable.</p><?php endif; ?>
<?php if ($message === 'suppression_impossible'): ?>
    <p class="ko">Suppression impossible : cet équipement a encore des interventions non terminées.</p>
<?php endif; ?>

<p><a class="btn" href="index.php?action=back_equipement_ajouter">+ Ajouter un équipement</a></p>

<form id="formRecherche" class="recherche" method="get" action="index.php" novalidate>
    <input type="hidden" name="action" value="back_equipement_liste">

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
        <input type="text" id="mot" name="mot" placeholder="Centrifugeuse"
               value="<?= htmlspecialchars($filtres['mot']) ?>">
        <span class="erreur" id="err_mot"><?= $erreursFiltre['mot'] ?? '' ?></span>
    </div>

    <div>
        <button type="submit">Rechercher</button>
        <a class="btn btn-sec" href="index.php?action=back_equipement_liste">Réinitialiser</a>
    </div>
</form>

<table>
    <tr>
        <th>Référence</th><th>Nom</th><th>Catégorie</th><th>Localisation</th><th>Acquisition</th><th>État</th><th>Actions</th>
    </tr>
    <?php if (empty($equipements)): ?>
        <tr><td colspan="7">Aucun équipement trouvé.</td></tr>
    <?php endif; ?>
    <?php foreach ($equipements as $e): ?>
    <tr>
        <td><?= htmlspecialchars($e['reference']) ?></td>
        <td><?= htmlspecialchars($e['nom']) ?></td>
        <td><?= htmlspecialchars($e['categorie']) ?></td>
        <td><?= htmlspecialchars($e['localisation']) ?></td>
        <td><?= htmlspecialchars($e['date_acquisition']) ?></td>
        <td><span class="badge badge-<?= htmlspecialchars($e['etat']) ?>"><?= htmlspecialchars(Validateur::libelle($e['etat'])) ?></span></td>
        <td class="cell-actions">
            <a class="btn btn-sec ico" title="Modifier" aria-label="Modifier" href="index.php?action=back_equipement_modifier&id=<?= (int)$e['id'] ?>"><?= icone('modifier') ?></a>
            <a class="btn btn-sec ico" title="Planifier une maintenance" aria-label="Planifier une maintenance" href="index.php?action=back_intervention_planifier&id_equipement=<?= (int)$e['id'] ?>"><?= icone('planifier') ?></a>
            <form method="post" action="index.php?action=back_equipement_supprimer&id=<?= (int)$e['id'] ?>"
                  style="display:inline"
                  onsubmit="return confirm('Supprimer définitivement cet équipement et son historique ?');">
                <button type="submit" class="btn-danger ico" title="Supprimer" aria-label="Supprimer"><?= icone('supprimer') ?></button>
            </form>
        </td>
    </tr>
    <?php endforeach; ?>
</table>

<?php
$scripts = ["public/js/recherche.js"];
require __DIR__ . "/../partials/footer_back.php";
?>
