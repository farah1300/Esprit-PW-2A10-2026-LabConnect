<?php
require_once __DIR__ . "/../models/Equipement.php";
require_once __DIR__ . "/../models/Intervention.php";
require_once __DIR__ . "/Validateur.php";

// FrontOffice : consulter les equipements + signaler une panne
class EquipementController {
    private $model;
    private $interventionModel;
    private $idUtilisateur = 1; // utilisateur unique en attendant le module utilisateurs

    public function __construct() {
        $this->model = new Equipement();
        $this->interventionModel = new Intervention();
    }

    // Liste + recherche (etat, categorie, mot-cle)
    public function liste() {
        $filtres = [
            'etat'      => trim($_GET['etat'] ?? ''),
            'categorie' => trim($_GET['categorie'] ?? ''),
            'mot'       => trim($_GET['mot'] ?? ''),
        ];
        $etats = $this->model->getEtats();
        $categories = $this->model->getCategories();
        $erreursFiltre = $this->validerFiltres($filtres, $etats);

        // Un filtre invalide est ignore dans la requete
        $filtresValides = $filtres;
        foreach ($erreursFiltre as $champ => $msg) {
            $filtresValides[$champ] = '';
        }

        $equipements = $this->model->rechercher($filtresValides);
        $message = $_GET['msg'] ?? '';
        require __DIR__ . "/../views/front/equipement_liste.php";
    }

    public function detail($id) {
        $e = $this->model->getById($id);
        if (!$e) {
            die("Équipement introuvable.");
        }
        $historique = $this->interventionModel->getByEquipement($id);
        require __DIR__ . "/../views/front/equipement_detail.php";
    }

    // Signaler un equipement defectueux
    public function signaler() {
        $equipements = array_values(array_filter(
            $this->model->getAll(),
            function ($e) { return $e['etat'] !== 'hors_service'; }
        ));
        $urgences = $this->interventionModel->getUrgences();
        $erreurs = [];
        $data = [
            'id_equipement' => (int)($_GET['id'] ?? 0), // pre-selection depuis la fiche equipement
            'description'   => '',
            'urgence'       => 'moyenne',
        ];

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $data = [
                'id_equipement' => (int)($_POST['id_equipement'] ?? 0),
                'description'   => trim($_POST['description'] ?? ''),
                'urgence'       => trim($_POST['urgence'] ?? ''),
            ];
            $erreurs = $this->validerSignalement($data, $equipements, $urgences);
            if (empty($erreurs)) {
                $id = $this->interventionModel->signaler($data, $this->idUtilisateur);
                header("Location: index.php?action=intervention_detail&id=" . $id . "&msg=signale");
                exit;
            }
        }
        require __DIR__ . "/../views/front/signalement_form.php";
    }

    private function validerSignalement($d, $equipements, $urgences) {
        $e = [];

        $ids = array_column($equipements, 'id');
        if (!in_array($d['id_equipement'], $ids)) {
            $e['id_equipement'] = "Veuillez choisir un équipement.";
        } elseif ($idOuverte = $this->interventionModel->panneOuverte($d['id_equipement'])) {
            $e['id_equipement'] = "Une panne est déjà signalée pour cet équipement (intervention n°" . $idOuverte . ").";
        }

        $l = Validateur::longueur($d['description']);
        if ($l < 10 || $l > 255) {
            $e['description'] = "Décrivez la panne en 10 à 255 caractères.";
        }

        if (!in_array($d['urgence'], $urgences)) {
            $e['urgence'] = "Veuillez choisir un niveau d'urgence.";
        }
        return $e;
    }

    private function validerFiltres($f, $etats) {
        $e = [];
        if ($f['etat'] !== '' && !in_array($f['etat'], $etats)) {
            $e['etat'] = "État invalide.";
        }
        if (Validateur::longueur($f['categorie']) > 50) {
            $e['categorie'] = "La catégorie ne doit pas dépasser 50 caractères.";
        }
        if (Validateur::longueur($f['mot']) > 100) {
            $e['mot'] = "Le mot-clé ne doit pas dépasser 100 caractères.";
        }
        return $e;
    }
}
