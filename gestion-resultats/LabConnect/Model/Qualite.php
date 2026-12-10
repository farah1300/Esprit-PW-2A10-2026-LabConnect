<?php
declare(strict_types=1);

/**
 * Contrôle qualité automatique des résultats (pratique réelle des laboratoires de biologie).
 *
 *  1. Delta check : chaque valeur est comparée à la mesure précédente du MÊME patient pour le même
 *     paramètre. Une variation trop forte pour ce paramètre (ex. hémoglobine > 20 %) peut révéler
 *     une erreur de saisie, d'échantillon ou de patient : à vérifier avant validation.
 *  2. Plausibilité : une valeur hors des limites physiologiques possibles (ex. glycémie 25 g/L)
 *     signale presque toujours une faute de frappe ou d'unité.
 *  3. Cohérence : unité ou intervalle de référence différents de l'analyse précédente.
 *  4. Priorité : score qui ordonne la file de travail (critique non confirmée, alertes, ancienneté).
 */
final class Qualite
{
    /** Variation relative maximale attendue entre deux analyses (en %), par paramètre. */
    private const DELTA = [
        'glycemie' => 40, 'hemoglobine' => 20, 'creatinine' => 50, 'cholesterol' => 30, 'ldl' => 35, 'hdl' => 35,
        'triglycer' => 60, 'tsh' => 100, 'plaquette' => 50, 'leucocyte' => 60, 'ferritine' => 60,
    ];
    private const DELTA_DEFAUT = 50;

    /** Limites physiologiquement possibles [min, max, unité attendue]. */
    private const PLAUSIBLE = [
        'glycemie' => [0.2, 8, 'g/L'], 'hemoglobine' => [3, 25, 'g/dL'], 'cholesterol' => [0.5, 8, 'g/L'],
        'ldl' => [0.1, 6, 'g/L'], 'hdl' => [0.1, 3, 'g/L'], 'triglycer' => [0.1, 30, 'g/L'],
        'creatinine' => [1, 150, 'mg/L'], 'tsh' => [0.001, 150, 'mUI/L'],
    ];

    public function __construct(private PDO $db) {}

    private static function cle(string $parametre): string
    {
        $t = strtolower(strtr($parametre, ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'É' => 'e', 'ï' => 'i', 'î' => 'i', 'ô' => 'o', 'ç' => 'c']));
        return trim(preg_replace('/\s+/', ' ', $t) ?? $t);
    }

    private static function regle(array $regles, string $parametre): mixed
    {
        $cle = self::cle($parametre);
        foreach ($regles as $mot => $valeur) if (str_contains($cle, $mot)) return $valeur;
        return null;
    }

    private static function nombre(float $x): string
    {
        return rtrim(rtrim(number_format($x, 3, ',', ' '), '0'), ',');
    }

    /**
     * GET /api/resultats/admin/qualite
     * @return array<int, array{alertes: list<array<string,string>>, priorite: int, raisons: list<string>}>
     */
    public function controler(): array
    {
        $valeurs = sql($this->db, "SELECT v.*, r.patient_id, r.statut, r.cree_le, r.critique_confirme_le, a.date_analyse
                FROM valeurs_resultat v
                INNER JOIN resultats r ON r.id = v.resultat_id
                INNER JOIN analyses a ON a.id = r.analyse_id
                ORDER BY r.patient_id, a.date_analyse, r.id, v.id")->fetchAll();
        $resultats = sql($this->db, "SELECT r.id, r.statut, r.cree_le, r.critique_confirme_le,
                (SELECT COUNT(*) FROM corrections c WHERE c.resultat_id = r.id) AS corrections
                FROM resultats r")->fetchAll();

        // Historique par patient et paramètre (ordre chronologique)
        $historique = [];
        foreach ($valeurs as $v) $historique[$v['patient_id'] . '|' . self::cle($v['parametre'])][] = $v;

        $sortie = [];
        foreach ($resultats as $r) $sortie[(int) $r['id']] = ['alertes' => [], 'priorite' => 0, 'raisons' => [], 'critique' => false, 'horsNorme' => 0];

        foreach ($historique as $serie) {
            foreach ($serie as $i => $v) {
                $id = (int) $v['resultat_id'];
                $valeur = (float) $v['valeur'];
                $param = $v['parametre'];
                $min = $v['ref_min'] === null ? null : (float) $v['ref_min'];
                $max = $v['ref_max'] === null ? null : (float) $v['ref_max'];
                if (($min !== null && $valeur < $min) || ($max !== null && $valeur > $max)) $sortie[$id]['horsNorme']++;
                if (($v['critique_min'] !== null && $valeur < (float) $v['critique_min']) || ($v['critique_max'] !== null && $valeur > (float) $v['critique_max'])) {
                    $sortie[$id]['critique'] = true;
                }

                // 2. Plausibilité
                $p = self::regle(self::PLAUSIBLE, $param);
                if ($p !== null && strcasecmp(trim($v['unite']), $p[2]) === 0 && ($valeur < $p[0] || $valeur > $p[1])) {
                    $sortie[$id]['alertes'][] = ['type' => 'improbable', 'niveau' => 'haute', 'parametre' => $param,
                        'message' => "$param = " . self::nombre($valeur) . " {$v['unite']} : valeur physiologiquement improbable (attendu entre "
                            . self::nombre($p[0]) . ' et ' . self::nombre($p[1]) . " {$p[2]}). Vérifier la saisie ou l’unité."];
                }

                if ($i === 0) continue;
                $avant = $serie[$i - 1];
                if ((int) $avant['resultat_id'] === $id) continue;

                // 3. Cohérence d'unité et de références
                if (strcasecmp(trim($avant['unite']), trim($v['unite'])) !== 0) {
                    $sortie[$id]['alertes'][] = ['type' => 'unite', 'niveau' => 'haute', 'parametre' => $param,
                        'message' => "$param : unité « {$v['unite']} » différente de l’analyse précédente (« {$avant['unite']} »). Risque d’erreur de conversion."];
                    continue;
                }
                if ($avant['ref_min'] !== $v['ref_min'] || $avant['ref_max'] !== $v['ref_max']) {
                    $sortie[$id]['alertes'][] = ['type' => 'reference', 'niveau' => 'moyenne', 'parametre' => $param,
                        'message' => "$param : intervalle de référence modifié depuis l’analyse précédente. Vérifier la méthode ou la saisie."];
                }

                // 1. Delta check (même patient, analyses à moins d'un an d'écart)
                $ecartJours = (strtotime($v['date_analyse']) - strtotime($avant['date_analyse'])) / 86400;
                $precedente = (float) $avant['valeur'];
                if ($ecartJours <= 365 && $precedente != 0.0) {
                    $variation = ($valeur - $precedente) / abs($precedente) * 100;
                    $seuil = self::regle(self::DELTA, $param) ?? self::DELTA_DEFAUT;
                    if (abs($variation) > $seuil) {
                        $sortie[$id]['alertes'][] = ['type' => 'delta', 'niveau' => abs($variation) > 2 * $seuil ? 'haute' : 'moyenne', 'parametre' => $param,
                            'message' => "Delta check $param : " . self::nombre($precedente) . ' → ' . self::nombre($valeur) . " {$v['unite']} ("
                                . ($variation > 0 ? '+' : '') . round($variation) . " % en " . (int) round($ecartJours) . " j, seuil ± $seuil %). Vérifier l’échantillon et l’identité du patient."];
                    }
                }
            }
        }

        // 4. Score de priorité
        foreach ($resultats as $r) {
            $id = (int) $r['id'];
            $s = &$sortie[$id];
            $raisons = [];
            $score = 0;
            $ouvert = $r['statut'] !== 'publie';
            if ($s['critique'] && $r['critique_confirme_le'] === null) { $score += 100; $raisons[] = 'valeur critique à confirmer'; }
            foreach ($s['alertes'] as $a) $score += $a['niveau'] === 'haute' ? 50 : 20;
            if ($s['alertes']) $raisons[] = count($s['alertes']) . ' alerte(s) qualité';
            if ($s['horsNorme']) { $score += 10 * $s['horsNorme']; $raisons[] = $s['horsNorme'] . ' valeur(s) hors norme'; }
            if ($ouvert) {
                $jours = max(0, (int) floor((time() - strtotime($r['cree_le'])) / 86400));
                $score += min(60, 3 * $jours);
                if ($jours >= 2) $raisons[] = "en attente depuis $jours j";
            } else {
                $score = (int) round($score / 4); // déjà publié : moins prioritaire
            }
            $s['priorite'] = min(300, $score);
            $s['raisons'] = $raisons;
            unset($s);
        }
        return $sortie;
    }
}
