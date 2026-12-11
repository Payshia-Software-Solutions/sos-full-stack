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

    // Save the ceremony numbers of the final student list and mark the convocation finalized
    'POST /convocations/(\d+)/finalize-list/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->finalizeList($id);
    },

    // Hide ceremony numbers from students again (numbers stay stored)
    'POST /convocations/(\d+)/unfinalize-list/$' => function ($id) use ($convocationMedalRuleController) {
        return $convocationMedalRuleController->unfinalizeList($id);
    },
];
