// Controle de saisie : planification, affectation et cloture des interventions
document.addEventListener("DOMContentLoaded", function () {

    function dateValide(texte) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
        if (!m) return null;
        var annee = parseInt(m[1], 10), mois = parseInt(m[2], 10) - 1, jour = parseInt(m[3], 10);
        var d = new Date(annee, mois, jour);
        if (d.getFullYear() !== annee || d.getMonth() !== mois || d.getDate() !== jour) return null;
        return d;
    }

    function aujourdhui() {
        var a = new Date();
        a.setHours(0, 0, 0, 0);
        return a;
    }

    function nouveauControle(form) {
        var etat = { ok: true };
        etat.verifier = function (champ, valide, message) {
            var span = form.querySelector("#err_" + champ);
            if (span) span.textContent = valide ? "" : message;
            if (!valide) etat.ok = false;
        };
        return etat;
    }

    // --- Planifier une maintenance ---
    var formPlan = document.getElementById("formPlanification");
    if (formPlan) {
        formPlan.addEventListener("submit", function (e) {
            var c = nouveauControle(formPlan);
            var description = document.getElementById("description").value.trim();

            c.verifier("id_equipement", document.getElementById("id_equipement").value !== "",
                       "Veuillez choisir un équipement.");
            c.verifier("description", description.length >= 5 && description.length <= 255,
                       "La description doit contenir entre 5 et 255 caractères.");

            var d = dateValide(document.getElementById("date_planifiee").value.trim());
            if (!d) {
                c.verifier("date_planifiee", false, "La date doit être valide, au format AAAA-MM-JJ.");
            } else {
                c.verifier("date_planifiee", d >= aujourdhui(),
                           "La date de maintenance doit être aujourd'hui ou dans le futur.");
            }
            c.verifier("urgence", document.getElementById("urgence").value !== "",
                       "Veuillez choisir une priorité.");

            if (!c.ok) e.preventDefault();
        });
    }

    // --- Affecter un technicien ---
    var formAff = document.getElementById("formAffectation");
    if (formAff) {
        formAff.addEventListener("submit", function (e) {
            var c = nouveauControle(formAff);
            c.verifier("id_technicien", document.getElementById("id_technicien").value !== "",
                       "Veuillez choisir un technicien.");

            var texte = document.getElementById("date_planifiee").value.trim();
            if (texte !== "") {
                var d = dateValide(texte);
                c.verifier("date_planifiee", d !== null && d >= aujourdhui(),
                           "La date doit être valide (AAAA-MM-JJ), aujourd'hui ou dans le futur.");
            } else {
                c.verifier("date_planifiee", true, "");
            }
            if (!c.ok) e.preventDefault();
        });
    }

    // --- Terminer l'intervention ---
    var formFin = document.getElementById("formTerminer");
    if (formFin) {
        formFin.addEventListener("submit", function (e) {
            var c = nouveauControle(formFin);
            var rapport = document.getElementById("rapport").value.trim();
            c.verifier("rapport", rapport.length >= 5 && rapport.length <= 255,
                       "Le rapport doit contenir entre 5 et 255 caractères.");
            if (!c.ok) e.preventDefault();
        });
    }
});
