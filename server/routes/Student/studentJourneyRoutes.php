<?php

require_once './controllers/Student/StudentJourneyController.php';
require_once './controllers/Student/StudentProgressController.php';
require_once './controllers/Student/StudentFollowUpController.php';

$studentJourneyController = new StudentJourneyController($GLOBALS['pdo']);
$studentProgressController = new StudentProgressController($GLOBALS['pdo']);
$studentFollowUpController = new StudentFollowUpController($GLOBALS['pdo']);

return [
    // These need the admin_token of the login in the X-Admin-Token header
    'GET /student-journey/{student_number}/' => [$studentJourneyController, 'show'],
    'GET /student-progress/' => [$studentProgressController, 'students'],
    'GET /student-progress/work/' => [$studentProgressController, 'work'],
    'GET /student-progress/days/' => [$studentProgressController, 'days'],
    'GET /student-follow-up/' => [$studentFollowUpController, 'index'],
    'POST /student-follow-up/assign/' => [$studentFollowUpController, 'assign'],
    'POST /student-follow-up/remove/' => [$studentFollowUpController, 'remove'],
    'POST /student-follow-up/{id}/calls/' => [$studentFollowUpController, 'addCall'],
];
