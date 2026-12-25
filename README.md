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

## Variables d'environnement

Copiez `.env.example` en `.env` (chargé automatiquement par `config/env.js`) ou définissez les variables dans votre shell.

Windows PowerShell :

```powershell
$env:ADMIN_USER="monuser"; $env:ADMIN_PASSWORD="monmotdepasse"; $env:SECRET="une-longue-chaine"; npm start
```
