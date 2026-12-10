-- LabConnect : migration « Paiement obligatoire pour ouvrir le PDF »
-- À utiliser UNIQUEMENT si la base labconnect_resultats existe déjà (ancienne version importée).
-- Pour une nouvelle installation, importez seulement LabConnect.sql (déjà à jour).
-- Effet : plus aucun résultat gratuit. Les résultats à 0 € reçoivent des frais de 10,00 €
-- et le patient doit les régler (paiement test) avant de voir ses valeurs et d'ouvrir le PDF.
-- Compatible MariaDB (XAMPP). Peut être réexécuté sans erreur.
SET NAMES utf8mb4;
USE labconnect_resultats;

UPDATE resultats SET montant_centimes = 1000 WHERE montant_centimes = 0;
