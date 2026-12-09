<?php

class AvisReclamation
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    public function getByReclamationId(int $reclamationId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, reclamation_id, auteur_nom, commentaire, date_avis
             FROM avis_reclamation
             WHERE reclamation_id = :reclamation_id
             ORDER BY date_avis ASC, id ASC'
        );
        $stmt->execute(['reclamation_id' => $reclamationId]);

        return $stmt->fetchAll();
    }

    public function create(int $reclamationId, string $auteurNom, string $commentaire): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO avis_reclamation (reclamation_id, auteur_nom, commentaire)
             VALUES (:reclamation_id, :auteur_nom, :commentaire)'
        );
        $stmt->execute([
            'reclamation_id' => $reclamationId,
            'auteur_nom' => trim($auteurNom),
            'commentaire' => trim($commentaire),
        ]);

        return (int) $this->pdo->lastInsertId();
    }
}