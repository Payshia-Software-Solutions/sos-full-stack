<?php
require_once __DIR__ . '/../models/ConvocationEligibility.php';

function eligibility_fixture($courseList = '1,2')
{
    $enrollment = fn($parent, $name) => ['parent_course_id' => $parent, 'parent_course_name' => "Course $parent", 'batch_name' => $name];
    return [
        [['registration_id' => 7, 'reference_number' => '7', 'student_number' => 'pa1 ', 'course_id' => '1', 'session' => 2,
            'ceremony_number' => '3E', 'package_name' => 'Gold', 'package_courses' => $courseList]],
        ['PA1' => ['studentInfo' => ['full_name' => 'Sample'], 'studentEnrollments' => [
            'A1' => $enrollment('1', 'Batch A1'), 'B1' => $enrollment('2', 'Batch B1'), 'B2' => $enrollment('2', 'Batch B2'), 'C1' => $enrollment('3', 'Batch C1'),
        ]]],
        ['A1' => ['parent_course_id' => '1', 'criteria_list' => '6'], 'B1' => ['parent_course_id' => '2', 'criteria_list' => '6,3'],
            'B2' => ['parent_course_id' => '2', 'criteria_list' => '6'], 'C1' => ['parent_course_id' => '3', 'criteria_list' => '']],
    ];
}

function test_eligibility_parent_ids_mix_codes_and_ids()
{
    [, , $courses] = eligibility_fixture();
    assert_same(['1', '2', '9'], ConvocationEligibility::parentIds('A1, 2,B2,9', $courses));
}

function test_eligibility_candidates_skip_claimed_and_courses_without_criteria()
{
    [$bookings, $students, $courses] = eligibility_fixture();
    $found = ConvocationEligibility::candidates($bookings, $students, $courses, ['PA1' => ['1' => true]]);
    assert_same(['PA1|B1', 'PA1|B2'], array_column($found, 'key'));
    assert_same([], ConvocationEligibility::candidates($bookings, $students, $courses, ['PA1' => ['1' => true, '2' => true]]));
}

function test_eligibility_passes()
{
    $needed = [3 => '75', 6 => '0'];
    $c = ['key' => 'K', 'criteria' => [6, 3, 99]];
    assert_same(true, ConvocationEligibility::passes($c, [6], [6 => ['K' => 0]], $needed), 'nothing due');
    assert_same(true, ConvocationEligibility::passes($c, [6], [6 => ['K' => -500]], $needed), 'paid too much');
    assert_same(false, ConvocationEligibility::passes($c, [6], [6 => ['K' => 1]], $needed), 'still due');
    assert_same(true, ConvocationEligibility::passes($c, [3], [3 => ['K' => 75]], $needed));
    assert_same(false, ConvocationEligibility::passes($c, [3], [3 => ['K' => 74.9]], $needed));
    assert_same(false, ConvocationEligibility::passes($c, [3], [], $needed), 'no result');
    assert_same(true, ConvocationEligibility::passes($c, [99], [], $needed), 'deleted criteria');
}

function test_eligibility_shape_joins_batches_of_a_course()
{
    [$bookings, $students, $courses] = eligibility_fixture('1');
    $rows = ConvocationEligibility::shape(ConvocationEligibility::candidates($bookings, $students, $courses, ['PA1' => ['1' => true]]));
    assert_same(1, count($rows));
    assert_same(['7', 'PA1', '2', false, ['1']], [$rows[0]['registration_id'], $rows[0]['student_number'], $rows[0]['course_id'], $rows[0]['in_package'], $rows[0]['booked_course_ids']]);
    assert_same(['B1', 'B2'], array_column($rows[0]['batches'], 'course_code'));
}
