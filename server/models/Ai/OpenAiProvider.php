<?php

/** ChatGPT models, through the Responses API. OpenAI has no official PHP SDK, so this uses curl. */
class OpenAiProvider
{
    const MAX_TOKENS = 32000;
    /** Chat models that can use tools. Leaves out audio, image and other special models. */
    const CHAT_MODELS = '/^(gpt-[5-9]|gpt-\d{2}|o[3-9])(?!.*(audio|image|realtime|transcribe|tts|search|chat|codex|instruct|deep-research))/';

    private $apiKey;
    private $model;
    private $baseUrl;
    private $system;
    private $tools;
    private $input = [];

    public function __construct($apiKey, $model = null, $baseUrl = null)
    {
        $this->apiKey = $apiKey;
        $this->model = $model;
        $this->baseUrl = $baseUrl ?? 'https://api.openai.com';
    }

    public function models()
    {
        $body = '';
        $this->request('/v1/models', null, function ($chunk) use (&$body) {
            $body .= $chunk;
        }, 30);
        $models = array_values(array_filter(json_decode($body, true)['data'] ?? [], fn($model) => preg_match(self::CHAT_MODELS, $model['id'])));
        usort($models, fn($a, $b) => [$b['created'] ?? 0, $a['id']] <=> [$a['created'] ?? 0, $b['id']]);
        return array_map(fn($model) => ['id' => $model['id'], 'name' => $model['id']], $models);
    }

    public function start($system, array $tool, array $history)
    {
        $this->system = $system;
        $this->tools = [['type' => 'function', 'name' => $tool['name'], 'description' => $tool['description'], 'parameters' => $tool['schema'], 'strict' => true]];
        $this->input = $history;
    }

    public function step(callable $onText, $mayUseTools)
    {
        $final = null;
        $buffer = '';
        $onChunk = function ($chunk) use (&$final, &$buffer, $onText) {
            $buffer .= $chunk;
            while (preg_match('/\r?\n\r?\n/', $buffer, $m, PREG_OFFSET_CAPTURE)) {
                $block = substr($buffer, 0, $m[0][1]);
                $buffer = substr($buffer, $m[0][1] + strlen($m[0][0]));
                $data = '';
                foreach (preg_split('/\r?\n/', $block) as $line) {
                    if (strncmp($line, 'data:', 5) === 0) {
                        $data .= ltrim(substr($line, 5), ' ');
                    }
                }
                // Objects stay objects, so that the items go back exactly as they came
                $event = json_decode($data);
                $type = $event->type ?? '';
                if ($type === 'response.output_text.delta' || $type === 'response.refusal.delta') {
                    $onText($event->delta);
                } elseif (in_array($type, ['response.completed', 'response.incomplete', 'response.failed'], true)) {
                    $final = $event->response;
                } elseif ($type === 'error') {
                    throw new AiException('ChatGPT: ' . mb_substr($event->message ?? $event->error->message ?? 'unknown error', 0, 300));
                }
            }
        };
        $this->request('/v1/responses', [
            'model' => $this->model,
            'instructions' => $this->system,
            'input' => $this->input,
            'tools' => $this->tools,
            'tool_choice' => $mayUseTools ? 'auto' : 'none',
            'max_output_tokens' => self::MAX_TOKENS,
            // Student data is not kept in the OpenAI account
            'store' => false,
            'stream' => true,
        ], $onChunk, 280);

        if (!$final) {
            throw new AiException('The connection to ChatGPT ended early. Try again.');
        }
        if ($final->status === 'failed') {
            throw new AiException('ChatGPT: ' . mb_substr($final->error->message ?? 'the request failed', 0, 300));
        }
        array_push($this->input, ...$final->output);
        $calls = [];
        if ($final->status === 'completed') {
            foreach ($final->output as $item) {
                if ($item->type === 'function_call') {
                    $calls[] = ['id' => $item->call_id, 'name' => $item->name, 'input' => (array)json_decode($item->arguments, true)];
                }
            }
        }
        $reason = $final->incomplete_details->reason ?? null;
        return [
            'calls' => $calls,
            'stop' => $final->status === 'completed' ? 'done' : ($reason === 'content_filter' ? 'refused' : 'length'),
            'usage' => ['input' => $final->usage->input_tokens ?? 0, 'output' => $final->usage->output_tokens ?? 0],
        ];
    }

    public function addResults(array $results)
    {
        foreach ($results as $result) {
            $this->input[] = ['type' => 'function_call_output', 'call_id' => $result['id'], 'output' => $result['text']];
        }
    }

    private function request($path, $payload, callable $onChunk, $timeout)
    {
        $curl = curl_init($this->baseUrl . $path);
        $error = '';
        $thrown = null;
        curl_setopt_array($curl, [
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $this->apiKey, 'Content-Type: application/json'],
            CURLOPT_CONNECTTIMEOUT => 15,
            // Some networks connect over IPv6 and then get no answer
            CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_WRITEFUNCTION => function ($curl, $chunk) use ($onChunk, &$error, &$thrown) {
                if (curl_getinfo($curl, CURLINFO_RESPONSE_CODE) >= 400) {
                    $error .= $chunk;
                    return strlen($chunk);
                }
                try {
                    $onChunk($chunk);
                } catch (Throwable $e) {
                    // Returning less than the length ends the request
                    $thrown = $e;
                    return 0;
                }
                return strlen($chunk);
            },
        ]);
        if ($payload !== null) {
            curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
        }
        $ok = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        if ($thrown) {
            throw $thrown;
        }
        if ($status === 401) {
            throw new AiException('ChatGPT did not accept the API key. Check it in Settings.');
        }
        if ($status >= 400) {
            throw new AiException('ChatGPT: ' . AiException::reason($error, "error $status"));
        }
        if (!$ok) {
            error_log('OpenAI connection: ' . curl_error($curl));
            throw new AiException('ChatGPT could not be reached. Try again.');
        }
    }
}
