<?php
require_once __DIR__ . '/../models/AdminDashboard.php';
require_once __DIR__ . '/../helpers/FileCache.php';

function test_dashboard_summary_shape()
{
    $now = new DateTimeImmutable('2026-12-26 12:00:00');
    $row = fn($section, $label, $total, $oldest, $recent) => compact('section', 'label', 'total', 'oldest', 'recent');
    $s = AdminDashboard::shapeSummary([
        $row('queue', 'kyc', 6, '2026-12-16 11:00:00', 2),
        $row('queue', 'profile_edits', 0, null, null),
        $row('queue', 'payment_requests', 1, '2026-12-26 13:00:00', 1),
        $row('ticket', 'Open', 10, '2026-09-20 00:00:00', 0),
        $row('lead', 'Follow-up', 2, '2026-12-01 00:00:00', 0),
        $row('lead', 'Enrolled', 1, '2026-12-25 00:00:00', 1),
    ], $now);

    assert_same(['count' => 6, 'new_this_week' => 2, 'oldest_days' => 10], $s['queues']['kyc']);
    assert_same(['count' => 0, 'new_this_week' => 0, 'oldest_days' => null], $s['queues']['profile_edits']);
    assert_same(0, $s['queues']['payment_requests']['oldest_days'], 'clock skew never gives a negative age');
    assert_same(AdminDashboard::QUEUES, array_keys($s['queues']), 'every queue is always present');
    assert_same(10, $s['tickets']->Open);
    assert_same(['total' => 3, 'new_this_week' => 1, 'follow_up' => 2, 'converted' => 1, 'conversion_rate' => 33.3], $s['leads']);
}

function test_dashboard_summary_empty()
{
    $s = AdminDashboard::shapeSummary([], new DateTimeImmutable());
    assert_same(0.0, $s['leads']['conversion_rate']);
    assert_same('{}', json_encode($s['tickets']));
}

function test_dashboard_finance_periods()
{
    assert_same([
        'today' => '2026-12-26', 'month_start' => '2026-12-01',
        'last_month_start' => '2026-11-01', 'last_month_same_day' => '2026-11-26',
    ], AdminDashboard::financePeriods(new DateTimeImmutable('2026-12-26 20:00:00')));
    $mar = AdminDashboard::financePeriods(new DateTimeImmutable('2027-03-31'));
    assert_same('2027-02-01', $mar['last_month_start']);
    assert_same('2027-02-28', $mar['last_month_same_day'], 'clamped to the shorter month');
    assert_same('2026-12-01', AdminDashboard::financePeriods(new DateTimeImmutable('2027-01-05'))['last_month_start']);
}

function test_file_cache_reuses_then_expires()
{
    $cache = new FileCache();
    $key = uniqid('test', true);
    $calls = 0;
    $compute = function () use (&$calls) { return ['n' => ++$calls]; };
    assert_same(['n' => 1], $cache->remember($key, 60, $compute));
    assert_same(['n' => 1], $cache->remember($key, 60, $compute), 'served from cache');
    assert_same(['n' => 2], $cache->remember($key, 0, $compute), 'expired');
    unlink(sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'sos-cache-' . hash('sha256', $key) . '.json');
}
