<?php
declare(strict_types=1);

/**
 * Gestion des utilisateurs (CRUD) et règles métier des comptes.
 *
 *  Back Office (administrateur) : créer, consulter, modifier, désactiver et supprimer un compte.
 *  Espace patient : consulter et modifier SON profil, changer son mot de passe, supprimer son compte.
 *
 *  Règles métier :
 *   - e-mail et identifiant uniques ; mots de passe hachés en bcrypt (jamais stockés en clair) ;
 *   - un administrateur ne peut ni supprimer, ni désactiver, ni rétrograder SON propre compte ;
 *   - il reste toujours au moins un administrateur actif ;
 *   - un compte qui possède des résultats médicaux n'est jamais supprimé (obligation de conservation du
 *     dossier) : il est désactivé, ce qui coupe immédiatement ses sessions ;
 *   - changer le mot de passe, le rôle ou désactiver un compte invalide ses sessions ouvertes
 *     (Comptes::session compare l'empreinte du mot de passe et le rôle à chaque requête).
 *  Toutes les saisies sont contrôlées ici (PHP) avec les mêmes règles que le JavaScript.
 */
final class Utilisateurs
{
    public const ROLES = ['user' => 'Patient', 'admin' => 'Administrateur'];

    public function __construct(private PDO $db) {}

    /* ================= Règles de saisie (partagées) ================= */

    public static function nom(mixed $valeur): string
    {
        $nom = preg_replace('/\s+/u', ' ', texte($valeur)) ?? '';
        exiger(longueur($nom) >= 2 && longueur($nom) <= 100, 'Le nom doit contenir entre 2 et 100 caractères.');
        exiger(preg_match("/^[\\p{L}' -]{2,100}$/u", $nom) === 1, 'Le nom ne doit contenir que des lettres, espaces, apostrophes ou tirets.');
        return $nom;
    }

    public static function email(mixed $valeur): string
    {
        $email = strtolower(texte($valeur));
        exiger($email !== '', 'L’adresse e-mail est obligatoire.');
        exiger(strlen($email) <= 150 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false, 'Adresse e-mail invalide (ex : nom@exemple.com).');
        return $email;
    }

    public static function telephone(mixed $valeur): string
    {
        $tel = preg_replace('/[\s.-]/', '', texte($valeur)) ?? '';
        exiger($tel === '' || preg_match('/^(?:(?:\+|00)216)?[2-9]\d{7}$/D', $tel) === 1, 'Numéro invalide : 8 chiffres, ex : 22 123 456 ou +216 22 123 456.');
        return $tel;
    }

    public static function identifiant(mixed $valeur): ?string
    {
        $id = strtolower(texte($valeur));
        if ($id === '') return null;
        exiger(preg_match('/^[a-z0-9._-]{3,30}$/D', $id) === 1, 'Identifiant : 3 à 30 caractères (lettres minuscules, chiffres, point, tiret, souligné).');
        return $id;
    }

    public static function motDePasse(mixed $valeur, mixed $confirmation): string
    {
        exiger(is_string($valeur) && $valeur !== '', 'Le mot de passe est obligatoire.');
        exiger(preg_match('/^\s|\s$/u', $valeur) !== 1, 'Le mot de passe ne doit ni commencer ni finir par un espace.');
        exiger(strlen($valeur) >= 8 && strlen($valeur) <= 72 && !str_contains($valeur, "\0"), 'Le mot de passe doit contenir entre 8 et 72 caractères.');
        exiger(preg_match('/[a-z]/i', $valeur) === 1 && preg_match('/\d/', $valeur) === 1, 'Le mot de passe doit contenir des lettres et des chiffres.');
        exiger($confirmation === $valeur, 'Les mots de passe ne correspondent pas.');
        return password_hash($valeur, PASSWORD_BCRYPT);
    }

    private static function role(mixed $valeur): string
    {
        exiger(is_string($valeur) && isset(self::ROLES[$valeur]), 'Choisissez un rôle valide.');
        return $valeur;
    }

    /* ================= Lecture ================= */

    /** GET /api/admin/utilisateurs?q=&role=&etat= */
    public function liste(string $recherche = '', string $role = '', string $etat = ''): array
    {
        exiger(longueur($recherche) <= 100, 'La recherche est limitée à 100 caractères.');
        exiger($role === '' || isset(self::ROLES[$role]), 'Rôle inconnu.');
        exiger(in_array($etat, ['', 'actif', 'inactif'], true), 'État inconnu.');
        $conditions = [];
        $params = [];
        if ($recherche !== '') {
            $like = '%' . strtr($recherche, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            $conditions[] = "(u.nom LIKE ? ESCAPE '!' OR u.email LIKE ? ESCAPE '!' OR u.identifiant LIKE ? ESCAPE '!' OR u.telephone LIKE ? ESCAPE '!')";
            array_push($params, $like, $like, $like, $like);
        }
        if ($role !== '') { $conditions[] = 'u.role = ?'; $params[] = $role; }
        if ($etat !== '') { $conditions[] = 'u.actif = ?'; $params[] = $etat === 'actif' ? 1 : 0; }
        $rows = sql($this->db, 'SELECT u.*, (SELECT COUNT(*) FROM resultats r WHERE r.patient_id = u.id) AS nb_resultats
                FROM utilisateurs u' . ($conditions ? ' WHERE ' . implode(' AND ', $conditions) : '') . ' ORDER BY u.role DESC, u.nom', $params)->fetchAll();
        return array_map([self::class, 'visible'], $rows);
    }

    /** GET /api/admin/utilisateurs/{id} */
    public function detail(int $id): array
    {
        $row = sql($this->db, 'SELECT u.*, (SELECT COUNT(*) FROM resultats r WHERE r.patient_id = u.id) AS nb_resultats
                FROM utilisateurs u WHERE u.id = ?', [$id])->fetch();
        exiger((bool) $row, 'Utilisateur introuvable.', 404);
        $u = self::visible($row);
        $u['resultats'] = array_map(fn (array $r) => ['id' => (int) $r['id'], 'titre' => $r['titre'], 'statut' => $r['statut'], 'creeLe' => $r['cree_le']],
            sql($this->db, 'SELECT id, titre, statut, cree_le FROM resultats WHERE patient_id = ? ORDER BY id DESC LIMIT 10', [$id])->fetchAll());
        return $u;
    }

    private static function visible(array $row): array
    {
        return ['id' => (int) $row['id'], 'nom' => $row['nom'], 'email' => $row['email'], 'identifiant' => $row['identifiant'],
            'telephone' => $row['telephone'], 'role' => $row['role'], 'roleLibelle' => self::ROLES[$row['role']] ?? $row['role'],
            'actif' => (bool) $row['actif'], 'nbResultats' => (int) ($row['nb_resultats'] ?? 0)];
    }

    /* ================= Écriture (administrateur) ================= */

    /** POST /api/admin/utilisateurs (Create) */
    public function creer(array $data): int
    {
        $nom = self::nom($data['nom'] ?? null);
        $email = self::email($data['email'] ?? null);
        $identifiant = self::identifiant($data['identifiant'] ?? null);
        $telephone = self::telephone($data['telephone'] ?? null);
        $role = self::role($data['role'] ?? null);
        $hash = self::motDePasse($data['motDePasse'] ?? null, $data['confirmation'] ?? null);
        $this->unicite($email, $identifiant, null);
        sql($this->db, 'INSERT INTO utilisateurs (nom,email,identifiant,telephone,role,actif,mot_de_passe) VALUES (?,?,?,?,?,1,?)',
            [$nom, $email, $identifiant, $telephone, $role, $hash]);
        return (int) $this->db->lastInsertId();
    }

    /** PUT /api/admin/utilisateurs/{id} (Update) ; mot de passe facultatif (réinitialisation) */
    public function modifier(int $id, array $data, int $admin): string
    {
        $actuel = sql($this->db, 'SELECT * FROM utilisateurs WHERE id = ?', [$id])->fetch();
        exiger((bool) $actuel, 'Utilisateur introuvable.', 404);
        $nom = self::nom($data['nom'] ?? null);
        $email = self::email($data['email'] ?? null);
        $identifiant = self::identifiant($data['identifiant'] ?? null);
        $telephone = self::telephone($data['telephone'] ?? null);
        $role = self::role($data['role'] ?? null);
        exiger(is_bool($data['actif'] ?? null), 'État du compte invalide.');
        $actif = $data['actif'];
        if ($id === $admin) {
            exiger($role === 'admin', 'Vous ne pouvez pas retirer votre propre rôle d’administrateur.', 409);
            exiger($actif, 'Vous ne pouvez pas désactiver votre propre compte.', 409);
        }
        if ($actuel['role'] === 'admin' && (bool) $actuel['actif'] && ($role !== 'admin' || !$actif)) $this->resteUnAdmin($id);
        if ($role === 'admin' && $actuel['role'] !== 'admin') {
            $nb = (int) sql($this->db, 'SELECT COUNT(*) FROM resultats WHERE patient_id = ?', [$id])->fetchColumn();
            exiger($nb === 0, 'Ce patient possède des résultats médicaux : créez plutôt un compte administrateur séparé.', 409);
        }
        $this->unicite($email, $identifiant, $id);
        $hash = $actuel['mot_de_passe'];
        $nouveau = $data['motDePasse'] ?? '';
        if ($nouveau !== '' && $nouveau !== null) $hash = self::motDePasse($nouveau, $data['confirmation'] ?? null);
        sql($this->db, 'UPDATE utilisateurs SET nom=?, email=?, identifiant=?, telephone=?, role=?, actif=?, mot_de_passe=? WHERE id=?',
            [$nom, $email, $identifiant, $telephone, $role, $actif ? 1 : 0, $hash, $id]);
        return $hash;
    }

    /** DELETE /api/admin/utilisateurs/{id} (Delete) */
    public function supprimer(int $id, int $admin): void
    {
        exiger($id !== $admin, 'Vous ne pouvez pas supprimer votre propre compte.', 409);
        $u = sql($this->db, 'SELECT * FROM utilisateurs WHERE id = ?', [$id])->fetch();
        exiger((bool) $u, 'Utilisateur introuvable.', 404);
        if ($u['role'] === 'admin' && (bool) $u['actif']) $this->resteUnAdmin($id);
        $signatures = (int) sql($this->db, 'SELECT COUNT(*) FROM resultats WHERE critique_confirme_par = ?', [$id])->fetchColumn();
        exiger($signatures === 0, 'Cet administrateur a confirmé des valeurs critiques (traçabilité) : désactivez-le plutôt que de le supprimer.', 409);
        $this->supprimerSansDossier($id);
    }

    /* ================= Espace patient : son propre compte ================= */

    /** PUT /api/compte : nom, e-mail, téléphone */
    public function modifierProfil(int $id, array $data): array
    {
        $nom = self::nom($data['nom'] ?? null);
        $email = self::email($data['email'] ?? null);
        $telephone = self::telephone($data['telephone'] ?? null);
        $actuel = sql($this->db, 'SELECT identifiant FROM utilisateurs WHERE id = ?', [$id])->fetch();
        exiger((bool) $actuel, 'Compte introuvable.', 404);
        $this->unicite($email, $actuel['identifiant'], $id);
        sql($this->db, 'UPDATE utilisateurs SET nom=?, email=?, telephone=? WHERE id=?', [$nom, $email, $telephone, $id]);
        return $this->detail($id);
    }

    /** POST /api/compte/mot-de-passe : l'ancien mot de passe est exigé */
    public function changerMotDePasse(int $id, array $data): string
    {
        $hashActuel = (string) sql($this->db, 'SELECT mot_de_passe FROM utilisateurs WHERE id = ?', [$id])->fetchColumn();
        exiger(is_string($data['actuel'] ?? null) && password_verify($data['actuel'], $hashActuel), 'Le mot de passe actuel est incorrect.', 403);
        exiger(($data['nouveau'] ?? null) !== $data['actuel'], 'Choisissez un mot de passe différent de l’actuel.');
        $hash = self::motDePasse($data['nouveau'] ?? null, $data['confirmation'] ?? null);
        sql($this->db, 'UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', [$hash, $id]);
        return $hash;
    }

    /** DELETE /api/compte : mot de passe exigé ; impossible si des résultats existent */
    public function supprimerSonCompte(int $id, array $data): void
    {
        $u = sql($this->db, 'SELECT role, mot_de_passe FROM utilisateurs WHERE id = ?', [$id])->fetch();
        exiger((bool) $u, 'Compte introuvable.', 404);
        exiger($u['role'] === 'user', 'Un administrateur se supprime depuis le Back Office par un autre administrateur.', 409);
        exiger(is_string($data['motDePasse'] ?? null) && password_verify($data['motDePasse'], $u['mot_de_passe']), 'Mot de passe incorrect.', 403);
        $this->supprimerSansDossier($id);
    }

    /* ================= Règles internes ================= */

    private function supprimerSansDossier(int $id): void
    {
        $nb = (int) sql($this->db, 'SELECT COUNT(*) FROM resultats WHERE patient_id = ?', [$id])->fetchColumn();
        exiger($nb === 0, "Ce compte possède $nb résultat(s) médical(aux) qui doivent être conservés : il ne peut pas être supprimé. "
            . 'Un administrateur peut le désactiver.', 409);
        transaction($this->db, function () use ($id) {
            sql($this->db, 'DELETE FROM notifications WHERE utilisateur_id = ?', [$id]);
            sql($this->db, 'DELETE FROM analyses WHERE patient_id = ? AND id NOT IN (SELECT analyse_id FROM resultats)', [$id]);
            sql($this->db, 'DELETE FROM utilisateurs WHERE id = ?', [$id]);
        });
    }

    private function resteUnAdmin(int $sauf): void
    {
        $autres = (int) sql($this->db, "SELECT COUNT(*) FROM utilisateurs WHERE role = 'admin' AND actif = 1 AND id <> ?", [$sauf])->fetchColumn();
        exiger($autres > 0, 'Il doit rester au moins un administrateur actif.', 409);
    }

    private function unicite(string $email, ?string $identifiant, ?int $sauf): void
    {
        $e = sql($this->db, 'SELECT id FROM utilisateurs WHERE email = ? AND id <> ?', [$email, $sauf ?? 0])->fetch();
        exiger(!$e, 'Cet e-mail est déjà utilisé par un autre compte.', 409);
        if ($identifiant !== null) {
            $i = sql($this->db, 'SELECT id FROM utilisateurs WHERE identifiant = ? AND id <> ?', [$identifiant, $sauf ?? 0])->fetch();
            exiger(!$i, 'Cet identifiant est déjà utilisé.', 409);
        }
    }
}
