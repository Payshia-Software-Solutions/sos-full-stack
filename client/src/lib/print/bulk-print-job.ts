// Bulk print job handed from the admin list to /print/certificate/bulk via localStorage.

export const BULK_PRINT_STORAGE_PREFIX = 'sos-bulk-print:';

export interface BulkPrintJobItem {
    certificateId: string;   // CREF id of the certificate (transcripts show it too)
    studentNumber: string;
    batchCode: string;       // e.g. CPCC31, from the certificate record
    issueDate: string;       // certificate print_date
}

export interface BulkPrintJob {
    docType: 'Certificate' | 'Transcript';
    // documents: print certificates / transcripts and mark them printed.
    // table: verification list only (who will print, grade, skip reason); never marks anything.
    mode?: 'documents' | 'table';
    courseName?: string;
    parentCourseId: string;
    parentCourseCode: string;
    printBy: string;
    items: BulkPrintJobItem[];
}

// Saves the job and returns its id. Old jobs are cleared so localStorage does not fill up.
export const saveBulkPrintJob = (job: BulkPrintJob): string => {
    Object.keys(localStorage)
        .filter(k => k.startsWith(BULK_PRINT_STORAGE_PREFIX))
        .forEach(k => localStorage.removeItem(k));
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(BULK_PRINT_STORAGE_PREFIX + id, JSON.stringify(job));
    return id;
};
