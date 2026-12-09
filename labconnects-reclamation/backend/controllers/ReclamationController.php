<?php

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../models/Reclamation.php';
require_once __DIR__ . '/../models/ReponseReclamation.php';
require_once __DIR__ . '/../models/AvisReclamation.php';

class ReclamationController
{
    private Reclamation $reclamationModel;
    private ReponseReclamation $reponseModel;
    private AvisReclamation $avisModel;

    public function __construct(PDO $pdo)
    {
        $this->reclamationModel = new Reclamation($pdo);
        $this->reponseModel = new ReponseReclamation($pdo);
        $this->avisModel = new AvisReclamation($pdo);
    }

    public function getReclamations(?string $statut = null): array
    {
        return $this->reclamationModel->getAll($statut);
    }

    public function getResolvedReclamations(?string $nom = null, ?string $prenom = null): array
    {
        $resolved = $this->reclamationModel->getAll('Résolue');

        if ($nom !== null && $prenom !== null) {
            $targetNom = mb_strtolower(trim($nom), 'UTF-8');
            $targetPrenom = mb_strtolower(trim($prenom), 'UTF-8');

            $resolved = array_values(array_filter(
                $resolved,
                static function (array $item) use ($targetNom, $targetPrenom): bool {
                    $itemNom = mb_strtolower(trim((string) ($item['nom'] ?? '')), 'UTF-8');
                    $itemPrenom = mb_strtolower(trim((string) ($item['prenom'] ?? '')), 'UTF-8');
                    return $itemNom === $targetNom && $itemPrenom === $targetPrenom;
                }
            ));
        }

        foreach ($resolved as &$item) {
            $item['reponses'] = $this->reponseModel->getByReclamationId((int) $item['id']);
            $item['avis'] = $this->avisModel->getByReclamationId((int) $item['id']);
        }
        unset($item);

        return $resolved;
    }

    public function getReclamationById(int $id): ?array
    {
        return $this->reclamationModel->findById($id);
    }

    public function createReclamation(array $data): array
    {
        $nom = trim($data['nom'] ?? '');
        $prenom = trim($data['prenom'] ?? '');
        $texte = trim($data['texte'] ?? '');

        if ($nom === '' || $prenom === '' || $texte === '') {
            return [
                'ok' => false,
                'message' => 'Veuillez remplir tous les champs obligatoires (Nom, Prénom, Réclamation).',
            ];
        }

        $id = $this->reclamationModel->create($nom, $prenom, $texte);

        return [
            'ok' => true,
            'id' => $id,
            'message' => 'Votre réclamation a bien été enregistrée.',
        ];
    }

    public function updateReclamationTexte(int $id, string $texte): array
    {
        $cleanTexte = trim($texte);

        if ($id <= 0) {
            return [
                'ok' => false,
                'message' => 'Réclamation introuvable.',
            ];
        }

        if ($cleanTexte === '') {
            return [
                'ok' => false,
                'message' => 'Le texte de la réclamation ne peut pas être vide.',
            ];
        }

        $updated = $this->reclamationModel->updateTexte($id, $cleanTexte);

        return [
            'ok' => $updated,
            'message' => $updated
                ? 'La réclamation a été modifiée avec succès.'
                : 'Impossible de modifier cette réclamation.',
        ];
    }

    public function updateReclamationStatut(int $id, string $statut): array
    {
        $allowed = ['En attente', 'En cours', 'Résolue'];

        if ($id <= 0 || !in_array($statut, $allowed, true)) {
            return [
                'ok' => false,
                'message' => 'Statut ou réclamation invalide.',
            ];
        }

        $updated = $this->reclamationModel->updateStatut($id, $statut);

        return [
            'ok' => $updated,
            'message' => $updated
                ? 'Statut mis à jour : ' . $statut . '.'
                : 'Impossible de mettre à jour le statut.',
        ];
    }

    public function deleteReclamation(int $id): array
    {
        if ($id <= 0) {
            return [
                'ok' => false,
                'message' => 'Réclamation introuvable.',
            ];
        }

        $deleted = $this->reclamationModel->delete($id);

        return [
            'ok' => $deleted,
            'message' => $deleted
                ? 'La réclamation a été supprimée.'
                : 'Impossible de supprimer cette réclamation.',
        ];
    }

    public function addReponse(int $reclamationId, string $message, string $auteurRole = 'Responsable'): array
    {
        $cleanMessage = trim($message);

        if ($reclamationId <= 0) {
            return [
                'ok' => false,
                'message' => 'Réclamation introuvable.',
            ];
        }

        $reclamation = $this->reclamationModel->findById($reclamationId);
        if (!$reclamation) {
            return [
                'ok' => false,
                'message' => 'La réclamation sélectionnée n’existe pas.',
            ];
        }

        if ($cleanMessage === '') {
            return [
                'ok' => false,
                'message' => 'Veuillez saisir une réponse avant d’envoyer.',
            ];
        }

        $this->reponseModel->create($reclamationId, $cleanMessage, $auteurRole);

        return [
            'ok' => true,
            'message' => 'Réponse envoyée avec succès.',
        ];
    }

    public function addAvis(int $reclamationId, string $auteurNom, string $commentaire): array
    {
        $cleanAuteur = trim($auteurNom);
        $cleanCommentaire = trim($commentaire);

        if ($reclamationId <= 0) {
            return [
                'ok' => false,
                'message' => 'Réclamation introuvable.',
            ];
        }

        $reclamation = $this->reclamationModel->findById($reclamationId);
        if (!$reclamation) {
            return [
                'ok' => false,
                'message' => 'La réclamation sélectionnée n’existe pas.',
            ];
        }

        if ($cleanAuteur === '') {
            return [
                'ok' => false,
                'message' => 'Veuillez indiquer votre nom.',
            ];
        }

        if ($cleanCommentaire === '') {
            return [
                'ok' => false,
                'message' => 'Veuillez saisir un commentaire avant d’envoyer.',
            ];
        }

        $this->avisModel->create($reclamationId, $cleanAuteur, $cleanCommentaire);

        return [
            'ok' => true,
            'message' => 'Votre avis a bien été enregistré.',
        ];
    }

    public function getStats(): array
    {
        $summary = $this->reclamationModel->getStatsSummary();
        $total = (int) $summary['total'];

        $pct = static function (int $part) use ($total): float {
            if ($total <= 0) {
                return 0.0;
            }
            return round(($part / $total) * 100, 1);
        };

        $summary['pct_attente'] = $pct((int) $summary['en_attente']);
        $summary['pct_cours'] = $pct((int) $summary['en_cours']);
        $summary['pct_resolue'] = $pct((int) $summary['resolue']);

        return $summary;
    }
}