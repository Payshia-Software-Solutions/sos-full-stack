"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus, X } from "lucide-react";
import { FormDialog, FormField, SuggestInput } from "@/components/admin/ui";
import { PrescriptionPaper } from "@/components/d-pad/PrescriptionPaper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { getMasterProducts, saveDpadPrescription } from "@/lib/actions/games";
import { coversOf, coversProblem, DPAD_USAGES, drugOf, type DpadCover, type DpadPrescription } from "@/lib/d-pad";

const NO_USAGE = "none";

/** Adds a prescription, or edits the one it gets. Mount it when it opens, with a key for each prescription. */
export function PrescriptionDialog({ prescription, onClose }: { prescription: DpadPrescription | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: products = [] } = useQuery({ queryKey: ["masterProducts"], queryFn: getMasterProducts });

  const [values, setValues] = useState({
    patient: prescription?.Pres_Name ?? "",
    status: prescription?.prescription_status || "Active",
    date: prescription ? prescription.pres_date ?? "" : format(new Date(), "yyyy-MM-dd"),
    age: prescription?.Pres_Age ?? "",
    method: prescription?.Pres_Method ?? "",
    doctor: prescription?.doctor_name ?? "",
    notes: prescription?.notes ?? "",
  });
  const [covers, setCovers] = useState<DpadCover[]>(() => {
    const saved = prescription ? coversOf(prescription) : [];
    return saved.length > 0 ? saved : [{ medicine: "", written: "", usage: "tds" }];
  });

  const set = (change: Partial<typeof values>) => setValues((old) => ({ ...old, ...change }));
  const setCover = (index: number, change: Partial<DpadCover>) =>
    setCovers((old) => old.map((cover, i) => (i === index ? { ...cover, ...change } : cover)));

  const save = async () => {
    const problem = coversProblem(covers);
    if (problem) throw new Error(problem);
    const result = await saveDpadPrescription({
      prescriptionID: prescription?.prescription_id ?? "0",
      patientName: values.patient,
      prescriptionStatus: values.status,
      patientDate: values.date,
      patientAge: parseInt(values.age),
      usingMethod: values.method,
      doctorName: values.doctor,
      drugDescription: values.notes,
      drugsList: JSON.stringify(covers.map(drugOf)),
      drugsWrittenList: JSON.stringify(covers.map((cover) => cover.written)),
    });
    if (result.status !== "success") throw new Error(result.message);
    queryClient.invalidateQueries({ queryKey: ["dpadAllPrescriptions"] });
    if (prescription) queryClient.invalidateQueries({ queryKey: ["dpadPrescriptionDetails", prescription.prescription_id] });
    toast({ title: prescription ? "Prescription saved" : "Prescription added" });
  };

  const names = products.map((product) => product.ProductName);
  const filled = covers.filter((cover) => cover.medicine);

  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} size="lg"
      title={prescription ? `Edit prescription ${prescription.prescription_id}` : "Add prescription"}
      submitLabel={prescription ? "Save prescription" : "Add prescription"}
      onSubmit={save}>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="rx-patient" label="Patient name" required>
              <Input id="rx-patient" required value={values.patient} onChange={(event) => set({ patient: event.target.value })} />
            </FormField>
            <FormField id="rx-age" label="Age" required>
              <Input id="rx-age" type="number" min={0} required value={values.age} onChange={(event) => set({ age: event.target.value })} />
            </FormField>
            <FormField id="rx-doctor" label="Doctor name" required>
              <Input id="rx-doctor" required value={values.doctor} onChange={(event) => set({ doctor: event.target.value })} placeholder="Dr. Sunil Rathnayaka" />
            </FormField>
            <FormField id="rx-date" label="Date" required>
              <Input id="rx-date" type="date" required value={values.date} onChange={(event) => set({ date: event.target.value })} />
            </FormField>
            <FormField id="rx-method" label="Duration" required hint="Such as 5d for 5 days, or 1W for a week.">
              <Input id="rx-method" required value={values.method} onChange={(event) => set({ method: event.target.value })} aria-describedby="rx-method-message" />
            </FormField>
            <FormField id="rx-status" label="Status">
              <Select value={values.status} onValueChange={(status) => set({ status })}>
                <SelectTrigger id="rx-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="In-Active">In-Active</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField id="rx-notes" label="Notes" wide>
              <Input id="rx-notes" value={values.notes} onChange={(event) => set({ notes: event.target.value })} />
            </FormField>
          </div>

          <section aria-labelledby="rx-covers" className="space-y-3 border-t pt-6">
            <div>
              <h3 id="rx-covers" className="font-semibold">Covers</h3>
              <p className="text-sm text-muted-foreground">One for each medicine. The written name is what the prescription shows to students.</p>
            </div>
            {covers.map((cover, index) => (
              <div key={index} role="group" aria-label={`Cover ${index + 1}`} className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Cover {index + 1}</span>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={covers.length === 1} aria-label={`Remove cover ${index + 1}`} title={`Remove cover ${index + 1}`}
                    onClick={() => setCovers((old) => old.filter((_, i) => i !== index))}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]">
                  <FormField id={`rx-medicine-${index}`} label="Medicine" required>
                    <SuggestInput id={`rx-medicine-${index}`} value={cover.medicine} suggestions={names} placeholder="Search or type"
                      onChange={(medicine) => setCover(index, { medicine })}
                      onPick={(medicine) => setCover(index, { medicine, written: medicine })} />
                  </FormField>
                  <FormField id={`rx-written-${index}`} label="Written name" required>
                    <Input id={`rx-written-${index}`} value={cover.written} onChange={(event) => setCover(index, { written: event.target.value })} />
                  </FormField>
                  <FormField id={`rx-usage-${index}`} label="Usage">
                    <Select value={cover.usage || NO_USAGE} onValueChange={(usage) => setCover(index, { usage: usage === NO_USAGE ? "" : usage })}>
                      <SelectTrigger id={`rx-usage-${index}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {[...new Set([...DPAD_USAGES, ...(cover.usage ? [cover.usage] : [])])].map((usage) => <SelectItem key={usage} value={usage}>{usage}</SelectItem>)}
                        <SelectItem value={NO_USAGE}>None</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setCovers((old) => [...old, { medicine: "", written: "", usage: "tds" }])}>
              <Plus className="mr-2 h-4 w-4" /> Add cover
            </Button>
          </section>
        </div>

        <section aria-label="Preview" className="sticky top-0 hidden lg:block">
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">What students see</h3>
          <PrescriptionPaper className="overflow-hidden rounded-lg border" prescription={{
            doctor_name: values.doctor,
            Pres_Method: values.method,
            Pres_Name: values.patient,
            pres_date: values.date,
            Pres_Age: values.age,
            drugs_list: filled.map(drugOf).join(", "),
            drugs_written_list: filled.map((cover) => cover.written).join(", "),
          }} />
        </section>
      </div>
    </FormDialog>
  );
}
