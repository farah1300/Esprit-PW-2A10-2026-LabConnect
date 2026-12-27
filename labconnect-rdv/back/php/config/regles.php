<?php
// Fuseau horaire de la Tunisie (UTC+1, sans changement d'heure)
date_default_timezone_set('Africa/Tunis');

// Règles métiers (modifiables ici)
const DELAI_RESERVATION_H = 24;  // réservation possible au moins 24 h à l'avance
const MAX_RDV_PAR_JOUR    = 2;   // max de rendez-vous actifs par patient et par jour

// ---- Intégration avec le module utilisateurs (tables utilisateurs / roles de la base labconnect) ----
// Noms qualifiés: fonctionnent même si les tables sont dans une autre base de données MySQL.
const TABLE_USERS = 'labconnect.utilisateurs';
const TABLE_ROLES = 'labconnect.roles';

// true  = si personne n'est connecté, le site utilise le 1er patient de la table users (pour tester).
// false = sans connexion, le patient est renvoyé vers la page de login (mode final).
const MODE_TEST_SANS_LOGIN = true;
const URL_LOGIN = '/labconnect/';   // page de login de ton équipe (à adapter)
