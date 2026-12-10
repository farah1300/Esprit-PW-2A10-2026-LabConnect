# LabConnect

- `front/` : site patient (accueil, laboratoires, prise de rendez-vous, conseils)
- `back/`  : espace admin (login + dashboard) + API + serveur

## Lancer

    cd back
    npm install
    npm start

- Patient : http://localhost:3000
- Admin   : http://localhost:3000/admin   (par défaut admin / admin123)

## Changer le mot de passe admin

macOS / Linux :

    ADMIN_USER=monuser ADMIN_PASSWORD=monmotdepasse SECRET=une-longue-chaine npm start

Windows PowerShell :

    $env:ADMIN_USER="monuser"; $env:ADMIN_PASSWORD="monmotdepasse"; $env:SECRET="une-longue-chaine"; npm start

Les rendez-vous sont stockés dans `back/data/appointments.json`.

## Personnaliser le contenu

1. **Textes** : `front/index.html` (accueil), `front/conseil.html` (conseils), `front/connexion.html`.
   Les noms des laboratoires, adresses et numéros de téléphone sont des **exemples** à remplacer par les vrais.
2. **Images** (dans `front/images/`) :
   - `logo.png`, `favicon.png`, `apple-touch-icon.png` : logo LabConnect (fond transparent)
   - `slider1.jpg`, `slider2.jpg`, `slider3.jpg` : carrousel de l'accueil (1600x900)
   - `lab-1.jpg`, `lab-2.jpg`, `lab-3.jpg` : cartes des laboratoires (800x500)
   - `appointment-image.jpg` : section rendez-vous ; `conseil-image.jpg` : page conseils
3. **Couleurs et polices** : variables `:root` en haut de `front/css/labconnect.css`.
4. **Carte** : requête de l'iframe Google Maps dans `front/index.html`.
5. **Espace admin** : styles dans `back/admin/admin.css`, logique dans `back/admin/admin.js`.

Les listes « Laboratoire » et « Type d'examen » du formulaire de rendez-vous sont dans
`front/index.html` (balises `<select id="labo">` et `<select id="exam">`).

### Organisation des fichiers

- `front/css/tooplate-style.css` : structure de base du template.
- `front/css/labconnect.css` : thème LabConnect (couleurs, composants, responsive).
- `front/js/custom.js` : préloader, navigation, carrousel, smooth scroll et formulaire.
- `back/server.js` : API Express et protection de l'espace admin.
