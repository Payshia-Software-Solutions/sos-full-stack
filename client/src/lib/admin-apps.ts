import {
    Award,
    BookOpen,
    Gamepad2,
    GraduationCap,
    LifeBuoy,
    Settings,
    Sparkles,
    Truck,
    Wallet,
    type LucideIcon,
} from "lucide-react";
import { ADMIN_PAGES, STAFF_ACTIVITY_PATH, USER_ACCESS_PATH, findAdminPage, findManagerPath, type AdminPage } from "@/lib/admin-pages";

/** The admin side is split into apps. An app is one page category, with a short name and an icon. */
export type AdminApp = {
    name: string;
    icon: LucideIcon;
    pages: AdminPage[];
    /** Has its own link next to Dashboard, so the lists of apps leave it out. */
    standalone?: boolean;
};

const MANAGER_PAGES: AdminPage[] = [
    { href: USER_ACCESS_PATH, title: "User Access", description: "Choose which admin pages each staff user can open.", category: "System" },
    { href: STAFF_ACTIVITY_PATH, title: "Staff Activity", description: "See what each staff member did, with the counts that staff are paid for.", category: "System" },
];

const app = (name: string, category: string, icon: LucideIcon, extra: AdminPage[] = []): AdminApp => ({
    name,
    icon,
    pages: [...ADMIN_PAGES.filter((page) => page.category === category), ...extra],
});

export const ADMIN_APPS: AdminApp[] = [
    { ...app("AI Assistant", "AI Assistant", Sparkles), standalone: true },
    app("Support", "Support", LifeBuoy),
    app("Students", "Student Management", GraduationCap),
    app("Finance", "Financial", Wallet),
    app("Delivery", "Delivery", Truck),
    app("Certificates", "Certificates & Convocation", Award),
    app("Courses", "Courses & Content", BookOpen),
    app("Games", "WinPharma & Games", Gamepad2),
    app("System", "System", Settings, MANAGER_PAGES),
];

/** Apps with only the pages the user may open. Apps with none are left out. */
export const visibleApps = (can: (href: string) => boolean): AdminApp[] =>
    ADMIN_APPS
        .map((a) => ({ ...a, pages: a.pages.filter((page) => can(page.href)) }))
        .filter((a) => a.pages.length > 0);

/** The apps of the Apps page and of the list in the sidebar. */
export const listedApps = (apps: AdminApp[]): AdminApp[] => apps.filter((a) => !a.standalone);

const APPS_PATH = "/admin/manage";

/** Where an app opens: the Apps page with its pages listed. An app with one page opens that page. */
export const appHref = (app: AdminApp): string =>
    app.pages.length === 1 ? app.pages[0].href : `${APPS_PATH}?app=${app.name.toLowerCase()}`;

/** The app that is open on the Apps page. */
export const findOpenApp = (apps: AdminApp[], pathname: string, param: string | null): AdminApp | undefined =>
    pathname === APPS_PATH ? apps.find((a) => a.name.toLowerCase() === param) : undefined;

export const findAdminLocation = (pathname: string): { app: AdminApp; page: AdminPage } | null => {
    const page = MANAGER_PAGES.find((p) => p.href === findManagerPath(pathname)) ?? findAdminPage(pathname);
    const owner = page && ADMIN_APPS.find((a) => a.pages.includes(page));
    return owner ? { app: owner, page } : null;
};

/** Breadcrumb label for a path below a page, or null on the page itself. */
export const subPageLabel = (pathname: string, page: AdminPage): string | null => {
    if (pathname === page.href || page.also?.includes(pathname)) return null;
    const segments = pathname.split("/");
    if (segments.includes("create")) return "New";
    if (segments.includes("edit")) return "Edit";
    return "Details";
};
