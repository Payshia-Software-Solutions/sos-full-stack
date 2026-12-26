<?php

require_once __DIR__ . '/../models/StudentSearch.php';

class StudentSearchController
{
    private $model;

    public function __construct($pdo)
    {
        $this->model = new StudentSearch($pdo);
    }

    public function search()
    {
        $text = $_GET['q'] ?? '';
        if (!is_string($text) || !mb_check_encoding($text, 'UTF-8')) {
            http_response_code(400);
            echo json_encode(['error' => 'The search text is not valid']);
            return;
        }
        try {
            echo json_encode($this->model->search($text), JSON_INVALID_UTF8_SUBSTITUTE);
        } catch (PDOException $e) {
            error_log('Student search failed: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['error' => 'The search did not work. Try again.']);
        }
    }
}
