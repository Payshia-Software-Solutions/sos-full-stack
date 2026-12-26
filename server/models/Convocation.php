<?php
// models/Convocation.php

require_once __DIR__ . '/ConvocationListFinalize.php';


class Convocation
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function getAllConvocations()
    {
        $stmt = $this->pdo->prepare("SELECT * FROM `convocations`");
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getConvocationById($id)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM `convocations` WHERE `id` = ?");
        $stmt->execute([$id]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function createConvocation($data)
    {
        $stmt = $this->pdo->prepare("INSERT INTO `convocations` (`convocation_name`, `held_on`, `session_count`, `parent_seats`, `parent_seat_price`, `refreshment_tokens`, `refreshment_token_price`, `student_seats`, `session_2`, `created_by`, `created_at`, `accept_booking`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $data['convocation_name'],
            $data['held_on'],
            $data['session_count'],
            $data['parent_seats'],
            $data['parent_seat_price'] ?? 750.00,
            $data['refreshment_tokens'] ?? 0,
            $data['refreshment_token_price'] ?? 0.00,
            $data['student_seats'],
            $data['session_2'],
            $data['created_by'],
            $data['created_at'],
            $data['accept_booking']
        ]);
        $this->saveListCutoff((int)$this->pdo->lastInsertId(), $data);
    }

    /**
     * Student list cutoff from the ceremony form ("YYYY-MM-DD" = end of that day, "" clears).
     * Only when the form sends list_cutoff_at, so older clients keep working.
     */
    private function saveListCutoff(int $id, $data): void
    {
        if (!$id || !is_array($data) || !array_key_exists('list_cutoff_at', $data)) return;
        $finalizer = new ConvocationListFinalize($this->pdo);
        // Before the list_cutoff_at migration the column is absent: skip instead of failing the save
        $row = $finalizer->convocation($id);
        if (!$row || !array_key_exists('list_cutoff_at', $row)) return;
        $cutoff = ConvocationListFinalize::parseCutoff($data['list_cutoff_at']);
        if ($cutoff === false) throw new InvalidArgumentException('List cutoff must be a date (YYYY-MM-DD).');
        $finalizer->setCutoff($id, $cutoff);
    }

    public function updateConvocation($id, $data)
    {
        // Cutoff first: if it is refused (finalized list, bad date) nothing else is saved
        $this->saveListCutoff((int)$id, $data);
        $stmt = $this->pdo->prepare("UPDATE `convocations` SET `convocation_name` = ?, `held_on` = ?, `session_count` = ?, `parent_seats` = ?, `parent_seat_price` = ?, `refreshment_tokens` = ?, `refreshment_token_price` = ?, `student_seats` = ?, `session_2` = ?, `created_by` = ?, `created_at` = ?, `accept_booking` = ? WHERE `id` = ?");
        $stmt->execute([
            $data['convocation_name'],
            $data['held_on'],
            $data['session_count'],
            $data['parent_seats'],
            $data['parent_seat_price'] ?? 750.00,
            $data['refreshment_tokens'] ?? 0,
            $data['refreshment_token_price'] ?? 0.00,
            $data['student_seats'],
            $data['session_2'],
            $data['created_by'],
            $data['created_at'],
            $data['accept_booking'],
            $id
        ]);
    }

    public function deleteConvocation($id)
    {
        $stmt = $this->pdo->prepare("DELETE FROM `convocations` WHERE `id` = ?");
        $stmt->execute([$id]);
    }

    public function updateAcceptBooking($id, $status)
    {
        $stmt = $this->pdo->prepare("UPDATE `convocations` SET `accept_booking` = ? WHERE `id` = ?");
        $stmt->execute([$status, $id]);
        return $stmt->rowCount();
    }
}
