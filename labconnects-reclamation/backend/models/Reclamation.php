<?php

class Reclamation
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    public function getAll(?string $statut = null): array
    {
        $allowedStatuts = ['En attente', 'En cours', 'Résolue'];

        if ($statut !== null && $statut !== '' && $statut !== 'all' && in_array($statut, $allowedStatuts, true)) {
            $stmt = $this->pdo->prepare(
                'SELECT id, nom, prenom, texte, statut, date_creation, date_modification
                 FROM reclamations
                 WHERE statut = :statut
                 ORDER BY date_creation DESC, id DESC'
            );
            $stmt->execute(['statut' => $statut]);
            return $stmt->fetchAll();
        }

        $stmt = $this->pdo->query(
            'SELECT id, nom, prenom, texte, statut, date_creation, date_modification
             FROM reclamations
             ORDER BY date_creation DESC, id DESC'
        );

        return $stmt->fetchAll();
    }

    public function findById(int $id): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, nom, prenom, texte, statut, date_creation, date_modification
             FROM reclamations
             WHERE id = :id'
        );
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function create(string $nom, string $prenom, string $texte): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO reclamations (nom, prenom, texte, statut)
             VALUES (:nom, :prenom, :texte, :statut)'
        );
        $stmt->execute([
            'nom' => trim($nom),
            'prenom' => trim($prenom),
            'texte' => trim($texte),
            'statut' => 'En attente',
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    public function updateTexte(int $id, string $texte): bool
    {
        $stmt = $this->pdo->prepare(
            'UPDATE reclamations
             SET texte = :texte
             WHERE id = :id'
        );

        return $stmt->execute([
            'id' => $id,
            'texte' => trim($texte),
        ]);
    }

    public function updateStatut(int $id, string $statut): bool
    {
        $allowedStatuts = ['En attente', 'En cours', 'Résolue'];
        if (!in_array($statut, $allowedStatuts, true)) {
            return false;
        }

        $stmt = $this->pdo->prepare(
            'UPDATE reclamations
             SET statut = :statut
             WHERE id = :id'
        );

        return $stmt->execute([
            'id' => $id,
            'statut' => $statut,
        ]);
    }

    public function delete(int $id): bool
    {
        $stmt = $this->pdo->prepare('DELETE FROM reclamations WHERE id = :id');
        return $stmt->execute(['id' => $id]);
    }

    public function getStatsSummary(): array
    {
        $counts = [
            'En attente' => 0,
            'En cours' => 0,
            'Résolue' => 0,
        ];

        $stmt = $this->pdo->query(
            'SELECT statut, COUNT(*) AS total
             FROM reclamations
             GROUP BY statut'
        );

        foreach ($stmt->fetchAll() as $row) {
            $status = (string) ($row['statut'] ?? '');
            if (array_key_exists($status, $counts)) {
                $counts[$status] = (int) $row['total'];
            }
        }

        $totalReclamations = array_sum($counts);

        $stmtResponses = $this->pdo->query(
            'SELECT COUNT(*) AS total_reponses,
                    COUNT(DISTINCT reclamation_id) AS reclamations_repondues
             FROM reponses_reclamation'
        );
        $repRow = $stmtResponses->fetch() ?: [];

        $totalReponses = (int) ($repRow['total_reponses'] ?? 0);
        $reclamationsRepondues = (int) ($repRow['reclamations_repondues'] ?? 0);

        return [
            'total' => $totalReclamations,
            'en_attente' => $counts['En attente'],
            'en_cours' => $counts['En cours'],
            'resolue' => $counts['Résolue'],
            'total_reponses' => $totalReponses,
            'reclamations_repondues' => $reclamationsRepondues,
        ];
    }
}