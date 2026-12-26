import React from 'react';
import { cn } from '@/lib/utils';

interface PrescriptionPaperProps {
  prescription: {
    doctor_name?: string;
    Pres_Method?: string;
    Pres_Name?: string;
    pres_date?: string;
    Pres_Age?: string | number;
    drugs_list?: string;
    drugs_written_list?: string;
  };
  labels?: {
    patientName?: string;
    date?: string;
    age?: string;
  };
  className?: string;
}

export function getPrescriptionDisplayDrugs(prescription?: {
  drugs_list?: string;
  drugs_written_list?: string;
} | null): string[] {
  if (!prescription || !prescription.drugs_list) return [];

  const drugs = prescription.drugs_list 
    ? prescription.drugs_list.split(',').map(d => d.trim()).filter(Boolean)
    : [];

  const writtenDrugs = prescription.drugs_written_list
    ? prescription.drugs_written_list.split(',').map(d => d.trim())
    : [];

  const usages = ["bd", "tds", "daily", "mane", "nocte"];

  return drugs.map((drug, i) => {
    const parts = drug.trim().split(" ");
    const lastPart = parts[parts.length - 1]?.toLowerCase();
    const hasUsage = usages.includes(lastPart);
    const usage = hasUsage ? lastPart : "";
    
    const baseName = hasUsage ? parts.slice(0, -1).join(" ") : drug;
    const writtenName = (writtenDrugs[i] && writtenDrugs[i].trim()) || baseName;
    
    return usage ? `${writtenName} ${usage}` : writtenName;
  });
}

export function PrescriptionPaper({ 
  prescription, 
  labels = { patientName: "Patient Name", date: "Date", age: "Age" },
  className 
}: PrescriptionPaperProps) {
  
  const drugs = prescription.drugs_list 
    ? prescription.drugs_list.split(',').map(d => d.trim()).filter(Boolean)
    : [];

  const usages = ["bd", "tds", "daily", "mane", "nocte"];

  const getBaseDrugName = (fullDrug: string) => {
    const parts = fullDrug.trim().split(" ");
    const lastPart = parts[parts.length - 1]?.toLowerCase();
    if (usages.includes(lastPart)) {
      return parts.slice(0, -1).join(" ");
    }
    return fullDrug;
  };

  const displayDrugs = getPrescriptionDisplayDrugs(prescription);
  const baseDrugNames = drugs.map(getBaseDrugName);

  return (
    <div className={cn("flex flex-col bg-card text-card-foreground", className)}>
      <div className="space-y-6 p-6 font-sans">
        <div className="border-b pb-4 text-center">
          <h3 className="font-headline text-xl font-bold text-primary">
            {prescription.doctor_name || "Dr. Sunil Rathnayaka"}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">Registered Medical Practitioner</p>
          <p className="text-xs text-muted-foreground">Reg No: MCQ/93801</p>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b pb-4 text-sm">
          <div>
            <span className="block text-xs text-muted-foreground">{labels.patientName}</span>
            <span className="font-semibold">{prescription.Pres_Name || '-'}</span>
          </div>
          <div className="text-right">
            <span className="block text-xs text-muted-foreground">{labels.date}</span>
            <span className="font-semibold tabular-nums">{prescription.pres_date || '-'}</span>
          </div>
          <div>
            <span className="block text-xs text-muted-foreground">{labels.age}</span>
            <span className="font-semibold">{prescription.Pres_Age || '-'} Years</span>
          </div>
        </div>

        {/* Rx symbol & list */}
        <div className="min-h-[160px]">
          <span className="mb-4 block select-none font-serif text-5xl font-bold italic text-muted-foreground/50" aria-hidden>Rx</span>

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-3 font-mono text-sm">
              {displayDrugs.length > 0 ? (
                displayDrugs.map((drugName, i) => (
                  <div key={i} className="border-b border-dashed pb-2">
                    <p className="break-words font-semibold">{drugName}</p>
                    <p className="text-xs italic text-muted-foreground">Dispense as Cover {i + 1}</p>
                  </div>
                ))
              ) : (
                <p className="italic text-muted-foreground">No drugs configured</p>
              )}
            </div>

            {/* Right side large slash & method */}
            {prescription.Pres_Method && (
              <div className="flex shrink-0 items-center">
                <span className="mr-2 text-6xl font-light italic text-muted-foreground/50" aria-hidden>/</span>
                <span className="font-mono text-2xl font-bold">{prescription.Pres_Method}</span>
              </div>
            )}
          </div>
        </div>

        <div className="border-t pt-4 text-right text-xs text-muted-foreground">
          <p className="font-serif text-sm italic text-foreground">S. Rathnayaka</p>
          <p>Authorized Signature</p>
        </div>
      </div>

      {/* Availability */}
      {baseDrugNames.length > 0 && (
        <div className="border-t bg-muted/50 px-6 py-4">
          <h4 className="mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-green-600 dark:bg-green-400" aria-hidden />
            Availability
          </h4>
          <p className="text-sm font-medium">{baseDrugNames.join(", ")}</p>
        </div>
      )}
    </div>
  );
}
