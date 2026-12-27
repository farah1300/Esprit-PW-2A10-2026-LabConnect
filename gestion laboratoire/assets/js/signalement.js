document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("formSignalement");
    if (!form) return;

    form.addEventListener("submit", function (e) {
        var ok = true;

        function verifier(champ, valide, message) {
            document.getElementById("err_" + champ).textContent = valide ? "" : message;
            if (!valide) ok = false;
        }

        var equipement = document.getElementById("id_equipement").value;
        var description = document.getElementById("description").value.trim();
        var urgence = document.getElementById("urgence").value;

        verifier("id_equipement", equipement !== "", "Veuillez choisir un équipement.");
        verifier("description", description.length >= 10 && description.length <= 255,
                 "Décrivez la panne en 10 à 255 caractères.");
        verifier("urgence", urgence !== "", "Veuillez choisir un niveau d'urgence.");

        if (!ok) e.preventDefault();
    });
});
