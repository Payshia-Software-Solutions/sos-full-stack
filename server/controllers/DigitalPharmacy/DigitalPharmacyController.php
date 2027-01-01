<?php

require_once __DIR__ . '/../../models/DigitalPharmacy/DigitalPharmacy.php';

class DigitalPharmacyController
{
    private $game;

    public function __construct($pdo)
    {
        $this->game = new DigitalPharmacy($pdo);
    }

    public function cases($student)
    {
        $this->send(fn() => $this->game->cases($student));
    }

    public function start()
    {
        $this->send(function () {
            $data = $this->body();
            $student = trim((string)($data['student_number'] ?? ''));
            if ($student === '') throw new InvalidArgumentException('student_number is required.');
            return $this->game->start($student, (int)($data['case_id'] ?? 0));
        });
    }

    public function state($token)
    {
        $this->send(fn() => $this->game->state($token));
    }

    public function answer($token)
    {
        $this->send(fn() => $this->game->answer($token, $this->body()));
    }

    private function body()
    {
        $data = json_decode(file_get_contents('php://input'), true);
        if (!is_array($data)) throw new InvalidArgumentException('Invalid input.');
        return $data;
    }

    private function send(callable $work)
    {
        try {
            $result = $work();
            if ($result === null) {
                http_response_code(404);
                $result = ['error' => 'Not found'];
            }
        } catch (InvalidArgumentException $e) {
            http_response_code(422);
            $result = ['error' => $e->getMessage()];
        } catch (Throwable $e) {
            error_log('Digital Pharmacy: ' . $e->getMessage());
            http_response_code(500);
            $result = ['error' => 'Something went wrong. Please try again.'];
        }
        echo json_encode($result);
    }
}
