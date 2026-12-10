<?php
declare(strict_types=1);

/**
 * Partage sécurisé d'un résultat avec un médecin (lien temporaire + QR code).
 *
 *  - Le patient choisit le destinataire et la durée (24 h, 3 jours ou 7 jours).
 *  - Le jeton (32 octets aléatoires) n'est affiché qu'une fois : la base ne garde que son empreinte SHA-256.
 *  - Le lien s'arrête à l'expiration ou dès que le patient le révoque.
 *  - Chaque création, révocation et consultation est inscrite dans le journal d'audit.
 *  - Seul un résultat publié ET réglé peut être partagé (paiement obligatoire).
 */
final class Partages
{
    public const DUREES = [24 => '24 heures', 72 => '3 jours', 168 => '7 jours'];
    private const MAX_ACTIFS = 5;

    public function __construct(private PDO $db)
    {
        self::assurerTable($db);
    }

    /** Crée la table si la base a été importée avant cette fonctionnalité (aucun import supplémentaire n'est nécessaire). */
    public static function assurerTable(PDO $db): void
    {
        static $fait = false;
        if ($fait || $db->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'mysql') return;
        $db->exec("CREATE TABLE IF NOT EXISTS partages (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            resultat_id INT UNSIGNED NOT NULL,
            patient_id INT UNSIGNED NOT NULL,
            jeton_hash CHAR(64) NOT NULL UNIQUE,
            destinataire VARCHAR(100) NOT NULL,
            cree_le DATETIME NOT NULL,
            expire_le DATETIME NOT NULL,
            revoque_le DATETIME NULL,
            consultations INT UNSIGNED NOT NULL DEFAULT 0,
            derniere_consultation DATETIME NULL,
            KEY partages_resultat (resultat_id, patient_id),
            FOREIGN KEY (resultat_id) REFERENCES resultats(id) ON DELETE CASCADE,
            FOREIGN KEY (patient_id) REFERENCES utilisateurs(id)
        ) ENGINE=InnoDB");
        $fait = true;
    }

    /** POST /api/resultats/patient/{id}/partager */
    public function creer(int $patient, int $resultat, array $data): array
    {
        $destinataire = trim(texte($data['destinataire'] ?? null));
        exiger(preg_match("/^[\\p{L}.' -]{2,100}$/u", $destinataire) === 1,
            'Indiquez le nom du médecin (2 à 100 lettres).');
        $duree = $data['duree'] ?? null;
        exiger(is_int($duree) && isset(self::DUREES[$duree]), 'Choisissez une durée de partage valide.');

        $row = sql($this->db, "SELECT r.titre, r.statut, p.confirme_le FROM resultats r
                LEFT JOIN paiements p ON p.resultat_id = r.id WHERE r.id = ? AND r.patient_id = ?", [$resultat, $patient])->fetch();
        exiger((bool) $row && $row['statut'] === 'publie', 'Résultat introuvable.', 404);
        exiger($row['confirme_le'] !== null, 'Réglez les frais du résultat avant de le partager.', 402);

        $maintenant = date('Y-m-d H:i:s');
        $actifs = (int) sql($this->db, 'SELECT COUNT(*) FROM partages WHERE resultat_id = ? AND revoque_le IS NULL AND expire_le > ?',
            [$resultat, $maintenant])->fetchColumn();
        exiger($actifs < self::MAX_ACTIFS, 'Vous avez déjà ' . self::MAX_ACTIFS . ' liens actifs pour ce résultat : révoquez-en un.', 409);

        $jeton = bin2hex(random_bytes(32));
        $expire = date('Y-m-d H:i:s', time() + $duree * 3600);
        sql($this->db, 'INSERT INTO partages (resultat_id, patient_id, jeton_hash, destinataire, cree_le, expire_le) VALUES (?,?,?,?,?,?)',
            [$resultat, $patient, hash('sha256', $jeton), $destinataire, $maintenant, $expire]);
        Journal::noter($this->db, $resultat, $patient, 'partage',
            ['note' => 'Lien de partage créé pour ' . $destinataire . ' (' . self::DUREES[$duree] . ')']);

        $url = Verification::baseUrl() . '/' . urlRoute('/partage') . '&t=' . $jeton;
        return ['url' => $url, 'expireLe' => $expire, 'destinataire' => $destinataire, 'qr' => self::qrLignes($url)];
    }

    /** GET /api/resultats/patient/partages : liens du patient (les 50 plus récents). */
    public function liste(int $patient): array
    {
        $maintenant = date('Y-m-d H:i:s');
        $rows = sql($this->db, 'SELECT s.*, r.titre FROM partages s INNER JOIN resultats r ON r.id = s.resultat_id
                WHERE s.patient_id = ? ORDER BY s.id DESC LIMIT 50', [$patient])->fetchAll();
        return array_map(fn (array $s) => [
            'id' => (int) $s['id'], 'resultatId' => (int) $s['resultat_id'], 'titre' => $s['titre'],
            'destinataire' => $s['destinataire'], 'creeLe' => $s['cree_le'], 'expireLe' => $s['expire_le'],
            'consultations' => (int) $s['consultations'], 'derniereConsultation' => $s['derniere_consultation'],
            'etat' => $s['revoque_le'] !== null ? 'revoque' : ($s['expire_le'] <= $maintenant ? 'expire' : 'actif'),
        ], $rows);
    }

    /** POST /api/resultats/patient/partages/{id}/revoquer */
    public function revoquer(int $patient, int $id): void
    {
        $row = sql($this->db, 'SELECT resultat_id, destinataire, revoque_le FROM partages WHERE id = ? AND patient_id = ?', [$id, $patient])->fetch();
        exiger((bool) $row, 'Lien de partage introuvable.', 404);
        if ($row['revoque_le'] !== null) return;
        sql($this->db, 'UPDATE partages SET revoque_le = ? WHERE id = ?', [date('Y-m-d H:i:s'), $id]);
        Journal::noter($this->db, (int) $row['resultat_id'], $patient, 'partage_revoque',
            ['note' => 'Lien de partage révoqué (' . $row['destinataire'] . ')']);
    }

    /**
     * Page publique /partage&t=… : renvoie le résultat en lecture seule ou un motif de refus.
     * Aucune session n'est créée ; le jeton est comparé par son empreinte.
     */
    public function consulter(string $jeton): array
    {
        if (preg_match('/^[0-9a-f]{64}$/D', $jeton) !== 1) return ['ok' => false, 'motif' => 'Lien de partage invalide.'];
        $s = sql($this->db, 'SELECT * FROM partages WHERE jeton_hash = ?', [hash('sha256', $jeton)])->fetch();
        if (!$s) return ['ok' => false, 'motif' => 'Lien de partage invalide.'];
        if ($s['revoque_le'] !== null) return ['ok' => false, 'motif' => 'Ce lien a été révoqué par le patient.'];
        if ($s['expire_le'] <= date('Y-m-d H:i:s')) return ['ok' => false, 'motif' => 'Ce lien a expiré le ' . date('d/m/Y à H:i', strtotime($s['expire_le'])) . '.'];

        $resultat = (new Resultats($this->db))->detail((int) $s['resultat_id'], (int) $s['patient_id']);
        sql($this->db, 'UPDATE partages SET consultations = consultations + 1, derniere_consultation = ? WHERE id = ?',
            [date('Y-m-d H:i:s'), (int) $s['id']]);
        Journal::noter($this->db, (int) $s['resultat_id'], null, 'partage_consulte',
            ['note' => 'Consultation par le lien partagé avec ' . $s['destinataire']]);
        // Uniquement ce dont le médecin a besoin (pas d'e-mail, pas de données de paiement).
        return ['ok' => true, 'destinataire' => $s['destinataire'], 'expireLe' => $s['expire_le'],
            'patient' => $resultat['patient'], 'titre' => $resultat['titre'], 'analyse' => $resultat['analyse'],
            'medecin' => $resultat['medecin'], 'dateAnalyse' => $resultat['dateAnalyse'], 'publieLe' => $resultat['publishedAt'],
            'compteRendu' => $resultat['compteRendu'] ?? '', 'valeurs' => $resultat['valeurs'] ?? []];
    }

    /** QR code du lien : une chaîne de 0/1 par ligne, dessinée en SVG côté navigateur. */
    public static function qrLignes(string $texte): array
    {
        try {
            return array_map(fn (array $ligne) => implode('', array_map(fn ($m) => $m ? '1' : '0', $ligne)), Qr::matrice($texte));
        } catch (Throwable) {
            return []; // adresse trop longue pour le QR code : le lien reste utilisable
        }
    }
}
