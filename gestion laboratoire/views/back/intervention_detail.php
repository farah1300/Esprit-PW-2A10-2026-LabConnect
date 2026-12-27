<?php
$titrePage = "Intervention #" . (int)$i['id'];
$menuActif = "interventions";
require __DIR__ . "/../partials/header_back.php";

$etapes = ['en_attente' => 'En attente', 'en_cours' => 'En cours', 'terminee' => 'Terminée'];
$ordre = array_keys($etapes);
$pos = array_search($i['statut'], $ordre);
?>
<h1>Intervention #<?= (int)$i['id'] ?></h1>

<?php if ($message === 'planifie'): ?><p class="ok">Maintenance planifiée.</p><?php endif; ?>
<?php if ($message === 'affecte'): ?><p class="ok">Affectation enregistrée.</p><?php endif; ?>
<?php if ($message === 'demarre'): ?><p class="ok">Intervention démarrée : l'équipement passe en maintenance.</p><?php endif; ?>
<?php if ($message === 'termine'): ?><p class="ok">Intervention terminée.</p><?php endif; ?>
<?php if ($message === 'impossible'): ?>
    <p class="ko">Action impossible (vérifiez le statut et qu'un technicien est affecté).</p>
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
    <tr><th>Type</th><td><span class="badge badge-<?= htmlspecialchars($i['type']) ?>"><?= htmlspecialchars($i['type']) ?></span></td></tr>
    <tr><th>Description</th><td><?= htmlspecialchars($i['description']) ?></td></tr>
    <tr><th>Urgence</th><td><span class="badge badge-<?= htmlspecialchars($i['urgence']) ?>"><?= htmlspecialchars($i['urgence']) ?></span></td></tr>
    <tr><th>Statut</th><td><span class="badge badge-<?= htmlspecialchars($i['statut']) ?>"><?= htmlspecialchars(Validateur::libelle($i['statut'])) ?></span></td></tr>
    <tr><th>Technicien</th><td><?= htmlspecialchars($i['technicien_nom'] ?? 'Non affecté') ?></td></tr>
    <tr><th>Date prévue</th><td><?= htmlspecialchars($i['date_planifiee'] ?? '-') ?></td></tr>
    <tr><th>Créée le</th><td><?= htmlspecialchars($i['date_signalement']) ?></td></tr>
    <?php if (!empty($i['date_debut'])): ?><tr><th>Début</th><td><?= htmlspecialchars($i['date_debut']) ?></td></tr><?php endif; ?>
    <?php if (!empty($i['date_fin'])): ?><tr><th>Fin</th><td><?= htmlspecialchars($i['date_fin']) ?></td></tr><?php endif; ?>
    <?php if (!empty($i['rapport'])): ?><tr><th>Rapport</th><td><?= htmlspecialchars($i['rapport']) ?></td></tr><?php endif; ?>
</table>

<?php if ($i['statut'] !== 'terminee'): ?>
<div class="bloc">
    <h2>Affecter / planifier</h2>
    <form id="formAffectation" class="formulaire" method="post"
          action="index.php?action=back_intervention_affecter&id=<?= (int)$i['id'] ?>" novalidate>
        <label for="id_technicien">Technicien</label>
        <select id="id_technicien" name="id_technicien">
            <option value="">-- Choisir un technicien --</option>
            <?php foreach ($techniciens as $t): ?>
                <option value="<?= (int)$t['id'] ?>" <?= ((int)$data['id_technicien'] === (int)$t['id']) ? 'selected' : '' ?>>
                    <?= htmlspecialchars($t['nom'] . ' (' . $t['specialite'] . ')') ?>
                </option>
            <?php endforeach; ?>
        </select>
        <span class="erreur" id="err_id_technicien"><?= $erreurs['id_technicien'] ?? '' ?></span>

        <label for="date_planifiee">Date prévue (AAAA-MM-JJ, facultatif)</label>
        <input type="text" id="date_planifiee" name="date_planifiee" placeholder="2026-12-20"
               value="<?= htmlspecialchars($data['date_planifiee']) ?>">
        <span class="erreur" id="err_date_planifiee"><?= $erreurs['date_planifiee'] ?? '' ?></span>

        <button type="submit">Enregistrer l'affectation</button>
    </form>
</div>
<?php endif; ?>

<?php if ($i['statut'] === 'en_attente'): ?>
<div class="actions">
    <?php if ($i['id_technicien']): ?>
        <form method="post" action="index.php?action=back_intervention_demarrer&id=<?= (int)$i['id'] ?>"
              style="display:inline" onsubmit="return confirm('Démarrer cette intervention ?');">
            <button type="submit">Démarrer l'intervention (→ en cours)</button>
        </form>
    <?php else: ?>
        <span class="ko">Affectez d'abord un technicien pour pouvoir démarrer l'intervention.</span>
    <?php endif; ?>
</div>
<?php endif; ?>

<?php if ($i['statut'] === 'en_cours'): ?>
<div class="bloc">
    <h2>Terminer l'intervention</h2>
    <form id="formTerminer" class="formulaire" method="post"
          action="index.php?action=back_intervention_terminer&id=<?= (int)$i['id'] ?>" novalidate>
        <label for="rapport">Rapport du technicien</label>
        <textarea id="rapport" name="rapport" placeholder="Travaux réalisés, pièces remplacées, tests effectués..."><?= htmlspecialchars($data['rapport']) ?></textarea>
        <span class="erreur" id="err_rapport"><?= $erreurs['rapport'] ?? '' ?></span>
        <button type="submit">Marquer comme terminée</button>
    </form>
</div>
<?php endif; ?>

<div class="actions">
    <a class="btn btn-sec" href="index.php?action=back_intervention_liste">Retour à la liste</a>
    <a class="btn btn-sec" href="index.php?action=back_equipement_modifier&id=<?= (int)$i['id_equipement'] ?>">Fiche de l'équipement</a>
</div>

<?php
$scripts = ["public/js/intervention.js"];
require __DIR__ . "/../partials/footer_back.php";
?>
