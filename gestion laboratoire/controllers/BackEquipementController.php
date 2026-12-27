<?php
require_once __DIR__ . "/../models/Equipement.php";
require_once __DIR__ . "/../models/Intervention.php";
require_once __DIR__ . "/Validateur.php";

// BackOffice : tableau de bord + CRUD des equipements
class BackEquipementController {
    private $model;
    private $interventionModel;

    public function __construct() {
        $this->model = new Equipement();
        $this->interventionModel = new Intervention();
    }

    public function accueil() {
        $parEtat = $this->model->compterParEtat();
        $parStatut = $this->interventionModel->compterParStatut();
        require __DIR__ . "/../views/back/accueil.php";
    }

    public function liste() {
        $filtres = [
            'etat'      => trim($_GET['etat'] ?? ''),
            'categorie' => trim($_GET['categorie'] ?? ''),
            'mot'       => trim($_GET['mot'] ?? ''),
        ];
        $etats = $this->model->getEtats();
        $categories = $this->model->getCategories();

        $erreursFiltre = [];
        if ($filtres['etat'] !== '' && !in_array($filtres['etat'], $etats)) {
            $erreursFiltre['etat'] = "État invalide.";
        }
        if (Validateur::longueur($filtres['categorie']) > 50) {
            $erreursFiltre['categorie'] = "La catégorie ne doit pas dépasser 50 caractères.";
        }
        if (Validateur::longueur($filtres['mot']) > 100) {
            $erreursFiltre['mot'] = "Le mot-clé ne doit pas dépasser 100 caractères.";
        }
        $filtresValides = $filtres;
        foreach ($erreursFiltre as $champ => $msg) {
            $filtresValides[$champ] = '';
        }

        $equipements = $this->model->rechercher($filtresValides);
        $message = $_GET['msg'] ?? '';
        require __DIR__ . "/../views/back/equipement_liste.php";
    }

    public function ajouter() {
        $etats = $this->model->getEtats();
        $erreurs = [];
        $data = ['reference' => '', 'nom' => '', 'categorie' => '', 'localisation' => '',
                 'date_acquisition' => '', 'etat' => 'fonctionnel', 'description' => ''];

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $data = $this->lireDonnees();
            $erreurs = $this->valider($data, $etats, 0);
            if (empty($erreurs)) {
                $this->model->ajouter($data);
                header("Location: index.php?action=back_equipement_liste&msg=ajoute");
                exit;
            }
        }
        $titre = "Ajouter un équipement";
        $formAction = "index.php?action=back_equipement_ajouter";
        require __DIR__ . "/../views/back/equipement_form.php";
    }

    public function modifier($id) {
        $e = $this->model->getById($id);
        if (!$e) {
            die("Équipement introuvable.");
        }
        $etats = $this->model->getEtats();
        $erreurs = [];
        $data = [
            'reference'        => $e['reference'],
            'nom'              => $e['nom'],
            'categorie'        => $e['categorie'],
            'localisation'     => $e['localisation'],
            'date_acquisition' => $e['date_acquisition'],
            'etat'             => $e['etat'],
            'description'      => $e['description'] ?? '',
        ];

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $data = $this->lireDonnees();
            $erreurs = $this->valider($data, $etats, $id);
            if (empty($erreurs)) {
                $this->model->modifier($id, $data);
                header("Location: index.php?action=back_equipement_liste&msg=modifie");
                exit;
            }
        }
        $titre = "Modifier l'équipement " . $e['reference'];
        $formAction = "index.php?action=back_equipement_modifier&id=" . $id;
        require __DIR__ . "/../views/back/equipement_form.php";
    }

    public function supprimer($id) {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header("Location: index.php?action=back_equipement_liste");
            exit;
        }
        if (!$this->model->getById($id)) {
            header("Location: index.php?action=back_equipement_liste&msg=introuvable");
            exit;
        }
        if ($this->model->aInterventionsActives($id)) {
            header("Location: index.php?action=back_equipement_liste&msg=suppression_impossible");
            exit;
        }
        $this->model->supprimer($id);
        header("Location: index.php?action=back_equipement_liste&msg=supprime");
        exit;
    }

    private function lireDonnees() {
        return [
            'reference'        => strtoupper(trim($_POST['reference'] ?? '')),
            'nom'              => trim($_POST['nom'] ?? ''),
            'categorie'        => trim($_POST['categorie'] ?? ''),
            'localisation'     => trim($_POST['localisation'] ?? ''),
            'date_acquisition' => trim($_POST['date_acquisition'] ?? ''),
            'etat'             => trim($_POST['etat'] ?? ''),
            'description'      => trim($_POST['description'] ?? ''),
        ];
    }

    private function valider($d, $etats, $idActuel) {
        $e = [];

        if (!preg_match("/^[A-Z0-9-]{3,30}$/", $d['reference'])) {
            $e['reference'] = "La référence doit contenir 3 à 30 lettres, chiffres ou tirets (ex: EQ-007).";
        } elseif ($this->model->referenceExiste($d['reference'], $idActuel)) {
            $e['reference'] = "Cette référence existe déjà.";
        }

        $l = Validateur::longueur($d['nom']);
        if ($l < 3 || $l > 100) {
            $e['nom'] = "Le nom doit contenir entre 3 et 100 caractères.";
        }

        $l = Validateur::longueur($d['categorie']);
        if ($l < 3 || $l > 50) {
            $e['categorie'] = "La catégorie doit contenir entre 3 et 50 caractères.";
        }

        $l = Validateur::longueur($d['localisation']);
        if ($l < 3 || $l > 100) {
            $e['localisation'] = "La localisation doit contenir entre 3 et 100 caractères.";
        }

        if (!Validateur::dateValide($d['date_acquisition'])) {
            $e['date_acquisition'] = "La date doit être valide, au format AAAA-MM-JJ.";
        } elseif (!Validateur::dateNonFuture($d['date_acquisition'])) {
            $e['date_acquisition'] = "La date d'acquisition ne peut pas être dans le futur.";
        }

        if (!in_array($d['etat'], $etats)) {
            $e['etat'] = "Veuillez choisir un état.";
        }

        if (Validateur::longueur($d['description']) > 255) {
            $e['description'] = "La description ne doit pas dépasser 255 caractères.";
        }
        return $e;
    }
}
