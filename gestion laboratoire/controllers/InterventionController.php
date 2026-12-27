<?php
require_once __DIR__ . "/../models/Intervention.php";
require_once __DIR__ . "/Validateur.php";

// FrontOffice : consulter l'etat des interventions
class InterventionController {
    private $model;
    private $idUtilisateur = 1; // utilisateur unique en attendant le module utilisateurs

    public function __construct() {
        $this->model = new Intervention();
    }

    public function liste() {
        $filtres = [
            'statut' => trim($_GET['statut'] ?? ''),
            'mot'    => trim($_GET['mot'] ?? ''),
        ];
        $statuts = $this->model->getStatuts();
        $erreursFiltre = [];
        if ($filtres['statut'] !== '' && !in_array($filtres['statut'], $statuts)) {
            $erreursFiltre['statut'] = "Statut invalide.";
        }
        if (Validateur::longueur($filtres['mot']) > 100) {
            $erreursFiltre['mot'] = "Le mot-clé ne doit pas dépasser 100 caractères.";
        }

        $filtresValides = $filtres;
        foreach ($erreursFiltre as $champ => $msg) {
            $filtresValides[$champ] = '';
        }

        $interventions = $this->model->rechercher($this->idUtilisateur, $filtresValides);
        require __DIR__ . "/../views/front/intervention_liste.php";
    }

    public function detail($id) {
        $i = $this->model->getById($id, $this->idUtilisateur);
        if (!$i) {
            die("Intervention introuvable.");
        }
        $message = $_GET['msg'] ?? '';
        require __DIR__ . "/../views/front/intervention_detail.php";
    }
}
