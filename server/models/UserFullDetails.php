<?php

class UserFullDetails
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function getAllUsers()
    {
        $stmt = $this->pdo->query("SELECT * FROM user_full_details ORDER BY `id` DESC");
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function searchPublicUsers($search, $limit = 10)
    {
        $search = trim($search);
        if (strlen($search) < 2) {
            return [];
        }

        $term = '%' . $search . '%';
        $stmt = $this->pdo->prepare("SELECT id, username, name_on_certificate FROM user_full_details WHERE username LIKE :term1 OR name_on_certificate LIKE :term2 ORDER BY id DESC LIMIT :limit");
        $stmt->bindValue(':term1', $term, PDO::PARAM_STR);
        $stmt->bindValue(':term2', $term, PDO::PARAM_STR);
        $stmt->bindValue(':limit', (int)$limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getUserById($id)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM user_full_details WHERE id = :id");
        $stmt->execute(['id' => $id]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function getUserByUserName($username)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM user_full_details WHERE username = :username");
        $stmt->execute(['username' => $username]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if (!$user) {
            $stmtFallback = $this->pdo->prepare("SELECT id, username, fname as first_name, lname as last_name, email as e_mail, phone as telephone_1, CONCAT(fname, ' ', lname) as full_name FROM users WHERE username = :username");
            $stmtFallback->execute(['username' => $username]);
            $fallback = $stmtFallback->fetch(PDO::FETCH_ASSOC);
            if ($fallback) {
                return [
                    'id' => $fallback['id'],
                    'student_id' => $fallback['username'],
                    'username' => $fallback['username'],
                    'first_name' => $fallback['first_name'],
                    'last_name' => $fallback['last_name'],
                    'full_name' => $fallback['full_name'],
                    'name_with_initials' => $fallback['full_name'],
                    'name_on_certificate' => $fallback['full_name'],
                    'e_mail' => $fallback['e_mail'],
                    'telephone_1' => $fallback['telephone_1'],
                    'gender' => '-',
                    'civil_status' => '-',
                    'nic' => '-',
                    'birth_day' => null,
                    'address_line_1' => '-',
                    'address_line_2' => '-',
                    'city' => '-',
                    'district' => 0,
                    'postal_code' => '-'
                ];
            }
        }
        return $user;
    }

    public function updateCertificateNameByUserName($username, $name_on_certificate)
    {
        $stmt = $this->pdo->prepare("UPDATE user_full_details SET name_on_certificate = :name_on_certificate WHERE username = :username");
        $stmt->execute(['name_on_certificate' => $name_on_certificate, 'username' => $username]);
    }

    public function updateNameWithInitialsByUserName($username, $name_with_initials)
    {
        $stmt = $this->pdo->prepare("UPDATE user_full_details SET name_with_initials = :name_with_initials WHERE username = :username");
        $stmt->execute(['name_with_initials' => $name_with_initials, 'username' => $username]);
    }

    public function createUser($data)
    {
        $sql = "INSERT INTO user_full_details (student_id, username, civil_status, first_name, last_name, gender, address_line_1, address_line_2, city, district, postal_code, telephone_1, telephone_2, nic, e_mail, birth_day, updated_by, updated_at, full_name, name_with_initials, name_on_certificate) 
                VALUES (:student_id, :username, :civil_status, :first_name, :last_name, :gender, :address_line_1, :address_line_2, :city, :district, :postal_code, :telephone_1, :telephone_2, :nic, :e_mail, :birth_day, :updated_by, :updated_at, :full_name, :name_with_initials, :name_on_certificate)";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($data);
    }

    public function updateUser($id, $data)
    {
        $data['id'] = $id;
        $sql = "UPDATE user_full_details SET 
                    student_id = :student_id, 
                    username = :username, 
                    civil_status = :civil_status, 
                    first_name = :first_name, 
                    last_name = :last_name, 
                    gender = :gender, 
                    address_line_1 = :address_line_1, 
                    address_line_2 = :address_line_2, 
                    city = :city, 
                    district = :district, 
                    postal_code = :postal_code, 
                    telephone_1 = :telephone_1, 
                    telephone_2 = :telephone_2, 
                    nic = :nic, 
                    e_mail = :e_mail, 
                    birth_day = :birth_day, 
                    updated_by = :updated_by, 
                    updated_at = :updated_at, 
                    full_name = :full_name, 
                    name_with_initials = :name_with_initials, 
                    name_on_certificate = :name_on_certificate
                WHERE id = :id";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($data);
    }

    public function deleteUser($id)
    {
        $stmt = $this->pdo->prepare("DELETE FROM user_full_details WHERE id = :id");
        $stmt->execute(['id' => $id]);
    }

    public function getUsersWithBirthdayToday($month, $day)
    {
        $sql = "SELECT * FROM user_full_details WHERE MONTH(birth_day) = :month AND DAY(birth_day) = :day";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute(['month' => $month, 'day' => $day]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
