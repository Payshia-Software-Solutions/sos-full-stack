<?php
// helpers/SchemaGuard.php

/**
 * Run a schema check (CREATE TABLE IF NOT EXISTS / SHOW COLUMNS + ALTER) once per server
 * instead of on every request. The database is remote, so each of these checks costs a
 * network round trip, and many models ran theirs in the constructor on every API call.
 *
 * A flag file in tmp/schema-checks/ records that the check ran. Its name includes the
 * model file's modification time, so editing the model (or deploying a new version)
 * runs the check again automatically. If the flag cannot be written, the check simply
 * runs every time, as before.
 *
 * Usage, in a model: schemaEnsureOnce(__FILE__, 'columns', fn() => $this->ensureColumns());
 */
function schemaEnsureOnce($modelFile, $name, callable $check)
{
    static $doneThisRequest = [];

    $mtime = is_file($modelFile) ? filemtime($modelFile) : 0;
    $id = md5($modelFile . '|' . $name . '|' . $mtime);

    if (isset($doneThisRequest[$id])) return;
    $doneThisRequest[$id] = true;

    $dir = __DIR__ . '/../tmp/schema-checks';
    $flag = $dir . '/' . $id . '.ok';
    if (is_file($flag)) return;

    $check();

    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    @file_put_contents($flag, basename($modelFile) . ' ' . $name . "\n");
}
