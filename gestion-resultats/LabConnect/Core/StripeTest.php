<?php
declare(strict_types=1);

final class StripeTest
{
    private string $secret;
    private string $portal;

    public function __construct()
    {
        $this->secret = getenv('LC_STRIPE_TEST_KEY') ?: '';
        $location = getenv('LC_APP_URL') ?: '';
        $this->portal = $location === '' ? '' : rtrim($location, '/') . '/index.php?route=%2Fresultats%2F';
    }

    public function actif(): bool
    {
        return preg_match('/^sk_test_[a-zA-Z0-9]+$/D', $this->secret) === 1 &&
            filter_var($this->portal, FILTER_VALIDATE_URL) !== false &&
            in_array(parse_url($this->portal, PHP_URL_SCHEME), ['https', 'http'], true);
    }

    public function creer(int $centimes, string $reference): array
    {
        return $this->requete('', [
            'mode' => 'payment',
            'payment_method_types' => ['card'],
            'client_reference_id' => $reference,
            'success_url' => $this->portal . '&retour=paiement',
            'cancel_url' => $this->portal,
            'line_items' => [['quantity' => 1, 'price_data' => [
                'currency' => 'eur', 'unit_amount' => $centimes,
                'product_data' => ['name' => 'LabConnect — Frais de démonstration'],
            ]]],
        ], $reference);
    }

    public function lire(string $id): array
    {
        return $this->requete('/' . rawurlencode($id));
    }

    private function requete(string $path, ?array $body = null, ?string $reference = null): array
    {
        exiger($this->actif() && function_exists('curl_init'), 'Stripe test est indisponible sur ce serveur.', 503);
        $curl = curl_init('https://api.stripe.com/v1/checkout/sessions' . $path);
        $headers = ['Authorization: Bearer ' . $this->secret];
        if ($body !== null) {
            $headers[] = 'Idempotency-Key: ' . $reference;
            $headers[] = 'Content-Type: application/x-www-form-urlencoded';
            curl_setopt($curl, CURLOPT_POSTFIELDS, http_build_query($body, '', '&', PHP_QUERY_RFC3986));
        }
        curl_setopt_array($curl, [CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        exiger($status >= 200 && $status < 300 && is_array($data), 'Stripe test est indisponible. Réessayez.', 502);
        return $data;
    }
}
