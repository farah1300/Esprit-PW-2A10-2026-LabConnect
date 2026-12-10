<?php
declare(strict_types=1);

/**
 * Notifications automatiques du patient lors de la validation et de la publication d'un résultat.
 * - Toujours : notification dans l'espace patient (cloche avec compteur de messages non lus).
 * - Facultatif : e-mail via mail() si LC_MAIL_ENABLED=1 (XAMPP doit disposer d'un serveur d'envoi,
 *   par exemple sendmail configuré). L'e-mail ne contient aucune donnée médicale.
 */
final class Notifications
{
    public static function creer(PDO $db, int $patient, ?int $resultat, string $type, string $message): void
    {
        sql($db, 'INSERT INTO notifications (utilisateur_id,resultat_id,type,message,cree_le) VALUES (?,?,?,?,?)',
            [$patient, $resultat, $type, mb_substr($message, 0, 250), date('Y-m-d H:i:s')]);
    }

    /** @return array{notifications: array<int, array<string, mixed>>, nonLues: int} */
    public static function liste(PDO $db, int $patient): array
    {
        $rows = sql($db, 'SELECT id, resultat_id, type, message, cree_le, lu_le FROM notifications WHERE utilisateur_id=? ORDER BY id DESC LIMIT 30', [$patient])->fetchAll();
        $nonLues = (int) sql($db, 'SELECT COUNT(*) FROM notifications WHERE utilisateur_id=? AND lu_le IS NULL', [$patient])->fetchColumn();
        return ['nonLues' => $nonLues, 'notifications' => array_map(fn (array $row) => [
            'id' => (int) $row['id'], 'resultatId' => $row['resultat_id'] === null ? null : (int) $row['resultat_id'],
            'type' => $row['type'], 'message' => $row['message'], 'date' => $row['cree_le'], 'lue' => $row['lu_le'] !== null,
        ], $rows)];
    }

    /** Marque une notification (ou toutes si $id est nul) comme lue : uniquement celles du patient connecté. */
    public static function marquerLues(PDO $db, int $patient, ?int $id): void
    {
        if ($id === null) {
            sql($db, 'UPDATE notifications SET lu_le=? WHERE utilisateur_id=? AND lu_le IS NULL', [date('Y-m-d H:i:s'), $patient]);
            return;
        }
        sql($db, 'UPDATE notifications SET lu_le=? WHERE id=? AND utilisateur_id=? AND lu_le IS NULL', [date('Y-m-d H:i:s'), $id, $patient]);
    }

    /** Envoie les e-mails en attente (appelé après validation de la transaction). Sans effet si l'option est désactivée. */
    public static function expedier(PDO $db): void
    {
        if (getenv('LC_MAIL_ENABLED') !== '1') return;
        $from = getenv('LC_MAIL_FROM') ?: 'no-reply@labconnect.local';
        if (preg_match('/^[^\s<>"\r\n]+@[^\s<>"\r\n]+$/D', $from) !== 1) return;
        $rows = sql($db, 'SELECT n.id, n.type, u.email FROM notifications n INNER JOIN utilisateurs u ON u.id=n.utilisateur_id
            WHERE n.email_envoye_le IS NULL AND n.cree_le >= ? ORDER BY n.id LIMIT 20', [date('Y-m-d H:i:s', time() - 3600)])->fetchAll();
        foreach ($rows as $row) {
            if (filter_var($row['email'], FILTER_VALIDATE_EMAIL) === false) continue;
            $sujet = $row['type'] === 'publication' ? 'LabConnect : votre résultat est disponible' : 'LabConnect : votre résultat a été validé';
            $corps = "Bonjour,\r\n\r\n" . ($row['type'] === 'publication'
                ? "Un de vos résultats d'analyse est disponible dans votre espace patient LabConnect.\r\n"
                : "Un de vos résultats d'analyse a été validé par le médecin. Il sera bientôt publié.\r\n")
                . "Connectez-vous pour le consulter. Aucune donnée médicale n'est envoyée par e-mail.\r\n";
            $envoye = @mail($row['email'], '=?UTF-8?B?' . base64_encode($sujet) . '?=', $corps,
                "From: $from\r\nContent-Type: text/plain; charset=UTF-8\r\nMIME-Version: 1.0");
            if ($envoye) sql($db, 'UPDATE notifications SET email_envoye_le=? WHERE id=?', [date('Y-m-d H:i:s'), (int) $row['id']]);
            else error_log('LabConnect: envoi e-mail impossible (notification ' . (int) $row['id'] . ')');
        }
    }
}
