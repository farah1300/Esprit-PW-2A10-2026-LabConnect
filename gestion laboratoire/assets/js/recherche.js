// Controle de saisie des formulaires de recherche (aucun champ n'est obligatoire)
document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("formRecherche");
    if (!form) return;

    form.addEventListener("submit", function (e) {
        var ok = true;

        function verifier(champ, valide, message) {
            var span = document.getElementById("err_" + champ);
            if (span) span.textContent = valide ? "" : message;
            if (!valide) ok = false;
        }

        var mot = document.getElementById("mot");
        if (mot) {
            verifier("mot", mot.value.trim().length <= 100,
                     "Le mot-clé ne doit pas dépasser 100 caractères.");
        }

        if (!ok) e.preventDefault();
    });
});
