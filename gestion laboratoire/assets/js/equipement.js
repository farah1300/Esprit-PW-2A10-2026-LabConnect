document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("formEquipement");
    if (!form) return;

    // La date doit exister vraiment (refuse 2026-02-31)
    function dateValide(texte) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
        if (!m) return null;
        var annee = parseInt(m[1], 10), mois = parseInt(m[2], 10) - 1, jour = parseInt(m[3], 10);
        var d = new Date(annee, mois, jour);
        if (d.getFullYear() !== annee || d.getMonth() !== mois || d.getDate() !== jour) return null;
        return d;
    }

    form.addEventListener("submit", function (e) {
        var ok = true;

        function verifier(champ, valide, message) {
            document.getElementById("err_" + champ).textContent = valide ? "" : message;
            if (!valide) ok = false;
        }

        var reference = document.getElementById("reference").value.trim().toUpperCase();
        var nom = document.getElementById("nom").value.trim();
        var categorie = document.getElementById("categorie").value.trim();
        var localisation = document.getElementById("localisation").value.trim();
        var dateTexte = document.getElementById("date_acquisition").value.trim();
        var etat = document.getElementById("etat").value;
        var description = document.getElementById("description").value.trim();

        verifier("reference", /^[A-Z0-9-]{3,30}$/.test(reference),
                 "La référence doit contenir 3 à 30 lettres, chiffres ou tirets (ex: EQ-007).");
        verifier("nom", nom.length >= 3 && nom.length <= 100,
                 "Le nom doit contenir entre 3 et 100 caractères.");
        verifier("categorie", categorie.length >= 3 && categorie.length <= 50,
                 "La catégorie doit contenir entre 3 et 50 caractères.");
        verifier("localisation", localisation.length >= 3 && localisation.length <= 100,
                 "La localisation doit contenir entre 3 et 100 caractères.");

        var d = dateValide(dateTexte);
        if (!d) {
            verifier("date_acquisition", false, "La date doit être valide, au format AAAA-MM-JJ.");
        } else {
            var aujourdhui = new Date();
            aujourdhui.setHours(0, 0, 0, 0);
            verifier("date_acquisition", d <= aujourdhui, "La date d'acquisition ne peut pas être dans le futur.");
        }

        verifier("etat", etat !== "", "Veuillez choisir un état.");
        verifier("description", description.length <= 255, "La description ne doit pas dépasser 255 caractères.");

        if (!ok) e.preventDefault();
    });
});
