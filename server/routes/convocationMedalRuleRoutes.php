<?php
// routes/convocationMedalRuleRoutes.php

require_once './controllers/ConvocationMedalRuleController.php';

$pdo = $GLOBALS['pdo'];
$convocationMedalRuleController = new ConvocationMedalRuleController($pdo);

return [
    // Medal mode, last generate time and rules of a convocation
    'GET /convocations/(\d+)/medal-rules/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->getSettings($id);
    },

    // Replace one parent course's rules: { rules: [{medal_type_id, min_percent, max_percent}] }
    'PUT /convocations/(\d+)/medal-rules/(\d+)/$' => function ($id, $parentCourseId) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->saveCourseRules($id, $parentCourseId);
    },

    // Replace one parent course's rules with the Gold/Silver/Bronze defaults
    'POST /convocations/(\d+)/medal-rules/(\d+)/defaults/$' => function ($id, $parentCourseId) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->applyDefaults($id, $parentCourseId);
    },

    // { medal_mode: "generate" | "auto" }
    'PUT /convocations/(\d+)/medal-mode/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->setMode($id);
    },

    // Save auto medals for every booking of the convocation (generate mode)
    'POST /convocations/(\d+)/generate-medals/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->generate($id);
    },

    // Management summary of a convocation (PDF/Excel are built by the admin client)
    'GET /convocations/(\d+)/final-report/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->finalReport($id);
    },

    // Medal report rows (CSV is built by the admin client)
    'GET /convocations/(\d+)/medal-report/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->report($id);
    },

    // Mark the convocation list finalized: students see ceremony numbers (bookings are not changed)
    'POST /convocations/(\d+)/finalize-list/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->finalizeList($id);
    },

    // Save ceremony numbers in the final student list order and confirm those bookings (separate action)
    'POST /convocations/(\d+)/assign-ceremony-numbers/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->assignCeremonyNumbers($id);
    },

    // Undo finalize: students see "Not Finalized" again
    'POST /convocations/(\d+)/unfinalize-list/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->unfinalizeList($id);
    },

    // Remove every ceremony number of the convocation's active bookings and set them back to pending
    'POST /convocations/(\d+)/clear-ceremony-numbers/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->clearCeremonyNumbers($id);
    },

    // Student list cutoff: bookings after it go to the bottom of the list, in booking order
    'POST /convocations/(\d+)/list-cutoff/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->setListCutoff($id);
    },
];
