<?php

require_once __DIR__ . '/../models/AdminDashboard.php';
require_once __DIR__ . '/../helpers/FileCache.php';

class AdminDashboardController
{
    const SUMMARY_TTL = 60;
    const FINANCE_TTL = 300;

    private $model;
    private $cache;

    public function __construct($pdo)
    {
        $this->model = new AdminDashboard($pdo);
        $this->cache = new FileCache();
    }

    public function getSummary()
    {
        $this->respond('summary', self::SUMMARY_TTL, function () {
            return $this->model->getSummary(new DateTimeImmutable());
        });
    }

    public function getFinance()
    {
        $this->respond('finance', self::FINANCE_TTL, function () {
            return $this->model->getFinance(new DateTimeImmutable());
        });
    }

    public function getMonthlyIncome()
    {
        $this->respond('income', self::FINANCE_TTL, function () {
            return $this->model->getMonthlyIncome(new DateTimeImmutable());
        });
    }

    public function getMonthlyEnrollments()
    {
        $this->respond('enrollments', self::FINANCE_TTL, function () {
            return $this->model->getMonthlyEnrollments(new DateTimeImmutable());
        });
    }

    public function getNewestBatches()
    {
        $this->respond('batches', self::FINANCE_TTL, function () {
            return $this->model->getNewestBatches(new DateTimeImmutable());
        });
    }

    /** The next ceremony, or the one with this id */
    public function getConvocation($id = null)
    {
        $id = $id === null ? null : (int)$id;
        $this->respond("convocation-$id", self::SUMMARY_TTL, function () use ($id) {
            return $this->model->getConvocation(new DateTimeImmutable(), $id);
        });
    }

    private function respond($name, $ttl, callable $compute)
    {
        // The key names the database, so two installs on one machine never share a cache.
        $key = implode('|', ['admin-dashboard-v2', $name, $_ENV['DB_HOST'] ?? '', $_ENV['DB_DATABASE'] ?? '']);
        try {
            echo json_encode($this->cache->remember($key, $ttl, $compute));
        } catch (Exception $e) {
            error_log("Admin dashboard $name failed: " . $e->getMessage());
            http_response_code(500);
            echo json_encode(['error' => "Failed to load dashboard $name"]);
        }
    }
}
