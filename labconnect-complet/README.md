# LabConnect (Architecture MVC)

Application Node.js (Express 4 + MySQL2 + bcryptjs) structurée en architecture MVC :

- `server.js` : point d'entrée Express léger (middlewares, routeurs, démarrage)
- `config/` : configuration (`env.js`), connexion base de données (`database.js`), schéma & données de démonstration (`schema.js`)
- `controllers/` : contrôleurs par domaine (`AuthController.js`, `LabController.js`, `PanierController.js`, `AppointmentController.js`, `ResultatController.js`, `ResultatAdminController.js`, `AdminController.js`, `ViewController.js`)
- `models/` : modèles d'accès aux données MySQL/SQLite (`UserModel.js`, `LabModel.js`, `AnalyseModel.js`, `AppointmentModel.js`, `NotificationModel.js`, `AuthModel.js`, `StatsModel.js`, `PanierModel.js`, `ResultatModel.js`, `PaiementModel.js`, `PartageModel.js`)
- `middlewares/` : sécurité HTTP/CSRF, authentification, limitation de débit, validation d'upload, gestion d'erreurs
- `routes/` : routeurs Express (`labRoutes.js`, `authRoutes.js`, `appointmentRoutes.js`, `panierRoutes.js`, `resultatRoutes.js`, `adminRoutes.js`, `viewRoutes.js`, `index.js`)
- `utils/` : règles métier pures (`domain.js`, `valeurs.js`), PDF et QR code (`pdf.js`, `qr.js`, `authenticite.js`), hachage/signatures (`crypto.js`), envoi d'e-mails (`mailer.js`), helpers (`helpers.js`)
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

## Données de démonstration

```bash
npm run demo
```

Ajoute un patient fictif avec des résultats à chaque étape : `patient.demo@example.com` / `Patient@2026`. À ne pas utiliser sur un site public.

## Tests

```bash
npm test          # tests/api.test.js (SQLite en mémoire)
npm run test:rdv  # tests/rdv-integration.test.js
npm run test:labo # tests/laboratoires.test.js (panier + règles laboratoires)
npm run test:resultats # tests/resultats.test.js (résultats, paiement, PDF, partage)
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

## Module Résultats & Paiements (intégré)
Porté du module PHP vers l'architecture MVC Node du projet. Les comptes, les rendez-vous, les analyses, les notifications et le journal existants sont réutilisés : aucune table ni aucun écran en double.

| Couche | Fichiers |
|---|---|
| Modèles | `ResultatModel.js`, `PaiementModel.js`, `PartageModel.js`, `MedecinModel.js` |
| Contrôleurs | `ResultatController.js` (patient, public), `ResultatAdminController.js` |
| Routes | `resultatRoutes.js`, `adminRoutes.js` |
| Vues patient | `resultats.html` (liste, comparaison, détail), `suivi.html`, `paiement.html`, `evolution.html`, `carte.html`, `partage.html`, `verifier.html` |
| Vue admin | sections « Résultats » (dossiers, circuit, par patient, statistiques) et « Paiements », et bloc « Résultats & paiements » de la Vue d’ensemble, dans `admin/index.html` |
| Scripts admin | `admin-resultats.js` (dossiers, saisie, actions groupées, paiements), `admin-circuit.js` (glisser-déposer), `admin-synthese.js` (Vue d’ensemble, par patient), `admin-dossier.js` (dossier complet d’un patient), `admin-medecins.js` (médecins), `admin-statistiques.js` |
| Scripts patient | `lc-resultats-commun.js` : menu, glossaire, indice, calendrier des contrôles et jauge, partagés par toutes les pages et par l’assistant |
| Statistiques | `StatsModel.js` : filtres, résultats (filtres, délai, taux hors norme, état des valeurs, paramètres hors norme, critiques, mois, médecins) et paiements (encaissé, à encaisser, à facturer, recouvrement, moyenne, encaissements par mois), export CSV |
| Base | `medecins`, `resultats`, `valeurs_resultat`, `corrections_resultat`, `paiements`, `partages_resultat` |

Circuit : rendez-vous confirmé et passé → brouillon → validé → publié → payé.

| Règle | Où |
|---|---|
| Un seul résultat par analyse d'un rendez-vous, seulement si le rendez-vous est confirmé et sa date arrivée | `ResultatModel.creer`, clé unique `uq_resultat_analyse` |
| Nouveau résultat propose les prélèvements en attente et toutes les analyses actives du menu Analyses, avec les laboratoires actifs du menu Laboratoires (ceux qui proposent l’analyse en premier) ; pour ces dernières, un rendez-vous confirmé est créé avec le résultat | `ResultatModel.verifierPrelevement` |
| Le laboratoire se change dans le formulaire du résultat tant qu’il n’est pas publié ; le rendez-vous est mis à jour, sauf si un autre résultat en dépend | `ResultatModel.changerLabo` |
| Le patient, le laboratoire et la date viennent du rendez-vous ; les frais proposés sont le prix de l'analyse | `ResultatModel.analysesEnAttente` |
| Modifier un brouillon ou un résultat validé redemande la validation | `ResultatModel.modifier` |
| Un résultat publié ne change que par une correction validée, puis publiée | table `corrections_resultat` |
| Une valeur critique doit être confirmée avant la publication | `ResultatModel.publier` |
| Ordre de traitement : critique à confirmer (+100), alerte haute (+50) ou moyenne (+20), valeur hors norme (+10), attente (+3 par jour) | `valeurs.js`, `priorite` |
| Validation groupée : jamais pour un dossier avec une alerte haute ; publication groupée : jamais pour une valeur critique non confirmée | `admin-resultats.js`, `BULK` |
| Le compte rendu proposé et l’état affiché pendant la saisie sont calculés par le serveur, sans rien enregistrer | `valeurs.js`, `compteRendu` |
| Prochain contrôle conseillé : 2 semaines (critique), 3 mois (hors norme ou tendance en alerte), 12 mois sinon ; indicatif | `lc-resultats-commun.js`, `planSuivi` |
| Les valeurs, le compte rendu, le PDF et le partage sont bloqués avant le paiement | `ResultatModel.detail` (contrôle serveur) |
| Frais en dinars, de 0,50 à 1 000 DT. Paiement de démonstration : rien n'est débité, aucune donnée de carte n'est enregistrée. Carte de test 4242 4242 4242 4242 (refus : 4000 0000 0000 0002) | `PaiementModel` |
| Le prix se change dans Paiements (« Voir ») tant que le résultat n’est pas payé ; le patient est prévenu si le résultat est publié | `PaiementModel.changerMontant` |
| Un rendez-vous qui a un résultat ne peut plus être déplacé, annulé ni supprimé | `AppointmentController`, `AdminController` |
| Le PDF contient un code d'authenticité et un QR code ; une correction invalide l'ancien PDF | `authenticite.js`, `verifier.html` |
| Lien de partage de 24 h, 3 jours ou 7 jours, révocable ; seule l'empreinte du jeton est enregistrée | `PartageModel` |

La tendance à 90 jours est une régression linéaire indicative, sans valeur de diagnostic.


## Interface patient : thème clair

Tout le design patient est dans **un seul fichier**, `public/assets/css/lc-patient.css`, chargé en dernier par les 11 pages de `views/front`. Les autres CSS ne sont pas modifiés. L'admin ne charge pas ce fichier et garde son design sombre.

Pages sombres : l’espace patient (`compte.html`, `rendez-vous.html`) et les pages Résultats (`resultats`, `paiement`, `evolution`, `carte`, `partage`, `verifier`) portent la classe `patient-theme` et chargent `patient-theme.css`, qui reprend le design de l’admin. `lc-resultats.css` utilise ses variables : une couleur changée dans `patient-theme.css` change partout. Ces pages chargent les polices Instrument Serif et Inter Tight depuis Google Fonts.

- **Changer une couleur** : modifier les variables `--pt-…` en haut du fichier.
- **Police** : Poppins uniquement (400, 500, 600, 700), hébergée dans `assets/fonts/poppins` (licence OFL). Aucun appel à Google Fonts sur les pages claires.
- **Revenir à l'ancien design** : retirer la ligne `lc-patient.css` des pages.
- **Effet du curseur** : `lc-cursor.js` donne la position du curseur à la carte survolée, `lc-patient.css` (section 16) dessine la lumière. Même principe que `admin.js`.
- **Autres scripts touchés** : `custom.js` (compteur du panier et carrousel sur l'accueil connecté) et `lc.js` (lien « Services » du menu).

## Variables d'environnement

Sans variable `SECRET`, une clé est créée au premier démarrage dans `data/.secret` (non versionné) : les sessions et les codes des PDF restent valables après un redémarrage.

Copiez `.env.example` en `.env` (chargé automatiquement par `config/env.js`) ou définissez les variables dans votre shell.

Windows PowerShell :

```powershell
$env:ADMIN_USER="monuser"; $env:ADMIN_PASSWORD="monmotdepasse"; $env:SECRET="une-longue-chaine"; npm start
```
