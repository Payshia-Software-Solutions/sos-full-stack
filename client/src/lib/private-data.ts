import { BULK_PRINT_STORAGE_PREFIX } from '@/lib/print/bulk-print-job';
import { RECENT_STUDENTS_KEY } from '@/lib/recent-students';
import { TICKET_FILTERS_KEY } from '@/lib/ticket-filters';

/** The same name as in public/sw.js. It holds only the page for when there is no internet. */
const OFFLINE_CACHE = 'sos-offline-v1';

/** Until December 2026 public/sw.js kept a copy of all that the app loaded. This deletes what is left of it. */
export const deleteSavedCopies = async () => {
  // Not there on a page without https
  if (!('caches' in globalThis)) return;
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name !== OFFLINE_CACHE).map((name) => caches.delete(name)));
  } catch {
    // The browser blocks its storage: then nothing is saved in it either
  }
};

/** For the logout: deletes what names a student or what someone searched for. Choices such as the theme stay. */
export const deletePrivateData = () => {
  sessionStorage.removeItem(RECENT_STUDENTS_KEY);
  localStorage.removeItem(TICKET_FILTERS_KEY);
  Object.keys(localStorage)
    .filter((key) => key.startsWith(BULK_PRINT_STORAGE_PREFIX))
    .forEach((key) => localStorage.removeItem(key));
  return deleteSavedCopies();
};
