<?php

class ReponseReclamation
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    public function getByReclamationId(int $reclamationId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, reclamation_id, auteur_role, message, date_reponse
             FROM reponses_reclamation
             WHERE reclamation_id = :reclamation_id
             ORDER BY date_reponse ASC, id ASC'
        );
        $stmt->execute(['reclamation_id' => $reclamationId]);

        return $stmt->fetchAll();
    }

    public function create(int $reclamationId, string $message, string $auteurRole = 'Responsable'): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO reponses_reclamation (reclamation_id, auteur_role, message)
             VALUES (:reclamation_id, :auteur_role, :message)'
        );
        $stmt->execute([
            'reclamation_id' => $reclamationId,
            'auteur_role' => trim($auteurRole),
            'message' => trim($message),
        ]);

        return (int) $this->pdo->lastInsertId();
    }
}