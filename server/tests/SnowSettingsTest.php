<?php

require_once __DIR__ . '/../models/Settings/SnowSettings.php';

function test_snow_place_is_saved_and_falls_back_to_the_default()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('CREATE TABLE site_settings (name TEXT PRIMARY KEY, value TEXT, updated_by TEXT, updated_at TEXT)');
    $settings = new SnowSettings($pdo);
    assert_same('both', $settings->place(), 'nothing saved');
    $settings->save('student', 'admin');
    $settings->save('off', 'admin');
    assert_same('off', $settings->place());
    assert_same(1, (int)$pdo->query('SELECT COUNT(*) FROM site_settings')->fetchColumn(), 'one row');
    $pdo->exec("UPDATE site_settings SET value = 'moon'");
    assert_same('both', $settings->place(), 'unknown value');
}
