/**
 * Every admin page that access can be set for. A page covers everything below its path,
 * so "/admin/tickets" also covers "/admin/tickets/12"; the longest matching path wins.
 * When you add a page under app/admin, add it here. admin-pages.test.ts fails until you do.
 */
export type AdminPage = {
    href: string;
    title: string;
    description: string;
    category: string;
    /** Other paths that belong to the same page. */
    also?: string[];
};

const group = (category: string, pages: [href: string, title: string, description: string, also?: string[]][]): AdminPage[] =>
    pages.map(([href, title, description, also]) => ({ href, title, description, category, also }));

export const ADMIN_PAGES: AdminPage[] = [
    ...group('AI Assistant', [
        ['/admin/ai-assistant', 'AI Assistant', "Ask questions about students, payments and courses. It can read all student data."],
    ]),
    ...group('Support', [
        ['/admin/tickets', 'Tickets', "Read and answer student support tickets."],
        ['/admin/tickets/categories', 'Ticket Categories', "Manage departments, icons, and issue categories for support tickets."],
        ['/admin/tickets/performance', 'Staff Performance', "See how many tickets each staff member handles."],
        ['/admin/manage/leads', 'Lead Management', "Track student inquiries, manage conversion stages, and view CRM statistics."],
    ]),
    ...group('Student Management', [
        ['/admin/account-activation', 'Account Activation', "Review pending registrations and activate student accounts."],
        ['/admin/manage/document-verification', 'Document Verification (KYC)', "Review and verify student ID cards, birth certificates, and O/L & A/L qualifications."],
        ['/admin/manage/profile-edits', 'Profile Edit Requests', "Review and approve/reject student profile update requests."],
        ['/admin/find-student', 'Find Student', "Find a student by number, name, NIC, phone or email, and see the full record.", ['/admin/quick-links']],
        ['/admin/manage/student-progress', 'Student Progress', "See where every student stops, who has to pay, and what is left to finish."],
        ['/admin/manage/student-follow-up', 'Student Follow-up', "Call the students who are assigned to you, and see what came of it."],
        ['/admin/manage/enroll', 'Enroll Students', "Manage student course enrollments and batches."],
        ['/admin/manage/password-reset', 'Password Reset', "Reset a student's account password."],
        ['/admin/manage/login-as', 'Login As Student', "View the dashboard as a specific student."],
        ['/admin/manage/course-completion-report', 'Course Completion Report', "View and export completion status for courses and batches."],
        ['/admin/manage/student-contact-report', 'Student Contact Report', "View and export student contact information by batch."],
        ['/admin/manage/game-reports', 'Game Assessment Reports', "View, search, export, and print student reports for WinPharma and D-Pad."],
        ['/admin/manage/analytics', 'Student Analytics', "View student data by location and demographics."],
        ['/admin/manage/analytics/report', 'Analytics Report', "Generate and filter detailed student reports."],
        ['/admin/birthday-wishes', 'Birthday Wishes', "Send birthday greetings to students.", ['/admin/manage/birthday-wishes']],
    ]),
    ...group('Financial', [
        ['/admin/manage/finance-dashboard', 'Finance Dashboard', "See money received, balances due and the latest payments."],
        ['/admin/manage/payment-requests', 'Payment Requests', "View and manage incoming payment requests."],
        ['/admin/manage/payment-update', 'Payment Updates', "Record and verify student payments."],
        ['/admin/manage/payment-history', 'Payment History', "Look up course payments that were recorded."],
        ['/admin/manage/payment-gate-settings', 'Grade Payment Gate', "Configure payment restrictions for viewing student assignment grades, marks, and certificates."],
        ['/admin/manage/commissions', 'Commissions Management', "Set up staff rates and management commission hierarchies.", ['/admin/manage/management-commissions']],
    ]),
    ...group('Delivery', [
        ['/admin/manage/delivery-orders', 'Delivery Management', "Manage delivery orders and configure delivery packages."],
        ['/admin/manage/create-delivery-order', 'Create Delivery Order', "Create a new delivery order for a student."],
    ]),
    ...group('Certificates & Convocation', [
        ['/admin/manage/convocation-generate', 'Convocation Certificate Generation', "Issue certificates for convocation bookings."],
        ['/admin/manage/certificate-orders', 'Certificate Orders', "Process and manage requests for certificates."],
        ['/admin/manage/certificate-duplicates', 'Certificate Duplicates', "Students with one course claimed by two bookings/orders."],
        ['/admin/manage/certificate-order-name-edits', 'Certificate Order Name Edits', "Edit names for all certificate orders."],
        ['/admin/manage/generate-certificate', 'Generate Certificate', "Manually generate a certificate for an eligible student."],
        ['/admin/manage/issued-certificates-report', 'Issued Certificates Report', "A specialized report mapping students to their issued document IDs."],
        ['/admin/manage/certificate-design', 'Certificate Designer', "Design and manage certificate printing layouts for courses."],
        ['/admin/manage/transcript-design', 'Transcript Designer', "Design and manage transcript templates for courses."],
        ['/admin/manage/generate-confirmation-letter', 'Generate Confirmation Letter', "Generate a proof of registration letter for a student."],
        ['/admin/manage/bulk-name-update', 'Bulk Name Update', "Update student names on certificates in bulk."],
        ['/admin/manage/convocation', 'Convocation', "Handle registrations for convocation ceremonies."],
        ['/admin/manage/convocation-ceremonies', 'Convocation Ceremonies', "Manage convocation event details."],
        ['/admin/manage/convocation-name-edits', 'Convocation Name Edits', "Edit names for convocation certificates."],
        ['/admin/manage/convocation-ceremony-numbers', 'Ceremony Numbers', "Give ceremony numbers to registered students."],
        ['/admin/manage/convocation-medals', 'Convocation Medals', "Review and set medals for a ceremony."],
        ['/admin/manage/convocation-medal-types', 'Convocation Medal Types', "Manage medals and academic honors master."],
    ]),
    ...group('Courses & Content', [
        ['/admin/manage/courses', 'Manage Courses', "Manage parent courses and their details."],
        ['/admin/manage/batches', 'Manage Batches', "View, add, and edit batch information and fees."],
        ['/admin/manage/criteria', 'Manage Criteria', "Manage certificate evaluation criteria."],
        ['/admin/manage/assignment-info', 'Assignment Info', "View and manage assignment submissions."],
        ['/admin/recordings', 'Manage Course Content', "Add, edit, or delete course videos, pdfs and links."],
        ['/admin/manage/bnf', 'Books Management', "Add, edit, and manage book index.", ['/admin/manage/books']],
        ['/admin/blogs', 'Blogs', "Write and edit blog posts."],
        ['/admin/events', 'Events', "Create and edit events."],
        ['/admin/announcements', 'Announcements', "Create, edit, and publish announcements."],
    ]),
    ...group('WinPharma & Games', [
        ['/admin/manage/winpharma-submissions', 'WinPharma Submissions', "Grade WinPharma work from students."],
        ['/admin/manage/winpharma-common-reasons', 'WinPharma Common Reasons', "Edit the ready-made reasons used when grading."],
        ['/admin/manage/games/winpharma', 'WinPharma', "Manage WinPharma game settings."],
        ['/admin/manage/games/ceylon-pharmacy', 'Ceylon Pharmacy', "Manage Ceylon Pharmacy game settings."],
        ['/admin/manage/games/d-pad', 'D-Pad', "Manage D-Pad game prescriptions and answer keys."],
        ['/admin/manage/games/medimind', 'MediMind', "Configure all aspects of the MediMind game."],
        ['/admin/manage/games/pharma-hunter', 'Pharma Hunter', "Manage Pharma Hunter game settings."],
        ['/admin/manage/games/pharma-hunter-pro', 'Pharma Hunter Pro', "Manage Pharma Hunter Pro game settings."],
        ['/admin/manage/games/pharma-reader', 'Pharma Reader', "Manage Pharma Reader game settings."],
        ['/admin/manage/games/sentence-builder', 'Sentence Builder', "Manage Sentence Builder game levels and sentences."],
        ['/admin/manage/games/word-pallet', 'Word Pallet', "Manage Word Pallet game settings."],
    ]),
    ...group('System', [
        ['/admin/settings', 'General Settings', "Configure system-wide settings for the admin panel."],
        ['/admin/sms-templates', 'SMS Templates', "Manage and edit automated SMS message content."],
        ['/admin/design-guide', 'Design Guide', "The colours and components that admin pages are built from."],
    ]),
];

export const USER_ACCESS_PATH = '/admin/user-access';
export const STAFF_ACTIVITY_PATH = '/admin/staff-activity';

/** Only for an Admin with full access. They cannot be given to a limited user. */
export const MANAGER_PATHS = [USER_ACCESS_PATH, STAFF_ACTIVITY_PATH];

/** The manager path that this path is or is below. */
export const findManagerPath = (path: string): string | undefined =>
    MANAGER_PATHS.find((manager) => path === manager || path.startsWith(`${manager}/`));

/** Menus and placeholders. Each one shows only what the user may open. */
export const OPEN_PATHS = ['/admin/dashboard', '/admin/manage', '/admin/more', '/admin/users', '/admin/payments'];

const PATHS = ADMIN_PAGES
    .flatMap((page) => [page.href, ...(page.also ?? [])].map((path) => ({ path, page })))
    .sort((a, b) => b.path.length - a.path.length);

export const findAdminPage = (pathname: string): AdminPage | undefined =>
    PATHS.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`))?.page;

export type AdminAccess = {
    /** Pages the user may open; null means every page. */
    pages: string[] | null;
    can_manage: boolean;
};

/** Accepts a path or a link with a query string. A path that is not listed is closed to limited users. */
export const canOpenAdminPath = (access: AdminAccess | undefined, href: string): boolean => {
    const path = href.split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
    if (OPEN_PATHS.includes(path)) return true;
    if (!access) return false;
    if (findManagerPath(path)) return access.can_manage;
    if (access.pages === null) return true;
    const page = findAdminPage(path);
    return !!page && access.pages.includes(page.href);
};
