<?php
require_once __DIR__ . '/../models/Creneau.php';
require_once __DIR__ . '/../models/RendezVous.php';

class RendezVousController {
    // Liste des analyses proposées (groupées par catégorie)
    public const ANALYSES = [
        'Hématologie' => [
            'NFS (numération formule sanguine)',
            'Vitesse de sédimentation (VS)',
            'Groupe sanguin et Rhésus',
            'Bilan de coagulation (TP, INR, TCA)',
            'Ferritine',
        ],
        'Biochimie' => [
            'Glycémie à jeun',
            'HbA1c',
            'Bilan lipidique (cholestérol, triglycérides)',
            'Urée et créatinine',
            'Bilan hépatique (ASAT, ALAT)',
            'Acide urique',
            'Ionogramme sanguin',
            'CRP',
        ],
        'Hormones' => [
            'TSH',
            'T3 et T4',
            'Vitamine D',
            'Vitamine B12',
            'Bêta-HCG (test de grossesse)',
        ],
        'Sérologie' => [
            'Hépatite B',
            'Hépatite C',
            'VIH',
            'Toxoplasmose',
            'Rubéole',
        ],
        'Urines et microbiologie' => [
            'ECBU (examen des urines)',
            'Albuminurie',
            'Prélèvement de gorge',
            'Coproculture',
        ],
    ];

    private const ORDONNANCE_MAX = 2097152; // 2 Mo
    private const ORDONNANCE_TYPES = [
        'application/pdf' => 'pdf',
        'image/jpeg'      => 'jpg',
        'image/png'       => 'png',
    ];

    private RendezVous $rdv;
    private Creneau $creneau;

    public function __construct() {
        $this->rdv = new RendezVous();
        $this->creneau = new Creneau();
    }

    public function mesRdv(int $idPatient): array {
        return $this->rdv->getByPatient($idPatient);
    }

    public function creneauxDisponibles(): array {
        return $this->creneau->getDisponibles();
    }

    public static function analyseValide(string $type): bool {
        foreach (self::ANALYSES as $liste) {
            if (in_array($type, $liste, true)) return true;
        }
        return false;
    }

    public function reserver(array $post, int $idPatient, ?array $file = null): array {
        $erreurs = [];

        $idCreneau = (int) ($post['id_creneau'] ?? 0);
        $type      = trim($post['type_analyse'] ?? '');
        $remarque  = trim($post['remarque'] ?? '');

        if ($idCreneau <= 0) $erreurs[] = "Veuillez choisir un créneau.";
        if (!self::analyseValide($type)) $erreurs[] = "Veuillez choisir une analyse dans la liste.";
        if (strlen($remarque) > 500) $erreurs[] = "La remarque est trop longue (max 500).";

        // Ordonnance (facultative): contrôle sans déplacer le fichier
        $ext = null;
        if ($file && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            if ($file['error'] !== UPLOAD_ERR_OK) {
                $erreurs[] = "L'envoi de l'ordonnance a échoué. Réessayez.";
            } elseif ($file['size'] > self::ORDONNANCE_MAX) {
                $erreurs[] = "L'ordonnance dépasse 2 Mo.";
            } else {
                $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
                $ext = self::ORDONNANCE_TYPES[$mime] ?? null;
                if ($ext === null) $erreurs[] = "L'ordonnance doit être un PDF, un JPG ou un PNG.";
            }
        }

        if (empty($erreurs)) {
            $nomFichier = null;
            if ($ext !== null) {
                $dossier = __DIR__ . '/../uploads/ordonnances/';
                if (!is_dir($dossier)) mkdir($dossier, 0775, true);
                $nomFichier = 'ord_' . bin2hex(random_bytes(8)) . '.' . $ext;
                if (!move_uploaded_file($file['tmp_name'], $dossier . $nomFichier)) {
                    return ["Impossible d'enregistrer l'ordonnance."];
                }
            }
            try {
                $this->rdv->reserver($idCreneau, $idPatient, $type, $remarque ?: null, $nomFichier);
            } catch (Exception $e) {
                // Réservation refusée: on supprime le fichier envoyé
                if ($nomFichier) @unlink(__DIR__ . '/../uploads/ordonnances/' . $nomFichier);
                $erreurs[] = $e->getMessage();
            }
        }
        return $erreurs;
    }

    // Détails d'un rendez-vous (règle d'autorisation: uniquement ses propres rendez-vous)
    public function details(int $idRdv, int $idPatient): array {
        $rdv = $this->rdv->getById($idRdv);
        if (!$rdv || (int) $rdv['id_patient'] !== $idPatient) {
            throw new Exception("Rendez-vous introuvable ou accès non autorisé.");
        }
        return $rdv;
    }

    public function annuler(int $idRdv, int $idPatient): void {
        $rdv = $this->rdv->getById($idRdv);
        if (!$rdv || (int) $rdv['id_patient'] !== $idPatient) {
            throw new Exception("Action non autorisée.");
        }
        if (in_array($rdv['statut'], ['annule', 'refuse'], true)) {
            throw new Exception("Ce rendez-vous est déjà clôturé.");
        }
        $this->rdv->changerStatut($idRdv, 'annule');
    }
}
