import type { ConvocationCourseMedal } from '../types';

/** Short mark shown on a medal badge: "A" for auto, "edited" for a hand override, nothing for manual. */
export const medalSourceMark = (source: ConvocationCourseMedal['source']): string =>
    source === 'auto' ? 'A' : source === 'override' ? 'edited' : '';

/**
 * True when the batch's medals were changed by hand (so "Reset to auto" applies).
 * overrideBatches: the registration's override_batches, which also lists batches whose
 * ruled medals were all removed by hand (they have no medal to carry the override).
 */
export const batchHasOverride = (
    medals: ConvocationCourseMedal[] | undefined,
    courseCode: string,
    overrideBatches: string[] = [],
): boolean =>
    overrideBatches.includes(courseCode) || (medals || []).some(m => m.course_code === courseCode && m.source === 'override');
