<?php
require_once __DIR__ . '/../models/Users/TempLmsUser.php';

/** The model on an in-memory database, without the constructor's MySQL schema check. */
function activation_course_model(PDO $pdo): TempLmsUser
{
    $class = new ReflectionClass(TempLmsUser::class);
    $model = $class->newInstanceWithoutConstructor();
    $property = $class->getProperty('pdo');
    $property->setAccessible(true);
    $property->setValue($model, $pdo);
    return $model;
}

function test_activation_course_name()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec("CREATE TABLE user_full_details (username TEXT, student_id TEXT);
        CREATE TABLE student_course (id INTEGER, student_id TEXT, course_code TEXT);
        CREATE TABLE course (course_code TEXT, course_name TEXT);
        CREATE TABLE parent_main_course (id INTEGER, course_name TEXT);
        INSERT INTO user_full_details VALUES ('PA1', 'S1'), ('PA2', 'S2');
        INSERT INTO student_course VALUES (9, 'S1', 'B2'), (4, 'S1', 'B1');
        INSERT INTO course VALUES ('B1', 'Batch 1'), ('B2', 'Batch 2');
        INSERT INTO parent_main_course VALUES (1, 'Parent 1');");
    $model = activation_course_model($pdo);

    assert_same('Batch 1', $model->getActivationCourseName(['index_number' => 'PA1', 'selected_course' => '1']), 'first enrolled batch');
    assert_same('Parent 1', $model->getActivationCourseName(['index_number' => 'PA2', 'selected_course' => '1']), 'no batch');
    assert_same('', $model->getActivationCourseName(['index_number' => 'PA2', 'selected_course' => null]), 'nothing known');
}
