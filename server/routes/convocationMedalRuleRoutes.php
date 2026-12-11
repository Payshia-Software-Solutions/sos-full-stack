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
];
