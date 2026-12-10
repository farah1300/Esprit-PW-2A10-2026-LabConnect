<?php
declare(strict_types=1);

/**
 * Analyse prédictive simple : régression linéaire (moindres carrés) sur l'historique d'un paramètre,
 * projetée à 90 jours après la dernière mesure, comparée à l'intervalle de référence.
 * Il s'agit d'une estimation statistique indicative, pas d'un diagnostic.
 */
final class Previsions
{
    public const HORIZON_JOURS = 90;
    public const MIN_POINTS = 3;
    public const MIN_JOURS = 30;

    /**
     * @param array<int, array{date: string, valeur: float}> $points mesures triées par date
     * @return array<string, mixed>
     */
    public static function calculer(array $points, ?float $refMin, ?float $refMax, string $parametre = '', string $unite = ''): array
    {
        $n = count($points);
        if ($n < self::MIN_POINTS) return self::indisponible($n, 'Au moins ' . self::MIN_POINTS . ' mesures sont nécessaires pour estimer une tendance.');
        $premiere = new DateTimeImmutable($points[0]['date']);
        $derniere = new DateTimeImmutable($points[$n - 1]['date']);
        $etendue = (int) $premiere->diff($derniere)->days;
        if ($etendue < self::MIN_JOURS) return self::indisponible($n, 'Les mesures sont trop rapprochées (moins de ' . self::MIN_JOURS . ' jours) pour estimer une tendance.');

        $xs = array_map(fn ($p) => (int) $premiere->diff(new DateTimeImmutable($p['date']))->days, $points);
        $ys = array_map(fn ($p) => (float) $p['valeur'], $points);
        $mx = array_sum($xs) / $n;
        $my = array_sum($ys) / $n;
        $sxx = 0.0;
        $sxy = 0.0;
        foreach ($xs as $i => $x) {
            $sxx += ($x - $mx) ** 2;
            $sxy += ($x - $mx) * ($ys[$i] - $my);
        }
        $pente = $sxx > 0 ? $sxy / $sxx : 0.0;
        $origine = $my - $pente * $mx;
        $sstot = 0.0;
        $ssres = 0.0;
        foreach ($xs as $i => $x) {
            $sstot += ($ys[$i] - $my) ** 2;
            $ssres += ($ys[$i] - ($origine + $pente * $x)) ** 2;
        }
        $r2 = $sstot > 1e-12 ? max(0.0, 1 - $ssres / $sstot) : 1.0;

        $xHorizon = $xs[$n - 1] + self::HORIZON_JOURS;
        $prevue = $origine + $pente * $xHorizon;
        $dateHorizon = $derniere->modify('+' . self::HORIZON_JOURS . ' days');
        $dernierReel = $ys[$n - 1];
        $echelle = ($refMin !== null && $refMax !== null && $refMax > $refMin) ? $refMax - $refMin : max(abs($my), 1e-9);
        $variationHorizon = $pente * self::HORIZON_JOURS;
        $stable = abs($variationHorizon) < 0.05 * $echelle;
        $sens = $stable ? 'stable' : ($pente > 0 ? 'hausse' : 'baisse');

        $nom = $parametre !== '' ? $parametre : 'La valeur';
        $suffixe = $unite !== '' ? ' ' . $unite : '';
        $nb = fn (float $v): string => rtrim(rtrim(number_format($v, 3, ',', ''), '0'), ',');
        $actuelHaut = $refMax !== null && $dernierReel > $refMax;
        $actuelBas = $refMin !== null && $dernierReel < $refMin;
        $prevuHaut = $refMax !== null && $prevue > $refMax;
        $prevuBas = $refMin !== null && $prevue < $refMin;

        $risque = 'aucun';
        $seuil = null;
        $franchissement = null;
        $message = $nom . ' reste stable : aucune évolution significative n’est attendue.';
        if (!$stable) {
            $verbe = $sens === 'hausse' ? 'augmente' : 'diminue';
            if ($actuelHaut || $actuelBas) {
                $sAggrave = ($actuelHaut && $pente > 0) || ($actuelBas && $pente < 0);
                $position = $actuelHaut ? 'au-dessus' : 'en dessous';
                if ($sAggrave) {
                    $risque = 'alerte';
                    $message = $nom . ' est déjà ' . $position . ' de la référence et continue de s’en éloigner (environ ' . $nb($prevue) . $suffixe . ' dans ' . self::HORIZON_JOURS . ' jours).';
                } else {
                    $risque = 'surveillance';
                    $message = $nom . ' est ' . $position . ' de la référence mais tend à s’en rapprocher (environ ' . $nb($prevue) . $suffixe . ' dans ' . self::HORIZON_JOURS . ' jours).';
                }
            } elseif ($prevuHaut || $prevuBas) {
                $risque = 'alerte';
                $seuil = $prevuHaut ? $refMax : $refMin;
                $jours = ($seuil - $origine) / $pente;
                if ($jours > $xs[$n - 1]) {
                    $franchissement = $premiere->modify('+' . (int) round($jours) . ' days')->format('Y-m-d');
                }
                $message = $nom . ' ' . $verbe . ' : selon la tendance, la valeur pourrait passer ' . ($prevuHaut ? 'au-dessus de ' : 'sous ')
                    . $nb($seuil) . $suffixe . ($franchissement ? ' vers le ' . self::dateFr($franchissement) : ' dans ' . self::HORIZON_JOURS . ' jours')
                    . ' (environ ' . $nb($prevue) . $suffixe . ' à ' . self::HORIZON_JOURS . ' jours).';
            } else {
                $marge = 0.1 * $echelle;
                $proche = ($refMax !== null && $prevue > $refMax - $marge) || ($refMin !== null && $prevue < $refMin + $marge);
                if ($proche) {
                    $risque = 'surveillance';
                    $message = $nom . ' ' . $verbe . ' et se rapproche d’une limite de la référence (environ ' . $nb($prevue) . $suffixe . ' dans ' . self::HORIZON_JOURS . ' jours).';
                } else {
                    $message = $nom . ' ' . $verbe . ' légèrement mais reste dans la référence (environ ' . $nb($prevue) . $suffixe . ' dans ' . self::HORIZON_JOURS . ' jours).';
                }
            }
        }
        $fiabilite = $r2 >= 0.8 ? 'bonne' : ($r2 >= 0.5 ? 'moyenne' : 'faible');
        return [
            'disponible' => true, 'nbPoints' => $n, 'sens' => $sens, 'risque' => $risque, 'message' => $message,
            'pente30j' => round($pente * 30, 4), 'horizonJours' => self::HORIZON_JOURS,
            'dateHorizon' => $dateHorizon->format('Y-m-d'), 'valeurPrevue' => round($prevue, 3),
            'r2' => round($r2, 3), 'fiabilite' => $fiabilite,
            'seuil' => $seuil, 'dateFranchissement' => $franchissement,
        ];
    }

    private static function indisponible(int $n, string $raison): array
    {
        return ['disponible' => false, 'nbPoints' => $n, 'risque' => 'aucun', 'message' => $raison];
    }

    private static function dateFr(string $iso): string
    {
        [$a, $m, $j] = explode('-', $iso);
        return $j . '/' . $m . '/' . $a;
    }
}
