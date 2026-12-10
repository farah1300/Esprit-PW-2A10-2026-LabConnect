<?php
declare(strict_types=1);

/**
 * PDF sécurisé d'un résultat : en-tête, données du patient, tableau des valeurs (Normal / Élevé / Faible / Critique,
 * comparaison avec la mesure précédente), compte rendu, signature électronique du médecin, code d'authenticité
 * et QR code de vérification. PDF généré en PHP pur (aucune bibliothèque).
 *
 * @param array $r            résultat tel que renvoyé par Resultats::detail() (vue patient)
 * @param array $verification ['code' => code formaté, 'url' => adresse de vérification encodée dans le QR code]
 */
function resultatPdf(array $r, array $verification): string
{
    return (new PdfResultat($r, $verification))->generer();
}

final class PdfResultat
{
    private const L = 595;
    private const H = 842;
    private const M = 42;
    private const BAS = 78;
    private const VIOLET = [0.290, 0.118, 0.337];
    private const GRIS = [0.40, 0.36, 0.43];
    private const NOIR = [0.12, 0.09, 0.14];
    private const BLANC = [1, 1, 1];

    /** Largeurs Helvetica (1/1000 em) pour les caractères 32 à 126 ; normal puis gras. */
    private const LARGEURS = [
        [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
            278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722,
            667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
            222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584],
        [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
            333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722,
            667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
            278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584],
    ];

    private array $pages = [];
    private string $flux = '';
    private float $y = 0;
    private string $titreCourt;

    public function __construct(private array $r, private array $verification)
    {
        $this->titreCourt = 'Résultat n° ' . str_pad((string) $r['id'], 4, '0', STR_PAD_LEFT);
    }

    // ------------------------------------------------------------------ primitives

    private static function nb(float $v): string
    {
        return rtrim(rtrim(number_format($v, 3, ',', ''), '0'), ',');
    }

    private static function f(float $v): string
    {
        return rtrim(rtrim(number_format($v, 3, '.', ''), '0'), '.') ?: '0';
    }

    private static function cp1252(string $texte): string
    {
        $texte = preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', $texte) ?? '';
        $encode = @iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', $texte);
        return $encode === false ? preg_replace('/[^\x20-\x7e]/', '?', $texte) : $encode;
    }

    private static function hex(string $texte): string
    {
        return bin2hex(self::cp1252($texte));
    }

    private static function largeur(string $texte, bool $gras, float $taille): float
    {
        $total = 0;
        foreach (str_split(self::cp1252($texte)) as $caractere) {
            $code = ord($caractere);
            if ($code >= 32 && $code <= 126) $total += self::LARGEURS[$gras ? 1 : 0][$code - 32];
            elseif ($code === 0x97) $total += 1000;
            elseif ($code >= 0xC0 && $code <= 0xDF) $total += 700;
            elseif ($code === 0xB7 || $code === 0xA0) $total += 278;
            else $total += 556;
        }
        return $total * $taille / 1000;
    }

    private function couleur(array $c, bool $trait = false): string
    {
        return self::f($c[0]) . ' ' . self::f($c[1]) . ' ' . self::f($c[2]) . ($trait ? ' RG' : ' rg') . "\n";
    }

    /** $police : 1 normal, 2 gras, 3 italique, 4 Courier gras. */
    private function texte(float $x, float $y, string $texte, int $police = 1, float $taille = 10, array $couleur = self::NOIR, string $align = 'g'): void
    {
        if ($texte === '') return;
        if ($align !== 'g') {
            $w = self::largeur($texte, $police === 2, $taille);
            $x -= $align === 'd' ? $w : $w / 2;
        }
        $this->flux .= 'BT /F' . $police . ' ' . self::f($taille) . ' Tf ' . $this->couleur($couleur)
            . self::f($x) . ' ' . self::f($y) . ' Td <' . self::hex($texte) . "> Tj ET\n";
    }

    private function rect(float $x, float $y, float $w, float $h, array $remplissage): void
    {
        $this->flux .= $this->couleur($remplissage) . self::f($x) . ' ' . self::f($y) . ' ' . self::f($w) . ' ' . self::f($h) . " re f\n";
    }

    private function cadre(float $x, float $y, float $w, float $h, array $trait, float $epaisseur = 0.8): void
    {
        $this->flux .= $this->couleur($trait, true) . self::f($epaisseur) . ' w ' . self::f($x) . ' ' . self::f($y) . ' '
            . self::f($w) . ' ' . self::f($h) . " re S\n";
    }

    private function ligne(float $x1, float $y1, float $x2, float $y2, array $couleur = [0.86, 0.80, 0.89], float $epaisseur = 0.6): void
    {
        $this->flux .= $this->couleur($couleur, true) . self::f($epaisseur) . ' w ' . self::f($x1) . ' ' . self::f($y1) . ' m '
            . self::f($x2) . ' ' . self::f($y2) . " l S\n";
    }

    /** @return string[] lignes ne dépassant pas $max points */
    private function couper(string $texte, bool $gras, float $taille, float $max): array
    {
        $lignes = [];
        foreach (preg_split('/\R/u', $texte) ?: [] as $paragraphe) {
            if (trim($paragraphe) === '') {
                $lignes[] = '';
                continue;
            }
            $courante = '';
            foreach (preg_split('/\s+/u', trim($paragraphe)) ?: [] as $mot) {
                while (self::largeur($mot, $gras, $taille) > $max) {
                    $morceau = mb_substr($mot, 0, max(1, (int) floor(mb_strlen($mot) * $max / self::largeur($mot, $gras, $taille))));
                    if ($courante !== '') {
                        $lignes[] = $courante;
                        $courante = '';
                    }
                    $lignes[] = $morceau;
                    $mot = mb_substr($mot, mb_strlen($morceau));
                    if ($mot === '') continue 2;
                }
                $essai = $courante === '' ? $mot : $courante . ' ' . $mot;
                if (self::largeur($essai, $gras, $taille) > $max && $courante !== '') {
                    $lignes[] = $courante;
                    $courante = $mot;
                } else {
                    $courante = $essai;
                }
            }
            $lignes[] = $courante;
        }
        return $lignes;
    }

    // ------------------------------------------------------------------ mise en page

    private function entete(bool $complet): void
    {
        if ($complet) {
            $this->rect(0, self::H - 86, self::L, 86, self::VIOLET);
            $this->texte(self::M, self::H - 44, 'LabConnect', 2, 25, self::BLANC);
            $this->texte(self::M, self::H - 63, 'Compte rendu de résultats d’analyses médicales', 1, 10, [0.87, 0.80, 0.91]);
            $this->texte(self::L - self::M, self::H - 40, $this->titreCourt, 2, 12, self::BLANC, 'd');
            $this->texte(self::L - self::M, self::H - 57, 'Édité le ' . date('d/m/Y à H:i'), 1, 9, [0.87, 0.80, 0.91], 'd');
            $this->y = self::H - 86 - 24;
        } else {
            $this->rect(0, self::H - 40, self::L, 40, self::VIOLET);
            $this->texte(self::M, self::H - 25, 'LabConnect', 2, 13, self::BLANC);
            $this->texte(self::L - self::M, self::H - 25, $this->titreCourt . ' · ' . $this->r['patient'], 1, 9, self::BLANC, 'd');
            $this->y = self::H - 40 - 28;
        }
    }

    private function nouvellePage(bool $complet = false): void
    {
        $this->pages[] = $this->flux;
        $this->flux = '';
        $this->entete($complet);
    }

    private function assurer(float $hauteur): void
    {
        if ($this->y - $hauteur < self::BAS) $this->nouvellePage();
    }

    private static function dateFr(?string $iso, bool $heure = false): string
    {
        if (!$iso) return '—';
        $t = strtotime($iso);
        return $t === false ? '—' : date($heure ? 'd/m/Y à H:i' : 'd/m/Y', $t);
    }

    private function bloc(): void
    {
        $r = $this->r;
        $hauteur = 98;
        $this->rect(self::M, $this->y - $hauteur, self::L - 2 * self::M, $hauteur, [0.973, 0.957, 0.980]);
        $this->rect(self::M, $this->y - $hauteur, 4, $hauteur, self::VIOLET);
        $colonnes = [[self::M + 18, [['PATIENT', $r['patient'], 1], ['E-MAIL', $r['patientEmail'] ?? '—', 0]]],
            [self::M + 270, [['ANALYSE', $r['analyse'], 1], ['DATE DE L’ANALYSE', self::dateFr($r['dateAnalyse'] ?? null), 0]]]];
        foreach ($colonnes as [$x, $champs]) {
            $y = $this->y - 20;
            foreach ($champs as [$etiquette, $valeur, $gras]) {
                $this->texte($x, $y, $etiquette, 2, 7.5, self::GRIS);
                $this->texte($x, $y - 13, (string) $valeur, $gras ? 2 : 1, $gras ? 11 : 10);
                $y -= 40;
            }
        }
        $this->y -= $hauteur + 18;
        $this->texte(self::M, $this->y - 14, 'Médecin responsable : ' . $r['medecin'] . (!empty($r['medecinSpecialite']) ? ' (' . $r['medecinSpecialite'] . ')' : '')
            . '   ·   Publié le ' . self::dateFr($r['publishedAt'] ?? null), 1, 9, self::GRIS);
        $this->y -= 34;
    }

    private function titre(string $texte, float $taille = 12): void
    {
        $this->assurer(40);
        $this->texte(self::M, $this->y - $taille, $texte, 2, $taille, self::VIOLET);
        $this->y -= $taille + 10;
    }

    /** @return array{0: string, 1: array, 2: array} libellé, couleur du texte, couleur de pastille */
    private static function etat(array $v): array
    {
        $niveau = $v['niveau'] ?? 'normal';
        $sens = $niveau === 'eleve' ? 'élevé' : 'faible';
        return match ($v['etat'] ?? 'normal') {
            'critique' => ['Critique ' . $sens, [0.65, 0.17, 0.12], [0.75, 0.22, 0.17]],
            'anormal' => [$niveau === 'eleve' ? 'Élevé' : 'Faible', [0.62, 0.38, 0.0], [0.85, 0.54, 0.0]],
            default => ['Normal', [0.12, 0.45, 0.27], [0.18, 0.55, 0.34]],
        };
    }

    private function tableau(array $valeurs): void
    {
        $this->titre('Résultats mesurés');
        $x = self::M;
        $largeurs = [120, 80, 95, 82, 62, 72];
        $entetes = ['Paramètre', 'Résultat', 'Référence', 'État', 'Précédent', 'Variation'];
        $dessinerEntete = function () use (&$x, $largeurs, $entetes): void {
            $this->rect(self::M, $this->y - 20, self::L - 2 * self::M, 20, [0.933, 0.898, 0.949]);
            $cx = self::M + 8;
            foreach ($entetes as $i => $titre) {
                $this->texte($cx, $this->y - 14, $titre, 2, 8.5, self::VIOLET);
                $cx += $largeurs[$i];
            }
            $this->y -= 20;
        };
        $this->assurer(60);
        $dessinerEntete();
        foreach ($valeurs as $index => $v) {
            if ($this->y - 22 < self::BAS) {
                $this->nouvellePage();
                $dessinerEntete();
            }
            if ($index % 2 === 1) $this->rect(self::M, $this->y - 22, self::L - 2 * self::M, 22, [0.985, 0.975, 0.99]);
            [$libelle, $couleurTexte, $couleurPastille] = self::etat($v);
            $suffixe = $v['unite'] !== '' ? ' ' . $v['unite'] : '';
            $min = $v['refMin'] ?? null;
            $max = $v['refMax'] ?? null;
            $reference = $min !== null && $max !== null ? self::nb($min) . ' – ' . self::nb($max) . $suffixe
                : ($min !== null ? 'min ' . self::nb($min) . $suffixe : ($max !== null ? 'max ' . self::nb($max) . $suffixe : '—'));
            $precedent = '—';
            $variation = '—';
            if (!empty($v['precedent'])) {
                $p = $v['precedent'];
                $precedent = self::nb($p['valeur']);
                $signe = $p['variation'] > 0 ? '+' : ($p['variation'] < 0 ? '-' : '');
                $variation = $signe . self::nb(abs($p['variation']))
                    . ($p['variationPct'] !== null ? ' (' . $signe . self::nb(abs($p['variationPct'])) . '%)' : '');
            }
            $cx = self::M + 8;
            $base = $this->y - 15;
            $this->texte($cx, $base, mb_strimwidth($v['parametre'], 0, 22, '…'), 2, 9);
            $this->texte($cx + $largeurs[0], $base, self::nb($v['valeur']) . $suffixe, 2, 9.5);
            $this->texte($cx + $largeurs[0] + $largeurs[1], $base, $reference, 1, 8.5, self::GRIS);
            $px = $cx + $largeurs[0] + $largeurs[1] + $largeurs[2];
            $this->rect($px, $base - 0.5, 5, 5, $couleurPastille);
            $this->texte($px + 9, $base, $libelle, 2, 8.5, $couleurTexte);
            $px += $largeurs[3];
            $this->texte($px, $base, $precedent, 1, 8.5, self::GRIS);
            $this->texte($px + $largeurs[4], $base, $variation, 1, 8, self::GRIS);
            $this->ligne(self::M, $this->y - 22, self::L - self::M, $this->y - 22);
            $this->y -= 22;
        }
        $this->y -= 8;
        foreach ($this->couper('Les valeurs de référence sont indicatives. Seul le médecin peut interpréter ces résultats. « Précédent » : mesure précédente du même paramètre dans votre dossier.', false, 7.5, self::L - 2 * self::M) as $ligne) {
            $this->assurer(12);
            $this->texte(self::M, $this->y - 8, $ligne, 3, 7.5, self::GRIS);
            $this->y -= 11;
        }
        $this->y -= 14;
    }

    private function compteRendu(): void
    {
        $this->titre('Compte rendu du médecin');
        foreach ($this->couper((string) ($this->r['compteRendu'] ?? ''), false, 10, self::L - 2 * self::M) as $ligne) {
            $this->assurer(16);
            $this->texte(self::M, $this->y - 10, $ligne, 1, 10);
            $this->y -= 14.5;
        }
        $this->y -= 16;
    }

    private function signature(): void
    {
        $hauteur = 176;
        $this->assurer($hauteur + 26);
        $this->titre('Validation et signature électronique');
        $haut = $this->y;
        $this->cadre(self::M, $haut - $hauteur, self::L - 2 * self::M, $hauteur, [0.78, 0.68, 0.83]);
        $x = self::M + 16;
        $this->texte($x, $haut - 22, 'SIGNÉ ÉLECTRONIQUEMENT PAR', 2, 7.5, self::GRIS);
        $this->texte($x, $haut - 46, $this->r['medecin'], 3, 17, self::VIOLET);
        $this->ligne($x, $haut - 52, $x + 210, $haut - 52, self::VIOLET, 0.9);
        $this->texte($x, $haut - 66, $this->r['medecin'] . (!empty($this->r['medecinSpecialite']) ? ' · ' . $this->r['medecinSpecialite'] : ''), 1, 8.5, self::GRIS);
        $this->texte($x, $haut - 80, 'Validé le ' . self::dateFr($this->r['valideLe'] ?? null, true), 1, 8.5);
        $this->texte($x, $haut - 93, 'Publié le ' . self::dateFr($this->r['publishedAt'] ?? null, true), 1, 8.5);
        $this->texte($x, $haut - 110, 'CODE D’AUTHENTICITÉ', 2, 7.5, self::GRIS);
        $this->texte($x, $haut - 124, $this->verification['code'], 4, 10.5, self::VIOLET);
        // QR code (modules noirs sur fond blanc avec marge)
        $matrice = Qr::matrice($this->verification['url']);
        $n = count($matrice);
        $module = 3.0;
        $taille = $n * $module;
        $qx = self::L - self::M - 18 - $taille;
        $qy = $haut - 16 - $taille;
        $this->rect($qx - 5, $qy - 5, $taille + 10, $taille + 10, self::BLANC);
        $this->flux .= $this->couleur([0, 0, 0]);
        foreach ($matrice as $ligne => $colonnes) {
            $debut = null;
            for ($c = 0; $c <= $n; $c++) {
                $sombre = $c < $n && $colonnes[$c];
                if ($sombre && $debut === null) $debut = $c;
                if (!$sombre && $debut !== null) {
                    $this->flux .= self::f($qx + $debut * $module) . ' ' . self::f($qy + ($n - 1 - $ligne) * $module) . ' '
                        . self::f(($c - $debut) * $module) . ' ' . self::f($module) . " re\n";
                    $debut = null;
                }
            }
        }
        $this->flux .= "f\n";
        $this->texte($qx + $taille / 2, $qy - 16, 'Scannez pour vérifier', 2, 7.5, self::GRIS, 'c');
        $this->texte($qx + $taille / 2, $qy - 25, 'l’authenticité du document', 1, 7.5, self::GRIS, 'c');
        $this->y = $haut - $hauteur - 10;
    }

    private function pieds(): void
    {
        $total = count($this->pages);
        foreach ($this->pages as $i => &$contenu) {
            $pied = $this->couleur([0.86, 0.80, 0.89], true) . "0.6 w " . self::M . ' 58 m ' . (self::L - self::M) . " 58 l S\n";
            $texte = function (float $x, float $y, string $t, string $align = 'g') use (&$pied): void {
                $w = self::largeur($t, false, 7.5);
                $x -= $align === 'd' ? $w : 0;
                $pied .= 'BT /F1 7.5 Tf ' . $this->couleur(self::GRIS) . self::f($x) . ' ' . self::f($y) . ' Td <' . self::hex($t) . "> Tj ET\n";
            };
            $texte(self::M, 46, 'LabConnect · Document confidentiel destiné au patient · ' . $this->titreCourt . ' · Code ' . $this->verification['code']);
            $texte(self::M, 35, 'Document signé électroniquement : son authenticité se vérifie avec le QR code de la dernière page.');
            $texte(self::L - self::M, 46, 'Page ' . ($i + 1) . ' / ' . $total, 'd');
            $contenu .= $pied;
        }
        unset($contenu);
    }

    public function generer(): string
    {
        $this->entete(true);
        $this->bloc();
        $this->titre($this->r['titre'], 14);
        if (!empty($this->r['valeurs'])) $this->tableau($this->r['valeurs']);
        $this->compteRendu();
        $this->signature();
        $this->pages[] = $this->flux;
        $this->flux = '';
        $this->pieds();

        $objets = ['', '',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'];
        $kids = [];
        foreach ($this->pages as $contenu) {
            $page = count($objets) + 1;
            $kids[] = "$page 0 R";
            $objets[] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' . self::L . ' ' . self::H . '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ' . ($page + 1) . ' 0 R >>';
            $objets[] = '<< /Length ' . strlen($contenu) . " >>\nstream\n$contenu\nendstream";
        }
        $objets[0] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objets[1] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . count($kids) . ' >>';
        $info = count($objets) + 1;
        $objets[] = '<< /Title (LabConnect - Resultat ' . (int) $this->r['id'] . ') /Author (LabConnect) /Creator (LabConnect) /Producer (LabConnect PHP) '
            . '/Subject (Resultat signe electroniquement - code ' . $this->verification['code'] . ') /CreationDate (D:' . date('YmdHis') . ') >>';
        $pdf = "%PDF-1.4\n";
        $positions = [];
        foreach ($objets as $cle => $objet) {
            $positions[] = strlen($pdf);
            $pdf .= ($cle + 1) . " 0 obj\n$objet\nendobj\n";
        }
        $debut = strlen($pdf);
        $nombre = count($objets) + 1;
        $pdf .= "xref\n0 $nombre\n0000000000 65535 f \n";
        foreach ($positions as $position) $pdf .= sprintf("%010d 00000 n \n", $position);
        return $pdf . "trailer\n<< /Size $nombre /Root 1 0 R /Info $info 0 R >>\nstartxref\n$debut\n%%EOF\n";
    }
}
