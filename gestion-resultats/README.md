# LabConnect – Laboratoire d’analyses médicales

Projet Web 2A (2026/2027). Application web d’un laboratoire d’analyses médicales, avec un **Front Office** pour les patients et un **Back Office** pour le personnel du laboratoire.

- **Technologies** : PHP 8.1+ (sans framework), MySQL/MariaDB via PDO, HTML/CSS, JavaScript natif (pas de bibliothèque de graphiques).
- **Architecture** : MVC avec un contrôleur frontal unique (`index.php`).
- **Mon module** : *Résultats d’analyses*, plus la *gestion des utilisateurs*.

> Données 100 % fictives. Les paiements sont simulés : aucune carte réelle, aucun débit.

---

## Sommaire

1. [Installation](#1-installation-xampp)
2. [Configuration](#2-configuration)
3. [Exécution et comptes de démonstration](#3-exécution-et-comptes-de-démonstration)
4. [Architecture MVC](#4-architecture-mvc)
5. [CRUD des utilisateurs](#5-crud-des-utilisateurs)
6. [Rôles et règles métier](#6-rôles-et-règles-métier)
7. [Sécurité, sessions et contrôle d’accès](#7-sécurité-sessions-et-contrôle-daccès)
8. [Contrôle et validation des saisies (PHP + JS)](#8-contrôle-et-validation-des-saisies-php--js)
9. [Fonctionnalités du module Résultats](#9-fonctionnalités-du-module-résultats)
10. [Routes](#10-routes)
11. [Scénario de démonstration](#11-scénario-de-démonstration)
12. [Git, GitHub et documents annexes](#12-git-github-et-documents-annexes)

---

## 1. Installation (XAMPP)

**Prérequis**
- XAMPP avec PHP **8.1 ou plus**, et les extensions `pdo_mysql` et `mbstring` (actives par défaut).
- Un navigateur récent : Chrome, Edge ou Firefox.

**Étapes**
1. Démarrer **Apache** et **MySQL** dans le panneau XAMPP.
2. Ouvrir <http://localhost/phpmyadmin/>, puis **Importer** → `LabConnect.sql`.
   - Le script crée la base `labconnect_resultats` avec ses tables et les données de démonstration.
   - Il peut être réimporté sans erreur.
3. Copier le dossier **`LabConnect`** dans `C:\xampp\htdocs\`.
   - Le fichier doit se trouver à `C:\xampp\htdocs\LabConnect\index.php`.
   - Supprimez d’abord une éventuelle ancienne copie de ce dossier.
4. Ouvrir <http://localhost/LabConnect/>.

**Base importée avec une ancienne version ?**
- `LabConnect_migration_paiement_obligatoire.sql` : donne des frais aux résultats à 0 €.
- `LabConnect_migration_partage.sql` : facultatif, car la table `partages` est créée automatiquement.
- Les autres fichiers `LabConnect_migration_*.sql` sont déjà inclus dans `LabConnect.sql`.

## 2. Configuration

Toute la configuration se trouve dans **`LabConnect/config/config.php`**.

| Constante | Valeur par défaut | Rôle |
|---|---|---|
| `DB_HOTE` / `DB_PORT` | `127.0.0.1` / `3306` | Serveur MySQL de XAMPP |
| `DB_UTILISATEUR` / `DB_MOT_DE_PASSE` | `root` / *(vide)* | Identifiants MySQL de XAMPP |
| `DB_NOM` | `labconnect_resultats` | Nom de la base |
| `APP_FUSEAU` | `Africa/Tunis` | Fuseau horaire des dates |
| `APP_SESSION` | `LABCONNECT_XAMPP` | Nom du cookie de session |
| `APP_CSP` | scripts locaux uniquement | Politique de sécurité du navigateur |

- Les identifiants MySQL peuvent aussi venir des variables d’environnement Apache : `LC_DB_HOST`, `LC_DB_PORT`, `LC_DB_USER` et `LC_DB_PASSWORD`.
- La durée d’inactivité avant déconnexion vaut **30 minutes**. Elle se règle avec `Comptes::INACTIVITE` dans `Model/Comptes.php`.
- Aucune clé externe n’est nécessaire. Stripe en mode test est facultatif : sans clé, le paiement de démonstration est utilisé.

## 3. Exécution et comptes de démonstration

Ouvrir <http://localhost/LabConnect/>. Une seule page de connexion sert à tous les comptes.

| Rôle | Identifiant | Mot de passe | Arrive sur |
|---|---|---|---|
| Administrateur | `admin@labconnect.tn` (ou `admin`) | `LabAdmin2026!` | Back Office (`/admin/`) |
| Patient | `patient.demo@example.test` | `LabPatient2026!` | Mes résultats (`/resultats/`) |

- Un visiteur peut créer un compte patient avec l’onglet « Créer un compte ».
- Le site vitrine reste accessible avec le lien « Découvrir le site » (`/accueil`).

## 4. Architecture MVC

```
LabConnect_XAMPP_Complet/            ← racine du dépôt Git
├── README.md                        ← ce fichier
├── LabConnect.sql                   ← base complète + données de démonstration
├── LabConnect_migration_*.sql       ← mises à jour d'une ancienne base
├── GRILLE_VALIDATION.md             ← chaque critère de la grille → où le trouver + comment le montrer
├── USAGE_IA.md                      ← transparence sur l'usage de l'IA générative
├── GIT_WORKFLOW.md                  ← branches, commits, fusions, Project Board
├── TACHES_GITHUB.md                 ← issues du GitHub Project Board
└── LabConnect/                      ← application (à copier dans htdocs)
    ├── index.php                    Contrôleur frontal : routage, session, CSRF, en-têtes de sécurité
    ├── config/config.php            Constantes + connexion PDO
    ├── Model/                       Accès aux données (requêtes préparées) et règles métier
    │   ├── Comptes.php              Connexion, inscription, session (empreinte, rôle, inactivité)
    │   ├── Utilisateurs.php         CRUD utilisateurs, profil, mot de passe, règles des rôles
    │   ├── Resultats.php            CRUD résultats, circuit de validation, statistiques
    │   ├── Qualite.php              Contrôle qualité (delta check, plausibilité) + priorités
    │   ├── Paiements.php            Paiement test (démo / Stripe test)
    │   ├── Partages.php             Partage temporaire d'un résultat avec un médecin
    │   ├── Notifications.php · Journal.php · Previsions.php · Verification.php
    ├── Controller/                  Reçoivent la requête, contrôlent l'accès, appellent le modèle
    │   ├── PageController.php       Choix et protection des pages (Front / Back)
    │   ├── AuthController.php       Connexion, inscription, déconnexion, session
    │   ├── UtilisateurController.php  CRUD utilisateurs (admin) + « Mon compte »
    │   ├── PatientController.php    API espace patient
    │   └── AdminController.php      API Back Office (résultats)
    ├── View/                        HTML uniquement (aucune requête SQL)
    │   ├── FrontOffice/             accueil, connexion, mes-resultats, evolution, carte, paiement, profil…
    │   └── BackOffice/              tableau-de-bord, resultats, circuit, utilisateurs, patients…
    ├── Core/                        Support.php (fonctions communes), Pdf.php, Qr.php, StripeTest.php
    └── public/                      CSS, JavaScript (front/, back/, commun/), images, polices
```

- **Cycle d’une requête** : `navigateur → index.php?route=… → Controller → Model (PDO) → View (HTML) ou JSON`.
- Les dossiers `config/`, `Model/`, `View/`, `Controller/` et `Core/` contiennent chacun un `.htaccess` avec `Require all denied`. Seuls `index.php` et `public/` sont accessibles depuis le navigateur.

## 5. CRUD des utilisateurs

**Back Office** : page **Utilisateurs** (`/admin/utilisateurs`), réservée à l’administrateur.

| Opération | Interface | API | Code |
|---|---|---|---|
| **Create** | « Nouvel utilisateur » : nom, e-mail, identifiant, téléphone, rôle, mot de passe + confirmation | `POST /api/admin/utilisateurs` | `Utilisateurs::creer()` |
| **Read** | Liste avec recherche, filtres rôle et état, compteurs, export CSV ; fiche détaillée (derniers résultats) | `GET /api/admin/utilisateurs` et `GET …/{id}` | `liste()`, `detail()` |
| **Update** | « Modifier » : informations, rôle, compte actif ou désactivé, réinitialisation facultative du mot de passe | `PUT /api/admin/utilisateurs/{id}` | `modifier()` |
| **Delete** | « Supprimer » avec confirmation et rappel des règles | `DELETE /api/admin/utilisateurs/{id}` | `supprimer()` |

**Espace patient** : page **Mon profil** (`/profil`).
- **Read** : voir ses informations.
- **Update** : modifier son nom, son e-mail et son téléphone, et changer son mot de passe (l’ancien mot de passe est exigé).
- **Delete** : supprimer son compte, après confirmation par mot de passe et case à cocher.

**Inscription** : un visiteur crée lui-même un compte patient (Create public, en 2 étapes).

## 6. Rôles et règles métier

**Deux rôles**
- `admin` (Administrateur) : accède au Back Office.
- `user` (Patient) : accède à l’espace patient.
- Le rôle est vérifié à chaque requête, côté serveur.

**Règles appliquées par le serveur** (`Model/Utilisateurs.php`)
- E-mail et identifiant **uniques**.
- Un administrateur ne peut **ni supprimer, ni désactiver, ni rétrograder son propre compte**.
- Il reste **toujours au moins un administrateur actif**.
- Un compte qui possède des **résultats médicaux n’est jamais supprimé** : le dossier médical doit être conservé, donc le compte se **désactive**.
- Un patient qui a des résultats ne peut pas devenir administrateur : il faut créer un compte administrateur séparé.
- Un administrateur qui a confirmé des valeurs critiques n’est pas supprimé, pour garder la traçabilité : on le désactive.
- Désactiver un compte, changer son mot de passe ou son rôle **coupe immédiatement ses sessions ouvertes**.

**Règles du module Résultats**
- Circuit **brouillon → validé → publié**.
- Une **valeur critique** non confirmée bloque la publication.
- Le **paiement est obligatoire** pour voir les valeurs et le PDF.
- Un patient ne voit **que ses propres** résultats publiés. Toute tentative sur le résultat d’un autre patient renvoie 403 et est inscrite au journal.

## 7. Sécurité, sessions et contrôle d’accès

| Mesure | Où |
|---|---|
| Mots de passe hachés avec **bcrypt** (`password_hash` / `password_verify`), jamais stockés en clair | `Model/Utilisateurs.php`, `Model/Comptes.php` |
| Session : cookie **HttpOnly**, **SameSite=Lax**, `use_strict_mode`, **régénération de l’identifiant** à la connexion et au changement de mot de passe | `index.php`, `Comptes::connexion()` |
| **Déconnexion automatique après 30 minutes d’inactivité**, avec retour à la connexion et un message | `Comptes::session()`, `public/js/commun/common.js` |
| Session invalidée si le mot de passe ou le rôle change, ou si le compte est désactivé (empreinte comparée à chaque requête) | `Comptes::session()` |
| Limitation des essais : 5 connexions échouées ou 5 inscriptions par 10 minutes | `Comptes.php` |
| **Jeton CSRF** obligatoire sur toute requête d’écriture (POST, PUT, DELETE) | `index.php` |
| **Protection des routes** : pages patient → connexion obligatoire ; pages `/admin/*` → rôle admin ; API `/api/admin/*` et `/api/resultats/admin/*` → 403 sinon | `PageController.php`, `index.php` |
| Requêtes **préparées** (PDO, sans émulation) et échappement HTML (`escape()`) | partout |
| En-têtes : **CSP** stricte (scripts locaux uniquement), `nosniff`, `no-store` | `index.php`, `config.php` |
| Dossiers non publics protégés par `.htaccess` | `config/`, `Model/`, `View/`, `Controller/`, `Core/` |

## 8. Contrôle et validation des saisies (PHP + JS)

- **Aucun attribut de validation HTML5** n’est utilisé (`required`, `pattern`, `min`, `type="email"`…). Les formulaires ont `novalidate`.
- **Côté client (JavaScript)** :
  - un message s’affiche **sous chaque champ** dès qu’on le quitte, puis se met à jour pendant la correction ;
  - les champs en erreur sont marqués avec `aria-invalid` ;
  - fichiers : `public/js/front/validation.js`, `custom.js`, `profil.js`, `paiement.js`, `public/js/back/utilisateurs.js`, `gestion.js`…
- **Côté serveur (PHP)** : les **mêmes règles** sont revérifiées dans les modèles, car le navigateur n’est jamais cru sur parole. Une erreur renvoie un JSON `{ "error": "…" }` avec le bon code HTTP (400, 403, 409…).
- **Exemples de règles**

| Champ | Règle |
|---|---|
| Nom | 2 à 100 lettres, espaces, apostrophes ou tirets |
| E-mail | format valide, 150 caractères au maximum |
| Téléphone | numéro tunisien de 8 chiffres, `+216` facultatif |
| Mot de passe | 8 à 72 caractères, lettres et chiffres, sans espace au début ni à la fin, confirmation identique |
| Carte de test | 16 chiffres, expiration future (`12/28`, `1/28`, `12/2028` acceptés), CVC à 3 chiffres |
| Résultat | valeurs numériques, intervalles cohérents, frais de 0,50 € à 1 000 € |
| Recherches | 100 caractères au maximum, caractères `< > { }` refusés |

## 9. Fonctionnalités du module Résultats

### Espace patient
- **Tableau de bord**
  - indicateurs et indice de suivi (normal = 100, hors norme = 40, critique = 0) ;
  - alertes intelligentes ;
  - calendrier de suivi, exportable en `.ics`.
- **Mes comptes rendus**
  - filtres, vues « cartes » et « chronologie », comparateur ;
  - détail avec jauges, mesure précédente, glossaire et questions au médecin ;
  - export CSV et impression.
- **Évolution** : courbes et **tendance à 90 jours** (régression linéaire).
- **Ma carte santé** : silhouette dont les organes sont colorés par les analyses, avec un **voyage dans le temps** et une projection.
- **Assistant résultats** : questions en français, à l’écrit ou à la voix. Il gère les synonymes et les fautes de frappe (distance de Levenshtein) et retient le contexte.
- **Paiement** sur une page dédiée (cartes de test), puis **PDF sécurisé** avec code HMAC et QR code, vérifiable sur `/verifier`.
- **Partage avec un médecin** : lien temporaire avec QR code, révocable et journalisé.
- **Accessibilité et confort** : recherche `Ctrl + K`, mode sombre, grand texte, notifications.

### Back Office
- **Tableau de bord** : indicateurs, file de travail actionnable, activité, graphiques, rapport CSV.
- **Résultats** : CRUD complet, éditeur en 3 étapes, modèles de bilans, valeur critique, corrections versionnées, actions groupées.
- **Circuit de validation** : Kanban en glisser-déposer, **contrôle qualité automatique** (delta check, plausibilité, cohérence), **score de priorité** et validation par lot.
- **Utilisateurs** (CRUD), **Patients**, **Paiements** et relances, **Statistiques** (globales et par résultat).
- **Journal d’audit** en ajout seul, filtrable et exportable.

## 10. Routes

| Page | Accès |
|---|---|
| `/` | Redirige selon la session : `/connexion`, `/resultats/` ou `/admin/` |
| `/accueil` · `/connexion` · `/conseil` · `/verifier` · `/partage&t=…` | Public |
| `/resultats/` · `/resultats/evolution` · `/resultats/carte` · `/resultats/paiement&id=…` · `/profil` | Patient connecté |
| `/admin/` · `/admin/resultats` · `/admin/circuit` · `/admin/utilisateurs` · `/admin/patients` · `/admin/paiements` · `/admin/statistiques` · `/admin/journal` | Administrateur |

API JSON (préfixe `/api/`) :
- `auth/*` : connexion et inscription ;
- `compte` : mon compte ;
- `admin/utilisateurs` : CRUD des utilisateurs ;
- `resultats/patient/*` et `resultats/admin/*`.

Le détail de chaque route se trouve dans `index.php`.

## 11. Scénario de démonstration

1. **Entrée** : ouvrir <http://localhost/LabConnect/>. La page de connexion s’affiche directement.
2. **Validation des saisies** : onglet « Créer un compte ». Les messages apparaissent sous les champs, et la force du mot de passe se calcule en direct.
3. **CRUD utilisateurs** : connexion admin → **Utilisateurs**.
   - Créer un patient, le consulter, le modifier, le désactiver, puis le supprimer.
   - Essayer de supprimer « Patient Démo » : refusé, car le compte a des résultats.
   - Essayer de supprimer son propre compte : bouton désactivé, et refus côté API.
4. **Sécurité** : se déconnecter, puis ouvrir `/admin/utilisateurs` → redirection vers la connexion. En patient, ouvrir `/admin/` → redirection également.
5. **Circuit de validation** : alerte « delta check » sur la glycémie (+112 %). Glisser « Bilan sanguin de décembre » vers Publiés : refusé tant que la valeur critique n’est pas confirmée.
6. **Patient** : tableau de bord, puis **Payer** avec `4242 4242 4242 4242`, expiration `12/28`, CVC `123`. Le PDF devient téléchargeable. Ensuite : **Ma carte santé** → Lecture, **Assistant** → « ma glycémie est-elle normale ? », **Mon profil** → changer le mot de passe.

## 12. Git, GitHub et documents annexes

| Document | Contenu |
|---|---|
| [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md) | Branches, format des commits, fusions, nom du dépôt |
| [`TACHES_GITHUB.md`](TACHES_GITHUB.md) | Issues à créer dans le GitHub Project Board |
| [`GRILLE_VALIDATION.md`](GRILLE_VALIDATION.md) | Chaque critère de la grille, avec l’endroit où le trouver et comment le démontrer |
| [`USAGE_IA.md`](USAGE_IA.md) | Usage de l’IA générative : ce qui a été généré, relu, testé et adapté |
