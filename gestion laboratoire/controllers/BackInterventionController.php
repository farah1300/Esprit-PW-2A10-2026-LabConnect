<?php
require_once __DIR__ . "/../models/Intervention.php";
require_once __DIR__ . "/../models/Equipement.php";
require_once __DIR__ . "/../models/Technicien.php";
require_once __DIR__ . "/Validateur.php";

// BackOffice : interventions (affectation, planification, statuts)
class BackInterventionController {
    private $model;
    private $equipementModel;
    private $technicienModel;

    public function __construct() {
        $this->model = new Intervention();
        $this->equipementModel = new Equipement();
        $this->technicienModel = new Technicien();
    }

    public function liste() {
        $filtres = [
            'statut'     => trim($_GET['statut'] ?? ''),
            'type'       => trim($_GET['type'] ?? ''),
            'technicien' => trim($_GET['technicien'] ?? ''),
            'mot'        => trim($_GET['mot'] ?? ''),
        ];
        $statuts = $this->model->getStatuts();
        $types = $this->model->getTypes();
        $techniciens = $this->technicienModel->getAll();

        $erreursFiltre = [];
        if ($filtres['statut'] !== '' && !in_array($filtres['statut'], $statuts)) {
            $erreursFiltre['statut'] = "Statut invalide.";
        }
        if ($filtres['type'] !== '' && !in_array($filtres['type'], $types)) {
            $erreursFiltre['type'] = "Type invalide.";
        }
        if ($filtres['technicien'] !== '' && !ctype_digit($filtres['technicien'])) {
            $erreursFiltre['technicien'] = "Technicien invalide.";
        }
        if (Validateur::longueur($filtres['mot']) > 100) {
            $erreursFiltre['mot'] = "Le mot-clé ne doit pas dépasser 100 caractères.";
        }
        $filtresValides = $filtres;
        foreach ($erreursFiltre as $champ => $msg) {
            $filtresValides[$champ] = '';
        }

        $interventions = $this->model->rechercherAdmin($filtresValides);
        $message = $_GET['msg'] ?? '';
        require __DIR__ . "/../views/back/intervention_liste.php";
    }

    public function detail($id) {
        $i = $this->model->getByIdAdmin($id);
        if (!$i) {
            die("Intervention introuvable.");
        }
        $techniciens = $this->technicienModel->getAll();
        $erreurs = [];
        $data = [
            'id_technicien'  => $i['id_technicien'],
            'date_planifiee' => $i['date_planifiee'] ?? '',
            'rapport'        => '',
        ];
        $message = $_GET['msg'] ?? '';
        require __DIR__ . "/../views/back/intervention_detail.php";
    }

    // Planifier une maintenance preventive
    public function planifier() {
        $equipements = array_values(array_filter(
            $this->equipementModel->getAll(),
            function ($e) { return $e['etat'] !== 'hors_service'; }
        ));
        $techniciens = $this->technicienModel->getAll();
        $urgences = $this->model->getUrgences();
        $erreurs = [];
        $data = [
            'id_equipement'  => (int)($_GET['id_equipement'] ?? 0),
            'description'    => '',
            'urgence'        => 'faible',
            'id_technicien'  => 0,
            'date_planifiee' => '',
        ];

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $data = [
                'id_equipement'  => (int)($_POST['id_equipement'] ?? 0),
                'description'    => trim($_POST['description'] ?? ''),
                'urgence'        => trim($_POST['urgence'] ?? ''),
                'id_technicien'  => (int)($_POST['id_technicien'] ?? 0),
                'date_planifiee' => trim($_POST['date_planifiee'] ?? ''),
            ];
            $erreurs = $this->validerPlanification($data, $equipements, $techniciens, $urgences);
            if (empty($erreurs)) {
                $id = $this->model->planifier($data);
                header("Location: index.php?action=back_intervention_detail&id=" . $id . "&msg=planifie");
                exit;
            }
        }
        require __DIR__ . "/../views/back/intervention_form.php";
    }

    // Affecter un technicien / changer la date prevue
    public function affecter($id) {
        $i = $this->model->getByIdAdmin($id);
        if (!$i) {
            die("Intervention introuvable.");
        }
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header("Location: index.php?action=back_intervention_detail&id=" . $id);
            exit;
        }
        if ($i['statut'] === 'terminee') {
            header("Location: index.php?action=back_intervention_detail&id=" . $id . "&msg=impossible");
            exit;
        }

        $techniciens = $this->technicienModel->getAll();
        $data = [
            'id_technicien'  => (int)($_POST['id_technicien'] ?? 0),
            'date_planifiee' => trim($_POST['date_planifiee'] ?? ''),
            'rapport'        => '',
        ];
        $erreurs = [];
        if (!in_array($data['id_technicien'], array_column($techniciens, 'id'))) {
            $erreurs['id_technicien'] = "Veuillez choisir un technicien.";
        }
        if ($data['date_planifiee'] !== '' && !Validateur::dateFuturOuAujourdhui($data['date_planifiee'])) {
            $erreurs['date_planifiee'] = "La date doit être valide (AAAA-MM-JJ), aujourd'hui ou dans le futur.";
        }

        if (empty($erreurs)) {
            $this->model->affecter($id, $data['id_technicien'], $data['date_planifiee']);
            header("Location: index.php?action=back_intervention_detail&id=" . $id . "&msg=affecte");
            exit;
        }
        $message = '';
        require __DIR__ . "/../views/back/intervention_detail.php";
    }

    // en_attente -> en_cours
    public function demarrer($id) {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header("Location: index.php?action=back_intervention_detail&id=" . $id);
            exit;
        }
        $ok = $this->model->demarrer($id);
        header("Location: index.php?action=back_intervention_detail&id=" . $id . "&msg=" . ($ok ? 'demarre' : 'impossible'));
        exit;
    }

    // en_cours -> terminee (rapport obligatoire)
    public function terminer($id) {
        $i = $this->model->getByIdAdmin($id);
        if (!$i) {
            die("Intervention introuvable.");
        }
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header("Location: index.php?action=back_intervention_detail&id=" . $id);
            exit;
        }
        if ($i['statut'] !== 'en_cours') {
            header("Location: index.php?action=back_intervention_detail&id=" . $id . "&msg=impossible");
            exit;
        }

        $techniciens = $this->technicienModel->getAll();
        $data = [
            'id_technicien'  => $i['id_technicien'],
            'date_planifiee' => $i['date_planifiee'] ?? '',
            'rapport'        => trim($_POST['rapport'] ?? ''),
        ];
        $erreurs = [];
        $l = Validateur::longueur($data['rapport']);
        if ($l < 5 || $l > 255) {
            $erreurs['rapport'] = "Le rapport doit contenir entre 5 et 255 caractères.";
        }

        if (empty($erreurs)) {
            $this->model->terminer($id, $data['rapport']);
            header("Location: index.php?action=back_intervention_detail&id=" . $id . "&msg=termine");
            exit;
        }
        $message = '';
        require __DIR__ . "/../views/back/intervention_detail.php";
    }

    private function validerPlanification($d, $equipements, $techniciens, $urgences) {
        $e = [];

        if (!in_array($d['id_equipement'], array_column($equipements, 'id'))) {
            $e['id_equipement'] = "Veuillez choisir un équipement.";
        }

        $l = Validateur::longueur($d['description']);
        if ($l < 5 || $l > 255) {
            $e['description'] = "La description doit contenir entre 5 et 255 caractères.";
        }

        if (!in_array($d['urgence'], $urgences)) {
            $e['urgence'] = "Veuillez choisir une priorité.";
        }

        // Technicien facultatif a la planification (peut etre affecte plus tard)
        if ($d['id_technicien'] !== 0 && !in_array($d['id_technicien'], array_column($techniciens, 'id'))) {
            $e['id_technicien'] = "Technicien invalide.";
        }

        if (!Validateur::dateValide($d['date_planifiee'])) {
            $e['date_planifiee'] = "La date doit être valide, au format AAAA-MM-JJ.";
        } elseif (!Validateur::dateFuturOuAujourdhui($d['date_planifiee'])) {
            $e['date_planifiee'] = "La date de maintenance doit être aujourd'hui ou dans le futur.";
        }
        return $e;
    }
}
