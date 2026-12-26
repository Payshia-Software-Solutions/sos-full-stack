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
