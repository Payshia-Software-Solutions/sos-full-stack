<?php

/** A problem with the AI service, with a message that the user may read. */
class AiException extends RuntimeException
{
    /** The message inside an error reply such as {"error": {"message": "…"}} */
    public static function reason($body, $otherwise)
    {
        $body = is_string($body) ? json_decode($body, true) : json_decode(json_encode($body), true);
        $message = $body['error']['message'] ?? null;
        return mb_substr(is_string($message) ? $message : $otherwise, 0, 300);
    }
}
