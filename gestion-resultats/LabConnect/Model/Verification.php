<?php
declare(strict_types=1);

/**
 * Signature électronique des PDF : un code d'authenticité (HMAC-SHA256 tronqué) calculé à partir du contenu
 * publié et d'une clé secrète stockée dans la table parametres. Le QR code du PDF pointe vers la page
 * /verifier, qui recalcule le code : un PDF falsifié, ou remplacé par une version corrigée, est refusé.
 */
final class Verification
{
    private static ?string $cle = null;

    private static function cle(PDO $db): string
    {
        if (self::$cle !== null) return self::$cle;
        $lire = fn () => sql($db, "SELECT valeur FROM parametres WHERE cle='cle_signature'")->fetchColumn();
        $valeur = $lire();
        if (!is_string($valeur) || $valeur === '') {
            try {
                sql($db, "INSERT INTO parametres (cle,valeur) VALUES ('cle_signature',?)", [bin2hex(random_bytes(32))]);
            } catch (PDOException $failure) {
                if ((string) $failure->getCode() !== '23000') throw $failure;
            }
            $valeur = $lire();
        }
        exiger(is_string($valeur) && $valeur !== '', 'Clé de signature indisponible.', 500);
        return self::$cle = $valeur;
    }

    /** Contenu canonique du résultat publié (ce que le patient voit dans le PDF). */
    private static function contenu(PDO $db, int $id): ?string
    {
        $row = sql($db, "SELECT id, patient_id, titre, compte_rendu, publie_le FROM resultats WHERE id=? AND statut='publie'", [$id])->fetch();
        if (!$row) return null;
        $valeurs = sql($db, 'SELECT parametre, valeur, unite, ref_min, ref_max FROM valeurs_resultat WHERE resultat_id=? ORDER BY id', [$id])->fetchAll();
        $lignes = array_map(fn (array $v) => implode('|', [$v['parametre'], (float) $v['valeur'], $v['unite'],
            $v['ref_min'] === null ? '' : (float) $v['ref_min'], $v['ref_max'] === null ? '' : (float) $v['ref_max']]), $valeurs);
        return implode("\n", ['LC1', $row['id'], $row['patient_id'], $row['publie_le'], $row['titre'], $row['compte_rendu'], ...$lignes]);
    }

    /** Code d'authenticité (24 caractères hexadécimaux), ou null si le résultat n'est pas publié. */
    public static function code(PDO $db, int $id): ?string
    {
        $contenu = self::contenu($db, $id);
        return $contenu === null ? null : strtoupper(substr(hash_hmac('sha256', $contenu, self::cle($db)), 0, 24));
    }

    public static function formater(string $code): string
    {
        return implode('-', str_split($code, 4));
    }

    public static function baseUrl(): string
    {
        $env = getenv('LC_APP_URL');
        if (is_string($env) && preg_match('#^https?://[^\s"<>]+$#D', $env) === 1) return rtrim($env, '/');
        $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
        if (preg_match('/^[A-Za-z0-9.\-]+(:\d{1,5})?$/D', $host) !== 1) $host = 'localhost';
        $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        $dossier = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
        return ($https ? 'https' : 'http') . '://' . $host . $dossier;
    }

    public static function url(int $id, string $code): string
    {
        return self::baseUrl() . '/' . urlRoute('/verifier') . '&id=' . $id . '&code=' . $code;
    }

    /** Résultat de la vérification publique : aucune donnée de santé, nom du patient réduit à ses initiales. */
    public static function verifier(PDO $db, int $id, string $code): array
    {
        $code = strtoupper(preg_replace('/[^0-9A-Fa-f]/', '', $code) ?? '');
        $attendu = $id > 0 ? self::code($db, $id) : null;
        if ($attendu === null || strlen($code) !== 24 || !hash_equals($attendu, $code)) {
            return ['valide' => false];
        }
        $row = sql($db, 'SELECT r.publie_le, u.nom AS patient, a.libelle AS analyse, m.nom AS medecin
            FROM resultats r INNER JOIN utilisateurs u ON u.id=r.patient_id INNER JOIN analyses a ON a.id=r.analyse_id
            INNER JOIN medecins m ON m.id=r.medecin_id WHERE r.id=?', [$id])->fetch();
        $initiales = implode(' ', array_map(fn ($mot) => mb_strtoupper(mb_substr($mot, 0, 1)) . '.', preg_split('/\s+/u', trim($row['patient'])) ?: []));
        return ['valide' => true, 'id' => $id, 'code' => self::formater($attendu), 'patient' => $initiales, 'analyse' => $row['analyse'],
            'medecin' => $row['medecin'], 'publieLe' => $row['publie_le']];
    }
}
