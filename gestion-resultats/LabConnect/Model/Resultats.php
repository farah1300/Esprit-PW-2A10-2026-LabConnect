<?php
declare(strict_types=1);

final class Resultats
{
    public function __construct(private PDO $db) {}

    public function references(): array
    {
        $patients = sql($this->db, "SELECT id, nom AS name, email FROM utilisateurs WHERE role='user' AND actif=1 ORDER BY nom")->fetchAll();
        $analyses = sql($this->db, 'SELECT id, patient_id AS userId, libelle AS exam, date_analyse AS date FROM analyses ORDER BY date_analyse DESC, id DESC')->fetchAll();
        $medecins = sql($this->db, 'SELECT id, nom, specialite FROM medecins ORDER BY nom')->fetchAll();
        return compact('patients', 'analyses', 'medecins');
    }

    public function medecin(array $data): void
    {
        $nom = champ($data['nom'] ?? null, 2, 100, 'Le nom');
        $specialite = champ($data['specialite'] ?? null, 2, 100, 'La spécialité');
        try {
            sql($this->db, 'INSERT INTO medecins (nom,specialite) VALUES (?,?)', [$nom, $specialite]);
        } catch (PDOException $failure) {
            if ((string) $failure->getCode() === '23000') throw new ApplicationError('Ce médecin est déjà enregistré.', 409);
            throw $failure;
        }
    }

    public function analyse(array $data): void
    {
        $patient = idValide($data['patientId'] ?? null);
        $libelle = champ($data['libelle'] ?? null, 2, 120, 'Le nom de l’analyse');
        $date = dateJour($data['date'] ?? null);
        transaction($this->db, function () use ($patient, $libelle, $date) {
            $this->verifierPatient($patient);
            sql($this->db, 'INSERT INTO analyses (patient_id,libelle,date_analyse) VALUES (?,?,?)', [$patient, $libelle, $date]);
        });
    }

    /** Laboratoires et examens proposés dans le formulaire du Front Office (clé envoyée => libellé enregistré). */
    public const LABORATOIRES = [
        'tunis-centre' => 'LabConnect Tunis Centre',
        'ariana' => 'LabConnect Ariana',
        'sousse' => 'LabConnect Sousse',
    ];
    public const EXAMENS = [
        'bilan-sanguin' => 'Bilan sanguin (NFS)',
        'glycemie' => 'Glycémie à jeun',
        'bilan-lipidique' => 'Bilan lipidique',
        'bilan-thyroidien' => 'Bilan thyroïdien (TSH)',
        'bilan-hepatique' => 'Bilan hépatique',
    ];

    /** Contrôle de saisie côté serveur : mêmes règles que js/validation.js (le client n'est jamais cru sur parole). */
    public function rendezVous(int $patient, array $data): void
    {
        $date = dateJour($data['date'] ?? null);
        $jour = new DateTimeImmutable($date);
        exiger($date >= date('Y-m-d'), 'La date ne peut pas être dans le passé.');
        exiger($date <= date('Y-m-d', strtotime('+6 months')), 'Les rendez-vous sont ouverts sur 6 mois maximum.');
        exiger($jour->format('N') !== '7', 'Les laboratoires sont fermés le dimanche.');
        $cleExamen = texte($data['exam'] ?? null);
        $cleLabo = texte($data['labo'] ?? null);
        exiger(isset(self::EXAMENS[$cleExamen]), 'Choisissez un type d’examen de la liste.');
        exiger(isset(self::LABORATOIRES[$cleLabo]), 'Choisissez un laboratoire de la liste.');
        exiger(is_bool($data['domicile'] ?? false), 'Option de prélèvement invalide.');
        $telephone = preg_replace('/[\s.-]/', '', texte($data['phone'] ?? null)) ?? '';
        exiger($telephone === '' || preg_match('/^(?:(?:\+|00)216)?[2-9]\d{7}$/D', $telephone) === 1,
            'Numéro de téléphone invalide : 8 chiffres, ex : 22 123 456.');
        exiger(longueur(texte($data['message'] ?? null)) <= 500, 'Le message est limité à 500 caractères.');
        $libelle = self::EXAMENS[$cleExamen] . ' · ' . self::LABORATOIRES[$cleLabo] . (($data['domicile'] ?? false) ? ' · à domicile' : '');
        $this->analyse(['patientId' => $patient, 'libelle' => $libelle, 'date' => $date]);
    }

    /**
     * Statistiques d'un résultat : pour chaque valeur mesurée, comparaison avec l'ensemble des valeurs
     * publiées du même paramètre (tous patients) : effectif, moyenne, écart-type, min, max, médiane,
     * part hors norme, rang centile et écart à la moyenne (z-score), plus l'historique du patient.
     */
    public function statistiquesResultat(int $id): array
    {
        $row = sql($this->db, 'SELECT id, patient_id FROM resultats WHERE id=?', [$id])->fetch();
        exiger((bool) $row, 'Résultat introuvable.', 404);
        $valeurs = sql($this->db, 'SELECT * FROM valeurs_resultat WHERE resultat_id=? ORDER BY id', [$id])->fetchAll();
        $sortie = [];
        foreach ($valeurs as $v) {
            $population = sql($this->db, "SELECT v.valeur, v.ref_min, v.ref_max, v.critique_min, v.critique_max, r.patient_id
                    FROM valeurs_resultat v INNER JOIN resultats r ON r.id=v.resultat_id
                    WHERE LOWER(v.parametre)=LOWER(?) AND r.statut='publie'", [$v['parametre']])->fetchAll();
            $xs = array_map(fn ($p) => (float) $p['valeur'], $population);
            $x = (float) $v['valeur'];
            $n = count($xs);
            $stat = ['parametre' => $v['parametre'], 'unite' => $v['unite'], 'valeur' => $x, 'etat' => self::etat($v),
                'niveau' => self::niveau($v), 'effectif' => $n, 'patients' => count(array_unique(array_column($population, 'patient_id')))];
            if ($n > 0) {
                sort($xs);
                $moyenne = array_sum($xs) / $n;
                $variance = array_sum(array_map(fn ($y) => ($y - $moyenne) ** 2, $xs)) / $n;
                $ecartType = sqrt($variance);
                $median = $n % 2 ? $xs[intdiv($n, 2)] : ($xs[$n / 2 - 1] + $xs[$n / 2]) / 2;
                $inferieurs = count(array_filter($xs, fn ($y) => $y < $x));
                $egaux = count(array_filter($xs, fn ($y) => abs($y - $x) < 1e-9));
                $horsNorme = count(array_filter($population, fn ($p) => self::etat($p) !== 'normal'));
                $stat += ['moyenne' => round($moyenne, 3), 'ecartType' => round($ecartType, 3), 'min' => $xs[0], 'max' => $xs[$n - 1],
                    'mediane' => round($median, 3), 'centile' => (int) round(($inferieurs + $egaux / 2) / $n * 100),
                    'zScore' => $ecartType > 1e-9 ? round(($x - $moyenne) / $ecartType, 2) : 0.0,
                    'tauxHorsNorme' => round($horsNorme / $n * 100, 1)];
            }
            $historique = sql($this->db, "SELECT v.valeur, a.date_analyse FROM valeurs_resultat v
                    INNER JOIN resultats r ON r.id=v.resultat_id INNER JOIN analyses a ON a.id=r.analyse_id
                    WHERE r.patient_id=? AND LOWER(v.parametre)=LOWER(?) AND r.statut='publie'
                    ORDER BY a.date_analyse, r.id", [(int) $row['patient_id'], $v['parametre']])->fetchAll();
            $stat['historiquePatient'] = array_map(fn ($h) => ['date' => $h['date_analyse'], 'valeur' => (float) $h['valeur']], $historique);
            $sortie[] = $stat;
        }
        return $sortie;
    }

    /** Relance de paiement : notification au patient pour un résultat publié non réglé (une fois par 24 h). */
    public function relancerPaiement(int $id, int $acteur): void
    {
        transaction($this->db, function () use ($id, $acteur) {
            $row = sql($this->db, $this->jointures() . ' WHERE r.id=?', [$id])->fetch();
            exiger((bool) $row, 'Résultat introuvable.', 404);
            exiger($row['statut'] === 'publie', 'Seul un résultat publié peut faire l’objet d’une relance.', 409);
            exiger($row['paiement_le'] === null, 'Ce résultat est déjà réglé.', 409);
            exiger((int) $row['montant_centimes'] > 0, 'Les frais de ce résultat ne sont pas définis (0 €) : modifiez le résultat pour saisir un montant avant de relancer.', 409);
            $recente = sql($this->db, "SELECT id FROM notifications WHERE resultat_id=? AND type='paiement' AND cree_le > ?",
                [$id, date('Y-m-d H:i:s', time() - 86400)])->fetch();
            exiger(!$recente, 'Une relance a déjà été envoyée pour ce résultat il y a moins de 24 h.', 429);
            $montant = number_format((int) $row['montant_centimes'] / 100, 2, ',', ' ');
            Notifications::creer($this->db, (int) $row['patient_id'], $id, 'paiement',
                'Rappel : des frais de ' . $montant . ' € sont à régler pour ouvrir votre compte rendu « ' . $row['titre'] . ' ».');
            Journal::noter($this->db, $id, $acteur, 'relance', ['note' => 'Relance de paiement : ' . $montant . ' €']);
        });
    }

    public function liste(string $recherche, ?int $patient): array
    {
        exiger(longueur($recherche) <= 150, 'La recherche est limitée à 150 caractères.');
        $conditions = [];
        $params = [];
        if ($patient !== null) {
            $conditions[] = "r.patient_id = ? AND r.statut = 'publie'";
            $params[] = $patient;
        }
        if ($recherche !== '') {
            $terms = $patient === null ? ['u.nom', 'u.email', 'a.libelle', 'r.titre'] : ['a.libelle', 'r.titre'];
            $like = '%' . strtr($recherche, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            $conditions[] = '(' . implode(' OR ', array_map(fn ($term) => "$term LIKE ? ESCAPE '!'", $terms)) . ')';
            array_push($params, ...array_fill(0, count($terms), $like));
        }
        $where = $conditions ? ' WHERE ' . implode(' AND ', $conditions) : '';
        $rows = sql($this->db, $this->jointures() . $where . ' ORDER BY r.id DESC', $params)->fetchAll();
        $valeurs = $patient === null ? $this->valeursPar(array_map(fn ($row) => (int) $row['id'], $rows)) : [];
        return array_map(fn ($row) => $this->visible($row, $patient === null, false, $valeurs[(int) $row['id']] ?? []), $rows);
    }

    public function detail(int $id, ?int $patient): array
    {
        $where = $patient === null ? '' : " AND r.patient_id = ? AND r.statut = 'publie'";
        $row = sql($this->db, $this->jointures() . ' WHERE r.id = ?' . $where,
            $patient === null ? [$id] : [$id, $patient])->fetch();
        exiger((bool) $row, 'Résultat introuvable.', 404);
        $result = $this->visible($row, $patient === null, true, $this->valeursPar([$id])[$id] ?? []);
        if (!empty($result['valeurs'])) {
            $result['valeurs'] = $this->avecComparaison($result['valeurs'], (int) $row['patient_id'], $row['date_analyse'], $id, $patient !== null);
        }
        return $result;
    }

    /** Historique des modifications d'un résultat (administrateur). */
    public function historique(int $id): array
    {
        return Journal::liste($this->db, $id);
    }

    public function sauver(array $data, ?int $id, ?int $acteur = null): int
    {
        $patient = idValide($data['patientId'] ?? null);
        $analyse = idValide($data['analyseId'] ?? null);
        $medecin = idValide($data['medecinId'] ?? null);
        $titre = champ($data['titre'] ?? null, 3, 120, 'Le titre');
        $compteRendu = champ($data['compteRendu'] ?? null, 5, 5000, 'Le compte rendu');
        $montant = $data['montantCentimes'] ?? null;
        $valeurs = array_key_exists('valeurs', $data) ? $this->validerValeurs($data['valeurs']) : null;
        // Paiement obligatoire : chaque résultat porte des frais (le PDF ne s'ouvre qu'après règlement).
        exiger(is_int($montant) && $montant >= 50 && $montant <= 100000,
            'Les frais sont obligatoires : saisissez un montant entre 0,50 € et 1 000 €.');
        return transaction($this->db, function () use ($id, $patient, $analyse, $medecin, $titre, $compteRendu, $montant, $valeurs, $acteur) {
            $row = $id === null ? null : $this->verrouiller($id);
            $this->verifierPatient($patient);
            exiger((bool) sql($this->db, 'SELECT id FROM analyses WHERE id=? AND patient_id=?', [$analyse, $patient])->fetch(),
                'Sélectionnez une analyse qui appartient à ce patient.');
            exiger((bool) sql($this->db, 'SELECT id FROM medecins WHERE id=?', [$medecin])->fetch(), 'Sélectionnez un médecin.');
            if ($row === null) {
                sql($this->db, 'INSERT INTO resultats (patient_id,analyse_id,medecin_id,titre,compte_rendu,montant_centimes) VALUES (?,?,?,?,?,?)',
                    [$patient, $analyse, $medecin, $titre, $compteRendu, $montant]);
                $nouveau = (int) $this->db->lastInsertId();
                $this->enregistrerValeurs($nouveau, $valeurs ?? []);
                Journal::noter($this->db, $nouveau, $acteur, 'creation', ['note' => '« ' . $titre . ' »']);
                return $nouveau;
            }
            if ($row['statut'] === 'publie') {
                exiger((int) $row['patient_id'] === $patient && (int) $row['analyse_id'] === $analyse &&
                    (int) $row['montant_centimes'] === $montant,
                    'Le patient, l’analyse et les frais restent fixes après publication.', 409);
                $avant = ['Titre' => $row['titre'], 'Compte rendu' => $row['compte_rendu'],
                    'Médecin' => $this->nomMedecin((int) $row['medecin_id'])];
                $apres = ['Titre' => $titre, 'Compte rendu' => $compteRendu, 'Médecin' => $this->nomMedecin($medecin)];
                sql($this->db, 'DELETE FROM corrections WHERE resultat_id=?', [$id]);
                sql($this->db, 'INSERT INTO corrections (resultat_id,medecin_id,titre,compte_rendu) VALUES (?,?,?,?)',
                    [$id, $medecin, $titre, $compteRendu]);
                Journal::noter($this->db, $id, $acteur, 'correction', ['changements' => Journal::differences($avant, $apres)]);
            } else {
                $avant = $this->instantane((int) $row['patient_id'], (int) $row['analyse_id'], (int) $row['medecin_id'], $row['titre'],
                    $row['compte_rendu'], (int) $row['montant_centimes'], $valeurs === null ? null : ($this->valeursPar([$id])[$id] ?? []));
                $apres = $this->instantane($patient, $analyse, $medecin, $titre, $compteRendu, $montant, $valeurs);
                sql($this->db, "UPDATE resultats SET patient_id=?,analyse_id=?,medecin_id=?,titre=?,compte_rendu=?,
                    montant_centimes=?,statut='brouillon',valide_le=NULL,
                    critique_confirme_le=NULL,critique_confirme_par=NULL WHERE id=?",
                    [$patient, $analyse, $medecin, $titre, $compteRendu, $montant, $id]);
                // Les valeurs mesurées ne changent que tant que le résultat n'est pas publié.
                if ($valeurs !== null) $this->enregistrerValeurs($id, $valeurs);
                $changements = Journal::differences($avant, $apres);
                if ($row['statut'] === 'valide') {
                    $changements[] = ['champ' => 'Statut', 'avant' => 'Validé', 'apres' => 'Brouillon (à valider de nouveau)'];
                }
                if ($changements) Journal::noter($this->db, $id, $acteur, 'modification', ['changements' => $changements]);
            }
            return $id;
        });
    }

    public function transition(int $id, bool $valider, ?int $acteur = null): void
    {
        transaction($this->db, function () use ($id, $valider, $acteur) {
            $row = $this->verrouiller($id);
            $this->verifierPatient((int) $row['patient_id']);
            $correction = $row['statut'] === 'publie'
                ? sql($this->db, 'SELECT * FROM corrections WHERE resultat_id=?', [$id])->fetch() : false;
            exiger($row['statut'] !== 'publie' || (bool) $correction, 'Créez une correction pour ce résultat publié.', 409);
            exiger(($correction['statut'] ?? $row['statut']) === ($valider ? 'brouillon' : 'valide'),
                $valider ? 'Seul un brouillon peut être validé.' : 'Validez le résultat avant de le publier.', 409);
            if (!$valider) {
                $this->exigerCritiqueConfirmee($row, $this->valeursPar([$id])[$id] ?? []);
            }
            $now = date('Y-m-d H:i:s');
            $frais = (int) $row['montant_centimes'] > 0
                ? ' Des frais de ' . number_format((int) $row['montant_centimes'] / 100, 2, ',', ' ') . ' € sont à régler pour le consulter.' : '';
            if ($correction && $valider) {
                sql($this->db, "UPDATE corrections SET statut='valide',valide_le=? WHERE resultat_id=?", [$now, $id]);
                Journal::noter($this->db, $id, $acteur, 'validation_correction');
            } elseif ($correction) {
                Journal::noter($this->db, $id, $acteur, 'republication');
                Notifications::creer($this->db, (int) $row['patient_id'], $id, 'publication',
                    'Votre résultat « ' . $correction['titre'] . ' » a été corrigé : la version à jour est disponible dans votre espace patient.');
                sql($this->db, 'UPDATE resultats SET titre=?,compte_rendu=?,medecin_id=?,valide_le=?,publie_le=? WHERE id=?',
                    [$correction['titre'], $correction['compte_rendu'], $correction['medecin_id'],
                        $correction['valide_le'], $now, $id]);
                sql($this->db, 'DELETE FROM corrections WHERE resultat_id=?', [$id]);
            } elseif ($valider) {
                sql($this->db, "UPDATE resultats SET statut='valide',valide_le=? WHERE id=?", [$now, $id]);
                Journal::noter($this->db, $id, $acteur, 'validation');
                Notifications::creer($this->db, (int) $row['patient_id'], $id, 'validation',
                    'Votre résultat « ' . $row['titre'] . ' » a été validé par le médecin. Il sera disponible après publication.');
            } else {
                sql($this->db, "UPDATE resultats SET statut='publie',publie_le=? WHERE id=?", [$now, $id]);
                Journal::noter($this->db, $id, $acteur, 'publication');
                Notifications::creer($this->db, (int) $row['patient_id'], $id, 'publication',
                    'Votre résultat « ' . $row['titre'] . ' » est disponible dans votre espace patient.' . $frais);
            }
        });
        // Hors transaction : un échec d'envoi d'e-mail ne doit jamais annuler la validation ou la publication.
        try {
            Notifications::expedier($this->db);
        } catch (Throwable $failure) {
            error_log('LabConnect: notifications ' . $failure::class);
        }
    }

    public function supprimer(int $id, ?int $acteur = null): void
    {
        transaction($this->db, function () use ($id, $acteur) {
            $row = $this->verrouiller($id);
            exiger(!sql($this->db, 'SELECT resultat_id FROM paiements WHERE resultat_id=?', [$id])->fetch(),
                'Ce résultat est associé à un paiement.', 409);
            Journal::noter($this->db, $id, $acteur, 'suppression',
                ['note' => '« ' . $row['titre'] . ' » (patient : ' . $this->nomPatient((int) $row['patient_id']) . ')']);
            sql($this->db, 'DELETE FROM resultats WHERE id=?', [$id]);
        });
    }

    private function verrouiller(int $id): array
    {
        $row = sql($this->db, 'SELECT * FROM resultats WHERE id=? FOR UPDATE', [$id])->fetch();
        exiger((bool) $row, 'Résultat introuvable.', 404);
        return $row;
    }

    private function verifierPatient(int $id): void
    {
        exiger((bool) sql($this->db, "SELECT id FROM utilisateurs WHERE id=? AND role='user' AND actif=1 FOR UPDATE", [$id])->fetch(),
            'Sélectionnez un patient actif.');
    }

    private function nomMedecin(int $id): string
    {
        return (string) sql($this->db, 'SELECT nom FROM medecins WHERE id=?', [$id])->fetchColumn();
    }

    private function nomPatient(int $id): string
    {
        return (string) sql($this->db, 'SELECT nom FROM utilisateurs WHERE id=?', [$id])->fetchColumn();
    }

    private static function nb(float $valeur): string
    {
        return rtrim(rtrim(number_format($valeur, 3, ',', ''), '0'), ',');
    }

    /** Photographie lisible d'un résultat, utilisée pour le journal (comparaison avant / après). */
    private function instantane(int $patient, int $analyse, int $medecin, string $titre, string $compteRendu, int $montant, ?array $valeurs): array
    {
        $instantane = [
            'Patient' => $this->nomPatient($patient),
            'Analyse' => (string) sql($this->db, 'SELECT libelle FROM analyses WHERE id=?', [$analyse])->fetchColumn(),
            'Médecin' => $this->nomMedecin($medecin),
            'Titre' => $titre, 'Compte rendu' => $compteRendu,
            'Frais' => number_format($montant / 100, 2, ',', ' ') . ' €',
        ];
        if ($valeurs !== null) {
            $instantane['Valeurs mesurées'] = implode("\n", array_map(function (array $v): string {
                $ref = $v['ref_min'] === null && $v['ref_max'] === null ? '' : ' (réf. ' . ($v['ref_min'] === null ? '…' : self::nb((float) $v['ref_min']))
                    . ' – ' . ($v['ref_max'] === null ? '…' : self::nb((float) $v['ref_max'])) . ')';
                return $v['parametre'] . ' : ' . self::nb((float) $v['valeur']) . ($v['unite'] !== '' ? ' ' . $v['unite'] : '') . $ref;
            }, $valeurs));
        }
        return $instantane;
    }

    private function jointures(): string
    {
        return 'SELECT r.*, u.nom AS patient, u.email AS patient_email, a.libelle AS analyse, a.date_analyse AS date_analyse,
                       m.nom AS medecin, m.specialite AS specialite_medecin,
                       p.confirme_le AS paiement_le, p.mode AS mode_paiement, p.session_stripe, c.statut AS statut_correction, c.titre AS titre_correction,
                       c.compte_rendu AS texte_correction, c.medecin_id AS medecin_correction
                FROM resultats r
                INNER JOIN utilisateurs u ON u.id=r.patient_id
                INNER JOIN analyses a ON a.id=r.analyse_id
                INNER JOIN medecins m ON m.id=r.medecin_id
                LEFT JOIN paiements p ON p.resultat_id=r.id
                LEFT JOIN corrections c ON c.resultat_id=r.id';
    }

    private function visible(array $row, bool $admin, bool $detail, array $valeurs = []): array
    {
        $montant = (int) $row['montant_centimes'];
        $paid = $row['paiement_le'] !== null;
        $result = [
            'id' => (int) $row['id'], 'statut' => $row['statut'], 'titre' => $row['titre'],
            'montantCentimes' => $montant, 'patient' => $row['patient'], 'analyse' => $row['analyse'],
            'medecin' => $row['medecin'], 'publishedAt' => $row['publie_le'], 'paiementDisponible' => true,
            'dateAnalyse' => $row['date_analyse'], 'medecinSpecialite' => $row['specialite_medecin'],
            'valideLe' => $row['valide_le'], 'patientEmail' => $row['patient_email'],
            'paiementSimule' => $paid && $row['mode_paiement'] === 'demo',
            'paiementEnCours' => !$paid && $row['session_stripe'] !== null,
            'paiement' => $paid ? 'payé' : 'à payer',
            'paiementLe' => $row['paiement_le'], 'creeLe' => $row['cree_le'],
        ];
        // Paiement obligatoire : le patient ne voit valeurs et compte rendu qu'après règlement.
        if ($detail && ($admin || $paid)) {
            $result['compteRendu'] = $row['compte_rendu'];
            if ($valeurs) $result['valeurs'] = $this->presenter($valeurs);
        }
        if ($admin) {
            $etats = array_map(fn ($valeur) => self::etat($valeur), $valeurs);
            $result += ['critique' => in_array('critique', $etats, true),
                'critiqueConfirmee' => $row['critique_confirme_le'] !== null,
                'nbHorsNorme' => count(array_filter($etats, fn ($etat) => $etat !== 'normal'))];
            $result += ['patientId' => (int) $row['patient_id'], 'analyseId' => (int) $row['analyse_id'],
                'medecinId' => (int) $row['medecin_id'], 'revisionStatut' => $row['statut_correction'],
                'suppressionBloquee' => $row['mode_paiement'] !== null];
            if ($detail && $row['statut_correction'] !== null) {
                $result['revision'] = ['patientId' => $result['patientId'], 'analyseId' => $result['analyseId'],
                    'medecinId' => (int) $row['medecin_correction'], 'montantCentimes' => $montant,
                    'titre' => $row['titre_correction'], 'compteRendu' => $row['texte_correction']];
            }
        }
        return $result;
    }

    // ------------------------------------------------------------------
    // Valeurs mesurées et règle « valeur critique »
    // ------------------------------------------------------------------

    /** Un résultat à valeur critique ne peut pas être publié avant confirmation explicite. */
    public function confirmerCritique(int $id, int $acteur): void
    {
        transaction($this->db, function () use ($id, $acteur) {
            $row = $this->verrouiller($id);
            exiger($row['statut'] !== 'publie', 'Ce résultat est déjà publié.', 409);
            $valeurs = $this->valeursPar([$id])[$id] ?? [];
            exiger($this->contientCritique($valeurs), 'Ce résultat ne contient aucune valeur critique.', 409);
            sql($this->db, 'UPDATE resultats SET critique_confirme_le=?, critique_confirme_par=? WHERE id=?',
                [date('Y-m-d H:i:s'), $acteur, $id]);
            $critiques = array_filter($valeurs, fn ($valeur) => self::etat($valeur) === 'critique');
            Journal::noter($this->db, $id, $acteur, 'confirmation_critique', ['note' => implode(' ; ', array_map(
                fn ($valeur) => $valeur['parametre'] . ' : ' . self::nb((float) $valeur['valeur']) . ($valeur['unite'] !== '' ? ' ' . $valeur['unite'] : ''),
                $critiques))]);
        });
    }

    private function exigerCritiqueConfirmee(array $row, array $valeurs): void
    {
        exiger(!$this->contientCritique($valeurs) || $row['critique_confirme_le'] !== null,
            'Valeur critique : le médecin doit confirmer explicitement ce résultat avant sa publication.', 409);
    }

    private function contientCritique(array $valeurs): bool
    {
        foreach ($valeurs as $valeur) {
            if (self::etat($valeur) === 'critique') return true;
        }
        return false;
    }

    /** @return string 'normal', 'anormal' (hors intervalle de référence) ou 'critique' */
    private static function etat(array $valeur): string
    {
        $x = (float) $valeur['valeur'];
        $refMin = $valeur['ref_min'] === null ? null : (float) $valeur['ref_min'];
        $refMax = $valeur['ref_max'] === null ? null : (float) $valeur['ref_max'];
        $critMin = $valeur['critique_min'] === null ? null : (float) $valeur['critique_min'];
        $critMax = $valeur['critique_max'] === null ? null : (float) $valeur['critique_max'];
        // Sans seuil critique saisi, on considère critique une valeur située au-delà de 50 % de la largeur
        // de l'intervalle de référence en dehors de celui-ci.
        if ($refMin !== null && $refMax !== null) {
            $marge = ($refMax - $refMin) * 0.5;
            $critMin ??= $refMin - $marge;
            $critMax ??= $refMax + $marge;
        }
        if (($critMin !== null && $x < $critMin) || ($critMax !== null && $x > $critMax)) return 'critique';
        if (($refMin !== null && $x < $refMin) || ($refMax !== null && $x > $refMax)) return 'anormal';
        return 'normal';
    }

    /** Position par rapport à l'intervalle de référence : 'normal', 'eleve' (trop haut) ou 'faible' (trop bas). */
    public static function niveau(array $valeur): string
    {
        $x = (float) $valeur['valeur'];
        $borne = fn ($cle) => $valeur[$cle] === null ? null : (float) $valeur[$cle];
        $bas = [$borne('ref_min'), $borne('critique_min')];
        $haut = [$borne('ref_max'), $borne('critique_max')];
        foreach ($bas as $limite) if ($limite !== null && $x < $limite) return 'faible';
        foreach ($haut as $limite) if ($limite !== null && $x > $limite) return 'eleve';
        return 'normal';
    }

    /** Distance entre la valeur et l'intervalle de référence (0 si elle est dans la norme). */
    private static function ecart(float $x, ?float $min, ?float $max): float
    {
        if ($min !== null && $x < $min) return $min - $x;
        if ($max !== null && $x > $max) return $x - $max;
        return 0.0;
    }

    /**
     * Compare chaque valeur à la mesure précédente du même paramètre (résultats publiés du même patient).
     * Côté patient, seuls les résultats gratuits ou réglés sont utilisés : la comparaison ne contourne pas le paiement.
     */
    private function avecComparaison(array $valeurs, int $patient, string $date, int $resultat, bool $vuePatient): array
    {
        $rows = sql($this->db, "SELECT v.parametre, v.valeur, v.ref_min, v.ref_max, v.critique_min, v.critique_max, r.id AS rid, a.date_analyse
                FROM valeurs_resultat v
                INNER JOIN resultats r ON r.id=v.resultat_id
                INNER JOIN analyses a ON a.id=r.analyse_id
                LEFT JOIN paiements p ON p.resultat_id=r.id
                WHERE r.patient_id=? AND r.statut='publie' AND r.id<>?
                  AND (a.date_analyse < ? OR (a.date_analyse = ? AND r.id < ?))"
            . ($vuePatient ? ' AND p.confirme_le IS NOT NULL' : '')
            . ' ORDER BY a.date_analyse, r.id, v.id', [$patient, $resultat, $date, $date, $resultat])->fetchAll();
        $precedents = [];
        foreach ($rows as $row) $precedents[mb_strtolower($row['parametre'])] = $row;
        return array_map(function (array $valeur) use ($precedents): array {
            $avant = $precedents[mb_strtolower($valeur['parametre'])] ?? null;
            if ($avant === null) return $valeur + ['precedent' => null];
            $actuel = (float) $valeur['valeur'];
            $ancien = (float) $avant['valeur'];
            $difference = round($actuel - $ancien, 3);
            $ecartActuel = self::ecart($actuel, $valeur['refMin'], $valeur['refMax']);
            $ecartAncien = self::ecart($ancien, $valeur['refMin'], $valeur['refMax']);
            $evaluation = $ecartActuel < $ecartAncien - 1e-9 ? 'amelioration' : ($ecartActuel > $ecartAncien + 1e-9 ? 'degradation' : 'stable');
            return $valeur + ['precedent' => [
                'resultatId' => (int) $avant['rid'], 'date' => $avant['date_analyse'], 'valeur' => $ancien,
                'niveau' => self::niveau($avant), 'etat' => self::etat($avant),
                'variation' => $difference,
                'variationPct' => abs($ancien) > 1e-9 ? round($difference / abs($ancien) * 100, 1) : null,
                'sens' => $difference > 0 ? 'hausse' : ($difference < 0 ? 'baisse' : 'stable'),
                'evaluation' => $evaluation,
            ]];
        }, $valeurs);
    }

    private function presenter(array $valeurs): array
    {
        $nombre = fn ($valeur) => $valeur === null ? null : (float) $valeur;
        return array_map(fn ($valeur) => [
            'id' => (int) $valeur['id'], 'parametre' => $valeur['parametre'], 'valeur' => (float) $valeur['valeur'],
            'unite' => $valeur['unite'], 'refMin' => $nombre($valeur['ref_min']), 'refMax' => $nombre($valeur['ref_max']),
            'critiqueMin' => $nombre($valeur['critique_min']), 'critiqueMax' => $nombre($valeur['critique_max']),
            'etat' => self::etat($valeur), 'niveau' => self::niveau($valeur),
        ], $valeurs);
    }

    /** @return array<int, array<int, array>> valeurs indexées par identifiant de résultat */
    private function valeursPar(array $ids): array
    {
        if (!$ids) return [];
        $marques = implode(',', array_fill(0, count($ids), '?'));
        $rows = sql($this->db, "SELECT * FROM valeurs_resultat WHERE resultat_id IN ($marques) ORDER BY id", array_values($ids))->fetchAll();
        $parResultat = [];
        foreach ($rows as $row) $parResultat[(int) $row['resultat_id']][] = $row;
        return $parResultat;
    }

    private function validerValeurs(mixed $brut): array
    {
        exiger(is_array($brut) && array_is_list($brut), 'Les valeurs mesurées sont invalides.');
        exiger(count($brut) <= 20, 'Un résultat contient au maximum 20 valeurs mesurées.');
        $valeurs = [];
        foreach ($brut as $ligne) {
            exiger(is_array($ligne), 'Les valeurs mesurées sont invalides.');
            $valeur = [
                'parametre' => champ($ligne['parametre'] ?? null, 2, 80, 'Le paramètre'),
                'valeur' => $this->nombre($ligne['valeur'] ?? null, 'La valeur', true),
                'unite' => texte($ligne['unite'] ?? null),
                'ref_min' => $this->nombre($ligne['refMin'] ?? null, 'La référence minimale', false),
                'ref_max' => $this->nombre($ligne['refMax'] ?? null, 'La référence maximale', false),
                'critique_min' => $this->nombre($ligne['critiqueMin'] ?? null, 'Le seuil critique bas', false),
                'critique_max' => $this->nombre($ligne['critiqueMax'] ?? null, 'Le seuil critique haut', false),
            ];
            exiger(longueur($valeur['unite']) <= 20, 'L’unité est limitée à 20 caractères.');
            exiger($valeur['ref_min'] === null || $valeur['ref_max'] === null || $valeur['ref_min'] <= $valeur['ref_max'],
                'La référence minimale doit être inférieure à la référence maximale.');
            exiger($valeur['critique_min'] === null || $valeur['critique_max'] === null || $valeur['critique_min'] <= $valeur['critique_max'],
                'Le seuil critique bas doit être inférieur au seuil critique haut.');
            $valeurs[] = $valeur;
        }
        return $valeurs;
    }

    private function nombre(mixed $valeur, string $nom, bool $requis): ?float
    {
        if ($valeur === null || $valeur === '') {
            exiger(!$requis, "$nom est obligatoire.");
            return null;
        }
        exiger(is_int($valeur) || is_float($valeur) || (is_string($valeur) && is_numeric($valeur)), "$nom doit être un nombre.");
        $nombre = (float) $valeur;
        exiger(is_finite($nombre) && abs($nombre) <= 1000000, "$nom est hors limites.");
        return $nombre;
    }

    private function enregistrerValeurs(int $resultat, array $valeurs): void
    {
        sql($this->db, 'DELETE FROM valeurs_resultat WHERE resultat_id=?', [$resultat]);
        foreach ($valeurs as $valeur) {
            sql($this->db, 'INSERT INTO valeurs_resultat (resultat_id,parametre,valeur,unite,ref_min,ref_max,critique_min,critique_max)
                VALUES (?,?,?,?,?,?,?,?)', [$resultat, $valeur['parametre'], $valeur['valeur'], $valeur['unite'],
                $valeur['ref_min'], $valeur['ref_max'], $valeur['critique_min'], $valeur['critique_max']]);
        }
    }

    // ------------------------------------------------------------------
    // Tableau de bord statistique (Back Office) : toutes les requêtes sont préparées
    // ------------------------------------------------------------------

    /** Valide et normalise les filtres reçus (période, type d'analyse, médecin). */
    public function filtresStatistiques(array $get): array
    {
        $du = texte($get['du'] ?? null);
        $au = texte($get['au'] ?? null);
        if ($du !== '') $du = dateJour($du);
        if ($au !== '') $au = dateJour($au);
        exiger($du === '' || $au === '' || $du <= $au, 'La date de début doit précéder la date de fin.');
        $analyse = texte($get['analyse'] ?? null);
        exiger(longueur($analyse) <= 120, 'Le type d’analyse est limité à 120 caractères.');
        $medecin = texte($get['medecin'] ?? null);
        exiger($medecin === '' || idValide($medecin) > 0, 'Médecin invalide.');
        return ['du' => $du, 'au' => $au, 'analyse' => $analyse, 'medecin' => $medecin === '' ? 0 : idValide($medecin)];
    }

    public function tableauDeBord(array $filtres): array
    {
        return [
            'filtres' => [
                'analyses' => array_column(sql($this->db, 'SELECT DISTINCT libelle FROM analyses ORDER BY libelle')->fetchAll(), 'libelle'),
                'medecins' => sql($this->db, 'SELECT id, nom FROM medecins ORDER BY nom')->fetchAll(),
            ],
            'statuts' => $this->getRepartitionStatuts($filtres),
            'delaiMoyen' => $this->getDelaiMoyen($filtres),
            'tauxAnormal' => $this->getTauxAnormal($filtres),
            'parMois' => $this->getStatsParMois($filtres),
            'topAnalyses' => $this->getTopAnalyses($filtres),
            'chiffreAffaires' => $this->getChiffreAffaires($filtres),
            'chargeMedecins' => $this->getChargeParMedecin($filtres),
            'critiquesEnAttente' => $this->getCritiquesEnAttente($filtres),
            'patientsARisque' => $this->getPatientsARisque(),
        ];
    }

    private function clauseStatistiques(array $f): array
    {
        $conditions = ['1=1'];
        $params = [];
        if ($f['du'] !== '') {
            $conditions[] = 'r.cree_le >= ?';
            $params[] = $f['du'] . ' 00:00:00';
        }
        if ($f['au'] !== '') {
            $conditions[] = 'r.cree_le < ?';
            $params[] = (new DateTimeImmutable($f['au']))->modify('+1 day')->format('Y-m-d') . ' 00:00:00';
        }
        if ($f['analyse'] !== '') {
            $conditions[] = 'a.libelle = ?';
            $params[] = $f['analyse'];
        }
        if ($f['medecin'] > 0) {
            $conditions[] = 'r.medecin_id = ?';
            $params[] = $f['medecin'];
        }
        $from = ' FROM resultats r INNER JOIN analyses a ON a.id=r.analyse_id INNER JOIN medecins m ON m.id=r.medecin_id';
        return [$from, ' WHERE ' . implode(' AND ', $conditions), $params];
    }

    /** Nombre de résultats par statut : en attente (brouillon) / validé / publié. */
    public function getRepartitionStatuts(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $rows = sql($this->db, 'SELECT r.statut, COUNT(*) AS n' . $from . $where . ' GROUP BY r.statut', $params)->fetchAll();
        $statuts = ['brouillon' => 0, 'valide' => 0, 'publie' => 0];
        foreach ($rows as $row) $statuts[$row['statut']] = (int) $row['n'];
        return $statuts + ['total' => array_sum($statuts)];
    }

    /** Délai moyen entre la création et la validation (en minutes, puis en heures). */
    public function getDelaiMoyen(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $row = sql($this->db, 'SELECT AVG(TIMESTAMPDIFF(MINUTE, r.cree_le, r.valide_le)) AS minutes, COUNT(*) AS n' . $from . $where
            . ' AND r.valide_le IS NOT NULL AND r.valide_le >= r.cree_le', $params)->fetch();
        $minutes = $row['minutes'] === null ? null : (float) $row['minutes'];
        return ['minutes' => $minutes === null ? null : round($minutes, 1),
            'heures' => $minutes === null ? null : round($minutes / 60, 1), 'echantillon' => (int) $row['n']];
    }

    /** Part des résultats dont au moins une valeur est hors de l'intervalle de référence. */
    public function getTauxAnormal(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $row = sql($this->db, 'SELECT COUNT(DISTINCT r.id) AS total,
                COUNT(DISTINCT CASE WHEN (v.ref_min IS NOT NULL AND v.valeur < v.ref_min)
                    OR (v.ref_max IS NOT NULL AND v.valeur > v.ref_max) THEN r.id END) AS anormaux'
            . $from . ' INNER JOIN valeurs_resultat v ON v.resultat_id=r.id' . $where, $params)->fetch();
        $total = (int) $row['total'];
        $anormaux = (int) $row['anormaux'];
        return ['total' => $total, 'anormaux' => $anormaux, 'taux' => $total > 0 ? round($anormaux * 100 / $total, 1) : null];
    }

    /** Résultats créés par mois (courbe d'évolution). */
    public function getStatsParMois(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $rows = sql($this->db, "SELECT DATE_FORMAT(r.cree_le, '%Y-%m') AS mois, COUNT(*) AS n" . $from . $where
            . ' GROUP BY mois ORDER BY mois', $params)->fetchAll();
        return array_map(fn ($row) => ['mois' => $row['mois'], 'total' => (int) $row['n']], $rows);
    }

    public function getTopAnalyses(array $f, int $limite = 5): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $limite = max(1, min(20, $limite));
        $rows = sql($this->db, 'SELECT a.libelle, COUNT(*) AS n' . $from . $where
            . ' GROUP BY a.libelle ORDER BY n DESC, a.libelle LIMIT ' . $limite, $params)->fetchAll();
        return array_map(fn ($row) => ['libelle' => $row['libelle'], 'total' => (int) $row['n']], $rows);
    }

    /** Chiffre d'affaires encaissé (paiement confirmé) et impayé (publié, frais dus, non réglé). */
    public function getChiffreAffaires(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $row = sql($this->db, "SELECT
                COALESCE(SUM(CASE WHEN p.confirme_le IS NOT NULL THEN p.montant_centimes END), 0) AS encaisse,
                COALESCE(SUM(CASE WHEN p.confirme_le IS NULL AND r.statut='publie' AND r.montant_centimes > 0
                    THEN r.montant_centimes END), 0) AS impaye"
            . $from . ' LEFT JOIN paiements p ON p.resultat_id=r.id' . $where, $params)->fetch();
        return ['encaisseCentimes' => (int) $row['encaisse'], 'impayeCentimes' => (int) $row['impaye']];
    }

    /** Charge par médecin : nombre de résultats validés. */
    public function getChargeParMedecin(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $rows = sql($this->db, 'SELECT m.id, m.nom, COUNT(*) AS n' . $from . $where
            . ' AND r.valide_le IS NOT NULL GROUP BY m.id, m.nom ORDER BY n DESC, m.nom', $params)->fetchAll();
        return array_map(fn ($row) => ['id' => (int) $row['id'], 'nom' => $row['nom'], 'valides' => (int) $row['n']], $rows);
    }

    /** Résultats non publiés dont une valeur critique n'a pas encore été confirmée par le médecin. */
    public function getCritiquesEnAttente(array $f): array
    {
        [$from, $where, $params] = $this->clauseStatistiques($f);
        $rows = sql($this->db, 'SELECT r.id AS rid, r.titre, u.nom AS patient, v.*' . $from
            . ' INNER JOIN utilisateurs u ON u.id=r.patient_id INNER JOIN valeurs_resultat v ON v.resultat_id=r.id' . $where
            . " AND r.statut <> 'publie' AND r.critique_confirme_le IS NULL ORDER BY r.id DESC, v.id", $params)->fetchAll();
        $liste = [];
        foreach ($rows as $row) {
            if (self::etat($row) !== 'critique') continue;
            $liste[] = ['id' => (int) $row['rid'], 'titre' => $row['titre'], 'patient' => $row['patient'],
                'parametre' => $row['parametre'], 'valeur' => (float) $row['valeur'], 'unite' => $row['unite']];
        }
        return $liste;
    }

    // ------------------------------------------------------------------
    // Évolution des valeurs (Front Office patient)
    // ------------------------------------------------------------------

    /**
     * Séries de valeurs d'un patient, uniquement ses propres résultats publiés dont les frais sont réglés
     * (ou gratuits) : l'évolution ne contourne pas le paiement du compte rendu.
     */
    public function getEvolutionPatient(int $patient): array
    {
        $rows = sql($this->db, "SELECT v.*, r.id AS rid, a.date_analyse
                FROM valeurs_resultat v
                INNER JOIN resultats r ON r.id=v.resultat_id
                INNER JOIN analyses a ON a.id=r.analyse_id
                LEFT JOIN paiements p ON p.resultat_id=r.id
                WHERE r.patient_id=? AND r.statut='publie' AND p.confirme_le IS NOT NULL
                ORDER BY v.parametre, a.date_analyse, r.id, v.id", [$patient])->fetchAll();
        $series = [];
        foreach ($rows as $row) {
            $cle = mb_strtolower($row['parametre']);
            $series[$cle] ??= ['parametre' => $row['parametre'], 'points' => []];
            $serie = &$series[$cle];
            $serie['unite'] = $row['unite'];
            $serie['refMin'] = $row['ref_min'] === null ? null : (float) $row['ref_min'];
            $serie['refMax'] = $row['ref_max'] === null ? null : (float) $row['ref_max'];
            $serie['points'][] = ['resultatId' => (int) $row['rid'], 'date' => $row['date_analyse'],
                'valeur' => (float) $row['valeur'], 'etat' => self::etat($row), 'niveau' => self::niveau($row)];
            unset($serie);
        }
        foreach ($series as &$serie) {
            $serie['prevision'] = Previsions::calculer($serie['points'], $serie['refMin'], $serie['refMax'], $serie['parametre'], $serie['unite']);
        }
        unset($serie);
        return array_values($series);
    }

    /**
     * Analyse prédictive côté Back Office : paramètres dont la tendance annonce une sortie de la norme
     * (alerte) ou un rapprochement d'une limite (surveillance), pour l'ensemble des patients.
     */
    public function getPatientsARisque(int $limite = 12): array
    {
        $rows = sql($this->db, "SELECT v.*, r.patient_id, u.nom AS patient, a.date_analyse
                FROM valeurs_resultat v
                INNER JOIN resultats r ON r.id=v.resultat_id
                INNER JOIN utilisateurs u ON u.id=r.patient_id
                INNER JOIN analyses a ON a.id=r.analyse_id
                WHERE r.statut='publie'
                ORDER BY r.patient_id, v.parametre, a.date_analyse, r.id, v.id")->fetchAll();
        $groupes = [];
        foreach ($rows as $row) {
            $cle = $row['patient_id'] . '|' . mb_strtolower($row['parametre']);
            $groupes[$cle] ??= ['patient' => $row['patient'], 'patientId' => (int) $row['patient_id'], 'parametre' => $row['parametre'], 'points' => []];
            $groupes[$cle]['unite'] = $row['unite'];
            $groupes[$cle]['refMin'] = $row['ref_min'] === null ? null : (float) $row['ref_min'];
            $groupes[$cle]['refMax'] = $row['ref_max'] === null ? null : (float) $row['ref_max'];
            $groupes[$cle]['points'][] = ['date' => $row['date_analyse'], 'valeur' => (float) $row['valeur']];
        }
        $liste = [];
        foreach ($groupes as $groupe) {
            $prevision = Previsions::calculer($groupe['points'], $groupe['refMin'], $groupe['refMax'], $groupe['parametre'], $groupe['unite']);
            if (!$prevision['disponible'] || $prevision['risque'] === 'aucun') continue;
            $liste[] = ['patientId' => $groupe['patientId'], 'patient' => $groupe['patient'], 'parametre' => $groupe['parametre'],
                'unite' => $groupe['unite'], 'risque' => $prevision['risque'], 'message' => $prevision['message'],
                'fiabilite' => $prevision['fiabilite'], 'nbPoints' => $prevision['nbPoints']];
        }
        usort($liste, fn ($a, $b) => [$a['risque'] === 'alerte' ? 0 : 1, $a['patient']] <=> [$b['risque'] === 'alerte' ? 0 : 1, $b['patient']]);
        return array_slice($liste, 0, max(1, min(50, $limite)));
    }
}
