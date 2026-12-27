"use client";

import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IDLE_DAYS, STAGES, type StageKey } from "@/lib/student-progress";

/** In Sinhala for the staff. The names in English are those on the page. */
const FIGURES: [name: string, meaning: string][] = [
  ["All criteria met", "ගෙවීම්, tests සහ games ඔක්කොම ඉවර කරපු අය. Certificate එක තාම නැති අයත් මේකට ගැනෙනවා."],
  ["Certificate generated", "Certificate number එකක් generate වෙලා තියෙන අය. Completion rate කියන්නේ මේකට."],
  ["Not finished", "Certificate එක තාම generate කරලා නැති අය."],
  ["Balance due", "ගෙවන්න ඉතිරි මුළු මුදල, සහ ගෙවන්න ඉන්න ගාණ."],
  [`Nothing for ${IDLE_DAYS} days or more`, `දවස් ${IDLE_DAYS}ක් හෝ ඊට වැඩියෙන් payment, order, documents, WinPharma හෝ assignment මොකුත් නැති අය. Ceylon Pharmacy වගේ games විතරක් කරන අයත් මේකට වැටෙන්න පුළුවන්.`],
  ["Ready for the certificate", "ඔක්කොම ඉවරයි, ඒත් certificate එක ඉල්ලලා නැති අය."],
];

const STAGE_HELP: Record<StageKey, [meaning: string, todo: string]> = {
  payment: ["Course එකට සල්ලි ගෙවන්න තියෙනවා.", "Call කරලා ගෙවීම මතක් කරන්න. \"Slip not checked\" කියලා තියෙනවා නම් මුලින් slip එක බලන්න."],
  pack: ["සල්ලි ගෙවලා, study pack එක යවලා නැහැ.", "අපි study pack එක යවන්න ඕන."],
  learning: ["සල්ලි ගෙවලා, tests හෝ games ඉවර නැහැ.", "ඉතිරි වැඩ ඉවර කරන්න කියන්න."],
  documents: ["Tests සහ games ඉවරයි, documents verify වෙලා නැහැ.", "Documents එවන්න කියන්න. එවලා තියෙනවා නම් අපි check කරන්න ඕන."],
  criteria: ["Certificate එකට ඕන වෙන දෙයක් ඉතිරියි.", "Student ගේ Journey tab එකෙන් ඉතිරි දේ බලන්න."],
  request: ["ඔක්කොම ඉවරයි, certificate එක ඉල්ලලා නැහැ.", "Certificate order එක හෝ convocation booking එක කරන්න කියන්න."],
  print: ["Certificate එක ඉල්ලලා, generate කරලා නැහැ.", "අපි certificate එක generate කරන්න ඕන."],
  finished: ["Certificate එක generate කරලා ඉවරයි.", "Balance එකක් තියෙනවා නම් ඒක විතරයි ඉතිරි."],
};

const STEPS = [
  "Batch එකක් තෝරන්න.",
  "\"Ceylon Pharmacy\" වගේ පේළියක් click කරන්න. ඒ students ලා යට list එකේ පේනවා.",
  "Filters එකේ Last activity එකෙන් වැඩිම කාලයක් නැවතිලා ඉන්න අය තෝරන්න.",
  "Excel (CSV) එකෙන් phone numbers එක්ක list එක download කරගන්න.",
  "Staff ට බෙදලා දෙන්න students ලා tick කරලා Assign click කරන්න. මේක full access තියෙන Admin ට විතරයි. එයාලා call කරලා ප්‍රතිඵලය ලියන්නේ Student Follow-up page එකේ.",
  "Student කෙනෙක්ගේ නම click කළාම සම්පූර්ණ record එක බලන්න පුළුවන්.",
];

export function GuideDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline"><CircleHelp className="mr-2 h-4 w-4" />Guide</Button></DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl" lang="si">
        <DialogHeader>
          <DialogTitle>මේ page එක කියවන විදිහ</DialogTitle>
          <DialogDescription>Students ලා නැවතිලා ඉන්නේ කොහෙද, ඊළඟට කරන්න ඕන මොකක්ද කියලා මේකෙන් පේනවා.</DialogDescription>
        </DialogHeader>
        <div className="space-y-6 text-sm">
          <section className="space-y-2">
            <h3 className="font-semibold">උඩ තියෙන ගණන්</h3>
            <dl className="divide-y rounded-lg border">
              {FIGURES.map(([name, meaning]) => (
                <div key={name} className="px-4 py-2.5"><dt className="font-medium">{name}</dt><dd className="text-muted-foreground">{meaning}</dd></div>
              ))}
            </dl>
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold">Completion rate by course start date</h3>
            <p>එක තිතක් කියන්නේ එක batch එකක්. වම් පැත්තේ පරණම batch එක, දකුණු පැත්තේ අලුත්ම එක. තිත උඩට යන තරමට complete කරපු අය වැඩියි. තිතක් click කළාම ඒ batch එක තේරෙනවා.</p>
            <p>Batch එකක් තේරුවම graph එකේ පේන්නේ ඒ batch එක විතරයි: ගෙවීම්, tests සහ games ඔක්කොම ඉවර කරපු අයගේ ප්‍රතිශතය, මාසෙන් මාසෙට. Certificate එක තියෙනවද නැද්ද කියන එක මේකට බලපාන්නේ නැහැ, ඒ නිසා අන්තිම ගණන උඩ තියෙන All criteria met එකට සමානයි, Certificate generated එකට නෙවෙයි. Test එකක් ගැනෙන්නේ marks දාපු දවසේ ඉඳන්.</p>
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold">Stuck at the certificate criteria</h3>
            <p>Certificate එකට ඕන එක එක දේ (ගෙවීම්, tests, games) තාම ඉවර කරලා නැති ගාණ. &quot;176 of 227&quot; කියන්නේ ඉවර නොකරපු 227න් 176ක් ඒක කරලා නැහැ කියන එක. එක student කෙනෙක් පේළි කිහිපයක ඉන්න පුළුවන්, ඒ නිසා මේ ගණන් එකතු කරන්න එපා.</p>
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold">Students list එකේ Now at</h3>
            <p>Batch එකක student කෙනෙක් ගැනෙන්නේ එක පේළියක විතරයි: ඉවර කරලා නැති පළමු step එකේ. Batches දෙකක ඉන්න කෙනෙක් දෙපාරක් ගැනෙනවා.</p>
            <dl className="divide-y rounded-lg border">
              {STAGES.map(({ key, title }) => (
                <div key={key} className="px-4 py-2.5">
                  <dt className="font-medium">{title}</dt>
                  <dd className="text-muted-foreground">{STAGE_HELP[key][0]}</dd>
                  <dd>{STAGE_HELP[key][1]}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold">පාවිච්චි කරන විදිහ</h3>
            <ol className="list-decimal space-y-1 pl-5">{STEPS.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
