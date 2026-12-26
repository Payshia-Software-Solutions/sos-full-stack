<?php

/**
 * Small JSON file cache for expensive read-only aggregates.
 * Files live in the system temp directory, never in the web root.
 * A cache failure is never fatal: the value is simply computed again.
 */
class FileCache
{
    private $dir;

    public function __construct($dir = null)
    {
        $this->dir = $dir ?? sys_get_temp_dir();
    }

    public function remember($key, $ttlSeconds, callable $compute)
    {
        $file = $this->dir . DIRECTORY_SEPARATOR . 'sos-cache-' . hash('sha256', $key) . '.json';

        clearstatcache(true, $file);
        if (is_file($file) && time() - filemtime($file) < $ttlSeconds) {
            $cached = json_decode((string)@file_get_contents($file), true);
            if (is_array($cached)) {
                return $cached;
            }
        }

        $value = $compute();

        // Write to a temp file and rename, so a reader never sees a half-written file.
        $tmp = @tempnam($this->dir, 'sos');
        if ($tmp !== false) {
            if (@file_put_contents($tmp, json_encode($value)) === false || !@rename($tmp, $file)) {
                @unlink($tmp);
            }
        }

        return $value;
    }
}
