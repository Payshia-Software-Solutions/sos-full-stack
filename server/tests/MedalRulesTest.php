<?php
require_once __DIR__ . '/../models/MedalRules.php';

function medal_test_rules()
{
    return [
        ['medal_type_id' => 1, 'min_percent' => 90, 'max_percent' => 100],
        ['medal_type_id' => 2, 'min_percent' => 75, 'max_percent' => 90],
        ['medal_type_id' => 3, 'min_percent' => 50, 'max_percent' => 75],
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
    assert_same(3, MedalRules::match(74.99, $r), 'max is exclusive: 74.99 is still bronze');
    assert_same(1, MedalRules::match(100.0, $r), '100 is inside the top range');
    $rev = array_reverse($r);
    assert_same(2, MedalRules::match(75.0, $rev), 'a shared bound belongs to the higher range, whatever the order');
    assert_same(1, MedalRules::match(90.0, $rev), 'a shared bound belongs to the higher range, whatever the order');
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
    // Ranges that only touch (50-75 and 75-90) are valid: max is exclusive
    assert_same(null, MedalRules::validate([
        ['medal_type_id' => 2, 'min_percent' => 75, 'max_percent' => 90],
        ['medal_type_id' => 3, 'min_percent' => 50, 'max_percent' => 75],
    ]));
    assert_same('Ranges overlap', MedalRules::validate([
        ['medal_type_id' => 2, 'min_percent' => 75, 'max_percent' => 90],
        ['medal_type_id' => 3, 'min_percent' => 50, 'max_percent' => 80],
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
        ['medal_type_id' => 5, 'min_percent' => 75.0, 'max_percent' => 90.0],
    ], $d);
}

function test_medal_defaults_match_names_like_gold_medal()
{
    $d = MedalRules::defaults([
        ['id' => 1, 'name' => 'Gold Medal'], ['id' => 2, 'name' => 'Silver Medal'],
        ['id' => 3, 'name' => 'Bronze Medal'], ['id' => 4, 'name' => 'Special Merit Medal'],
    ]);
    assert_same([
        ['medal_type_id' => 1, 'min_percent' => 90.0, 'max_percent' => 100.0],
        ['medal_type_id' => 2, 'min_percent' => 75.0, 'max_percent' => 90.0],
        ['medal_type_id' => 3, 'min_percent' => 50.0, 'max_percent' => 75.0],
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

// handEdit fixtures: rules for course "1" (Gold 1, Silver 2, Bronze 3); 9 = Merit (no rule)
function medal_hand_rules() { return ['1' => medal_test_rules()]; }
function medal_rows_sorted(array $rows)
{
    usort($rows, fn($a, $b) => [$a['course_code'], $a['medal_type_id']] <=> [$b['course_code'], $b['medal_type_id']]);
    return $rows;
}

function test_hand_edit_unchanged_auto_stays_auto_and_merit_is_manual()
{
    $current = [['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 3, 'source' => 'auto']];
    $autoNow = ['CPCC31' => ['course_id' => '1', 'types' => [3]]];
    $selected = ['CPCC31' => ['course_id' => '1', 'types' => [3, 9]]];
    assert_same(medal_rows_sorted([
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 3, 'source' => 'auto'],
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 9, 'source' => 'manual'],
    ]), medal_rows_sorted(MedalRules::handEdit($selected, $current, $autoNow, medal_hand_rules(), [])));
}

function test_hand_edit_changed_ruled_medal_becomes_override()
{
    $current = [['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 3, 'source' => 'auto']];
    $autoNow = ['CPCC31' => ['course_id' => '1', 'types' => [3]]];
    $selected = ['CPCC31' => ['course_id' => '1', 'types' => [2]]];
    assert_same([
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 2, 'source' => 'override'],
    ], MedalRules::handEdit($selected, $current, $autoNow, medal_hand_rules(), []));
}

function test_hand_edit_removed_auto_medal_leaves_override_marker()
{
    // batch missing from the request = all its medals removed
    $current = [['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 3, 'source' => 'auto']];
    $autoNow = ['CPCC31' => ['course_id' => '1', 'types' => [3]]];
    assert_same([
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 0, 'source' => 'override'],
    ], MedalRules::handEdit([], $current, $autoNow, medal_hand_rules(), []));
}

function test_hand_edit_batch_without_rules_or_auto_gets_no_marker()
{
    $selected = ['CPCC30' => ['course_id' => '3', 'types' => [9]]];
    assert_same([
        ['course_id' => '3', 'course_code' => 'CPCC30', 'medal_type_id' => 9, 'source' => 'manual'],
    ], MedalRules::handEdit($selected, [], [], medal_hand_rules(), []));
}

function test_hand_edit_keeps_existing_override()
{
    $current = [['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 2, 'source' => 'override']];
    $autoNow = ['CPCC31' => ['course_id' => '1', 'types' => [2]]];   // live auto happens to equal
    $selected = ['CPCC31' => ['course_id' => '1', 'types' => [2]]];
    assert_same([
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 2, 'source' => 'override'],
    ], MedalRules::handEdit($selected, $current, $autoNow, medal_hand_rules(), []));
}

function test_hand_edit_reset_to_auto_drops_override_keeps_merit()
{
    $current = [
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 2, 'source' => 'override'],
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 9, 'source' => 'manual'],
    ];
    $selected = ['CPCC31' => ['course_id' => '1', 'types' => [2, 9]]];
    assert_same([
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 9, 'source' => 'manual'],
    ], MedalRules::handEdit($selected, $current, [], medal_hand_rules(), ['CPCC31']));
}

// Review finding 1: a ruled medal set by hand before auto medals existed (stored as manual)
// is a hand choice for the batch: no auto medal is stacked on it.
function test_medal_plan_legacy_manual_ruled_medal_blocks_auto()
{
    $batches = [['registration_id' => 1, 'course_id' => '1', 'course_code' => 'CPCC31', 'parent_course_id' => 1, 'result' => 80.0]];
    $existing = [['registration_id' => 1, 'course_code' => 'CPCC31', 'medal_type_id' => 1, 'source' => 'manual']]; // Gold by hand
    assert_same([], MedalRules::plan($batches, [1 => medal_test_rules()], $existing));
}

function test_hand_edit_legacy_manual_ruled_medal_stays_hand_set()
{
    $current = [['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 1, 'source' => 'manual']];
    $selected = ['CPCC31' => ['course_id' => '1', 'types' => [1]]];
    assert_same([
        ['course_id' => '1', 'course_code' => 'CPCC31', 'medal_type_id' => 1, 'source' => 'override'],
    ], MedalRules::handEdit($selected, $current, [], medal_hand_rules(), []));
}

// Review finding 2: a course removed from the booking must not leave an override marker
function test_hand_edit_drops_batches_of_courses_not_in_booking()
{
    $current = [['course_id' => '2', 'course_code' => 'ACPP10', 'medal_type_id' => 1, 'source' => 'auto']];
    $autoNow = ['ACPP10' => ['course_id' => '2', 'types' => [1]]];
    assert_same([], MedalRules::handEdit([], $current, $autoNow, ['2' => medal_test_rules()], [], ['1']));
}

function test_medal_plan_skips_same_type_already_manual()
{
    $batches = [['registration_id' => 1, 'course_id' => '1', 'course_code' => 'CPCC31', 'parent_course_id' => 1, 'result' => 92.0]];
    $existing = [['registration_id' => 1, 'course_code' => 'CPCC31', 'medal_type_id' => 1, 'source' => 'manual']];
    assert_same([], MedalRules::plan($batches, [1 => medal_test_rules()], $existing));
}
