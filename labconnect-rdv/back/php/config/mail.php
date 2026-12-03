<?php
// ============================================================
// Envoi d'emails (PHPMailer + Gmail)
// Par défaut les emails sont DÉSACTIVÉS : le site fonctionne sans.
//
// Pour les activer :
//  1. Compte Google > Sécurité > activer la validation en 2 étapes
//  2. Créer un "mot de passe d'application" (16 caractères)
//  3. Remplir MAIL_USER et MAIL_PASS ci-dessous
//  4. Passer MAIL_ACTIF à true
//
// ATTENTION : ne pousse jamais ce fichier avec ton mot de passe sur GitHub.
// ============================================================
const MAIL_ACTIF = false;
const MAIL_HOST  = 'smtp.gmail.com';
const MAIL_PORT  = 587;
const MAIL_USER  = 'ton.adresse@gmail.com';
const MAIL_PASS  = 'mot-de-passe-application';
const MAIL_NOM   = 'LabConnect';
