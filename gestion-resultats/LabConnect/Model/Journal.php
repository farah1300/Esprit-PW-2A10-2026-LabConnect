<?php
declare(strict_types=1);

/**
 * Traçabilité : journal d'audit en ajout seul (qui, quand, quoi). Aucune route ne modifie ni ne supprime une ligne.
 * La table n'a pas de clé étrangère vers resultats afin de conserver l'historique d'un résultat supprimé.
 */
final class Journal
{
    private const LIBELLES = [
        'creation' => 'Création du résultat',
        'modification' => 'Modification',
        'correction' => 'Correction d’un résultat publié',
        'validation' => 'Validation',
        'validation_correction' => 'Validation de la correction',
        'publication' => 'Publication',
        'republication' => 'Publication de la correction',
        'confirmation_critique' => 'Confirmation de la valeur critique',
        'suppression' => 'Suppression',
        'pdf' => 'Téléchargement du PDF',
        'relance' => 'Relance de paiement',
        'acces_refuse' => 'Accès refusé (autre patient)',
        'partage' => 'Partage avec un médecin',
        'partage_revoque' => 'Partage révoqué',
        'partage_consulte' => 'Consultation du lien partagé',
    ];

    public static function noter(PDO $db, int $resultat, ?int $acteur, string $action, array $details = []): void
    {
        $nom = 'Système';
        if ($acteur !== null) {
            $row = sql($db, 'SELECT nom, role FROM utilisateurs WHERE id=?', [$acteur])->fetch();
            if ($row) $nom = $row['nom'] . ' (' . ($row['role'] === 'admin' ? 'admin' : 'patient') . ')';
        }
        sql($db, 'INSERT INTO journal_audit (resultat_id,acteur_id,acteur_nom,action,details,cree_le) VALUES (?,?,?,?,?,?)',
            [$resultat, $acteur, $nom, $action,
                $details ? json_encode($details, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) : null,
                date('Y-m-d H:i:s')]);
    }

    /** @return array<int, array<string, mixed>> du plus récent au plus ancien */
    public static function liste(PDO $db, int $resultat): array
    {
        $rows = sql($db, 'SELECT * FROM journal_audit WHERE resultat_id=? ORDER BY id DESC LIMIT 200', [$resultat])->fetchAll();
        return array_map(function (array $row): array {
            $details = $row['details'] === null ? [] : (json_decode($row['details'], true) ?: []);
            return ['id' => (int) $row['id'], 'action' => $row['action'], 'libelle' => self::LIBELLES[$row['action']] ?? $row['action'],
                'acteur' => $row['acteur_nom'], 'date' => $row['cree_le'],
                'changements' => $details['changements'] ?? [], 'note' => $details['note'] ?? null];
        }, $rows);
    }

    /**
     * Journal global (Back Office) : filtres action, recherche (acteur, titre, patient) et période.
     * @return array<int, array<string, mixed>>
     */
    public static function recent(PDO $db, string $action = '', string $recherche = '', string $du = '', string $au = '', int $limite = 100): array
    {
        $conditions = [];
        $params = [];
        if ($action !== '') {
            exiger(isset(self::LIBELLES[$action]), 'Type d’action inconnu.');
            $conditions[] = 'j.action = ?';
            $params[] = $action;
        }
        if ($recherche !== '') {
            exiger(longueur($recherche) <= 100, 'La recherche est limitée à 100 caractères.');
            $like = '%' . strtr($recherche, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            $conditions[] = "(j.acteur_nom LIKE ? ESCAPE '!' OR r.titre LIKE ? ESCAPE '!' OR u.nom LIKE ? ESCAPE '!')";
            array_push($params, $like, $like, $like);
        }
        if ($du !== '') { $conditions[] = 'j.cree_le >= ?'; $params[] = dateJour($du) . ' 00:00:00'; }
        if ($au !== '') { $conditions[] = 'j.cree_le <= ?'; $params[] = dateJour($au) . ' 23:59:59'; }
        $limite = max(1, min(300, $limite));
        $rows = sql($db, 'SELECT j.*, r.titre, u.nom AS patient FROM journal_audit j
                LEFT JOIN resultats r ON r.id=j.resultat_id LEFT JOIN utilisateurs u ON u.id=r.patient_id'
            . ($conditions ? ' WHERE ' . implode(' AND ', $conditions) : '') . ' ORDER BY j.id DESC LIMIT ' . $limite, $params)->fetchAll();
        return array_map(function (array $row): array {
            $details = $row['details'] === null ? [] : (json_decode($row['details'], true) ?: []);
            return ['id' => (int) $row['id'], 'resultatId' => (int) $row['resultat_id'], 'action' => $row['action'],
                'libelle' => self::LIBELLES[$row['action']] ?? $row['action'], 'acteur' => $row['acteur_nom'], 'date' => $row['cree_le'],
                'titre' => $row['titre'], 'patient' => $row['patient'], 'nbChangements' => count($details['changements'] ?? []),
                'changements' => $details['changements'] ?? [], 'note' => $details['note'] ?? null];
        }, $rows);
    }

    /** @return array<string, string> actions connues (filtre du Back Office) */
    public static function actions(): array
    {
        return self::LIBELLES;
    }

    /** Compare deux instantanés [champ => texte] et retourne les seuls champs modifiés. */
    public static function differences(array $avant, array $apres): array
    {
        $changements = [];
        foreach ($apres as $champ => $nouveau) {
            $ancien = (string) ($avant[$champ] ?? '');
            if ($ancien !== (string) $nouveau) {
                $changements[] = ['champ' => $champ, 'avant' => self::court($ancien), 'apres' => self::court((string) $nouveau)];
            }
        }
        return $changements;
    }

    private static function court(string $texte): string
    {
        return mb_strlen($texte) > 300 ? mb_substr($texte, 0, 300) . '…' : $texte;
    }
}
