<?php
require_once __DIR__ . '/../models/ConvocationReportMath.php';

function report_conv() { return ['parent_seat_price' => null, 'refreshment_token_price' => '100']; }
function report_packages()
{
    return [
        10 => ['package_id' => 10, 'package_name' => 'With Garland', 'price' => '9000.00', 'garland' => '1', 'scroll' => 1,
               'graduation_cloth' => 1, 'certificate_file' => 1, 'photo_package' => 0, 'video_360' => 0, 'refreshments' => 0,
               'student_seat' => 1, 'parent_seat_count' => 2, 'vip_seat' => 2],
        20 => ['package_id' => 20, 'package_name' => 'Basic', 'price' => '6500.00', 'garland' => 0, 'scroll' => 1,
               'graduation_cloth' => 1, 'certificate_file' => 1, 'photo_package' => 0, 'video_360' => 1, 'refreshments' => 0,
               'student_seat' => 1, 'parent_seat_count' => 0, 'vip_seat' => 0],
    ];
}
function report_regs()
{
    return [
        ['package_id' => 10, 'session' => 1, 'additional_seats' => 2, 'refreshment_tokens' => 1, 'payment_amount' => '9000.00',
         'payment_status' => ' Paid', 'registration_status' => 'pending', 'course_id' => '1,1'],
        ['package_id' => 10, 'session' => 2, 'additional_seats' => '', 'refreshment_tokens' => null, 'payment_amount' => null,
         'payment_status' => 'pending', 'registration_status' => 'Pending', 'course_id' => '1,3'],
        ['package_id' => 10, 'session' => 2, 'additional_seats' => 0, 'refreshment_tokens' => 0, 'payment_amount' => '20000',
         'payment_status' => 'paid', 'registration_status' => 'approved', 'course_id' => '2'],
        ['package_id' => 99, 'session' => 1, 'additional_seats' => 0, 'refreshment_tokens' => 0, 'payment_amount' => '0',
         'payment_status' => 'pending', 'registration_status' => 'pending', 'course_id' => '1'],
        ['package_id' => 20, 'session' => 1, 'additional_seats' => 5, 'refreshment_tokens' => 5, 'payment_amount' => '0',
         'payment_status' => 'pending', 'registration_status' => 'Canceled', 'course_id' => '1'],
    ];
}

function test_report_payable_uses_fallback_seat_price()
{
    $regs = report_regs();
    // 9000 + 2*750 (fallback) + 1*100
    assert_same(10600.0, ConvocationReportMath::payable($regs[0], report_packages()[10], report_conv()));
    // unknown package: price 0
    assert_same(0.0, ConvocationReportMath::payable($regs[3], null, report_conv()));
}

// Review finding: the bookings page uses a "0.00" parent seat price as 0 (free seats); only a missing price falls back to 750
function test_report_payable_zero_seat_price_means_free_seats()
{
    $reg = ['additional_seats' => 2, 'refreshment_tokens' => 0];
    $pkg = ['price' => '1000'];
    assert_same(1000.0, ConvocationReportMath::payable($reg, $pkg, ['parent_seat_price' => '0.00', 'refreshment_token_price' => null]));
    assert_same(2500.0, ConvocationReportMath::payable($reg, $pkg, ['parent_seat_price' => '', 'refreshment_token_price' => null]));
}

function test_report_bookings_counts_active_and_groups_status()
{
    $b = ConvocationReportMath::bookings(report_regs());
    assert_same(4, $b['total_active']);
    assert_same([1 => 2, 2 => 2], $b['by_session']);
    assert_same(['pending' => 3, 'approved' => 1, 'canceled' => 1], $b['by_registration_status']);
    assert_same(['paid' => 2, 'pending' => 2], $b['by_payment_status']);
}

function test_report_finance_due_never_negative_per_booking()
{
    $f = ConvocationReportMath::finance(report_regs(), report_packages(), report_conv());
    // payable: 10600 + 9000 + 9000 + 0 = 28600 ; paid 9000 + 0 + 20000 + 0 = 29000
    assert_same(28600.0, $f['payable']);
    assert_same(29000.0, $f['paid']);
    // due: 1600 + 9000 + 0 (overpaid, not -11000) + 0
    assert_same(10600.0, $f['due']);
    assert_same(27000.0, $f['packages']);
    assert_same(1500.0, $f['additional_seats']);
    assert_same(100.0, $f['refreshment_tokens']);
}

function test_report_packages_unknown_package_named()
{
    $p = ConvocationReportMath::packages(report_regs(), report_packages(), report_conv());
    $names = array_column($p, 'package_name');
    assert_same(['Unknown package', 'With Garland'], $names);
    assert_same(3, $p[1]['bookings']);
    assert_same([1 => 1, 2 => 2], $p[1]['by_session']);
}

function test_report_items_per_session_and_total()
{
    $i = ConvocationReportMath::items(report_regs(), report_packages());
    assert_same(3, $i['total']['garland']);
    assert_same(6, $i['total']['vip_seats']);        // 2 x 3 bookings
    assert_same(2, $i['total']['additional_seats']); // canceled booking's 5 excluded
    assert_same(1, $i['total']['refreshment_tokens']);
    assert_same(1, $i['by_session'][1]['garland']);
    assert_same(2, $i['by_session'][2]['garland']);
    assert_same(0, $i['total']['video_360']);        // only the canceled Basic booking has it
}

function test_report_courses_counts_duplicate_ids_once()
{
    $c = ConvocationReportMath::courses(report_regs(), [1 => 'Cert', 2 => 'Adv', 3 => 'Workshop']);
    assert_same([
        ['parent_course_id' => 1, 'course_name' => 'Cert', 'bookings' => 3],
        ['parent_course_id' => 2, 'course_name' => 'Adv', 'bookings' => 1],
        ['parent_course_id' => 3, 'course_name' => 'Workshop', 'bookings' => 1],
    ], $c);
}

function test_report_empty_convocation_has_zeros()
{
    $f = ConvocationReportMath::finance([], [], report_conv());
    assert_same(0.0, $f['due']);
    $i = ConvocationReportMath::items([], []);
    assert_same(0, $i['total']['garland']);
    assert_same(0, ConvocationReportMath::bookings([])['total_active']);
}

function test_report_medals_override_counts_as_manual()
{
    $rows = [
        ['medal_name' => 'Gold Medal', 'source' => 'auto', 'parent_course_name' => 'Cert'],
        ['medal_name' => 'Gold Medal', 'source' => 'override', 'parent_course_name' => 'Cert'],
        ['medal_name' => 'Special Merit Medal', 'source' => 'manual', 'parent_course_name' => 'Adv'],
        ['medal_name' => '', 'source' => '', 'parent_course_name' => 'Adv'],
    ];
    $types = [['id' => 1, 'name' => 'Gold Medal'], ['id' => 4, 'name' => 'Special Merit Medal']];
    $m = ConvocationReportMath::medals($rows, $types);
    assert_same([
        ['medal_type_id' => 1, 'name' => 'Gold Medal', 'total' => 2, 'auto' => 1, 'manual' => 1],
        ['medal_type_id' => 4, 'name' => 'Special Merit Medal', 'total' => 1, 'auto' => 0, 'manual' => 1],
    ], $m['by_type']);
    assert_same([
        ['parent_course_name' => 'Adv', 'medal_name' => 'Special Merit Medal', 'count' => 1],
        ['parent_course_name' => 'Cert', 'medal_name' => 'Gold Medal', 'count' => 2],
    ], $m['by_course']);
}

function test_report_student_list_merges_medals_and_drops_inactive()
{
    $regs = [
        ['reference_number' => '100', 'registration_status' => 'pending'],
        ['reference_number' => '101', 'registration_status' => 'canceled'],
    ];
    $row = fn($ref, $code, $medal, $result) => [
        'reference_number' => $ref, 'ceremony_number' => null, 'student_number' => 'PA' . $ref, 'name_on_certificate' => 'N',
        'session' => 1, 'parent_course_name' => 'C', 'course_code' => $code, 'batch_name' => 'B', 'result' => $result,
        'medal_name' => $medal, 'source' => $medal === '' ? '' : 'auto',
    ];
    $list = ConvocationReportMath::studentList([
        $row('100', 'X1', 'Gold Medal', 92.5), $row('100', 'X1', 'Merit Medal', 92.5),
        $row('100', 'X2', '', 40), $row('101', 'X1', 'Gold Medal', 99),
    ], $regs);
    assert_same(2, count($list));
    assert_same(['Gold Medal', 'Merit Medal'], $list[0]['medals']);
    assert_same('X1', $list[0]['course_code']);
    assert_same([], $list[1]['medals']);
    assert_same(40.0, $list[1]['result']);
}

function test_report_student_list_carries_booking_date()
{
    $regs = [['reference_number' => '100', 'registration_status' => 'pending', 'registered_at' => '2026-12-01 10:00:00']];
    $list = ConvocationReportMath::studentList([[
        'reference_number' => '100', 'ceremony_number' => null, 'student_number' => 'PA1', 'name_on_certificate' => 'N',
        'session' => 1, 'parent_course_name' => 'C', 'course_code' => 'X1', 'batch_name' => 'B', 'result' => 90,
        'medal_name' => '', 'source' => '',
    ]], $regs);
    assert_same('2026-12-01 10:00:00', $list[0]['registered_at']);
}

function test_report_student_list_carries_ceremony_number_and_initials()
{
    $medal = fn($ref) => [
        'reference_number' => $ref, 'student_number' => 'PA' . $ref, 'name_on_certificate' => 'N',
        'session' => 1, 'parent_course_name' => 'C', 'course_code' => 'X1', 'batch_name' => 'B', 'result' => 90,
        'medal_name' => '', 'source' => '',
    ];
    $regs = [
        ['reference_number' => '10', 'registration_status' => 'pending', 'ceremony_number' => '3M', 'name_with_initials' => 'A. B. Perera'],
        ['reference_number' => '11', 'registration_status' => 'pending'],
    ];
    $list = ConvocationReportMath::studentList([$medal('10'), $medal('11')], $regs);
    assert_same('3M', $list[0]['ceremony_number']);
    assert_same('A. B. Perera', $list[0]['name_with_initials']);
    assert_same(null, $list[1]['ceremony_number']);
    assert_same(null, $list[1]['name_with_initials']);
}
