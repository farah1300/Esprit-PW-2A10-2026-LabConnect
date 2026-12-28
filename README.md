# LabConnect v3 – Express + MySQL

Plateforme de rendez-vous pour laboratoires d'analyses médicales.

- `front/` : site patient (accueil, laboratoires + carte, catalogue d'analyses, réservation, espace patient, mot de passe oublié)
- `back/`  : API Express + back-office (`back/admin/`)
- Base de données : **MySQL / MariaDB, base `labconnect`** (plus de stockage JSON)

## Démarrage (XAMPP ou tout MySQL)

1. Démarrer MySQL (XAMPP : « Start » sur MySQL).
2. Dans `back/` :

        npm install
        npm run migrate:json     # UNE fois : importe vos anciens users/rendez-vous/labs JSON (voir plus bas)
        npm start

3. Patient : http://localhost:3000 · Admin : http://localhost:3000/admin

Par défaut : `DB_HOST=localhost`, `DB_USER=root`, mot de passe vide, `DB_NAME=labconnect`
(créée automatiquement). Toutes les variables : `back/.env.example`.
`back/sql/schema.sql` = même schéma, importable à la main dans phpMyAdmin (facultatif : le serveur crée/complète
les tables seul, sans jamais supprimer ni vider une table existante).

### Migration des anciennes données (`npm run migrate:json`)
À lancer **avant le premier démarrage** : importe `data/users.json` (mots de passe déjà hachés conservés, dont l'ancien admin),
`data/appointments.json` et `data/labs.json`. Rejouable sans doublons. Les anciens laboratoires n'avaient pas de prix :
leurs analyses sont importées à 10 DT (option `--default-price=`) et listées dans la console, à corriger dans Admin > Laboratoires.

## Tables (compatibles avec le module PHP « laboratoires »)

| Table | Rôle |
|---|---|
| `laboratoires`, `analyses`, `laboratoire_analyse` | **Mêmes noms/colonnes que le module PHP** (+ colonnes d'horaires structurés, créneau, capacité, domicile, actif). Le module PHP peut continuer à lire/écrire la même base. |
| `utilisateurs` | Comptes patients/admins (mot de passe scrypt salé, verrouillage, version de session) |
| `rendez_vous`, `rendez_vous_analyses` | **Chaque rendez-vous est enregistré ici**, avec ses analyses et prix figés au moment de la réservation |
| `reinitialisations_mdp` | Jetons « mot de passe oublié » (hachés SHA-256, 1 h, usage unique) |
| `journal_securite` | Journal d'audit (connexions, échecs, verrouillages, suppressions…) |

Intégrité : un laboratoire qui a des rendez-vous **ne peut pas être supprimé** (clé étrangère `RESTRICT`) → on le masque.
Réservation protégée contre la sur-réservation (transaction + verrou de ligne sur le laboratoire).

## Sécurité

- Requêtes SQL 100 % préparées (`?`) ; validation serveur de tous les champs ; échappement HTML côté client.
- Mots de passe : scrypt + sel ; politique 8+ caractères lettres/chiffres.
- **Verrouillage** du compte 15 min après 5 échecs + limitation de débit par IP ; tout est journalisé.
- **Sessions révocables** : changement/réinitialisation de mot de passe, désactivation ou changement de rôle déconnectent immédiatement les autres appareils.
- **Mot de passe oublié** : réponse identique que le compte existe ou non (pas d'énumération) ; jeton aléatoire 256 bits, seul son hash est stocké, valable 1 h, usage unique, invalidé après usage ; limites par IP et par e-mail.
  - E-mails : configurez `SMTP_*` (et `npm install nodemailer`). Sans SMTP, le lien s'affiche dans la console du serveur (développement).
  - Définissez `APP_URL` en production (sert à construire le lien).
- **Vérification de suppression** (back-office) : aperçu de l'impact (rendez-vous liés, à venir…), saisie obligatoire du mot **SUPPRIMER**, contrôlée aussi par le serveur (HTTP 400 sinon), refus (409) si des données liées l'interdisent, suppression journalisée. Annulation par le patient : confirmation avant validation.
- Cookies HttpOnly + SameSite (+ Secure en production), protection CSRF par contrôle d'origine, CSP stricte, `X-Frame-Options`, HSTS en production, upload d'images validé par signature (JPG/PNG/WEBP, 2 Mo), pas de secret dans le code (`SECRET` ou fichier généré).

## Intégration du module laboratoires

- Admin : **Laboratoires** (horaires, créneaux, capacité, domicile, coordonnées GPS, logo/photo, analyses + prix par laboratoire), **Analyses** (catalogue/catégories), exports CSV, statistiques (CA estimé, par labo/analyse), journal de sécurité.
- Patient : catalogue d'analyses avec **comparaison des prix**, filtres (analyse, prix max, ville), tri prix/distance, **carte Leaflet**, **« près de moi »** (position calculée dans le navigateur, jamais envoyée au serveur), fiche laboratoire avec tarifs.
- La réservation remplace le « panier » : on choisit 1 à 8 analyses d'un laboratoire, avec total estimé.
- Non repris du module PHP : export PDF (remplacé par CSV) et rôle `responsable_labo`.

## Tests

    cd back && npm test      # nécessite Node ≥ 22.5 (SQLite intégré) ; ne touche pas à votre base MySQL

Couvre l'API complète (réservations, conflits, courses simultanées, mot de passe oublié, verrouillage, suppressions, upload, sécurité).

## Personnaliser

Couleurs (palette du logo) : variables `:root` de `front/css/lc.css` et `back/admin/admin.css` · police Poppins auto-hébergée (`front/fonts/poppins`).
Coordonnées de contact : `front/js/lc.js` et `front/index.html` (valeurs d'exemple à remplacer).
`front/_legacy/` : anciens fichiers du template, inutilisés (supprimables).
