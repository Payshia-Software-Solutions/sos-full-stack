<?php
require_once __DIR__ . '/../models/ConvocationListFinalize.php';

function finalize_regs()
{
    return [
        ['reference_number' => '100', 'session' => 1, 'registration_status' => 'pending'],
        ['reference_number' => '101', 'session' => 2, 'registration_status' => 'Confirmed'],
        ['reference_number' => '102', 'session' => 1, 'registration_status' => 'canceled'],
    ];
}
function finalize_numbers()
{
    return [
        ['reference_number' => '100', 'ceremony_number' => '1M'],
        ['reference_number' => '101', 'ceremony_number' => '1E'],
    ];
}

function test_finalize_suffix_by_session()
{
    assert_same('M', ConvocationListFinalize::suffix(1));
    assert_same('E', ConvocationListFinalize::suffix(2));
    assert_same('S3', ConvocationListFinalize::suffix(3));
}

function test_finalize_accepts_full_correct_set()
{
    assert_same(null, ConvocationListFinalize::validate(finalize_numbers(), finalize_regs()));
}

function test_finalize_rejects_missing_active_booking()
{
    $n = finalize_numbers();
    array_pop($n);
    assert_same(true, is_string(ConvocationListFinalize::validate($n, finalize_regs())));
}

function test_finalize_rejects_inactive_booking()
{
    $n = finalize_numbers();
    $n[] = ['reference_number' => '102', 'ceremony_number' => '2M'];
    assert_same(true, is_string(ConvocationListFinalize::validate($n, finalize_regs())));
}

function test_finalize_rejects_unknown_reference()
{
    $n = finalize_numbers();
    $n[] = ['reference_number' => '999', 'ceremony_number' => '2M'];
    assert_same(true, is_string(ConvocationListFinalize::validate($n, finalize_regs())));
}

function test_finalize_rejects_duplicate_number()
{
    $regs = finalize_regs();
    $regs[] = ['reference_number' => '103', 'session' => 1, 'registration_status' => 'pending'];
    $n = finalize_numbers();
    $n[] = ['reference_number' => '103', 'ceremony_number' => '1M'];
    assert_same(true, is_string(ConvocationListFinalize::validate($n, $regs)));
}

function test_finalize_rejects_duplicate_reference()
{
    $n = finalize_numbers();
    $n[] = ['reference_number' => '100', 'ceremony_number' => '2M'];
    assert_same(true, is_string(ConvocationListFinalize::validate($n, finalize_regs())));
}

function test_finalize_rejects_bad_format()
{
    $n = finalize_numbers();
    $n[0]['ceremony_number'] = 'M1';
    assert_same(true, is_string(ConvocationListFinalize::validate($n, finalize_regs())));
}

function test_finalize_rejects_wrong_session_letter()
{
    $n = finalize_numbers();
    $n[0]['ceremony_number'] = '1E';
    $n[1]['ceremony_number'] = '2E';
    assert_same(true, is_string(ConvocationListFinalize::validate($n, finalize_regs())));
}

function test_finalize_is_finalized_reads_the_column()
{
    assert_same(false, ConvocationListFinalize::isFinalized(['id' => 4]));
    assert_same(false, ConvocationListFinalize::isFinalized(['list_finalized_at' => null]));
    assert_same(true, ConvocationListFinalize::isFinalized(['list_finalized_at' => '2026-12-12 10:00:00']));
}

function test_finalize_student_number_hidden_until_finalized()
{
    assert_same('Not Finalized', ConvocationListFinalize::studentCeremonyNumber('12M', false));
    assert_same('12M', ConvocationListFinalize::studentCeremonyNumber('12M', true));
    assert_same('Not Assigned', ConvocationListFinalize::studentCeremonyNumber(null, true));
}

function test_finalize_single_number_checked_after_finalize()
{
    assert_same(null, ConvocationListFinalize::validateSingle('5M', 1, ['1M', '2M']));
    assert_same(true, is_string(ConvocationListFinalize::validateSingle('2M', 1, ['1M', '2M'])));
    assert_same(true, is_string(ConvocationListFinalize::validateSingle('5E', 1, ['1M'])));
    assert_same(true, is_string(ConvocationListFinalize::validateSingle('abc', 1, [])));
}
