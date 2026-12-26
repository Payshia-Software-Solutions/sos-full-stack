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

function test_dashboard_months()
{
    $months = AdminDashboard::lastMonths(new DateTimeImmutable('2027-03-31'));
    assert_same(12, count(array_unique($months)));
    assert_same(['2026-04-01', '2027-02-01', '2027-03-01'], [$months[0], $months[10], $months[11]]);
    assert_same(
        [['month' => '2027-02', 'total' => 0.0], ['month' => '2027-03', 'total' => 1500.5]],
        AdminDashboard::fillMonths([['month' => '2027-03', 'total' => '1500.5']], ['2027-02-01', '2027-03-01'])
    );
}

function test_dashboard_convocation_shape()
{
    $now = new DateTimeImmutable('2026-12-26 23:00:00');
    assert_same(null, AdminDashboard::shapeConvocation([], $now));
    $c = ['id' => '4', 'convocation_name' => 'C', 'held_on' => '2027-01-10 00:00:00.000000', 'session_count' => '2', 'student_seats' => '450', 'session_2' => '400', 'accept_booking' => '1',
        'guest_seat_limit' => '900', 'refreshment_limit' => '1000', 'package_name' => 'A', 'refreshments' => '5', 'new_this_week' => '3', 'received' => '1000.50', 'due' => '200.00', 'numbered' => '4', 'issued' => '2', 'printed' => '1'];
    $s = AdminDashboard::shapeConvocation([
        ['package_name' => 'B'] + $c + ['session' => '1', 'booked' => '50', 'paid' => '40', 'part_paid' => '8', 'guest_seats' => '100'],
        $c + ['session' => '1', 'booked' => '400', 'paid' => '400', 'part_paid' => '0', 'guest_seats' => '800'],
        $c + ['session' => '2', 'booked' => '10', 'paid' => '10', 'part_paid' => '0', 'guest_seats' => null],
    ], $now);
    assert_same([15, 460, 2, 8, 900], [$s['days_left'], $s['booked'], $s['unpaid'], $s['part_paid'], $s['guest_seats']]);
    assert_same([['session' => 1, 'booked' => 450, 'limit' => 450, 'guest_seats' => 900], ['session' => 2, 'booked' => 10, 'limit' => 400, 'guest_seats' => 0]], $s['sessions']);

    assert_same([['name' => 'A', 'booked' => 410], ['name' => 'B', 'booked' => 50]], $s['packages'], 'most booked first');
    assert_same([3001.5, 600.0, 9, 15, 900, 1000], [$s['received'], $s['due'], $s['new_this_week'], $s['refreshments'], $s['guest_seat_limit'], $s['refreshment_limit']]);

    $none = AdminDashboard::shapeConvocation([$c + ['session' => null, 'booked' => '0', 'paid' => null, 'part_paid' => null, 'guest_seats' => null]], $now);
    assert_same([0, 0], [$none['booked'], $none['sessions'][1]['booked']], 'ceremony without bookings');
    assert_same([], $none['packages']);
    assert_same(-20, AdminDashboard::shapeConvocation([$c + ['session' => null, 'booked' => '0', 'paid' => null, 'part_paid' => null, 'guest_seats' => null]], new DateTimeImmutable('2027-01-30 08:00:00'))['days_left'], 'held already');
}
