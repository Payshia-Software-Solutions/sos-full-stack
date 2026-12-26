<?php

require_once __DIR__ . '/../../ai/vendor/autoload.php';

use Anthropic\Client;
use Anthropic\Core\Exceptions\APIConnectionException;
use Anthropic\Core\Exceptions\APIStatusException;
use Anthropic\Core\Exceptions\AuthenticationException;
use Anthropic\Core\Exceptions\RateLimitException;
use Anthropic\Lib\Streaming\MessageAccumulator;
use Anthropic\Messages\RawContentBlockDeltaEvent;
use Anthropic\Messages\TextDelta;
use GuzzleHttp\Client as GuzzleClient;

/** Claude, through the official Anthropic SDK. The SDK has its own vendor folder (server/ai), so the rest of the API does not depend on it. */
class ClaudeProvider
{
    const MAX_TOKENS = 16000;

    private $client;
    private $model;
    private $system;
    private $tools;
    private $messages = [];

    public function __construct($apiKey, $model = null, $baseUrl = null)
    {
        $this->model = $model;
        $this->client = new Client(apiKey: $apiKey, baseUrl: $baseUrl, requestOptions: [
            // IPv4: some networks connect over IPv6 and then get no answer
            'transporter' => new GuzzleClient(['force_ip_resolve' => 'v4', 'timeout' => 30]),
            'streamingTransporter' => new GuzzleClient(['force_ip_resolve' => 'v4', 'stream' => true, 'timeout' => 120, 'read_timeout' => 120]),
            'maxRetries' => 2,
        ]);
    }

    /** [['id', 'name'], …], the newest first */
    public function models()
    {
        return $this->guard(function () {
            $models = [];
            foreach ($this->client->models->list(limit: 100)->pagingEachItem() as $model) {
                $models[] = ['id' => $model->id, 'name' => $model->displayName ?? $model->id];
            }
            return $models;
        });
    }

    /** $history: [['role' => user|assistant, 'content' => text], …] */
    public function start($system, array $tool, array $history)
    {
        // The rules and the table list are the same for every question, so they are cached
        $this->system = [['type' => 'text', 'text' => $system, 'cacheControl' => ['type' => 'ephemeral']]];
        $this->tools = [['name' => $tool['name'], 'description' => $tool['description'], 'inputSchema' => $tool['schema']]];
        $this->messages = $history;
    }

    /** One reply of the model. Returns ['calls' => [['id', 'name', 'input']], 'stop' => done|length|refused, 'usage' => …] */
    public function step(callable $onText, $mayUseTools)
    {
        return $this->guard(function () use ($onText, $mayUseTools) {
            $stream = $this->client->messages->createStream(
                maxTokens: self::MAX_TOKENS,
                messages: $this->messages,
                model: $this->model,
                // Moves along with the conversation, so each step reads the earlier steps from the cache
                cacheControl: ['type' => 'ephemeral'],
                system: $this->system,
                toolChoice: ['type' => $mayUseTools ? 'auto' : 'none'],
                tools: $this->tools,
            );
            $reply = MessageAccumulator::forMessages();
            foreach ($stream as $event) {
                $reply->accumulate($event);
                if ($event instanceof RawContentBlockDeltaEvent && $event->delta instanceof TextDelta) {
                    $onText($event->delta->text);
                }
            }
            if (!$reply->isComplete()) {
                throw new AiException('The connection to Claude ended early. Try again.');
            }
            $message = $reply->message();
            // Sent back unchanged: the thinking blocks belong to this conversation
            $this->messages[] = ['role' => 'assistant', 'content' => $message->content];

            $calls = [];
            if ($message->stopReason === 'tool_use') {
                foreach ($message->content as $block) {
                    if ($block->type === 'tool_use') {
                        $calls[] = ['id' => $block->id, 'name' => $block->name, 'input' => (array)$block->input];
                    }
                }
            }
            $usage = $message->usage;
            return [
                'calls' => $calls,
                'stop' => ['max_tokens' => 'length', 'model_context_window_exceeded' => 'length', 'refusal' => 'refused'][$message->stopReason] ?? 'done',
                'usage' => [
                    'input' => $usage->inputTokens + ($usage->cacheCreationInputTokens ?? 0) + ($usage->cacheReadInputTokens ?? 0),
                    'output' => $usage->outputTokens,
                ],
            ];
        });
    }

    /** $results: [['id', 'text', 'ok'], …], one for every call of the last step */
    public function addResults(array $results)
    {
        $this->messages[] = ['role' => 'user', 'content' => array_map(fn($result) => [
            'type' => 'tool_result', 'toolUseID' => $result['id'], 'content' => $result['text'], 'isError' => !$result['ok'],
        ], $results)];
    }

    private function guard(callable $request)
    {
        try {
            return $request();
        } catch (AuthenticationException $e) {
            throw new AiException('Claude did not accept the API key. Check it in Settings.');
        } catch (RateLimitException $e) {
            throw new AiException('Claude is getting too many requests now. Wait a minute and try again.');
        } catch (APIStatusException $e) {
            throw new AiException('Claude: ' . mb_substr($e->getAPIMessage() ?? $e->getMessage(), 0, 300));
        } catch (APIConnectionException | \GuzzleHttp\Exception\GuzzleException $e) {
            error_log('Claude connection: ' . $e->getMessage());
            throw new AiException('Claude could not be reached. Try again.');
        }
    }
}
