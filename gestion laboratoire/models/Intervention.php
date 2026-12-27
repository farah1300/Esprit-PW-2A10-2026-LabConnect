<?php
require_once __DIR__ . "/../config/database.php";
require_once __DIR__ . "/Equipement.php";

class Intervention {
    private $db;
    private $equipementModel;

    private $statuts  = ['en_attente', 'en_cours', 'terminee'];
    private $types    = ['corrective', 'preventive'];
    private $urgences = ['faible', 'moyenne', 'haute'];

    public function __construct() {
        $this->db = Database::getConnexion();
        $this->equipementModel = new Equipement();
    }

    public function getStatuts()  { return $this->statuts; }
    public function getTypes()    { return $this->types; }
    public function getUrgences() { return $this->urgences; }

    private $select = "SELECT i.*, e.reference AS eq_reference, e.nom AS eq_nom, e.localisation AS eq_localisation,
                              t.nom AS technicien_nom
                       FROM intervention i
                       JOIN equipement e ON e.id = i.id_equipement
                       LEFT JOIN technicien t ON t.id = i.id_technicien";

    /* ===================== FRONTOFFICE ===================== */

    // Signalements de l'utilisateur, filtres facultatifs: statut, mot-cle (equipement)
    public function rechercher($idUtilisateur, $f) {
        $sql = $this->select . " WHERE i.id_utilisateur = ? AND i.type = 'corrective'";
        $params = [$idUtilisateur];
        $this->appliquerFiltres($sql, $params, $f);
        $sql .= " ORDER BY i.id DESC";

        $q = $this->db->prepare($sql);
        $q->execute($params);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getById($id, $idUtilisateur) {
        $q = $this->db->prepare($this->select . " WHERE i.id = ? AND i.id_utilisateur = ? AND i.type = 'corrective'");
        $q->execute([$id, $idUtilisateur]);
        return $q->fetch(PDO::FETCH_ASSOC);
    }

    // Panne deja signalee et pas encore terminee pour cet equipement (id de l'intervention ou 0)
    public function panneOuverte($idEquipement) {
        $q = $this->db->prepare(
            "SELECT id FROM intervention
             WHERE id_equipement = ? AND type = 'corrective' AND statut <> 'terminee' LIMIT 1"
        );
        $q->execute([$idEquipement]);
        return (int)$q->fetchColumn();
    }

    // Signaler un equipement defectueux: cree une intervention corrective "en_attente"
    public function signaler($d, $idUtilisateur) {
        $this->db->beginTransaction();
        try {
            $q = $this->db->prepare(
                "INSERT INTO intervention (id_equipement, type, description, urgence, id_utilisateur)
                 VALUES (?, 'corrective', ?, ?, ?)"
            );
            $q->execute([$d['id_equipement'], $d['description'], $d['urgence'], $idUtilisateur]);
            $id = (int)$this->db->lastInsertId();
            $this->equipementModel->recalculerEtat($d['id_equipement']);
            $this->db->commit();
            return $id;
        } catch (Exception $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    /* ===================== BACKOFFICE ===================== */

    // Toutes les interventions, filtres: statut, type, technicien, mot-cle
    public function rechercherAdmin($f) {
        $sql = $this->select . " WHERE 1 = 1";
        $params = [];
        $this->appliquerFiltres($sql, $params, $f);
        if (!empty($f['type'])) {
            $sql .= " AND i.type = ?";
            $params[] = $f['type'];
        }
        if (!empty($f['technicien'])) {
            $sql .= " AND i.id_technicien = ?";
            $params[] = (int)$f['technicien'];
        }
        $sql .= " ORDER BY i.id DESC";

        $q = $this->db->prepare($sql);
        $q->execute($params);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getByIdAdmin($id) {
        $q = $this->db->prepare($this->select . " WHERE i.id = ?");
        $q->execute([$id]);
        return $q->fetch(PDO::FETCH_ASSOC);
    }

    // Historique d'un equipement
    public function getByEquipement($idEquipement) {
        $q = $this->db->prepare($this->select . " WHERE i.id_equipement = ? ORDER BY i.id DESC");
        $q->execute([$idEquipement]);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    public function compterParStatut() {
        $res = array_fill_keys($this->statuts, 0);
        $q = $this->db->query("SELECT statut, COUNT(*) AS n FROM intervention GROUP BY statut");
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $l) {
            $res[$l['statut']] = (int)$l['n'];
        }
        return $res;
    }

    // Planifier une maintenance preventive
    public function planifier($d) {
        $this->db->beginTransaction();
        try {
            $q = $this->db->prepare(
                "INSERT INTO intervention (id_equipement, type, description, urgence, id_technicien, date_planifiee, id_utilisateur)
                 VALUES (?, 'preventive', ?, ?, ?, ?, 0)"
            );
            $q->execute([$d['id_equipement'], $d['description'], $d['urgence'],
                         $d['id_technicien'] ?: null, $d['date_planifiee']]);
            $id = (int)$this->db->lastInsertId();
            $this->equipementModel->recalculerEtat($d['id_equipement']);
            $this->db->commit();
            return $id;
        } catch (Exception $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    // Affecter un technicien (et eventuellement une date) tant que l'intervention n'est pas terminee
    public function affecter($id, $idTechnicien, $datePlanifiee) {
        $q = $this->db->prepare(
            "UPDATE intervention SET id_technicien = ?, date_planifiee = ?
             WHERE id = ? AND statut <> 'terminee'"
        );
        $q->execute([$idTechnicien, $datePlanifiee !== '' ? $datePlanifiee : null, $id]);
        return $q->rowCount() > 0;
    }

    // en_attente -> en_cours (un technicien doit etre affecte)
    public function demarrer($id) {
        $this->db->beginTransaction();
        try {
            $q = $this->db->prepare(
                "UPDATE intervention SET statut = 'en_cours', date_debut = NOW()
                 WHERE id = ? AND statut = 'en_attente' AND id_technicien IS NOT NULL"
            );
            $q->execute([$id]);
            $ok = $q->rowCount() > 0;
            if ($ok) {
                $i = $this->getByIdAdmin($id);
                $this->equipementModel->recalculerEtat($i['id_equipement']);
            }
            $this->db->commit();
            return $ok;
        } catch (Exception $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    // en_cours -> terminee (avec rapport)
    public function terminer($id, $rapport) {
        $this->db->beginTransaction();
        try {
            $q = $this->db->prepare(
                "UPDATE intervention SET statut = 'terminee', date_fin = NOW(), rapport = ?
                 WHERE id = ? AND statut = 'en_cours'"
            );
            $q->execute([$rapport, $id]);
            $ok = $q->rowCount() > 0;
            if ($ok) {
                $i = $this->getByIdAdmin($id);
                $this->equipementModel->recalculerEtat($i['id_equipement']);
            }
            $this->db->commit();
            return $ok;
        } catch (Exception $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    /* ===================== Filtres communs ===================== */

    private function appliquerFiltres(&$sql, &$params, $f) {
        if (!empty($f['statut'])) {
            $sql .= " AND i.statut = ?";
            $params[] = $f['statut'];
        }
        if (!empty($f['mot'])) {
            $sql .= " AND (e.nom LIKE ? OR e.reference LIKE ?)";
            $params[] = "%" . $f['mot'] . "%";
            $params[] = "%" . $f['mot'] . "%";
        }
    }
}
