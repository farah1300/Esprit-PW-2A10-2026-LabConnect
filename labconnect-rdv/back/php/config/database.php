<?php
require_once __DIR__ . '/regles.php';

class Database {
    private static ?PDO $pdo = null;

    public static function getConnection(): PDO {
        if (self::$pdo === null) {
            self::$pdo = new PDO(
                'mysql:host=localhost;dbname=rendez_vous;charset=utf8mb4',
                'root',
                '',
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    // Même heure pour PHP et MySQL (Tunisie = UTC+1)
                    PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '+01:00'",
                ]
            );
        }
        return self::$pdo;
    }
}
