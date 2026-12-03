<?php
if (!function_exists('jourFr')) {
    function jourFr(string $d): string {
        $jours = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
        $t = strtotime($d);
        return $jours[(int) date('w', $t)] . ' ' . date('d/m/Y', $t);
    }
}
