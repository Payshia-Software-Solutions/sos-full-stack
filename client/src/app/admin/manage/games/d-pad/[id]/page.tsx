"use client";

import { useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { EmptyState, FormField, FormSection, PageHeader, SearchSelect, StatusBadge, SuggestInput } from "@/components/admin/ui";
import { getPrescriptionDisplayDrugs, PrescriptionPaper } from "@/components/d-pad/PrescriptionPaper";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getDpadAnswerKey, getDpadPrescriptionDetails, getFormSelectionData, saveDpadAnswerKey } from "@/lib/actions/games";
import type { DpadPrescription } from "@/lib/d-pad";
import { cn } from "@/lib/utils";

const QUANTITIES = ["-", "1", "2", "3", "1/2"];

/** The choices of each field when the server has none. The same as on the page where students fill in a cover. */
const CHOICES = {
  drug_type: ["Tablet", "Capsule", "Syrup", "Inhaler"],
  drug_qty: ["5", "10", "14", "15", "20", "21", "28", "30", "50", "60", "90", "100", "120"],
  meal_type: ["Before Meal", "With Meal", "After Meal", "N/A"],
  using_type: ["Daily", "Weekly", "As needed"],
  morning_qty: QUANTITIES,
  afternoon_qty: QUANTITIES,
  evening_qty: QUANTITIES,
  night_qty: QUANTITIES,
  at_a_time: ["-", "1", "2", "1/2"],
  hour_qty: ["-", "4", "6", "8", "12"],
};
type ChoiceField = keyof typeof CHOICES;
type Answers = Record<ChoiceField | "date" | "name" | "drug_name" | "additional_description", string>;
type Selections = Partial<Record<keyof Answers, string[]>>;

const START = {
  drug_type: "Tablet", drug_qty: "10", meal_type: "After Meal", using_type: "Daily",
  morning_qty: "-", afternoon_qty: "-", evening_qty: "-", night_qty: "-", at_a_time: "-", hour_qty: "-",
};

const byNumber = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function AnswerForm({ prescription, cover, drug, saved }: {
  prescription: DpadPrescription;
  cover: number;
  drug: string;
  /** The answers that are saved for this cover, if any. */
  saved: Partial<Answers> | null;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: selections } = useQuery({ queryKey: ["dpadFormSelectionData"], queryFn: async () => (await getFormSelectionData()) as unknown as Selections });

  const [answers, setAnswers] = useState<Answers>(() => ({
    ...START,
    ...Object.fromEntries(Object.keys(START).flatMap((key) => (saved?.[key as ChoiceField] ? [[key, saved[key as ChoiceField]]] : []))),
    date: saved?.date || prescription.pres_date || "",
    name: saved?.name || prescription.Pres_Name || "",
    drug_name: saved ? saved.drug_name || "" : drug.replace(/\s+(bd|tds|daily|mane|nocte|stat|8h|6h|12h|qds)$/i, "").trim(),
    additional_description: saved?.additional_description || "",
  }));
  const set = (change: Partial<Answers>) => setAnswers((old) => ({ ...old, ...change }));

  const coverId = `Cover${cover + 1}`;
  const save = useMutation({
    mutationFn: async () => {
      const result = await saveDpadAnswerKey(user?.username || "admin", {
        prescriptionID: prescription.prescription_id,
        coverID: coverId,
        ...answers,
        additional_description: answers.additional_description || "-",
      });
      if (result.status !== "success") throw new Error(result.message);
    },
    onSuccess: () => {
      toast({ title: `Answers of cover ${cover + 1} saved` });
      queryClient.invalidateQueries({ queryKey: ["dpadAnswerKey", prescription.prescription_id, coverId] });
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "The answers were not saved", description: error.message }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!save.isPending) save.mutate();
  };

  const choice = (field: ChoiceField, label: string) => {
    const known = selections?.[field]?.length ? selections[field]! : CHOICES[field];
    // A saved answer that is no longer a choice still has to show
    const values = [...new Set([...known, answers[field]])].filter(Boolean);
    if (field.endsWith("_qty") || field === "at_a_time") values.sort((a, b) => (a === "-" ? -1 : b === "-" ? 1 : byNumber.compare(a, b)));
    return (
      <FormField id={field} label={label} required>
        <SearchSelect id={field} value={answers[field]} onChange={(value) => set({ [field]: value })} options={values.map((value) => ({ value, label: value }))} />
      </FormField>
    );
  };

  return (
    <form onSubmit={submit}>
      <Card className="p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
          <div>
            <h2 className="text-lg font-semibold">Correct answers of cover {cover + 1}</h2>
            <p className="text-sm text-muted-foreground">{drug}</p>
          </div>
          <StatusBadge status={saved ? "Saved" : "Not set up"} tone={saved ? "success" : "warning"} />
        </div>
        <div className="py-6">
          <FormSection title="Label">
            <FormField id="date" label="Date" required>
              <Input id="date" type="date" required value={answers.date} onChange={(event) => set({ date: event.target.value })} />
            </FormField>
            <FormField id="name" label="Patient name" required>
              <Input id="name" required value={answers.name} onChange={(event) => set({ name: event.target.value })} />
            </FormField>
          </FormSection>
          <FormSection title="Medicine">
            <FormField id="drug_name" label="Medicine name" required wide>
              <SuggestInput id="drug_name" required value={answers.drug_name} onChange={(drug_name) => set({ drug_name })} suggestions={selections?.drug_name ?? []} placeholder="Search or type" />
            </FormField>
            {choice("drug_type", "Dosage form")}
            {choice("drug_qty", "Total quantity")}
          </FormSection>
          <FormSection title="How to take it">
            {choice("meal_type", "Meal")}
            {choice("using_type", "Frequency")}
            {choice("morning_qty", "Morning")}
            {choice("afternoon_qty", "Afternoon")}
            {choice("evening_qty", "Evening")}
            {choice("night_qty", "Night")}
            {choice("at_a_time", "At a time")}
            {choice("hour_qty", "Every ... hours")}
          </FormSection>
          <FormSection title="Instructions">
            <FormField id="additional_description" label="Additional instructions" wide>
              <SuggestInput id="additional_description" value={answers.additional_description} onChange={(additional_description) => set({ additional_description })}
                suggestions={selections?.additional_description ?? []} placeholder="Search or type" />
            </FormField>
          </FormSection>
        </div>
        <div className="flex justify-end border-t pt-4">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save answers
          </Button>
        </div>
      </Card>
    </form>
  );
}

export default function DpadAnswerKeyPage() {
  const { id } = useParams<{ id: string }>();
  const [cover, setCover] = useState(0);

  const prescription = useQuery<DpadPrescription>({ queryKey: ["dpadPrescriptionDetails", id], queryFn: () => getDpadPrescriptionDetails(id) });
  const saved = useQuery<Partial<Answers> | null>({
    queryKey: ["dpadAnswerKey", id, `Cover${cover + 1}`],
    queryFn: () => getDpadAnswerKey(id, `Cover${cover + 1}`),
  });

  if (prescription.isPending) {
    return (
      <div className="space-y-6 p-4 pb-20 md:p-8">
        <Skeleton className="h-16 w-72" />
        <Skeleton className="h-[60vh] w-full" />
      </div>
    );
  }
  if (!prescription.data?.prescription_id) {
    return (
      <div className="p-4 pb-20 md:p-8">
        <Card>
          <EmptyState title="Prescription not found" description={prescription.error?.message ?? `There is no prescription ${id}.`}
            action={<Button variant="outline" onClick={() => prescription.refetch()}>Try again</Button>} />
        </Card>
      </div>
    );
  }

  const drugs = getPrescriptionDisplayDrugs(prescription.data);

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title={`Correct answers of ${id}`} description="What a student has to write on each cover to pass." />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">Covers</h2>
            <div className="space-y-2">
              {drugs.map((drug, index) => (
                <button key={index} type="button" aria-pressed={index === cover} onClick={() => setCover(index)} className={cn(
                  "w-full rounded-md border px-3 py-2 text-left text-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  index === cover && "border-primary bg-primary/10"
                )}>
                  <span className="block text-muted-foreground">Cover {index + 1}</span>
                  <span className="font-medium">{drug}</span>
                </button>
              ))}
              {drugs.length === 0 && <p className="text-sm text-muted-foreground">This prescription has no covers.</p>}
            </div>
          </Card>
          <PrescriptionPaper prescription={prescription.data} className="overflow-hidden rounded-lg border" />
        </div>

        {drugs.length > 0 && (saved.isPending ? (
          <Skeleton className="h-[60vh] w-full" />
        ) : saved.isError ? (
          <Card>
            <EmptyState title="Could not load the answers" description={saved.error.message} action={<Button variant="outline" onClick={() => saved.refetch()}>Try again</Button>} />
          </Card>
        ) : (
          <AnswerForm key={`${cover}-${saved.data ? "saved" : "new"}`} prescription={prescription.data} cover={cover} drug={drugs[cover]} saved={saved.data ?? null} />
        ))}
      </div>
    </div>
  );
}
