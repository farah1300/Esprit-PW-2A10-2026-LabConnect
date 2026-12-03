USE rendez_vous;

-- Motif de refus (ignorer l'erreur "Duplicate column" si déjà fait)
ALTER TABLE rendez_vous ADD COLUMN motif_refus VARCHAR(255) NULL AFTER remarque;
