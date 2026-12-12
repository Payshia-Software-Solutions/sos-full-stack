import type { ConvocationFinalReport } from '../actions/convocation-report';

const items = {
    garland: 2, scroll: 3, graduation_cloth: 3, certificate_file: 3, photo_package: 1, video_360: 0, refreshments: 0,
    student_seats: 3, parent_seats: 6, vip_seats: 6, additional_seats: 2, refreshment_tokens: 1,
};

export const reportFixture: ConvocationFinalReport = {
    overview: { convocation_name: 'Pharma Archivers 2027 Convocation', held_on: '2027-01-10 00:00:00', session_count: 2, generated_at: '2026-12-11 22:00:00' },
    bookings: { total_active: 3, by_session: { '1': 1, '2': 2 }, by_registration_status: { pending: 3, canceled: 1 }, by_payment_status: { paid: 2, pending: 1 } },
    finance: { payable: 28600, paid: 27100, due: 1500, packages: 27000, additional_seats: 1500, refreshment_tokens: 100 },
    packages: [{ package_id: 10, package_name: 'With Garland', price: 9000, bookings: 3, by_session: { '1': 1, '2': 2 }, payable: 28600 }],
    items: { by_session: { '1': items, '2': items }, total: items },
    medals: {
        by_type: [{ medal_type_id: 1, name: 'Gold Medal', total: 2, auto: 1, manual: 1 }],
        by_course: [{ parent_course_name: 'Certificate Course in Pharmacy Practice', medal_name: 'Gold Medal', count: 2 }],
    },
    courses: [{ parent_course_id: 1, course_name: 'Certificate Course in Pharmacy Practice', bookings: 3 }],
    medal_list: [{
        reference_number: '2302', ceremony_number: null, student_number: 'PA32429', name_on_certificate: 'S.M. Michelle Ravihari',
        session: 2, parent_course_name: 'Certificate Course in Pharmacy Practice', course_code: 'CPCC31', batch_name: 'Batch 21',
        result: 92.5, medal_name: 'Gold Medal', source: 'auto',
    }],
    student_list: [{
        reference_number: '2302', student_number: 'PA32429', name_on_certificate: 'S.M. Michelle Ravihari', session: 2,
        parent_course_name: 'Certificate Course in Pharmacy Practice', course_code: 'CPCC31', batch_name: 'Batch 21',
        result: 92.5, medals: ['Gold Medal'],
    }],
    bookings_detail: [{
        reference_number: '2302', ceremony_number: null, student_number: 'PA32429', name_on_certificate: 'S.M. Michelle Ravihari',
        session: 2, package_name: 'With Garland', courses: 'Certificate Course in Pharmacy Practice', additional_seats: 0,
        refreshment_tokens: 0, payable: 9000, paid: 9000, due: 0, payment_status: 'paid', registration_status: 'pending',
        active: true, medals: 'CPCC31: Gold Medal',
    }],
};

const zeroItems = Object.fromEntries(Object.keys(items).map(k => [k, 0])) as typeof items;

export const emptyReportFixture: ConvocationFinalReport = {
    ...reportFixture,
    bookings: { total_active: 0, by_session: {}, by_registration_status: {}, by_payment_status: {} },
    finance: { payable: 0, paid: 0, due: 0, packages: 0, additional_seats: 0, refreshment_tokens: 0 },
    packages: [],
    items: { by_session: {}, total: zeroItems },
    medals: { by_type: [], by_course: [] },
    courses: [],
    medal_list: [],
    student_list: [],
    bookings_detail: [],
};
