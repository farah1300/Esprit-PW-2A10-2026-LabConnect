<?php
require_once __DIR__ . "/../config/database.php";

class Technicien {
    private $db;

    public function __construct() {
        $this->db = Database::getConnexion();
    }

    public function getAll() {
        return $this->db->query("SELECT * FROM technicien ORDER BY nom")->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getById($id) {
        $q = $this->db->prepare("SELECT * FROM technicien WHERE id = ?");
        $q->execute([$id]);
        return $q->fetch(PDO::FETCH_ASSOC);
    }
}
