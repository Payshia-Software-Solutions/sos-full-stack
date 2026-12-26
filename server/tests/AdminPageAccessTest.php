<?php
require_once __DIR__ . '/../models/AdminPageAccess.php';

function test_page_access_validate()
{
    assert_same(null, AdminPageAccess::validatePages(null));
    assert_same([], AdminPageAccess::validatePages([]));
    assert_same(['/admin/chat', '/admin/manage/leads'], AdminPageAccess::validatePages(['/admin/manage/leads', '/admin/chat', '/admin/chat']));
    foreach (['/admin/chat', [1], ['/dashboard'], ['/admin'], ["/admin/chat\n"], ['/admin/../x'], array_fill(0, 301, '/admin/chat')] as $bad) {
        assert_same(false, AdminPageAccess::validatePages($bad));
    }
}

function test_page_access_unreadable_list_never_means_full_access()
{
    assert_same(null, AdminPageAccess::decodePages(null));
    assert_same([], AdminPageAccess::decodePages('not json'));
    assert_same([], AdminPageAccess::decodePages(''));
    assert_same(['/admin/chat'], AdminPageAccess::decodePages('["/admin/chat"]'));
}

function test_page_access_only_unlimited_admin_manages()
{
    assert_same(true, AdminPageAccess::canManage(['userlevel' => 'Admin', 'pages' => null]));
    assert_same(false, AdminPageAccess::canManage(['userlevel' => 'Admin', 'pages' => []]));
    assert_same(false, AdminPageAccess::canManage(['userlevel' => 'sp-winpharma', 'pages' => null]));
}

function test_new_staff_validation()
{
    $good = ['username' => ' nimal.p ', 'fname' => 'Nimal', 'lname' => 'Perera', 'phone' => '0712345678', 'email' => 'n@example.com', 'password' => ' 1234567'];
    $user = AdminPageAccess::validateNewStaff($good + ['userlevel' => 'Admin', 'status' => 'x']);
    assert_same(['username' => 'nimal.p', 'password' => ' 1234567'], array_intersect_key($user, ['username' => 1, 'password' => 1]), 'only the password keeps its spaces');
    assert_same(['username', 'fname', 'lname', 'phone', 'email', 'password'], array_keys($user), 'no other column can be set');
    assert_same(true, is_array(AdminPageAccess::validateNewStaff(['phone' => '', 'email' => ''] + $good)), 'phone and email are optional');
    foreach ([
        ['username' => 'ab'], ['username' => '1abc'], ['username' => 'a b c'], ['username' => 'PA12345'], ['username' => 'pa/36'], ['username' => ['x']],
        ['fname' => ''], ['lname' => 'පෙරේරා'], ['phone' => '712345678'], ['email' => 'nimal'], ['password' => 'short'], ['password' => str_repeat('a', 73)],
    ] as $bad) {
        assert_same(true, is_string(AdminPageAccess::validateNewStaff($bad + $good)), json_encode($bad));
    }
}
