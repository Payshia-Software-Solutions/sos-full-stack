<?php
require_once __DIR__ . '/../models/Winpharma/WinPharmaSubmission.php';

function test_winpharma_graded_between()
{
    assert_same(['1 = 1', []], WinPharmaSubmission::gradedBetween('', ''));
    assert_same(['1 = 1 AND s.update_at >= ? AND s.update_at < ?', ['2026-12-01', '2027-01-01']],
        WinPharmaSubmission::gradedBetween('2026-12-01', '2026-12-31', 's.update_at'), 'the last day is included');
    assert_same(['1 = 1 AND update_at < ?', ['2026-03-01']], WinPharmaSubmission::gradedBetween('', '2026-02-28'));
}

function test_winpharma_day_filter()
{
    foreach (['' => true, '2026-12-31' => true, '2026-02-30' => false, '2026-1-1' => false, "2026-01-01' OR 1" => false] as $day => $ok) {
        assert_same($ok, WinPharmaSubmission::isDayOrEmpty((string)$day), "day '$day'");
    }
}
