<?php
// controllers/ConvocationMedalRuleController.php

require_once './models/ConvocationMedalRule.php';
require_once './models/ConvocationAutoMedals.php';
require_once './models/ConvocationFinalReport.php';
require_once './models/ConvocationListFinalize.php';

class ConvocationMedalRuleController
{
    private $pdo;
    private $model;
    private $autoMedals;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->model = new ConvocationMedalRule($pdo);
        $this->autoMedals = new ConvocationAutoMedals($pdo);
    }

    // POST /convocations/{id}/generate-medals
    public function generate($convocationId)
    {
        try {
            $this->json(200, $this->autoMedals->generate((int)$convocationId));
        } catch (PDOException $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // GET /convocations/{id}/final-report
    public function finalReport($convocationId)
    {
        try {
            $report = (new ConvocationFinalReport($this->pdo))->build((int)$convocationId);
            if ($report === null) return $this->json(404, ['error' => 'Convocation not found']);
            $this->json(200, $report);
        } catch (PDOException $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // GET /convocations/{id}/medal-report
    public function report($convocationId)
    {
        try {
            $this->json(200, ['rows' => $this->autoMedals->report((int)$convocationId)]);
        } catch (PDOException $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    private function json($code, $body)
    {
        http_response_code($code);
        echo json_encode($body);
    }

    private function input()
    {
        $data = json_decode(file_get_contents('php://input'), true);
        return is_array($data) ? $data : [];
    }

    // GET /convocations/{id}/medal-rules
    public function getSettings($convocationId)
    {
        try {
            $this->json(200, [
                'mode' => $this->model->getMode((int)$convocationId),
                'medals_generated_at' => $this->model->getGeneratedAt((int)$convocationId),
                'rules' => (object)$this->model->getRules((int)$convocationId),
            ]);
        } catch (PDOException $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // PUT /convocations/{id}/medal-rules/{parentCourseId}
    public function saveCourseRules($convocationId, $parentCourseId)
    {
        $data = $this->input();
        if (!isset($data['rules']) || !is_array($data['rules'])) {
            return $this->json(400, ['error' => 'rules must be an array']);
        }
        $this->saveAndRespond((int)$convocationId, (int)$parentCourseId, $data['rules']);
    }

    // POST /convocations/{id}/medal-rules/{parentCourseId}/defaults
    public function applyDefaults($convocationId, $parentCourseId)
    {
        $this->saveAndRespond((int)$convocationId, (int)$parentCourseId, $this->model->defaultRules());
    }

    private function saveAndRespond(int $convocationId, int $parentCourseId, array $rules)
    {
        try {
            $this->model->saveCourseRules($convocationId, $parentCourseId, $rules);
            $this->json(200, ['rules' => $this->model->getRules($convocationId)[$parentCourseId] ?? []]);
        } catch (InvalidArgumentException $e) {
            $this->json(400, ['error' => $e->getMessage()]);
        } catch (PDOException $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // PUT /convocations/{id}/medal-mode
    public function setMode($convocationId)
    {
        $data = $this->input();
        try {
            $this->model->setMode((int)$convocationId, (string)($data['medal_mode'] ?? ''));
            $this->json(200, ['medal_mode' => $data['medal_mode']]);
        } catch (InvalidArgumentException $e) {
            $this->json(400, ['error' => $e->getMessage()]);
        } catch (PDOException $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // POST /convocations/{id}/finalize-list  (convocation flag only; bookings are not changed)
    public function finalizeList($convocationId)
    {
        $finalizer = new ConvocationListFinalize($this->pdo);
        try {
            if (!$finalizer->convocation((int)$convocationId)) {
                $this->json(404, ['error' => 'Convocation not found']);
                return;
            }
            $this->json(200, ['finalized_at' => $finalizer->finalize((int)$convocationId)]);
        } catch (Throwable $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // POST /convocations/{id}/assign-ceremony-numbers  body {numbers: [{reference_number, ceremony_number}]}
    public function assignCeremonyNumbers($convocationId)
    {
        $finalizer = new ConvocationListFinalize($this->pdo);
        try {
            if (!$finalizer->convocation((int)$convocationId)) {
                $this->json(404, ['error' => 'Convocation not found']);
                return;
            }
            $numbers = $this->input()['numbers'] ?? null;
            if (!is_array($numbers)) {
                $this->json(422, ['error' => 'numbers must be a list']);
                return;
            }
            $mode = $this->input()['mode'] ?? 'all';
            if (!in_array($mode, ['all', 'validate', 'chunk'], true)) $mode = 'all';
            $this->json(200, $finalizer->assignNumbers((int)$convocationId, $numbers, $mode));
        } catch (InvalidArgumentException $e) {
            $this->json(422, ['error' => $e->getMessage()]);
        } catch (Throwable $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // POST /convocations/{id}/unfinalize-list
    public function unfinalizeList($convocationId)
    {
        $finalizer = new ConvocationListFinalize($this->pdo);
        try {
            if (!$finalizer->convocation((int)$convocationId)) {
                $this->json(404, ['error' => 'Convocation not found']);
                return;
            }
            $finalizer->unfinalize((int)$convocationId);
            $this->json(200, ['finalized_at' => null]);
        } catch (Throwable $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // POST /convocations/{id}/clear-ceremony-numbers  (active bookings: number removed, back to pending)
    public function clearCeremonyNumbers($convocationId)
    {
        $finalizer = new ConvocationListFinalize($this->pdo);
        try {
            if (!$finalizer->convocation((int)$convocationId)) {
                $this->json(404, ['error' => 'Convocation not found']);
                return;
            }
            $this->json(200, ['count' => $finalizer->clearNumbers((int)$convocationId)]);
        } catch (Throwable $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    // POST /convocations/{id}/list-cutoff  body {cutoff: "YYYY-MM-DD" | "YYYY-MM-DD HH:MM" | null}
    public function setListCutoff($convocationId)
    {
        $finalizer = new ConvocationListFinalize($this->pdo);
        try {
            if (!$finalizer->convocation((int)$convocationId)) {
                $this->json(404, ['error' => 'Convocation not found']);
                return;
            }
            $cutoff = ConvocationListFinalize::parseCutoff($this->input()['cutoff'] ?? null);
            if ($cutoff === false) {
                $this->json(422, ['error' => 'cutoff must be a date (YYYY-MM-DD) or date and time']);
                return;
            }
            $finalizer->setCutoff((int)$convocationId, $cutoff);
            $this->json(200, ['list_cutoff_at' => $cutoff]);
        } catch (ListCutoffLockedException $e) {
            $this->json(409, ['error' => $e->getMessage()]);
        } catch (Throwable $e) {
            $this->json(500, ['error' => 'Database error: ' . $e->getMessage()]);
        }
    }
}
