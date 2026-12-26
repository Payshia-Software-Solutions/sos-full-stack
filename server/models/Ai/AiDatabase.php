<?php

require_once __DIR__ . '/ReadOnlySql.php';
require_once __DIR__ . '/../../helpers/FileCache.php';

/**
 * The only way the AI reaches the database: a connection of its own that the server keeps read only.
 * For one more lock, create a database user with only the SELECT right and put it in .env as
 * AI_DB_USERNAME and AI_DB_PASSWORD.
 */
class AiDatabase
{
    const MAX_ROWS = 200;
    const MAX_SECONDS = 20;
    const MAX_CELL = 500;
    const MAX_CHARACTERS = 40000;
    const LARGE_TABLE = 200000;

    private $pdo;
    private $otherDatabases;

    /** What the model gets back, always as text. */
    public function query($sql)
    {
        try {
            $this->connect();
            $reason = ReadOnlySql::reasonToRefuse($sql, $this->otherDatabases);
            if ($reason !== null) {
                return ['ok' => false, 'rows' => 0, 'text' => "Not run. $reason"];
            }
            $stmt = $this->pdo->query($sql);
            $rows = [];
            $size = 0;
            $cut = false;
            while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $row = array_map(fn($value) => is_string($value) && mb_strlen($value) > self::MAX_CELL ? mb_substr($value, 0, self::MAX_CELL) . '… (cut)' : $value, $row);
                $size += strlen(json_encode($row, self::JSON));
                if (count($rows) >= self::MAX_ROWS || $size > self::MAX_CHARACTERS) {
                    $cut = true;
                    break;
                }
                $rows[] = $row;
            }
            $stmt->closeCursor();
            $note = $cut ? "\nThere are more rows than these. Use totals, or a narrower query." : '';
            return ['ok' => true, 'rows' => count($rows), 'text' => count($rows) . ' rows: ' . json_encode($rows, self::JSON) . $note];
        } catch (PDOException $e) {
            // 1969: over the time limit
            $message = ($e->errorInfo[1] ?? null) === 1969 ? 'It took more than ' . self::MAX_SECONDS . ' seconds. Filter on an indexed column or read a smaller table.' : $e->getMessage();
            return ['ok' => false, 'rows' => 0, 'text' => "The query failed. $message"];
        }
    }

    const JSON = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE;

    /** Every readable table with its columns, one line for each. */
    public function schema()
    {
        // LIMIT: this connection reads only MAX_ROWS rows when a query does not say how many
        return (new FileCache())->remember('ai-schema-v2-' . ($_ENV['DB_HOST'] ?? '') . ($_ENV['DB_DATABASE'] ?? ''), 3600, function () {
            $this->connect();
            $sizes = $this->pdo->query("SELECT TABLE_NAME, TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() LIMIT 100000")->fetchAll(PDO::FETCH_KEY_PAIR);
            $tables = [];
            foreach ($this->pdo->query("SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION LIMIT 100000")->fetchAll(PDO::FETCH_NUM) as [$table, $column]) {
                if (!ReadOnlySql::isSecret($table) && !ReadOnlySql::isSecret($column)) {
                    $tables[$table][] = $column;
                }
            }
            $lines = [];
            foreach ($tables as $table => $columns) {
                $lines[] = $table . (($sizes[$table] ?? 0) > self::LARGE_TABLE ? ' [large]' : '') . ': ' . implode(', ', $columns);
            }
            return [implode("\n", $lines)];
        })[0];
    }

    private function connect()
    {
        if ($this->pdo) {
            return;
        }
        $pdo = new PDO(
            'mysql:host=' . ($_ENV['DB_HOST'] ?? '127.0.0.1') . (empty($_ENV['DB_PORT']) ? '' : ';port=' . $_ENV['DB_PORT']) . ';dbname=' . $_ENV['DB_DATABASE'] . ';charset=utf8mb4',
            $_ENV['AI_DB_USERNAME'] ?? $_ENV['DB_USERNAME'],
            $_ENV['AI_DB_PASSWORD'] ?? $_ENV['DB_PASSWORD'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
                PDO::MYSQL_ATTR_LOCAL_INFILE => false,
                // Rows are read one by one, so a query without a LIMIT does not fill the memory
                PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => false,
            ]
        );
        $this->otherDatabases = $pdo->query('SHOW DATABASES')->fetchAll(PDO::FETCH_COLUMN);
        $pdo->exec('SET SESSION TRANSACTION READ ONLY');
        $pdo->exec('SET SESSION max_statement_time = ' . self::MAX_SECONDS . ', sql_select_limit = ' . (self::MAX_ROWS + 1) . ', wait_timeout = 600');
        $this->pdo = $pdo;
    }
}
