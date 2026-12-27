<?php
require_once __DIR__ . "/../config/database.php";

class Equipement {
    private $db;

    // Etats possibles d'un equipement
    private $etats = ['fonctionnel', 'defectueux', 'en_maintenance', 'hors_service'];

    public function __construct() {
        $this->db = Database::getConnexion();
    }

    public function getEtats() {
        return $this->etats;
    }

    /* ===================== Lecture ===================== */

    // Liste avec filtres facultatifs: etat, categorie, mot-cle (nom ou reference)
    public function rechercher($f) {
        $sql = "SELECT e.* FROM equipement e WHERE 1 = 1";
        $params = [];

        if (!empty($f['etat'])) {
            $sql .= " AND e.etat = ?";
            $params[] = $f['etat'];
        }
        if (!empty($f['categorie'])) {
            $sql .= " AND e.categorie = ?";
            $params[] = $f['categorie'];
        }
        if (!empty($f['mot'])) {
            $sql .= " AND (e.nom LIKE ? OR e.reference LIKE ?)";
            $params[] = "%" . $f['mot'] . "%";
            $params[] = "%" . $f['mot'] . "%";
        }
        $sql .= " ORDER BY e.id DESC";

        $q = $this->db->prepare($sql);
        $q->execute($params);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getAll() {
        return $this->db->query("SELECT * FROM equipement ORDER BY nom")->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getById($id) {
        $q = $this->db->prepare("SELECT * FROM equipement WHERE id = ?");
        $q->execute([$id]);
        return $q->fetch(PDO::FETCH_ASSOC);
    }

    // Categories deja utilisees (pour le filtre)
    public function getCategories() {
        return $this->db->query("SELECT DISTINCT categorie FROM equipement ORDER BY categorie")
                        ->fetchAll(PDO::FETCH_COLUMN);
    }

    // La reference doit etre unique ($sauf = id a ignorer lors d'une modification)
    public function referenceExiste($reference, $sauf = 0) {
        $q = $this->db->prepare("SELECT COUNT(*) FROM equipement WHERE reference = ? AND id <> ?");
        $q->execute([$reference, $sauf]);
        return $q->fetchColumn() > 0;
    }

    public function compterParEtat() {
        $res = array_fill_keys($this->etats, 0);
        $q = $this->db->query("SELECT etat, COUNT(*) AS n FROM equipement GROUP BY etat");
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $l) {
            $res[$l['etat']] = (int)$l['n'];
        }
        return $res;
    }

    /* ===================== BackOffice : CRUD ===================== */

    public function ajouter($d) {
        $q = $this->db->prepare(
            "INSERT INTO equipement (reference, nom, categorie, localisation, date_acquisition, etat, description)
             VALUES (?, ?, ?, ?, ?, ?, ?)"
        );
        return $q->execute([$d['reference'], $d['nom'], $d['categorie'], $d['localisation'],
                            $d['date_acquisition'], $d['etat'], $d['description'] !== '' ? $d['description'] : null]);
    }

    public function modifier($id, $d) {
        $q = $this->db->prepare(
            "UPDATE equipement
             SET reference = ?, nom = ?, categorie = ?, localisation = ?, date_acquisition = ?, etat = ?, description = ?
             WHERE id = ?"
        );
        return $q->execute([$d['reference'], $d['nom'], $d['categorie'], $d['localisation'],
                            $d['date_acquisition'], $d['etat'], $d['description'] !== '' ? $d['description'] : null, $id]);
    }

    // Interventions pas encore terminees sur cet equipement
    public function aInterventionsActives($id) {
        $q = $this->db->prepare(
            "SELECT COUNT(*) FROM intervention WHERE id_equipement = ? AND statut <> 'terminee'"
        );
        $q->execute([$id]);
        return $q->fetchColumn() > 0;
    }

    // L'historique des interventions terminees est supprime avec l'equipement (ON DELETE CASCADE)
    public function supprimer($id) {
        $q = $this->db->prepare("DELETE FROM equipement WHERE id = ?");
        return $q->execute([$id]);
    }

    /* ===================== Etat automatique ===================== */

    // Recalcule l'etat a partir des interventions (un equipement "hors service" ne change pas tout seul):
    //   une intervention en cours      -> en_maintenance
    //   sinon une panne non terminee   -> defectueux
    //   sinon                          -> fonctionnel
    public function recalculerEtat($id) {
        $e = $this->getById($id);
        if (!$e || $e['etat'] === 'hors_service') {
            return;
        }

        $q = $this->db->prepare("SELECT COUNT(*) FROM intervention WHERE id_equipement = ? AND statut = 'en_cours'");
        $q->execute([$id]);
        if ($q->fetchColumn() > 0) {
            $etat = 'en_maintenance';
        } else {
            $q = $this->db->prepare(
                "SELECT COUNT(*) FROM intervention
                 WHERE id_equipement = ? AND type = 'corrective' AND statut <> 'terminee'"
            );
            $q->execute([$id]);
            $etat = ($q->fetchColumn() > 0) ? 'defectueux' : 'fonctionnel';
        }

        $q = $this->db->prepare("UPDATE equipement SET etat = ? WHERE id = ?");
        $q->execute([$etat, $id]);
    }
}
