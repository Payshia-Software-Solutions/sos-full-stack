import * as XLSX from 'xlsx-js-style';
import type { ConvocationFinalReport, ReportItemCounts } from '../actions/convocation-report';

export type Cell = string | number;

/** One report section: a title and a table (head + body), shared by the PDF and the Excel summary. */
export interface ReportSection {
    title: string;
    head: string[];
    body: Cell[][];
}

/** Course order for every course list: Advanced Course first, Certificate Course in Pharmacy Practice second, the rest by name. */
export const courseRank = (name: string | null) =>
    /^advanced course/i.test(name ?? '') ? 0 : /^certificate course in pharmacy practice/i.test(name ?? '') ? 1 : 2;
export const compareCourses = (a: string | null, b: string | null) =>
    courseRank(a) - courseRank(b) || (a ?? '').localeCompare(b ?? '');

const money = (v: number) => Number(v || 0).toFixed(2);
const label = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/[-_]/g, ' ') : '(blank)');

export const ITEM_LABELS: [keyof ReportItemCounts, string][] = [
    ['garland', 'Garlands'], ['scroll', 'Scrolls'], ['graduation_cloth', 'Graduation Cloaks'],
    ['certificate_file', 'Certificate Files'], ['photo_package', 'Graduation Hats'], ['video_360', '360 Videos'],
    ['refreshments', 'Refreshments (Package)'], ['student_seats', 'Student Seats'], ['parent_seats', 'Parent Seats (Package)'],
    ['vip_seats', 'VIP Seats'], ['additional_seats', 'Additional Parent Seats'], ['refreshment_tokens', 'Refreshment Tokens'],
];

/** Medal list grouped by medal (first-seen order), then course, then batch; highest result first in each batch. */
export const sortMedalList = (list: ConvocationFinalReport['medal_list']): ConvocationFinalReport['medal_list'] => {
    const order = new Map<string, number>();
    list.forEach(m => { if (!order.has(m.medal_name)) order.set(m.medal_name, order.size); });
    return [...list].sort((a, b) =>
        order.get(a.medal_name)! - order.get(b.medal_name)!
        || compareCourses(a.parent_course_name, b.parent_course_name)
        || String(a.course_code ?? '').localeCompare(String(b.course_code ?? ''), undefined, { numeric: true })
        || (Number(b.result) || 0) - (Number(a.result) || 0));
};

/** Course × medal grid: one row per course, one column per medal type, then a row total. */
const medalsByCourse = (r: ConvocationFinalReport): ReportSection => {
    const medals = r.medals.by_type.map(m => m.name);
    r.medals.by_course.forEach(m => { if (!medals.includes(m.medal_name)) medals.push(m.medal_name); });
    const courses = Array.from(new Set(r.medals.by_course.map(m => m.parent_course_name ?? '(no course)'))).sort(compareCourses);
    return {
        title: 'Medals by course',
        head: ['Course', ...medals, 'Total'],
        body: courses.map(course => {
            const counts = medals.map(medal => r.medals.by_course
                .filter(m => (m.parent_course_name ?? '(no course)') === course && m.medal_name === medal)
                .reduce((a, m) => a + Number(m.count || 0), 0));
            return [course, ...counts, counts.reduce((a, n) => a + n, 0)];
        }),
    };
};

/** Course batch × medal grid, from the medal list: one row per batch (course, then batch order). */
const medalsByBatch = (r: ConvocationFinalReport): ReportSection => {
    const medals = r.medals.by_type.map(m => m.name);
    r.medal_list.forEach(m => { if (!medals.includes(m.medal_name)) medals.push(m.medal_name); });
    const batches = new Map<string, { course: string; batch: string; counts: Map<string, number> }>();
    [...r.medal_list]
        .sort((a, b) => compareCourses(a.parent_course_name, b.parent_course_name)
            || String(a.course_code).localeCompare(String(b.course_code), undefined, { numeric: true }))
        .forEach(m => {
            const key = `${m.parent_course_name ?? ''}|${m.course_code}`;
            const b = batches.get(key) ?? {
                course: m.parent_course_name ?? '(no course)',
                batch: m.batch_name ? `${m.course_code} - ${m.batch_name}` : String(m.course_code),
                counts: new Map<string, number>(),
            };
            b.counts.set(m.medal_name, (b.counts.get(m.medal_name) ?? 0) + 1);
            batches.set(key, b);
        });
    return {
        title: 'Medals by batch',
        head: ['Course', 'Batch', ...medals, 'Total'],
        body: [...batches.values()].map(b => {
            const counts = medals.map(medal => b.counts.get(medal) ?? 0);
            return [b.course, b.batch, ...counts, counts.reduce((a, n) => a + n, 0)];
        }),
    };
};

/** The summary sections, in report order. */
export const summarySections = (r: ConvocationFinalReport): ReportSection[] => {
    const sessions = Object.keys(r.items.by_session).sort((a, b) => Number(a) - Number(b));
    return [
        {
            title: 'Overview',
            head: ['Item', 'Value'],
            body: [
                ['Convocation', r.overview.convocation_name],
                ['Held on', String(r.overview.held_on).slice(0, 10)],
                ['Sessions', r.overview.session_count],
                ['Report generated', r.overview.generated_at],
            ],
        },
        {
            title: 'Bookings',
            head: ['Item', 'Count'],
            body: [
                ['Total active bookings', r.bookings.total_active],
                ...Object.entries(r.bookings.by_session).map(([s, n]): Cell[] => [`Session ${s}`, n]),
                ...Object.entries(r.bookings.by_payment_status).map(([s, n]): Cell[] => [`Payment: ${label(s)}`, n]),
                ...Object.entries(r.bookings.by_registration_status).map(([s, n]): Cell[] => [`Registration: ${label(s)}`, n]),
            ],
        },
        {
            title: 'Finance',
            head: ['Item', 'Amount'],
            body: [
                ['Total Payable (LKR)', money(r.finance.payable)],
                ['Paid (LKR)', money(r.finance.paid)],
                ['Due (LKR)', money(r.finance.due)],
                ['Packages (LKR)', money(r.finance.packages)],
                ['Additional Parent Seats (LKR)', money(r.finance.additional_seats)],
                ['Refreshment Tokens (LKR)', money(r.finance.refreshment_tokens)],
            ],
        },
        {
            title: 'Packages',
            head: ['Package', 'Price (LKR)', 'Bookings', ...sessions.map(s => `Session ${s}`), 'Payable (LKR)'],
            body: r.packages.map(p => [
                p.package_name, money(p.price), p.bookings, ...sessions.map(s => p.by_session[s] ?? 0), money(p.payable),
            ]),
        },
        {
            title: 'Items to arrange',
            head: ['Item', ...sessions.map(s => `Session ${s}`), 'Total'],
            body: ITEM_LABELS.map(([key, name]) => [name, ...sessions.map(s => r.items.by_session[s]?.[key] ?? 0), r.items.total[key]]),
        },
        {
            title: 'Medals',
            head: ['Medal', 'Total', 'Auto', 'Manual'],
            body: r.medals.by_type.length ? [
                ...r.medals.by_type.map(m => [m.name, m.total, m.auto, m.manual]),
                ['Total', ...(['total', 'auto', 'manual'] as const).map(k => r.medals.by_type.reduce((a, m) => a + Number(m[k] || 0), 0))],
            ] : [],
        },
        medalsByCourse(r),
        medalsByBatch(r),
        {
            title: 'Courses',
            head: ['Course', 'Bookings'],
            body: [...r.courses].sort((a, b) => compareCourses(a.course_name, b.course_name)).map(c => [c.course_name, c.bookings]),
        },
    ];
};

/** Summary sheet rows: a one-cell title row per section, its table, then a blank row. */
export const summaryRows = (r: ConvocationFinalReport): Cell[][] =>
    summarySections(r).flatMap(s => [[s.title], s.head, ...s.body, []]);

const MONEY_FMT = '#,##0.00';
const COUNT_FMT = '#,##0';

/** Excel cells: "1234.00" amounts become numbers; every number gets a thousand separator format. */
const formatSheet = (ws: XLSX.WorkSheet, moneyCols: number[] = [], fromRow = 0): XLSX.WorkSheet => {
    for (const [addr, cell] of Object.entries(ws)) {
        if (addr.startsWith('!')) continue;
        const c = cell as XLSX.CellObject;
        const { r, c: col } = XLSX.utils.decode_cell(addr);
        if (c.t === 's' && /^-?\d+\.\d{2}$/.test(String(c.v))) { c.t = 'n'; c.v = Number(c.v); c.z = MONEY_FMT; continue; }
        if (c.t !== 'n') continue;
        c.z = r >= fromRow && moneyCols.includes(col) ? MONEY_FMT : (c.z ?? COUNT_FMT);
    }
    return ws;
};

/** Filter dropdowns on the header row of a table sheet. */
const addFilter = (ws: XLSX.WorkSheet) => {
    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
};

const BORDER = { style: 'thin', color: { rgb: 'D1D5DB' } };
const HEAD_STYLE = {
    font: { bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '0F766E' } },
    border: { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER },
};
const TITLE_STYLE = { font: { bold: true, sz: 13, color: { rgb: '0F766E' } } };
const TOTAL_STYLE = { font: { bold: true } };

/** Apply a style to every cell of one row, across the given number of columns. */
const styleRow = (ws: XLSX.WorkSheet, row: number, cols: number, style: object) => {
    for (let c = 0; c < cols; c++) {
        const addr = XLSX.utils.encode_cell({ r: row, c });
        ws[addr] ??= { t: 's', v: '' };
        (ws[addr] as XLSX.CellObject & { s?: object }).s = style;
    }
};

export const buildFinalReportWorkbook = (r: ConvocationFinalReport): XLSX.WorkBook => {
    const wb = XLSX.utils.book_new();

    // Title rows as in the PDF, then the sections
    const TITLE_ROWS = 3;
    const summary = formatSheet(XLSX.utils.aoa_to_sheet([
        ['Convocation Final Report'], [r.overview.convocation_name], [], ...summaryRows(r),
    ]));
    summary.A1.s = { font: { bold: true, sz: 16 } };
    // Section titles, table heads and "Total" rows, row positions as summaryRows lays them out
    let row = TITLE_ROWS;
    for (const s of summarySections(r)) {
        styleRow(summary, row, 1, TITLE_STYLE);
        styleRow(summary, row + 1, s.head.length, HEAD_STYLE);
        s.body.forEach((b, i) => { if (b[0] === 'Total') styleRow(summary, row + 2 + i, s.head.length, TOTAL_STYLE); });
        row += s.body.length + 3;
    }
    summary['!cols'] = [{ wch: 42 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, summary, 'Summary');

    const bookings = XLSX.utils.aoa_to_sheet([
        ['Ref #', 'Ceremony #', 'Student ID', 'Name on Certificate', 'Session', 'Package', 'Courses', 'Additional Seats',
            'Refreshment Tokens', 'Payable (LKR)', 'Paid (LKR)', 'Due (LKR)', 'Payment Status', 'Registration Status', 'Active', 'Medals'],
        ...r.bookings_detail.map(b => [
            b.reference_number, b.ceremony_number ?? '', b.student_number, b.name_on_certificate ?? '', b.session, b.package_name,
            b.courses, b.additional_seats, b.refreshment_tokens, b.payable, b.paid, b.due, b.payment_status, b.registration_status,
            b.active ? 'Yes' : 'No', b.medals,
        ]),
    ]);
    formatSheet(bookings, [9, 10, 11], 1);
    addFilter(bookings);
    styleRow(bookings, 0, 16, HEAD_STYLE);
    bookings['!cols'] =[8, 10, 12, 32, 8, 32, 40, 10, 10, 12, 12, 12, 14, 14, 8, 40].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, bookings, 'Bookings');

    const medals = XLSX.utils.aoa_to_sheet([
        ['Medal', 'Course', 'Batch Code', 'Batch Name', 'Ref #', 'Student ID', 'Name on Certificate', 'Session', 'Result (%)', 'Source'],
        ...sortMedalList(r.medal_list).map(m => [
            m.medal_name, m.parent_course_name ?? '', m.course_code, m.batch_name ?? '', m.reference_number, m.student_number,
            m.name_on_certificate ?? '', m.session, Number(m.result), m.source,
        ]),
    ]);
    formatSheet(medals, [8], 1);
    addFilter(medals);
    styleRow(medals, 0, 10, HEAD_STYLE);
    medals['!cols'] =[22, 40, 10, 40, 8, 12, 32, 8, 10, 10].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, medals, 'Medals');

    return wb;
};
