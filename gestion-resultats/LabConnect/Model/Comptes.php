<?php
declare(strict_types=1);

final class Comptes
{
    /** Déconnexion automatique après 30 minutes sans activité. */
    public const INACTIVITE = 1800;

    public function __construct(private PDO $db) {}

    public function session(): ?array
    {
        $id = idValide($_SESSION['utilisateur'] ?? null);
        if (!$id) return null;
        // Expiration de la session après inactivité (poste partagé au laboratoire, ordinateur public…)
        if (time() - (int) ($_SESSION['activite'] ?? 0) > self::INACTIVITE) {
            unset($_SESSION['utilisateur'], $_SESSION['version'], $_SESSION['role'], $_SESSION['activite']);
            session_regenerate_id(true);
            return null;
        }
        $_SESSION['activite'] = time();
        $user = sql($this->db, 'SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', [$id])->fetch();
        if (!$user || !hash_equals(hash('sha256', $user['mot_de_passe']), $_SESSION['version'] ?? '') ||
            $user['role'] !== ($_SESSION['role'] ?? '')) {
            unset($_SESSION['utilisateur'], $_SESSION['version'], $_SESSION['role']);
            return null;
        }
        return self::visible($user);
    }

    public function connexion(array $input): array
    {
        $identifier = strtolower(texte($input['email'] ?? null));
        $password = $input['password'] ?? null;
        exiger($identifier !== '' && is_string($password) && $password !== '' && strlen($password) <= 256,
            'Saisissez votre identifiant et votre mot de passe.');
        $now = time();
        $attempts = array_values(array_filter($_SESSION['tentatives'] ?? [], fn ($time) => $time > $now - 600));
        exiger(count($attempts) < 5, 'Trop de tentatives. Réessayez dans 10 minutes.', 429);
        $user = sql($this->db, 'SELECT * FROM utilisateurs WHERE email = ? OR identifiant = ?', [$identifier, $identifier])->fetch();
        if (!$user || !password_verify($password, $user['mot_de_passe'])) {
            $_SESSION['tentatives'] = [...$attempts, $now];
            throw new ApplicationError('Identifiants incorrects.', 401);
        }
        exiger((bool) $user['actif'], 'Ce compte est désactivé.', 403);
        session_regenerate_id(true);
        unset($_SESSION['tentatives']);
        $_SESSION['utilisateur'] = (int) $user['id'];
        $_SESSION['version'] = hash('sha256', $user['mot_de_passe']);
        $_SESSION['role'] = $user['role'];
        $_SESSION['activite'] = time();
        return self::visible($user);
    }

    public function inscription(array $data): void
    {
        // Contrôle de saisie serveur : mêmes règles que js/validation.js (le client n'est jamais cru sur parole).
        $name = champ($data['name'] ?? null, 2, 100, 'Le nom');
        exiger(preg_match("/^[\\p{L}' -]{2,100}$/u", $name) === 1, 'Le nom ne doit contenir que des lettres, espaces, apostrophes ou tirets.');
        $email = strtolower(texte($data['email'] ?? null));
        $phone = preg_replace('/[\\s.-]/', '', texte($data['phone'] ?? null)) ?? '';
        $password = $data['password'] ?? '';
        exiger(strlen($email) <= 150 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false, 'Adresse e-mail invalide.');
        exiger($phone === '' || preg_match('/^(?:(?:\\+|00)216)?[2-9]\\d{7}$/D', $phone) === 1, 'Numéro de téléphone invalide : 8 chiffres, ex : 22 123 456.');
        exiger(($data['cgu'] ?? false) === true, 'Vous devez accepter les conditions d’utilisation.');
        exiger(is_string($password) && strlen($password) >= 8 && strlen($password) <= 72 && !str_contains($password, "\0") &&
            preg_match('/[a-z]/i', $password) === 1 && preg_match('/[0-9]/', $password) === 1,
            'Utilisez 8 à 72 caractères, avec une lettre et un chiffre.');
        exiger(is_string($password) && preg_match('/^\s|\s$/u', $password) !== 1, 'Le mot de passe ne doit ni commencer ni finir par un espace.');
        exiger(($data['confirmPassword'] ?? null) === $password, 'Les mots de passe ne correspondent pas.');
        $now = time();
        $essais = array_values(array_filter($_SESSION['inscriptions'] ?? [], fn ($time) => $time > $now - 600));
        exiger(count($essais) < 5, 'Trop de créations de compte. Réessayez dans 10 minutes.', 429);
        $_SESSION['inscriptions'] = [...$essais, $now];
        try {
            sql($this->db, 'INSERT INTO utilisateurs (nom,email,telephone,role,actif,mot_de_passe) VALUES (?,?,?,?,1,?)',
                [$name, $email, $phone, 'user', password_hash($password, PASSWORD_BCRYPT)]);
        } catch (PDOException $failure) {
            if ((string) $failure->getCode() === '23000') throw new ApplicationError('Cet e-mail est déjà utilisé.', 409);
            throw $failure;
        }
    }

    private static function visible(array $row): array
    {
        return ['id' => (int) $row['id'], 'name' => $row['nom'], 'email' => $row['email'],
            'phone' => $row['telephone'], 'role' => $row['role'], 'active' => (bool) $row['actif']];
    }
}
