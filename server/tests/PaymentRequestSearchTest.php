<?php
require_once __DIR__ . '/../models/PaymentRequests/PaymentPortalRequest.php';

function test_payment_request_search_conditions()
{
    assert_same(['', []], PaymentPortalRequest::searchConditions([]));
    assert_same(['', []], PaymentPortalRequest::searchConditions(['search' => '  ', 'payment_status' => ['x']]));
    assert_same(
        ['WHERE payment_status = ? AND (id LIKE ? OR unique_number LIKE ? OR payment_reson LIKE ?)', ['Pending', '%PA10%', '%PA10%', '%PA10%']],
        PaymentPortalRequest::searchConditions(['payment_status' => 'Pending', 'search' => ' PA10 '])
    );
}

function test_payment_request_search_treats_wildcards_as_text()
{
    [, $values] = PaymentPortalRequest::searchConditions(['search' => '5%_\\']);
    assert_same('%5\\%\\_\\\\%', $values[0]);
}
