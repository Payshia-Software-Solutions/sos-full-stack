<?php

require_once './controllers/ConvocationRegistrationByConvocationController.php';

return [
    // Lean list for the name-edits page: names and phone only, no medal joins.
    // Same list for the convocation held last, in one request (the page's first load).
    'GET /convocation-registrations/convocation/latest/names/'=> function () use ($pdo) {
        $controller = new ConvocationRegistrationByConvocationController($pdo);
        $controller->getNamesForLatestConvocation();
    },
    'GET /convocation-registrations/convocation/{id}/names/'=> function ($id) use ($pdo) {
        $controller = new ConvocationRegistrationByConvocationController($pdo);
        $controller->getNamesByConvocationId($id);
    },
    'GET /convocation-registrations/convocation/{id}/'=> function ($id) use ($pdo) {
        $controller = new ConvocationRegistrationByConvocationController($pdo);
        $controller->getRegistrationsByConvocationId($id);
    },
];
