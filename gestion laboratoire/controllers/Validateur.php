<?php
// Petites fonctions de validation partagees par les controleurs
class Validateur {

    // Date au format AAAA-MM-JJ qui existe vraiment (refuse 2026-02-31)
    public static function dateValide($texte) {
        $d = DateTime::createFromFormat('Y-m-d', $texte);
        return $d && $d->format('Y-m-d') === $texte;
    }

    public static function dateFuturOuAujourdhui($texte) {
        return self::dateValide($texte) && new DateTime($texte) >= new DateTime('today');
    }

    public static function dateNonFuture($texte) {
        return self::dateValide($texte) && new DateTime($texte) <= new DateTime('today');
    }

    // Longueur en caracteres (pas en octets, pour les accents)
    public static function longueur($texte) {
        return mb_strlen($texte, 'UTF-8');
    }

    public static function libelle($valeur) {
        return str_replace('_', ' ', $valeur);
    }
}
