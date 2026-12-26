<?php

/** The rules for a query that the AI wrote. Kept apart from the database so that every rule can be tested. */
class ReadOnlySql
{
    /** Columns that no answer needs: passwords, codes and keys. Matches a whole column or table name. */
    const SECRET_NAMES = '/pass_?(word|wd|key)|secret|api_?key|^otp$|(^|_)token$|^hash_value$|^enrol(lment)?_key$|^ai_\w*$/i';
    const SYSTEM_SCHEMAS = ['information_schema', 'mysql', 'performance_schema', 'sys'];
    const BLOCKED_FUNCTIONS = ['sleep', 'benchmark', 'load_file', 'get_lock', 'release_lock', 'release_all_locks', 'is_free_lock', 'is_used_lock',
        'master_pos_wait', 'master_gtid_wait', 'nextval', 'setval', 'lastval'];

    public static function isSecret($name)
    {
        return (bool)preg_match(self::SECRET_NAMES, $name);
    }

    /**
     * The reason why a query may not run, or null when it may.
     * The connection is read only as well; this also protects secret columns, other databases and server load.
     */
    public static function reasonToRefuse($sql, array $otherDatabases = [])
    {
        $tokens = self::tokens($sql);
        if ($tokens === null) {
            return 'Comments, variables and unfinished quotes are not allowed.';
        }
        if ($tokens && end($tokens)[1] === ';') {
            array_pop($tokens);
        }
        if (!$tokens || !in_array(strtolower($tokens[0][1]), ['select', 'with'], true) || $tokens[0][0] !== 'word') {
            return 'Only one SELECT query is allowed.';
        }

        $schemas = array_map('strtolower', array_merge(self::SYSTEM_SCHEMAS, $otherDatabases));
        foreach ($tokens as $i => [$type, $text]) {
            $lower = strtolower($text);
            $next = $tokens[$i + 1] ?? ['end', ''];
            if ($text === ';') {
                return 'Only one query at a time is allowed.';
            }
            if ($type === 'word' || $type === 'name') {
                if (self::isSecret($text)) {
                    return "`$text` holds passwords, codes or private data and cannot be read.";
                }
                if (in_array($lower, $schemas, true)) {
                    return "The database `$text` cannot be read. Name tables without a database name.";
                }
                if ($type === 'word' && $lower === 'into') {
                    return 'INTO is not allowed.';
                }
                if ($type === 'word' && (($lower === 'for' && strtolower($next[1]) === 'update') || ($lower === 'lock' && strtolower($next[1]) === 'in'))) {
                    return 'Locking rows is not allowed.';
                }
                if ($next[1] === '(' && in_array($lower, self::BLOCKED_FUNCTIONS, true)) {
                    return "The function $text is not allowed.";
                }
            }
            // "*" is allowed in COUNT(*) and as multiplication. "SELECT *" could return a secret column under another name.
            if ($text === '*' && !(strtolower($tokens[$i - 2][1] ?? '') === 'count' && $next[1] === ')') && !self::startsValue($next)) {
                return 'Name the columns instead of using *.';
            }
        }
        return null;
    }

    private static function startsValue(array $token)
    {
        [$type, $text] = $token;
        return $type === 'name' || $type === 'string' || $type === 'number' || in_array($text, ['(', '-', '+'], true)
            || ($type === 'word' && !in_array(strtolower($text), ['from', 'where', 'limit', 'union', 'order', 'group', 'having', 'except', 'intersect', 'window', 'procedure', 'into', 'for'], true));
    }

    /** [type, text] of each part: word, name (in backticks), string, number or symbol. null when it has a comment, a variable or an open quote. */
    private static function tokens($sql)
    {
        $pattern = '/\G(?:
            (?<space>\s+)
            |(?<bad>\#|--|\/\*|@)
            |(?<string>\'(?:[^\'\\\\]|\\\\.|\'\')*\'|"(?:[^"\\\\]|\\\\.|"")*")
            |`(?<name>(?:[^`]|``)+)`
            |(?<number>\d+(?:\.\d+)?(?![\w$\x80-\xff]))
            |(?<word>[\w$\x80-\xff]+)
            |(?<symbol>[^\w\s\'"`])
        )/xs';
        $tokens = [];
        $at = 0;
        while ($at < strlen($sql)) {
            if (!preg_match($pattern, $sql, $m, PREG_UNMATCHED_AS_NULL, $at)) {
                return null;
            }
            $at += strlen($m[0]);
            if ($m['bad'] !== null) {
                return null;
            }
            foreach (['string', 'name', 'number', 'word', 'symbol'] as $type) {
                if ($m[$type] !== null) {
                    $tokens[] = [$type, $m[$type]];
                }
            }
        }
        return $tokens;
    }
}
