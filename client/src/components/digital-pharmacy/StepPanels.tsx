"use client";

import { useEffect, useRef, useState } from "react";
import { Banknote, Check, CreditCard, Delete, MessageCircle, Minus, Moon, Plus, ReceiptText, RotateCcw, ScanBarcode, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { inLanguage, medicineName, type Language, type Text } from "@/lib/digital-pharmacy-text";
import { MEALS, MONEY, TIMES, doseStep, doseText, racksOf, type Answer, type DoseTime, type Draft, type Meal, type Medicine, type Session } from "@/lib/digital-pharmacy";
import { MONEY_COLORS } from "./money";

interface PanelProps {
  session: Session;
  t: Text;
  language: Language;
  busy: boolean;
  onAnswer: (answer: Answer) => void;
}

export function Prescription({ session, t }: { session: Session; t: Text }) {
  return (
    <div className="rounded-md border border-stone-300 bg-[#fffdf6] p-3 text-stone-900 shadow-sm">
      <div className="flex justify-between gap-3 border-b border-stone-300 pb-1.5 text-xs">
        <span><b>{session.patient.name}</b>, {session.patient.age} years</span>
        <span>{session.date}</span>
      </div>
      <ol className="space-y-1 py-2 font-mono text-sm">
        {session.items.map((item) => (
          <li key={item.id} className="flex items-start gap-2">
            <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-stone-400", item.picked && "border-emerald-700 bg-emerald-700 text-white")}>
              {item.picked && <Check className="h-3 w-3" aria-label={t.onCounter} />}
            </span>
            <span className="whitespace-pre-wrap">{item.rx_line}</span>
          </li>
        ))}
      </ol>
      <p className="text-right font-serif text-sm italic">{session.patient.doctor}</p>
    </div>
  );
}

/** The bill as the POS has printed it, so the total can be read again at the card machine */
export function Receipt({ session, t }: { session: Session; t: Text }) {
  return (
    <section aria-label={t.bill} className="rounded-md border border-stone-300 bg-white p-3 font-mono text-sm text-stone-900 shadow-sm">
      <div className="flex justify-between gap-3 border-b border-dashed border-stone-400 pb-1.5 text-xs"><b>{t.title}</b><span>{session.date}</span></div>
      <ul className="space-y-1 py-2">
        {session.items.map(({ id, medicine }) => medicine && (
          <li key={id} className="flex items-end justify-between gap-3">
            <span className="min-w-0">{medicineName(medicine)}<span className="block text-xs text-stone-600">{medicine.quantity} × {medicine.unit_price}</span></span>
            <span className="tabular-nums">{medicine.quantity * medicine.unit_price}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-dashed border-stone-400 pt-1.5 text-lg font-bold tabular-nums"><span>{t.pos.total}</span><span>LKR {session.bill?.total}</span></p>
    </section>
  );
}

/** Opens and closes the bill over the scene */
export function BillButton({ t, open, onToggle }: { t: Text; open: boolean; onToggle: () => void }) {
  return <Button type="button" variant="outline" aria-expanded={open} className="mb-2 h-11 w-full" onClick={onToggle}><ReceiptText className="mr-2 h-5 w-5" />{open ? t.hideBill : t.showBill}</Button>;
}

export function PickPanel({ session, t, busy, onAnswer, held, onHold, rack, onRack, listOpen }: PanelProps & { rack: string | null; onRack: (rack: string | null) => void; held: Medicine | null; onHold: (medicine: Medicine | null) => void; listOpen: boolean }) {
  return (
    <div className="space-y-2">
      {listOpen && <Prescription session={session} t={t} />}
      {held ? (
        <QuantityForm key={held.id} t={t} medicine={held} busy={busy} onCancel={() => onHold(null)} onSubmit={(quantity) => onAnswer({ step: "pick", medicine_id: held.id, quantity })} />
      ) : (
        <>
          <p className="text-center text-sm">{rack ? t.tapPack : t.tapRack}{!listOpen && !rack && <span className="block text-xs text-white/75">{t.tapPaper}</span>}</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {racksOf(session.shelf).map(({ name }) => (
              <Button key={name} variant={rack === name ? "default" : "outline"} aria-pressed={rack === name} className="h-auto min-h-11 whitespace-normal rounded-full px-4 py-1.5 text-xs" onClick={() => onRack(rack === name ? null : name)}>{t.racks[name]}</Button>
            ))}
          </div>
        </>
      )}
      <details open={listOpen}>
        <summary className="cursor-pointer text-center text-xs text-white/75">{t.shelfList}</summary>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {session.shelf.map((medicine) => (
            <Button key={medicine.id} variant="outline" className="h-auto min-h-11 justify-start whitespace-normal px-2 py-1.5 text-left text-xs" onClick={() => onHold(medicine)}>
              {medicine.name} {medicine.strength}, {medicine.form}
            </Button>
          ))}
        </div>
      </details>
    </div>
  );
}

function QuantityForm({ medicine, t, busy, onCancel, onSubmit }: { t: Text; medicine: Medicine; busy: boolean; onCancel: () => void; onSubmit: (quantity: number) => void }) {
  const [quantity, setQuantity] = useState("");
  const count = Number(quantity) || 0;
  return (
    <form className="flex flex-wrap items-center justify-center gap-2" onSubmit={(event) => { event.preventDefault(); if (count > 0) onSubmit(count); }}>
      <p className="w-full text-center font-semibold">{medicine.name} {medicine.strength} <span className="font-normal text-muted-foreground">{medicine.form}</span></p>
      <label htmlFor="dp-quantity" className="text-sm">{t.howMany}</label>
      <div className="flex w-52 gap-2">
        <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label={t.less} onClick={() => setQuantity(String(Math.max(0, count - 1)))}><Minus className="h-4 w-4" /></Button>
        <Input id="dp-quantity" inputMode="numeric" autoComplete="off" className="h-11 text-center text-lg" value={quantity} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, "").slice(0, 4))} />
        <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label={t.more} onClick={() => setQuantity(String(count + 1))}><Plus className="h-4 w-4" /></Button>
      </div>
      <div className="flex gap-2 max-sm:w-full">
        <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>{t.putBack}</Button>
        <Button type="submit" className="h-11 flex-1" disabled={busy || count < 1}>{t.putOnCounter}</Button>
      </div>
    </form>
  );
}

const TIME_ICONS: Record<DoseTime, LucideIcon> = { morning: Sunrise, afternoon: Sun, evening: Sunset, night: Moon };

/** The same guide as on the cover in the scene: a tap on a time adds a dose */
export function LabelPanel({ session, t, busy, onAnswer, wrong, draft, onDose, onMeal }: PanelProps & { wrong: string[]; draft: Draft; onDose: (time: DoseTime, taps: number) => void; onMeal: (meal: Meal) => void }) {
  const item = session.items.find((one) => !one.labelled);
  if (!item?.medicine) return null;
  const { form, color } = item.medicine;
  const empty = TIMES.every((time) => !draft.doses[time]);
  return (
    <div className="space-y-2">
      <p className="text-center text-sm"><span className="font-semibold">{t.writeCover(medicineName(item.medicine))}</span><span className="mx-auto my-1 block w-fit whitespace-pre-wrap rounded bg-[#fffdf6] px-2 py-0.5 font-mono text-sm text-stone-900" lang="en">{item.rx_line}</span><span className="block text-xs text-white/75">{t.tapTimes}</span></p>
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {TIMES.map((time) => {
          const Icon = TIME_ICONS[time];
          const dose = draft.doses[time];
          return (
            <div key={time} className={cn("overflow-hidden rounded-xl bg-white/10", dose > 0 && "bg-emerald-700", wrong.includes(time) && "bg-red-700")}>
              <button type="button" aria-label={`${t[time]}: ${doseText(dose, form)}`} className="flex w-full flex-col items-center gap-0.5 px-1 pb-1 pt-2 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white" onClick={() => onDose(time, 1)}>
                <span className="flex items-center gap-1 text-xs"><Icon className="h-4 w-4 text-amber-300" aria-hidden />{t[time]}</span>
                <span className="text-2xl font-bold leading-8 tabular-nums">{doseText(dose, form)}</span>
                <span className="flex h-3 items-center gap-0.5" aria-hidden>
                  {form !== "Syrup" && Array.from({ length: Math.ceil(dose) }, (_, n) => <span key={n} className={cn("h-3 rounded-full ring-1 ring-white/70", dose - n < 1 ? "w-1.5" : "w-3")} style={{ background: color }} />)}
                </span>
              </button>
              <div className="flex border-t border-white/15">
                <button type="button" aria-label={`${t[time]}: ${t.less}`} disabled={!dose} className="flex h-10 flex-1 items-center justify-center hover:bg-white/10 disabled:opacity-30" onClick={() => onDose(time, -1)}><Minus className="h-4 w-4" /></button>
                <button type="button" aria-label={`${t[time]}: ${t.half}`} className="h-10 flex-1 border-l border-white/15 text-base hover:bg-white/10" onClick={() => onDose(time, dose % doseStep(form) ? -0.5 : 0.5)}>½</button>
              </div>
            </div>
          );
        })}
      </div>
      <div role="group" aria-label={t.meal} className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {MEALS.map((meal) => (
          <Button key={meal} type="button" variant={draft.meal === meal ? "default" : "outline"} aria-pressed={draft.meal === meal} className={cn("h-auto min-h-11 whitespace-normal px-1 text-xs", wrong.includes("meal") && draft.meal === meal && "ring-2 ring-red-500")} onClick={() => onMeal(meal)}>{t[meal]}</Button>
        ))}
      </div>
      <Button className="h-11 w-full" disabled={busy || empty || !draft.meal} onClick={() => draft.meal && onAnswer({ step: "label", item_id: item.id, meal: draft.meal, ...draft.doses })}>{t.stick}</Button>
    </div>
  );
}

export function CounselPanel({ session, t, language, busy, onAnswer }: PanelProps) {
  const question = session.question;
  if (!question) return null;
  return (
    <div className="space-y-2">
      <p className="text-center text-sm text-white/80">{t.questionsLeft(session.questions_left)}</p>
      {question.options.map((option) => (
        <Button key={option.id} variant="outline" disabled={busy} className="h-auto min-h-12 w-full justify-start whitespace-normal px-3 py-2.5 text-left text-sm" onClick={() => onAnswer({ step: "counsel", question_id: question.id, option_id: option.id })}>{inLanguage(language, option.text, option.text_si)}</Button>
      ))}
    </div>
  );
}

/** Large keys for numbers, as on a till. The number keys of a keyboard work too. */
function Keypad({ value, onKey, t, label, submit, busy }: { value: string; onKey: (key: string) => void; t: Text; label: string; submit: string; busy: boolean }) {
  const press = useRef(onKey);
  press.current = onKey;
  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const key = /^\d$/.test(event.key) ? event.key : event.key === "Backspace" ? "<" : event.key === "Enter" ? "OK" : null;
      // Enter on a button presses that button
      if (!key || (key === "OK" && event.target instanceof HTMLButtonElement)) return;
      event.preventDefault();
      press.current(key);
    };
    window.addEventListener("keydown", type);
    return () => window.removeEventListener("keydown", type);
  }, []);
  return (
    <div className="space-y-2">
      <p className="text-center text-sm">{label}</p>
      <output aria-label={label} className="mx-auto block h-12 w-40 rounded-lg bg-white text-center text-3xl font-bold leading-[3rem] tabular-nums text-slate-900">{value || "–"}</output>
      <div className="grid grid-cols-6 gap-1.5">
        {["1", "2", "3", "4", "5", "<", "6", "7", "8", "9", "0"].map((key) => (
          <Button key={key} type="button" variant="outline" aria-label={key === "<" ? t.deleteDigit : key} className="h-11 px-0 text-lg font-semibold" onClick={() => onKey(key)}>{key === "<" ? <Delete className="h-5 w-5" /> : key}</Button>
        ))}
      </div>
      <Button className="h-11 w-full" disabled={busy || !Number(value)} onClick={() => onKey("OK")}>{submit}</Button>
    </div>
  );
}

/** The scanner reads the cover, the student types the quantity, and the POS makes the total */
export function ScanPanel({ session, t, busy, scanning, quantity, onScan, onKey }: Omit<PanelProps, "onAnswer"> & { scanning: number | null; quantity: string; onScan: (item: number) => void; onKey: (key: string) => void }) {
  const now = session.items.find((item) => item.id === scanning)?.medicine;
  if (now) return <Keypad value={quantity} onKey={onKey} t={t} label={t.typeQuantity(medicineName(now))} submit={t.addToBill} busy={busy} />;
  return (
    <div className="space-y-2">
      <p className="text-center text-sm">{t.scanAll}</p>
      <div className="flex flex-wrap justify-center gap-1.5">
        {session.items.map(({ id, medicine, scanned }) => medicine && (
          <Button key={id} variant="outline" disabled={busy || scanned} aria-label={t.scan(medicineName(medicine))} className="h-auto min-h-11 whitespace-normal rounded-full px-4 py-1.5 text-xs" onClick={() => onScan(id)}>
            {scanned ? <Check className="mr-1.5 h-4 w-4 text-emerald-400" /> : <ScanBarcode className="mr-1.5 h-4 w-4" />}{medicineName(medicine)}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** First the student asks, and then chooses on the POS what the patient has said */
export function PayPanel({ session, t, busy, onAnswer, choosing, onAsk }: PanelProps & { choosing: boolean; onAsk: () => void }) {
  return (
    <div className="space-y-2 text-center">
      <p className="text-lg font-bold tabular-nums">{t.bill}: LKR {session.bill?.total}</p>
      {choosing ? (
        <>
          <p className="text-sm">{t.choosePayment}</p>
          <div className="grid grid-cols-2 gap-2">
            {([["cash", Banknote], ["card", CreditCard]] as const).map(([method, Icon]) => (
              <Button key={method} className={cn("h-12 text-base text-white", method === "cash" ? "bg-green-700 hover:bg-green-800" : "bg-blue-700 hover:bg-blue-800")} disabled={busy} onClick={() => onAnswer({ step: "pay", method })}><Icon className="mr-2 h-5 w-5" />{t[method]}</Button>
            ))}
          </div>
        </>
      ) : <Button className="h-12 w-full" onClick={onAsk}><MessageCircle className="mr-2 h-5 w-5" />{t.askPayment}</Button>}
    </div>
  );
}

export function CardPanel({ t, busy, amount, onKey }: Omit<PanelProps, "onAnswer"> & { amount: string; onKey: (key: string) => void }) {
  return <Keypad value={amount} onKey={onKey} t={t} label={t.typeAmount} submit={t.charge} busy={busy} />;
}

export function ChangePanel({ session, t, busy, onAnswer }: PanelProps) {
  const [given, setGiven] = useState<number[]>([]);
  const amount = given.reduce((sum, money) => sum + money, 0);
  if (!session.bill) return null;
  const { total, cash } = session.bill;
  return (
    <div className="space-y-2">
      <p className="text-center text-sm">{t.countChange}</p>
      <dl className="grid grid-cols-2 gap-2 text-center">
        {[[t.balance, cash - total], [t.counted, amount]].map(([name, value]) => (
          <div key={name} className="rounded-lg bg-white/10 p-1.5"><dt className="text-xs text-white/75">{name}</dt><dd className="text-xl font-bold tabular-nums">LKR {value}</dd></div>
        ))}
      </dl>
      <div className="grid grid-cols-5 items-center gap-2">
        {MONEY.map((money) => (
          <button key={money} type="button" aria-label={t.giveMoney(money)} style={{ background: MONEY_COLORS[money] }} className={cn("h-11 font-bold tabular-nums text-white shadow-md ring-1 ring-inset ring-white/60 [text-shadow:0_1px_2px_rgb(0_0_0/0.7)] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white", money < 20 ? "mx-auto w-11 rounded-full" : "w-full rounded-md")} onClick={() => setGiven([...given, money])}>{money}</button>
        ))}
        <Button type="button" variant="ghost" className="h-11 px-0" aria-label={t.takeBack} disabled={!given.length} onClick={() => setGiven(given.slice(0, -1))}><RotateCcw className="h-4 w-4" /></Button>
      </div>
      <Button className="h-11 w-full" disabled={busy || !given.length} onClick={() => onAnswer({ step: "change", amount })}>{t.giveChange(amount)}</Button>
    </div>
  );
}
