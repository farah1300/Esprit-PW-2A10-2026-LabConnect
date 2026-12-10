<?php
declare(strict_types=1);

final class Paiements
{
    public function __construct(private PDO $db, private StripeTest $stripe) {}

    public function traiter(int $id, int $patient, string $action, array $carte = []): array
    {
        $row = $this->dossier($id, $patient);
        $centimes = (int) $row['montant_centimes'];
        exiger($centimes > 0, 'Les frais de ce résultat ne sont pas définis : contactez le laboratoire.', 409);
        $paiement = $this->etat($id);
        if ($paiement && $paiement['confirme_le'] !== null) return ['paid' => true, 'paiement' => 'payé'];
        if ($action === 'paiement-demo') {
            exiger(!$this->stripe->actif() && !$paiement, 'Ce dossier utilise Stripe test.', 409);
            self::verifierCarteTest($carte);
            return transaction($this->db, function () use ($id, $patient, $centimes) {
                $this->dossier($id, $patient, true);
                $current = $this->etat($id);
                exiger(!$current || $current['mode'] === 'demo', 'Ce dossier utilise Stripe test.', 409);
                if (!$current) sql($this->db,
                    "INSERT INTO paiements (resultat_id,montant_centimes,mode,confirme_le) VALUES (?,?,'demo',?)",
                    [$id, $centimes, date('Y-m-d H:i:s')]);
                return ['simulation' => true, 'paid' => true, 'paiement' => 'payé'];
            });
        }
        if (!$this->stripe->actif() && !$paiement) return ['simulation' => true, 'paiement' => 'à payer'];

        $expiration = null;
        if (!empty($paiement['session_stripe'])) {
            $session = $this->stripe->lire($paiement['session_stripe']);
            if ($this->enregistrer($id, $patient, $paiement, $session)) return ['paid' => true, 'paiement' => 'payé'];
            if ($action === 'synchroniser') return ['paiement' => 'à payer'];
            if (($session['status'] ?? '') === 'open') return $this->lien($session);
            exiger(($session['status'] ?? '') === 'expired', 'Le paiement de test est en cours de confirmation.', 409);
            $expiration = $paiement['reference_stripe'];
        }
        if ($action === 'synchroniser') return ['paiement' => 'à payer'];

        $paiement = transaction($this->db, function () use ($id, $patient, $centimes, $expiration) {
            $this->dossier($id, $patient, true);
            $current = $this->etat($id);
            if (!$current) {
                sql($this->db, "INSERT INTO paiements (resultat_id,montant_centimes,mode,reference_stripe) VALUES (?,?,'stripe_test',?)",
                    [$id, $centimes, bin2hex(random_bytes(20))]);
            } elseif ($expiration !== null && $current['reference_stripe'] === $expiration && $current['confirme_le'] === null) {
                sql($this->db, 'UPDATE paiements SET reference_stripe=?,session_stripe=NULL WHERE resultat_id=?',
                    [bin2hex(random_bytes(20)), $id]);
            }
            return $this->etat($id);
        });
        if ($paiement['confirme_le'] !== null) return ['paid' => true, 'paiement' => 'payé'];
        $session = !empty($paiement['session_stripe'])
            ? $this->stripe->lire($paiement['session_stripe'])
            : $this->stripe->creer($centimes, $paiement['reference_stripe']);
        if ($this->enregistrer($id, $patient, $paiement, $session)) return ['paid' => true, 'paiement' => 'payé'];
        return $this->lien($session);
    }

    private function dossier(int $id, int $patient, bool $lock = false): array
    {
        $row = sql($this->db, "SELECT montant_centimes FROM resultats WHERE id=? AND patient_id=? AND statut='publie'" .
            ($lock ? ' FOR UPDATE' : ''), [$id, $patient])->fetch();
        exiger((bool) $row, 'Résultat introuvable.', 404);
        return $row;
    }

    private function etat(int $id): array|false
    {
        return sql($this->db, 'SELECT * FROM paiements WHERE resultat_id=?', [$id])->fetch();
    }

    private function enregistrer(int $id, int $patient, array $paiement, array $session): bool
    {
        $sessionId = $session['id'] ?? '';
        exiger(is_string($sessionId) && preg_match('/^cs_test_[a-zA-Z0-9]+$/D', $sessionId) === 1 &&
            ($session['livemode'] ?? true) === false && ($session['currency'] ?? '') === 'eur' &&
            ($session['client_reference_id'] ?? '') === $paiement['reference_stripe'] &&
            ($session['amount_total'] ?? null) === (int) $paiement['montant_centimes'],
            'La session Stripe test est incohérente.', 502);
        return transaction($this->db, function () use ($id, $patient, $paiement, $session, $sessionId) {
            $this->dossier($id, $patient, true);
            $latest = $this->etat($id);
            exiger($latest && $latest['reference_stripe'] === $paiement['reference_stripe'] &&
                ($latest['session_stripe'] === null || $latest['session_stripe'] === $sessionId),
                'La session de paiement a changé. Réessayez.', 409);
            $confirmed = $latest['confirme_le'];
            if (($session['status'] ?? '') === 'complete' && ($session['payment_status'] ?? '') === 'paid') {
                $confirmed ??= date('Y-m-d H:i:s');
            }
            sql($this->db, 'UPDATE paiements SET session_stripe=?,confirme_le=? WHERE resultat_id=?', [$sessionId, $confirmed, $id]);
            return $confirmed !== null;
        });
    }

    private function lien(array $session): array
    {
        $url = $session['url'] ?? '';
        exiger(($session['status'] ?? '') === 'open' && is_string($url) &&
            str_starts_with($url, 'https://checkout.stripe.com/'), 'Le paiement de test est en attente.', 409);
        return ['url' => $url];
    }

    /** Cartes acceptées par la page de paiement (mode test : aucune vraie carte n'est utilisée). */
    public const CARTE_ACCEPTEE = '4242424242424242';
    public const CARTE_REFUSEE = '4000000000000002';

    /**
     * Contrôle serveur de la page de paiement (mêmes règles que public/js/front/paiement.js).
     * Aucune donnée de carte n'est enregistrée : elle sert uniquement à simuler l'acceptation ou le refus.
     */
    public static function verifierCarteTest(array $carte): void
    {
        $nom = texte($carte['nom'] ?? null);
        $numero = preg_replace('/[\s-]/', '', texte($carte['numero'] ?? null)) ?? '';
        $expiration = texte($carte['expiration'] ?? null);
        $cvc = texte($carte['cvc'] ?? null);
        exiger(preg_match("/^[\p{L}' -]{2,60}$/u", $nom) === 1, 'Saisissez le nom du titulaire (lettres uniquement).');
        exiger(preg_match('/^\d{16}$/D', $numero) === 1, 'Le numéro de carte doit contenir 16 chiffres.');
        // Formats acceptés : 12/28, 1/28, 12-28, 12/2028 (normalisés en MM/AA)
        $ok = preg_match('#^(\d{1,2})\s*[/\-. ]?\s*(\d{2}|\d{4})$#D', $expiration, $e) === 1 && (int) $e[1] >= 1 && (int) $e[1] <= 12;
        exiger($ok, 'Date d’expiration invalide : saisissez le mois et l’année, ex. 12/28.');
        $m = [null, sprintf('%02d', (int) $e[1]), substr($e[2], -2)];
        $finMois = mktime(23, 59, 59, (int) $m[1] + 1, 0, 2000 + (int) $m[2]);
        exiger($finMois >= time(), 'Cette carte est expirée.');
        exiger(preg_match('/^\d{3}$/D', $cvc) === 1, 'Le code de sécurité (CVC) doit contenir 3 chiffres.');
        exiger($numero !== self::CARTE_REFUSEE, 'Paiement refusé par la banque (carte de test refusée).', 402);
        exiger($numero === self::CARTE_ACCEPTEE, 'Mode test : utilisez la carte 4242 4242 4242 4242 (aucun débit réel).');
    }
}
