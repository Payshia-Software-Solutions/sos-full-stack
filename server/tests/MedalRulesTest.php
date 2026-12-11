<?php
require_once __DIR__ . '/../models/MedalRules.php';

function medal_test_rules()
{
    return [
        ['medal_type_id' => 1, 'min_percent' => 90, 'max_percent' => 100],
        ['medal_type_id' => 2, 'min_percent' => 75, 'max_percent' => 89.99],
        ['medal_type_id' => 3, 'min_percent' => 50, 'max_percent' => 74.99],
    ];
}

function test_medal_match_bounds()
{
    $r = medal_test_rules();
    assert_same(1, MedalRules::match(90.0, $r));
    assert_same(2, MedalRules::match(89.99, $r));
    assert_same(1, MedalRules::match(89.995, $r), 'rounds to 90.00');
    assert_same(2, MedalRules::match(75.0, $r));
    assert_same(3, MedalRules::match(50.0, $r));
    assert_same(null, MedalRules::match(49.99, $r));
    assert_same(null, MedalRules::match(0.0, $r));
}

function test_medal_participation_rule_matches_zero()
{
    assert_same(7, MedalRules::match(0.0, [['medal_type_id' => 7, 'min_percent' => 0, 'max_percent' => 100]]));
}

function test_medal_validate()
{
    assert_same(null, MedalRules::validate(medal_test_rules()));
    assert_same('Ranges overlap', MedalRules::validate([
        ['medal_type_id' => 2, 'min_percent' => 75, 'max_percent' => 89.99],
        ['medal_type_id' => 3, 'min_percent' => 50, 'max_percent' => 75],
    ]));
    assert_same('Min must not be greater than max', MedalRules::validate([['medal_type_id' => 1, 'min_percent' => 90, 'max_percent' => 80]]));
    assert_same('Range must be between 0 and 100', MedalRules::validate([['medal_type_id' => 1, 'min_percent' => 90, 'max_percent' => 101]]));
    assert_same('Medal type repeated', MedalRules::validate([
        ['medal_type_id' => 1, 'min_percent' => 90, 'max_percent' => 100],
        ['medal_type_id' => 1, 'min_percent' => 10, 'max_percent' => 20],
    ]));
}

function test_medal_defaults_by_name()
{
    $d = MedalRules::defaults([['id' => 4, 'name' => 'gold'], ['id' => 5, 'name' => 'Silver'], ['id' => 9, 'name' => 'Merit']]);
    assert_same([
        ['medal_type_id' => 4, 'min_percent' => 90.0, 'max_percent' => 100.0],
        ['medal_type_id' => 5, 'min_percent' => 75.0, 'max_percent' => 89.99],
    ], $d);
}

function test_medal_plan_skips_override_and_keeps_merit()
{
    $batches = [
        ['registration_id' => 1, 'course_id' => '1', 'course_code' => 'CPCC31', 'parent_course_id' => 1, 'result' => 92.0],
        ['registration_id' => 1, 'course_id' => '1', 'course_code' => 'CPCC36', 'parent_course_id' => 1, 'result' => 80.0],
        ['registration_id' => 2, 'course_id' => '3', 'course_code' => 'CPCC30', 'parent_course_id' => 3, 'result' => 0.0],
    ];
    $existing = [
        ['registration_id' => 1, 'course_code' => 'CPCC31', 'medal_type_id' => 9, 'source' => 'manual'],   // merit
        ['registration_id' => 1, 'course_code' => 'CPCC36', 'medal_type_id' => 0, 'source' => 'override'],
    ];
    $plan = MedalRules::plan($batches, [1 => medal_test_rules()], $existing);
    assert_same([
        ['registration_id' => 1, 'course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 1, 'result' => 92.0],
    ], $plan);
}

function test_medal_plan_skips_same_type_already_manual()
{
    $batches = [['registration_id' => 1, 'course_id' => '1', 'course_code' => 'CPCC31', 'parent_course_id' => 1, 'result' => 92.0]];
    $existing = [['registration_id' => 1, 'course_code' => 'CPCC31', 'medal_type_id' => 1, 'source' => 'manual']];
    assert_same([], MedalRules::plan($batches, [1 => medal_test_rules()], $existing));
}
