<?php
require_once __DIR__ . '/../models/StudentSearch.php';

function test_student_search_words()
{
    assert_same(['nimal', 'perera'], StudentSearch::words('  nimal   perera '));
    assert_same(['PA/12/345'], StudentSearch::words('PA/12/345'));
    assert_same([], StudentSearch::words(' a '), 'one letter matches too much');
    assert_same([], StudentSearch::words(''));
    assert_same(6, count(StudentSearch::words('a b c d e f g h')));
    foreach (['0712345678', '071 234 5678', '+94 71-234-5678', '94712345678', '712345678'] as $phone) {
        assert_same(['712345678'], StudentSearch::words($phone), $phone);
    }
    assert_same(['200012345678'], StudentSearch::words('2000 1234 5678'), 'a new NIC keeps all digits');
    assert_same(['12345'], StudentSearch::words('12345'));
    assert_same(['7123'], StudentSearch::words('07123'), 'start of a phone number');
}
