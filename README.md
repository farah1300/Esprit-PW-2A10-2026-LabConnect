# LabConnect (Architecture MVC)

Application Node.js (Express 4 + MySQL2 + bcryptjs) structurée en architecture MVC :

- `server.js` : point d'entrée Express léger (middlewares, routeurs, démarrage)
- `config/` : configuration (`env.js`), connexion base de données (`database.js`), schéma & données de démonstration (`schema.js`)
- `controllers/` : contrôleurs par domaine (`AuthController.js`, `LabController.js`, `AppointmentController.js`, `AdminController.js`, `ViewController.js`)
- `models/` : modèles d'accès aux données MySQL/SQLite (`UserModel.js`, `LabModel.js`, `AnalyseModel.js`, `AppointmentModel.js`, `NotificationModel.js`, `AuthModel.js`, `StatsModel.js`)
- `middlewares/` : sécurité HTTP/CSRF, authentification, limitation de débit, validation d'upload, gestion d'erreurs
- `routes/` : routeurs Express (`labRoutes.js`, `authRoutes.js`, `appointmentRoutes.js`, `adminRoutes.js`, `viewRoutes.js`, `index.js`)
- `utils/` : règles métier pures (`domain.js`), hachage/signatures (`crypto.js`), envoi d'e-mails (`mailer.js`), helpers (`helpers.js`)
- `views/front/` : pages HTML patient
- `views/admin/` : pages HTML administration
- `public/assets/` : fichiers statiques (`css/`, `js/`, `images/`, `fonts/`, `vendor/`, `admin/`, `uploads/laboratoires/`, `_legacy/`)
- `sql/`, `data/`, `scripts/`, `uploads/ordonnances/`, `tests/`

## Lancer

```bash
npm install
npm start
```

- Patient : http://localhost:3000
- Admin   : http://localhost:3000/admin

Sous Windows, vous pouvez aussi double-cliquer sur `start.bat` (et `reset-admin.bat` pour réinitialiser le compte administrateur).

## Tests

```bash
npm test          # tests/api.test.js (SQLite en mémoire)
npm run test:rdv  # tests/rdv-integration.test.js
```

```bash
npm run test:labo # tests/laboratoires.test.js (panier + règles laboratoires)
```

## Module Laboratoires & Analyses (intégré)

Porté du module PHP vers l'architecture MVC Node du projet. Le CSS du template n'est pas modifié : les nouvelles pages réutilisent ses classes.

| Couche | Nouveaux fichiers | Fichiers complétés |
|---|---|---|
| Modèles | `PanierModel.js` | `LabModel.js`, `AnalyseModel.js` |
| Contrôleurs | `PanierController.js` | `AdminController.js`, `AppointmentController.js` |
| Routes | `panierRoutes.js` | `index.js`, `adminRoutes.js` |
| Vues / JS | `panier.html`, `lc-panier.js` | `analyses.html`, `laboratoire.html`, `admin/index.html`, `lc.js`, `lc-sidebar.js`, `lc-analyses.js`, `lc-labs.js`, `lc-booking.js`, `admin.js` |
| Base | tables `panier_analyses`, `historique_prix` | `laboratoires.version`, `analyses.a_jeun`, `analyses.actif` (ajoutées au démarrage) |

| Règle | Pourquoi | Où |
|---|---|---|
| Panier enregistré par patient, sans doublon, 8 analyses au maximum | limite d'un rendez-vous ; une analyse ne se fait pas deux fois sur un prélèvement | `PanierController`, clé primaire de `panier_analyses` |
| On réserve dans un laboratoire qui propose tout le panier | un seul déplacement, un seul prélèvement | `PanierModel.compareLabs` |
| Le panier se termine en rendez-vous ; les analyses réservées en sortent | pas de deuxième circuit de commande à côté des rendez-vous | `AppointmentController.createAppointment` |
| Tarif changé pendant la réservation : confirmation du nouveau total | le patient accepte le prix réel, relu en base | idem (`expectedTotal`) |
| Écart de tarif de plus de 50 % à confirmer | virgule mal placée (12 → 120) | `AdminController.updateLab` |
| Historique des tarifs | savoir quand et par qui un prix a changé | `LabModel.setLabAnalyses` |
| Deux admins sur le même laboratoire : le second est refusé | ne pas effacer le travail du premier | `LabModel.updateLab` (colonne `version`) |
| Un laboratoire actif propose au moins une analyse active | pas de fiche vide côté patient | `AdminController.parseAndValidateLab` |
| Une analyse peut être désactivée au lieu d'être supprimée | retrait réversible | `analyses.actif` |
| Désactiver un laboratoire signale ses rendez-vous à venir | prévenir les patients déjà engagés | `AdminController.updateLab` |

## Interface patient : thème clair

Tout le design patient est dans **un seul fichier**, `public/assets/css/lc-patient.css`, chargé en dernier par les 11 pages de `views/front`. Les autres CSS ne sont pas modifiés. L'admin ne charge pas ce fichier et garde son design sombre.

- **Changer une couleur** : modifier les variables `--pt-…` en haut du fichier.
- **Police** : Poppins uniquement (400, 500, 600, 700), hébergée dans `assets/fonts/poppins` (licence OFL). Aucun appel à Google Fonts côté patient, donc pas de changement de la Content Security Policy.
- **Revenir à l'ancien design** : retirer la ligne `lc-patient.css` des pages.
- **Effet du curseur** : `lc-cursor.js` donne la position du curseur à la carte survolée, `lc-patient.css` (section 16) dessine la lumière. Même principe que `admin.js`.
- **Autres scripts touchés** : `custom.js` (compteur du panier et carrousel sur l'accueil connecté) et `lc.js` (lien « Services » du menu).

## Variables d'environnement

Copiez `.env.example` en `.env` (chargé automatiquement par `config/env.js`) ou définissez les variables dans votre shell.

Windows PowerShell :

```powershell
$env:ADMIN_USER="monuser"; $env:ADMIN_PASSWORD="monmotdepasse"; $env:SECRET="une-longue-chaine"; npm start
```
