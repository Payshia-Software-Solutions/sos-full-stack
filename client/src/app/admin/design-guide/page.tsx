"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, CreditCard, Download, Plus, Users } from "lucide-react";
import {
  ConfirmDialog, DataTable, EmptyState, FormDialog, FormField, FormSection, PageHeader, SearchSelect, StatCard, StatusBadge,
  type DataTableColumn,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";

const SECTIONS = [
  ["colours", "Colours"],
  ["text", "Text"],
  ["layout", "Layout"],
  ["buttons", "Buttons"],
  ["page-header", "PageHeader"],
  ["stat-card", "StatCard"],
  ["status-badge", "StatusBadge"],
  ["data-table", "DataTable"],
  ["search-select", "SearchSelect"],
  ["empty-state", "EmptyState"],
  ["popups", "Popups"],
  ["form-dialog", "FormDialog"],
  ["confirm-dialog", "ConfirmDialog"],
  ["form-section", "FormSection"],
] as const;

const COLOURS = [
  { name: "background", swatch: "bg-background", use: "Behind everything" },
  { name: "card", swatch: "bg-card", use: "Cards, tables, dialogs" },
  { name: "primary", swatch: "bg-primary", use: "The main action, links, the current item" },
  { name: "accent", swatch: "bg-accent", use: "Hover and selected rows" },
  { name: "muted", swatch: "bg-muted", use: "Table headers, quiet areas" },
  { name: "foreground", swatch: "bg-foreground", use: "Main text" },
  { name: "muted-foreground", swatch: "bg-muted-foreground", use: "Notes and labels" },
  { name: "border", swatch: "bg-border", use: "Lines around and between things" },
  { name: "destructive", swatch: "bg-destructive", use: "Delete buttons and errors only" },
];

const STATUSES = ["Approved", "Completed", "Pending", "Re-Correction", "Open", "Dispatched", "Rejected", "Try Again", "Closed", "Inactive"];

type SamplePayment = { id: string; student: string; amount: number; date: string; status: string };

const PAYMENTS: SamplePayment[] = Array.from({ length: 23 }, (_, i) => ({
  id: `PA${10001 + i}`,
  student: ["Sample Student A", "Sample Student B", "Sample Student C", "Sample Student D"][i % 4],
  amount: 2500 * ((i * 7) % 9 + 1),
  date: `2026-12-${String(23 - i).padStart(2, "0")}`,
  status: ["Pending", "Approved", "Pending", "Rejected"][(i * 3) % 4],
}));

const PAYMENT_COLUMNS: DataTableColumn<SamplePayment>[] = [
  { key: "id", header: "Student ID", cell: (p) => <span className="font-medium">{p.id}</span>, sortValue: (p) => p.id },
  { key: "student", header: "Name", cell: (p) => p.student, sortValue: (p) => p.student },
  { key: "date", header: "Date", cell: (p) => p.date, sortValue: (p) => p.date, optional: "shown" },
  { key: "status", header: "Status", cell: (p) => <StatusBadge status={p.status} /> },
  { key: "amount", header: "Amount (LKR)", cell: (p) => p.amount.toLocaleString(), sortValue: (p) => p.amount, align: "right", total: true },
];

const SAMPLE_BATCHES = Array.from({ length: 30 }, (_, i) => ({ value: `BATCH${30 - i}`, label: `Sample Course Batch ${30 - i}`, note: `BATCH${30 - i}` }));

const PAYMENT_GROUPINGS = [
  { key: "status", label: "Status", value: (p: SamplePayment) => p.status },
  { key: "student", label: "Student", value: (p: SamplePayment) => p.student },
];

const PAYMENT_FILTERS = [
  { key: "status", label: "Status", value: (p: SamplePayment) => p.status, options: ["Pending", "Approved", "Rejected"] },
];

const searchPayment = (p: SamplePayment) => `${p.id} ${p.student}`;

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      // Browsers allow this only on https and localhost
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: "destructive", title: "Could not copy", description: "Select the code and copy it by hand." });
    }
  };

  return (
    <div className="relative border-t bg-muted/50">
      <pre className="overflow-x-auto p-4 pr-14 text-xs leading-relaxed"><code>{code}</code></pre>
      <Button variant="ghost" size="icon" className="absolute right-2 top-2 h-8 w-8" onClick={copy} aria-label="Copy code">
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </Button>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Example({ children, code }: { children: ReactNode; code: string }) {
  return (
    <Card className="overflow-hidden">
      <div className="p-4 md:p-6">{children}</div>
      <CodeBlock code={code} />
    </Card>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="max-w-3xl text-sm text-muted-foreground">{children}</p>;

export default function DesignGuidePage() {
  const [confirming, setConfirming] = useState(false);
  const [failing, setFailing] = useState(true);
  const [sampleBatch, setSampleBatch] = useState("BATCH30");
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState("07712");

  const deleteSample = async () => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    if (failing) throw new Error("The server did not answer. Try again.");
    toast({ title: "Order deleted", description: "This was a sample. Nothing was changed." });
  };

  const saveSample = async () => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    if (failing) throw new Error("The server did not answer. Try again.");
    toast({ title: "Category saved", description: "This was a sample. Nothing was changed." });
  };

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader
        title="Design Guide"
        description="The colours and components that admin pages are built from. Import components from @/components/admin/ui."
      />

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Guide sections" className="self-start xl:sticky xl:top-6">
          <ul className="flex flex-wrap gap-1 xl:flex-col">
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground">{title}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-12">
          <Section id="colours" title="Colours">
            <Note>
              Use these names, such as bg-primary or text-muted-foreground. They change with the theme (Light, Dark, Dimmed, Orange and black). Do not write
              bg-emerald-600, bg-white or #0F766E in a page: those stay the same in dark mode. The values are in globals.css, under .admin-theme.
            </Note>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COLOURS.map(({ name, swatch, use }) => (
                <Card key={name} className="flex items-center gap-3 p-3">
                  <span className={`h-12 w-12 shrink-0 rounded-md border ${swatch}`} />
                  <span>
                    <code className="text-sm font-medium">{name}</code>
                    <span className="block text-sm text-muted-foreground">{use}</span>
                  </span>
                </Card>
              ))}
            </div>
          </Section>

          <Section id="text" title="Text">
            <Card className="divide-y">
              {[
                ["font-headline text-3xl font-semibold", "Page title", "Comes with PageHeader. One per page."],
                ["text-xl font-semibold", "Section title", "Splits a long page."],
                ["font-semibold", "Card or group title", ""],
                ["text-sm", "Body text and table cells", ""],
                ["text-sm text-muted-foreground", "Notes and hints", ""],
              ].map(([classes, sample, note]) => (
                <div key={classes} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 p-4">
                  <span className={classes}>{sample}</span>
                  <span className="text-xs text-muted-foreground"><code>{classes}</code>{note && ` · ${note}`}</span>
                </div>
              ))}
            </Card>
          </Section>

          <Section id="layout" title="Layout">
            <Note>
              Pages use the full width. Leave 32px (space-y-8) between blocks and 16px (gap-4) between cards. Start every page like this.
              A new page also needs a line in lib/admin-pages.ts, which puts it in the menu, the search and User Access.
            </Note>
            <Card className="overflow-hidden">
              <CodeBlock code={`<div className="space-y-8 p-4 pb-20 md:p-8">
  <PageHeader title="Payment Requests" description="Check slips and approve payments." />
  {/* StatCards, then a DataTable or a form */}
</div>`} />
            </Card>
          </Section>

          <Section id="buttons" title="Buttons">
            <Note>One main button in each area. Start the label with a verb that says what happens: Approve payment, not Submit.</Note>
            <Example code={`<Button>Approve payment</Button>
<Button variant="outline">Export</Button>
<Button variant="ghost">Cancel</Button>
<Button variant="destructive">Delete order</Button>`}>
              <div className="flex flex-wrap gap-2">
                <Button>Approve payment</Button>
                <Button variant="outline">Export</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="destructive">Delete order</Button>
                <Button disabled>Not available</Button>
              </div>
            </Example>
          </Section>

          <Section id="page-header" title="PageHeader">
            <Note>The first thing on every page. No Back button: the breadcrumb above does that.</Note>
            <Example code={`<PageHeader
  title="Payment Requests"
  description="Check slips and approve payments."
  actions={<Button><Plus className="mr-2 h-4 w-4" />New request</Button>}
/>`}>
              <PageHeader
                title="Payment Requests"
                description="Check slips and approve payments."
                actions={<Button><Plus className="mr-2 h-4 w-4" />New request</Button>}
              />
            </Example>
          </Section>

          <Section id="stat-card" title="StatCard">
            <Note>One number that staff act on. Give it an href so a click opens the records behind the number.</Note>
            <Example code={`<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard label="Pending" value={59} note="12 new in 7 days" icon={CreditCard} href="/admin/manage/payment-requests" />
  <StatCard label="Approved this month" value={366} />
  <StatCard label="Students" value="" icon={Users} loading />
</div>`}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Pending" value={59} note="12 new in 7 days" icon={CreditCard} href="/admin/manage/payment-requests" />
                <StatCard label="Approved this month" value={366} />
                <StatCard label="Students" value="" icon={Users} loading />
              </div>
            </Example>
          </Section>

          <Section id="status-badge" title="StatusBadge">
            <Note>
              Green is done, amber is waiting for staff, blue is moving, red needs a fix, grey is over. The colour comes from the
              status text. Add a new status to components/admin/ui/status.ts, and every page gets the same colour.
            </Note>
            <Example code={`<StatusBadge status={order.certificate_status} />`}>
              <div className="flex flex-wrap gap-2">{STATUSES.map((status) => <StatusBadge key={status} status={status} />)}</div>
            </Example>
          </Section>

          <Section id="data-table" title="DataTable">
            <Note>
              Every list of records, in the style of Odoo. Filters and groups show as chips in the search box. Ticking rows swaps the
              search box for the actions. Click 1-8 / 23 to jump to a page. Loading, errors and empty lists are built in.
            </Note>
            <DataTable
              rows={PAYMENTS}
              columns={PAYMENT_COLUMNS}
              getRowId={(p) => p.id}
              searchText={searchPayment}
              searchPlaceholder="Search by student ID or name"
              filters={PAYMENT_FILTERS}
              groupings={PAYMENT_GROUPINGS}
              rowAction={(p) => () => toast({ title: `Opened ${p.id}`, description: "A real page opens the record here." })}
              pageSize={8}
              toolbar={<Button variant="ghost" size="sm"><Download className="mr-2 h-4 w-4" />Export</Button>}
              bulkActions={(selected, clear) => (
                <Button size="sm" onClick={() => { toast({ title: `${selected.length} approved`, description: "This was a sample. Nothing was changed." }); clear(); }}>
                  Approve
                </Button>
              )}
            />
            <Card className="p-4 md:p-6">
              <ul className="list-disc space-y-1.5 pl-5 text-sm">
                <li>Put what staff look for first on the left: the name or number, then details. Amounts go on the right with align.</li>
                <li>One line in each cell. Show 5 to 7 columns and mark the rest optional, so staff can turn them on.</li>
                <li>Give rowAction when a row has a page or dialog. Keep the name a link too, for the keyboard and new tabs.</li>
                <li>Use total only for numbers that make sense added up, such as amounts.</li>
                <li>Start with what needs work: startFilters turns filters on when the page opens, such as Show: Active on Tickets.</li>
                <li>Icon buttons in a row are RowButton, inside RowButtons. They need a label that names the record, such as Delete Batch 12. Other buttons in a row are h-7. Actions on many rows go in bulkActions.</li>
                <li>For an export, give toolbar a function: it gets the rows that match the search and filters. Save them with downloadCsv from lib/csv.</li>
                <li>For more than a few thousand rows pass remote, and let the server search, sort and page, as Payment Requests does. Groups and totals then do not show, because the browser has only one page.</li>
              </ul>
            </Card>
            <Card className="overflow-hidden">
              <CodeBlock code={`const columns: DataTableColumn<Payment>[] = [
  { key: "id", header: "Student ID", cell: (p) => p.id, sortValue: (p) => p.id },
  { key: "status", header: "Status", cell: (p) => <StatusBadge status={p.status} /> },
  { key: "amount", header: "Amount (LKR)", cell: (p) => p.amount.toLocaleString(), sortValue: (p) => p.amount, align: "right", total: true },
  { key: "bank", header: "Bank", cell: (p) => p.bank, optional: "hidden" },
];
const groupings = [{ key: "status", label: "Status", value: (p: Payment) => p.status }];
const filters = [
  { key: "status", label: "Status", value: (p: Payment) => p.status, options: ["Pending", "Approved", "Rejected"] },
];
const searchText = (p: Payment) => \`\${p.id} \${p.student}\`;

const { data, isLoading, error, refetch } = useQuery({ queryKey: ["payments"], queryFn: getPayments });

<DataTable
  rows={data}
  columns={columns}
  getRowId={(p) => p.id}
  loading={isLoading}
  error={error?.message}
  onRetry={refetch}
  searchText={searchText}
  searchPlaceholder="Search by student ID or name"
  filters={filters}
  groupings={groupings}
  rowAction={(p) => () => router.push("/admin/payments/" + p.id)}
  saveColumnsAs="payments"
  bulkActions={(selected, clear) => <Button size="sm" onClick={() => approve(selected).then(clear)}>Approve</Button>}
  emptyTitle="No payment requests"
/>`} />
            </Card>
          </Section>

          <Section id="search-select" title="SearchSelect">
            <Note>A dropdown with a search box, for long lists such as batches. For a few choices use Select.</Note>
            <Example code={`<SearchSelect
  label="Batch"
  value={batch}
  onChange={setBatch}
  options={batches.map((b) => ({ value: b.courseCode, label: b.name, note: b.courseCode }))}
  searchPlaceholder="Search batches"
/>`}>
              <SearchSelect label="Sample batch" value={sampleBatch} onChange={setSampleBatch} options={SAMPLE_BATCHES}
                searchPlaceholder="Search batches" className="max-w-sm" />
            </Example>
          </Section>

          <Section id="empty-state" title="EmptyState">
            <Note>DataTable shows this by itself. Use it for other empty areas. Say what is missing, then give the next step.</Note>
            <Example code={`<EmptyState
  title="No certificates yet"
  description="Certificates show here after you generate them for a batch."
  action={<Button>Generate certificates</Button>}
/>`}>
              <EmptyState
                title="No certificates yet"
                description="Certificates show here after you generate them for a batch."
                action={<Button>Generate certificates</Button>}
              />
            </Example>
          </Section>

          <Section id="popups" title="Popups">
            <Note>Use a popup for one short task, so the person does not lose their place in the list behind it.</Note>
            <Card className="divide-y">
              {[
                ["Add or edit a record with up to about ten fields", "FormDialog"],
                ["Delete, reject, send, or anything hard to undo", "ConfirmDialog, or useConfirm when a page has several"],
                ["Say that something worked, or failed outside a popup", "toast"],
                ["A long form, or something people link to or keep open", "Its own page"],
              ].map(([need, answer]) => (
                <div key={need} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 p-4 text-sm">
                  <span>{need}</span>
                  <span className="font-medium">{answer}</span>
                </div>
              ))}
            </Card>
            <Note>
              Do not use the browser&apos;s confirm(), alert() or prompt(). Do not open a popup from a popup, except a ConfirmDialog.
              The button names the action, such as &quot;Save category&quot;, not &quot;OK&quot;.
            </Note>
          </Section>

          <Section id="form-dialog" title="FormDialog">
            <Note>
              The title and the buttons stay in place and the fields scroll. On a phone it fills the screen. It waits for the save, then
              closes, or shows the error and keeps what was typed. A click beside it does not close it. Sizes: sm for one or two fields,
              md for most forms, lg for a form with a table in it.
            </Note>
            <Example code={`<FormDialog
  open={editing}
  onOpenChange={setEditing}
  title="Edit category"
  description="Students pick a category when they open a ticket."
  submitLabel="Save category"
  onSubmit={() => saveMutation.mutateAsync(values)}
>
  <div className="grid gap-4 sm:grid-cols-2">
    <FormField id="name" label="Name" required>
      <Input id="name" required />
    </FormField>
    <FormField id="order" label="Position in the list">
      <Input id="order" type="number" />
    </FormField>
    <FormField id="about" label="Description" wide>
      <Textarea id="about" />
    </FormField>
  </div>
</FormDialog>`}>
              <div className="flex flex-wrap items-center gap-6">
                <Button onClick={() => setEditing(true)}>Edit category</Button>
                <div className="flex items-center gap-2">
                  <Switch id="sample-fail-form" checked={failing} onCheckedChange={setFailing} />
                  <Label htmlFor="sample-fail-form" className="font-normal">Make the sample fail</Label>
                </div>
              </div>
              <FormDialog
                open={editing}
                onOpenChange={setEditing}
                title="Edit category"
                description="Students pick a category when they open a ticket."
                submitLabel="Save category"
                onSubmit={saveSample}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="guide-category" label="Name" required>
                    <Input id="guide-category" required defaultValue="Payments" />
                  </FormField>
                  <FormField id="guide-order" label="Position in the list">
                    <Input id="guide-order" type="number" defaultValue={3} />
                  </FormField>
                  <FormField id="guide-about" label="Description" wide>
                    <Textarea id="guide-about" />
                  </FormField>
                </div>
              </FormDialog>
            </Example>
          </Section>

          <Section id="confirm-dialog" title="ConfirmDialog">
            <Note>
              Before anything that is hard to undo. Name the record and what will be lost. It waits for the work to finish and shows the
              error if it fails, so with useMutation pass mutateAsync. A page with several actions uses useConfirm: put confirmDialog in the page
              once, then call confirm with the same props from each button. For an action on many records at once, typeToConfirm="REMOVE"
              makes the person type that word first.
            </Note>
            <Example code={`<ConfirmDialog
  open={confirming}
  onOpenChange={setConfirming}
  title="Delete order 1042?"
  description="The order and its payment slip will be removed. This cannot be undone."
  confirmLabel="Delete order"
  destructive
  onConfirm={() => deleteMutation.mutateAsync(order.id)}
/>`}>
              <div className="flex flex-wrap items-center gap-6">
                <Button variant="destructive" onClick={() => setConfirming(true)}>Delete order</Button>
                <div className="flex items-center gap-2">
                  <Switch id="sample-fail" checked={failing} onCheckedChange={setFailing} />
                  <Label htmlFor="sample-fail" className="font-normal">Make the sample fail</Label>
                </div>
              </div>
              <ConfirmDialog
                open={confirming}
                onOpenChange={setConfirming}
                title="Delete order 1042?"
                description="The order and its payment slip will be removed. This cannot be undone."
                confirmLabel="Delete order"
                destructive
                onConfirm={deleteSample}
              />
            </Example>
          </Section>

          <Section id="form-section" title="FormSection">
            <Note>Groups the fields of a form. Mark required fields, and put an error under the field it belongs to.</Note>
            <Example code={`<FormSection title="Student" description="Who this order is for.">
  <FormField id="name" label="Full name" required>
    <Input id="name" />
  </FormField>
  <FormField id="phone" label="Phone" error={phoneError}>
    <Input id="phone" aria-invalid={!!phoneError} aria-describedby="phone-message" />
  </FormField>
  <FormField id="notes" label="Notes" hint="Only staff can see this." wide>
    <Textarea id="notes" aria-describedby="notes-message" />
  </FormField>
</FormSection>`}>
              <FormSection title="Student" description="Who this order is for.">
                <FormField id="guide-name" label="Full name" required>
                  <Input id="guide-name" placeholder="As on the NIC" />
                </FormField>
                <FormField id="guide-phone" label="Phone" error={/^\d{10}$/.test(phone) ? undefined : "Enter all 10 digits, such as 0771234567."}>
                  <Input id="guide-phone" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} aria-describedby="guide-phone-message" />
                </FormField>
                <FormField id="guide-notes" label="Notes" hint="Only staff can see this." wide>
                  <Textarea id="guide-notes" aria-describedby="guide-notes-message" />
                </FormField>
              </FormSection>
            </Example>
          </Section>
        </div>
      </div>
    </div>
  );
}
