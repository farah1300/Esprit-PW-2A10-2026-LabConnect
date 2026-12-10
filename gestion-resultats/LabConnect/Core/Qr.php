<?php
declare(strict_types=1);

/**
 * Générateur de QR Code en PHP pur (aucune bibliothèque, fonctionne hors ligne dans XAMPP).
 * Mode octets (UTF-8), niveau de correction M, versions 1 à 10 (jusqu'à 213 octets).
 * Sert à signer visuellement le PDF : le QR code pointe vers la page de vérification.
 */
final class Qr
{
    /** Niveau M : version => [octets de correction par bloc, [[nombre de blocs, octets de données par bloc], ...]] */
    private const BLOCS = [
        1 => [10, [[1, 16]]], 2 => [16, [[1, 28]]], 3 => [26, [[1, 44]]], 4 => [18, [[2, 32]]],
        5 => [24, [[2, 43]]], 6 => [16, [[4, 27]]], 7 => [18, [[4, 31]]], 8 => [22, [[2, 38], [2, 39]]],
        9 => [22, [[3, 36], [2, 37]]], 10 => [26, [[4, 43], [1, 44]]],
    ];
    private const ALIGNEMENT = [
        1 => [], 2 => [6, 18], 3 => [6, 22], 4 => [6, 26], 5 => [6, 30], 6 => [6, 34],
        7 => [6, 22, 38], 8 => [6, 24, 42], 9 => [6, 26, 46], 10 => [6, 28, 50],
    ];

    /** @return bool[][] matrice [ligne][colonne], true = module sombre */
    public static function matrice(string $texte): array
    {
        $octets = array_values(unpack('C*', $texte) ?: []);
        $version = self::choisirVersion(count($octets));
        $donnees = self::codewords($octets, $version);
        $tous = self::entrelacer($donnees, $version);
        $taille = 17 + 4 * $version;

        $modules = array_fill(0, $taille, array_fill(0, $taille, false));
        $fonction = array_fill(0, $taille, array_fill(0, $taille, false));
        self::dessinerFonctions($modules, $fonction, $version, $taille);
        self::placerDonnees($modules, $fonction, $tous, $taille);

        $meilleur = null;
        $meilleurScore = PHP_INT_MAX;
        for ($masque = 0; $masque < 8; $masque++) {
            $essai = $modules;
            self::appliquerMasque($essai, $fonction, $masque, $taille);
            self::dessinerFormat($essai, $masque, $taille);
            $score = self::penalite($essai, $taille);
            if ($score < $meilleurScore) {
                $meilleurScore = $score;
                $meilleur = $essai;
            }
        }
        return $meilleur;
    }

    private static function choisirVersion(int $longueur): int
    {
        foreach (self::BLOCS as $version => [, $groupes]) {
            $capacite = 0;
            foreach ($groupes as [$nombre, $donnees]) $capacite += $nombre * $donnees;
            $bitsCompteur = $version <= 9 ? 8 : 16;
            if (4 + $bitsCompteur + 8 * $longueur <= $capacite * 8) return $version;
        }
        throw new InvalidArgumentException('Texte trop long pour le QR code.');
    }

    /** @return int[] octets de données (avec bourrage) */
    private static function codewords(array $octets, int $version): array
    {
        $capacite = 0;
        foreach (self::BLOCS[$version][1] as [$nombre, $donnees]) $capacite += $nombre * $donnees;
        $bits = [];
        $ajouter = function (int $valeur, int $nb) use (&$bits): void {
            for ($i = $nb - 1; $i >= 0; $i--) $bits[] = ($valeur >> $i) & 1;
        };
        $ajouter(0b0100, 4);
        $ajouter(count($octets), $version <= 9 ? 8 : 16);
        foreach ($octets as $octet) $ajouter($octet, 8);
        $ajouter(0, min(4, $capacite * 8 - count($bits)));
        while (count($bits) % 8 !== 0) $bits[] = 0;
        $mots = [];
        foreach (array_chunk($bits, 8) as $groupe) $mots[] = bindec(implode('', $groupe));
        for ($pad = 0xEC; count($mots) < $capacite; $pad ^= 0xEC ^ 0x11) $mots[] = $pad;
        return $mots;
    }

    /** Découpe en blocs, ajoute la correction d'erreurs Reed-Solomon et entrelace les octets. */
    private static function entrelacer(array $mots, int $version): array
    {
        [$ecParBloc, $groupes] = self::BLOCS[$version];
        $blocs = [];
        $position = 0;
        foreach ($groupes as [$nombre, $donnees]) {
            for ($i = 0; $i < $nombre; $i++) {
                $blocs[] = array_slice($mots, $position, $donnees);
                $position += $donnees;
            }
        }
        $diviseur = self::diviseur($ecParBloc);
        $corrections = array_map(fn (array $bloc) => self::reste($bloc, $diviseur), $blocs);
        $resultat = [];
        $max = max(array_map('count', $blocs));
        for ($i = 0; $i < $max; $i++) {
            foreach ($blocs as $bloc) if (isset($bloc[$i])) $resultat[] = $bloc[$i];
        }
        for ($i = 0; $i < $ecParBloc; $i++) {
            foreach ($corrections as $correction) $resultat[] = $correction[$i];
        }
        return $resultat;
    }

    private static function multiplier(int $x, int $y): int
    {
        $z = 0;
        for ($i = 7; $i >= 0; $i--) {
            $z = ($z << 1) ^ (($z >> 7) * 0x11D);
            $z ^= (($y >> $i) & 1) * $x;
        }
        return $z;
    }

    private static function diviseur(int $degre): array
    {
        $resultat = array_fill(0, $degre, 0);
        $resultat[$degre - 1] = 1;
        $racine = 1;
        for ($i = 0; $i < $degre; $i++) {
            for ($j = 0; $j < $degre; $j++) {
                $resultat[$j] = self::multiplier($resultat[$j], $racine);
                if ($j + 1 < $degre) $resultat[$j] ^= $resultat[$j + 1];
            }
            $racine = self::multiplier($racine, 0x02);
        }
        return $resultat;
    }

    private static function reste(array $donnees, array $diviseur): array
    {
        $resultat = array_fill(0, count($diviseur), 0);
        foreach ($donnees as $octet) {
            $facteur = $octet ^ array_shift($resultat);
            $resultat[] = 0;
            foreach ($diviseur as $i => $coefficient) $resultat[$i] ^= self::multiplier($coefficient, $facteur);
        }
        return $resultat;
    }

    private static function fixer(array &$modules, array &$fonction, int $x, int $y, bool $sombre): void
    {
        $modules[$y][$x] = $sombre;
        $fonction[$y][$x] = true;
    }

    private static function dessinerFonctions(array &$modules, array &$fonction, int $version, int $taille): void
    {
        for ($i = 0; $i < $taille; $i++) {
            self::fixer($modules, $fonction, 6, $i, $i % 2 === 0);
            self::fixer($modules, $fonction, $i, 6, $i % 2 === 0);
        }
        foreach ([[3, 3], [$taille - 4, 3], [3, $taille - 4]] as [$cx, $cy]) {
            for ($dy = -4; $dy <= 4; $dy++) {
                for ($dx = -4; $dx <= 4; $dx++) {
                    $x = $cx + $dx;
                    $y = $cy + $dy;
                    if ($x < 0 || $x >= $taille || $y < 0 || $y >= $taille) continue;
                    $distance = max(abs($dx), abs($dy));
                    self::fixer($modules, $fonction, $x, $y, $distance !== 2 && $distance !== 4);
                }
            }
        }
        $positions = self::ALIGNEMENT[$version];
        $dernier = count($positions) - 1;
        foreach ($positions as $i => $px) {
            foreach ($positions as $j => $py) {
                if (($i === 0 && $j === 0) || ($i === 0 && $j === $dernier) || ($i === $dernier && $j === 0)) continue;
                for ($dy = -2; $dy <= 2; $dy++) {
                    for ($dx = -2; $dx <= 2; $dx++) {
                        self::fixer($modules, $fonction, $px + $dx, $py + $dy, max(abs($dx), abs($dy)) !== 1);
                    }
                }
            }
        }
        self::dessinerFormat($modules, 0, $taille, $fonction);
        if ($version >= 7) {
            $reste = $version;
            for ($i = 0; $i < 12; $i++) $reste = ($reste << 1) ^ (($reste >> 11) * 0x1F25);
            $bits = ($version << 12) | $reste;
            for ($i = 0; $i < 18; $i++) {
                $bit = (($bits >> $i) & 1) === 1;
                $a = $taille - 11 + $i % 3;
                $b = intdiv($i, 3);
                self::fixer($modules, $fonction, $a, $b, $bit);
                self::fixer($modules, $fonction, $b, $a, $bit);
            }
        }
    }

    /** Écrit les bits de format (niveau M + masque). Avec $fonction, réserve aussi les cases. */
    private static function dessinerFormat(array &$modules, int $masque, int $taille, ?array &$fonction = null): void
    {
        $donnees = (0b00 << 3) | $masque;
        $reste = $donnees;
        for ($i = 0; $i < 10; $i++) $reste = ($reste << 1) ^ (($reste >> 9) * 0x537);
        $bits = (($donnees << 10) | $reste) ^ 0x5412;
        $bit = fn (int $i): bool => (($bits >> $i) & 1) === 1;
        $poser = function (int $x, int $y, bool $sombre) use (&$modules, &$fonction): void {
            $modules[$y][$x] = $sombre;
            if ($fonction !== null) $fonction[$y][$x] = true;
        };
        for ($i = 0; $i <= 5; $i++) $poser(8, $i, $bit($i));
        $poser(8, 7, $bit(6));
        $poser(8, 8, $bit(7));
        $poser(7, 8, $bit(8));
        for ($i = 9; $i < 15; $i++) $poser(14 - $i, 8, $bit($i));
        for ($i = 0; $i < 8; $i++) $poser($taille - 1 - $i, 8, $bit($i));
        for ($i = 8; $i < 15; $i++) $poser(8, $taille - 15 + $i, $bit($i));
        $poser(8, $taille - 8, true);
    }

    private static function placerDonnees(array &$modules, array $fonction, array $mots, int $taille): void
    {
        $total = count($mots) * 8;
        $i = 0;
        for ($droite = $taille - 1; $droite >= 1; $droite -= 2) {
            if ($droite === 6) $droite = 5;
            for ($vertical = 0; $vertical < $taille; $vertical++) {
                for ($j = 0; $j < 2; $j++) {
                    $x = $droite - $j;
                    $montant = (($droite + 1) & 2) === 0;
                    $y = $montant ? $taille - 1 - $vertical : $vertical;
                    if (!$fonction[$y][$x] && $i < $total) {
                        $modules[$y][$x] = (($mots[$i >> 3] >> (7 - ($i & 7))) & 1) === 1;
                        $i++;
                    }
                }
            }
        }
    }

    private static function appliquerMasque(array &$modules, array $fonction, int $masque, int $taille): void
    {
        for ($y = 0; $y < $taille; $y++) {
            for ($x = 0; $x < $taille; $x++) {
                if ($fonction[$y][$x]) continue;
                $inverser = match ($masque) {
                    0 => ($x + $y) % 2 === 0,
                    1 => $y % 2 === 0,
                    2 => $x % 3 === 0,
                    3 => ($x + $y) % 3 === 0,
                    4 => (intdiv($x, 3) + intdiv($y, 2)) % 2 === 0,
                    5 => $x * $y % 2 + $x * $y % 3 === 0,
                    6 => ($x * $y % 2 + $x * $y % 3) % 2 === 0,
                    default => (($x + $y) % 2 + $x * $y % 3) % 2 === 0,
                };
                if ($inverser) $modules[$y][$x] = !$modules[$y][$x];
            }
        }
    }

    private static function penalite(array $m, int $n): int
    {
        $score = 0;
        $lignes = [$m];
        $colonnes = [];
        for ($x = 0; $x < $n; $x++) $colonnes[] = array_column($m, $x);
        foreach ([$m, $colonnes] as $ensemble) {
            foreach ($ensemble as $ligne) {
                $serie = 1;
                for ($i = 1; $i < $n; $i++) {
                    if ($ligne[$i] === $ligne[$i - 1]) {
                        $serie++;
                        if ($serie === 5) $score += 3;
                        elseif ($serie > 5) $score += 1;
                    } else {
                        $serie = 1;
                    }
                }
                $texte = implode('', array_map(fn ($b) => $b ? '1' : '0', $ligne));
                $score += 40 * (substr_count($texte, '000010111010') + substr_count($texte, '010111010000'));
            }
        }
        for ($y = 0; $y < $n - 1; $y++) {
            for ($x = 0; $x < $n - 1; $x++) {
                if ($m[$y][$x] === $m[$y][$x + 1] && $m[$y][$x] === $m[$y + 1][$x] && $m[$y][$x] === $m[$y + 1][$x + 1]) $score += 3;
            }
        }
        $sombres = 0;
        foreach ($m as $ligne) $sombres += count(array_filter($ligne));
        $ecart = abs($sombres * 20 - $n * $n * 10);
        return $score + intdiv($ecart, $n * $n) * 10;
    }
}
