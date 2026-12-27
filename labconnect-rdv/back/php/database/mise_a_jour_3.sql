USE rendez_vous;

-- ============================================================
-- Intégration avec le module utilisateurs (table labconnect.users)
-- ============================================================

-- ETAPE 1: regarde les comptes et note l'id d'un vrai PATIENT
SELECT id, nom, prenom, email, role, actif FROM labconnect.users;

-- ETAPE 2: rattache les anciens rendez-vous de test à un vrai patient.
-- Remplace 2 par l'id d'un compte dont role = 'PATIENT' (décommente la ligne).
-- UPDATE rendez_vous SET id_patient = 2;

-- ETAPE 3: supprime la table patient de test (elle ne sert plus)
DROP TABLE IF EXISTS patient;

-- ETAPE 4 (optionnelle, plus tard, quand les 2 bases sont fusionnées):
-- ALTER TABLE rendez_vous
--   ADD CONSTRAINT fk_rdv_users FOREIGN KEY (id_patient)
--   REFERENCES labconnect.users(id) ON DELETE RESTRICT ON UPDATE CASCADE;
