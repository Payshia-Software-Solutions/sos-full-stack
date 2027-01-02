"use client";

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Clock, DoorOpen, Eye, Hand, HeartHandshake, Loader2, Plus, Settings, Star, Volume2, VolumeX, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EMPTY_DRAFT, addDose, formatClock, getSession, racksOf, sendAnswer, startSession, type Answer, type AnswerResult, type DoseTime, type Draft, type Meal, type Medicine, type Method, type PharmacyCase, type Session, type Step } from "@/lib/digital-pharmacy";
import { TEXT, inLanguage, medicineName, resultText, type Language, type Text } from "@/lib/digital-pharmacy-text";
import { BillButton, CardPanel, ChangePanel, CounselPanel, LabelPanel, PayPanel, PickPanel, Prescription, Receipt, ScanPanel } from "./StepPanels";
import { GRAPHICS, useGraphics, type Graphics } from "./graphics";
import type { View } from "./PharmacyScene";
import { beep, bringVoice, ringBell, unlockSound, useVoice, type Line } from "./use-voice";

const patientSays = (text: string): Line => ({ who: "patient", text });
const iSay = (text: string): Line => ({ who: "student", text });

const PharmacyScene = dynamic(() => import("./PharmacyScene"), { ssr: false });

const STEPS: { step: Step; view: View }[] = [
  { step: "pick", view: "shelf" },
  { step: "label", view: "counter" },
  { step: "counsel", view: "close" },
  { step: "bill", view: "till" },
  { step: "pay", view: "screen" },
  { step: "change", view: "till" },
  { step: "card", view: "card" },
];
/** A patient pays with cash or with a card, so the last two are one stage */
const STAGES = STEPS.length - 1;
/** Milliseconds until the scanner has read a cover, and how long the eyes stay on a thing that is done */
const SCAN_TIME = 480;
const STAYS: Partial<Record<Step, number>> = { label: 1600, bill: 1100, card: 1500 };
/** The patient looks at the watch when two minutes are left */
const timeFor = (seconds: number) => (seconds <= 0 ? "over" as const : seconds <= 120 ? "little" as const : "enough" as const);
/** The till and the card machine take no longer numbers */
const typed = (now: string, key: string) => (key === "C" ? "" : key === "<" ? now.slice(0, -1) : (now + key).replace(/^0+/, "").slice(0, 6));

const SceneNote = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full items-center justify-center bg-[#dfeae4] p-6 text-center text-sm text-[#17594f]">{children}</div>
);

/** Shows the language it changes to, in that language */
export const LanguageButton = ({ language, onLanguage, className }: { language: Language; onLanguage: () => void; className?: string }) => (
  <Button variant="ghost" lang={language === "si" ? "en" : "si"} className={cn("h-11 px-2 text-sm", className)} onClick={onLanguage}>{language === "si" ? "English" : "සිංහල"}</Button>
);

/** The time that is left. It has its own state, so that only these few letters are drawn again each second. */
function Countdown({ deadline, active, left, className }: { deadline: number; active: boolean; /** Shown when the visit is over */ left: number; className: string }) {
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const show = () => setSeconds(Math.ceil((deadline - Date.now()) / 1000));
    if (!active) return;
    show();
    const timer = window.setInterval(show, 500);
    return () => window.clearInterval(timer);
  }, [active, deadline]);
  const shown = active ? seconds : left;
  return <span role="timer" className={cn(className, "flex h-11 items-center gap-1 px-3 text-sm font-semibold tabular-nums", active && shown < 60 && "bg-red-600")}><Clock className="h-4 w-4" />{formatClock(shown)}</span>;
}

/** Over the game until everything is loaded. The bar is moved from outside, without drawing the game again. */
function Splash({ t, bar, gone, onLeave }: { t: Text; bar: React.RefObject<HTMLDivElement>; gone: boolean; onLeave: () => void }) {
  return (
    <div className={cn("absolute inset-0 z-30 flex flex-col items-center justify-center gap-8 bg-gradient-to-b from-[#17594f] to-[#0c1715] p-8 text-center text-white transition-opacity duration-500 motion-reduce:transition-none", gone && "pointer-events-none opacity-0")} aria-hidden={gone}>
      {!gone && <Button variant="ghost" size="icon" className="absolute right-3 top-3 h-11 w-11 rounded-full hover:bg-white/15 hover:text-white" aria-label={t.leave} onClick={onLeave}><X className="h-5 w-5" /></Button>}
      <div className="flex flex-col items-center gap-5">
        <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white text-[#17594f] shadow-2xl" aria-hidden><Plus className="h-14 w-14" strokeWidth={4.5} /></span>
        <h1 className="text-3xl font-bold">{t.title}</h1>
      </div>
      <div ref={bar} role="progressbar" aria-label={t.loading} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="w-full max-w-sm space-y-3">
        <div className="flex justify-between text-sm"><span>{t.loading}</span><span data-percent className="font-semibold tabular-nums">0%</span></div>
        <div className="h-3 overflow-hidden rounded-full bg-white/20"><div data-fill className="h-full origin-left rounded-full bg-emerald-400 transition-transform duration-300" style={{ transform: "scaleX(0)" }} /></div>
        <p className="text-xs text-white/75">{t.loadingHelp}</p>
      </div>
    </div>
  );
}

/** A device without 3D can still play: everything is also in the panel */
class SceneGuard extends Component<{ note: string; onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() {
    return this.state.failed ? <SceneNote>{this.props.note}</SceneNote> : this.props.children;
  }
}

export function PharmacyGame({ patient, student, language, onLanguage, onLeave }: { language: Language; onLanguage: () => void; patient: PharmacyCase; student: string; onLeave: () => void }) {
  const queryClient = useQueryClient();
  const t = TEXT[language];
  const name = inLanguage(language, patient.patient_name, patient.patient_name_si);
  const greeting = inLanguage(language, patient.greeting, patient.greeting_si);
  const [session, setSession] = useState<Session | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [time, setTime] = useState<"enough" | "little" | "over">("enough");
  const [atCounter, setAtCounter] = useState(false);
  const [greeted, setGreeted] = useState(false);
  const [held, setHeld] = useState<Medicine | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  /** The rack the student stands at. Null: sees all of them from the counter. */
  const [rack, setRack] = useState<string | null>(null);
  const [pickedName, setPickedName] = useState("");
  const [muted, setMuted] = useState(false);
  const [no3d, setNo3d] = useState(false);
  // The time of the visit starts with the call, so the pharmacy has to be there first
  const [loaded, setLoaded] = useState(false);
  const onReady = useCallback(() => setLoaded(true), []);
  const bar = useRef<HTMLDivElement>(null);
  const reached = useRef(0);
  const onProgress = useCallback((part: number) => {
    const percent = Math.round(part * 100);
    // It never goes back
    if (!bar.current || percent <= reached.current) return;
    reached.current = percent;
    bar.current.setAttribute("aria-valuenow", String(percent));
    bar.current.querySelector("[data-percent]")!.textContent = `${percent}%`;
    bar.current.querySelector<HTMLElement>("[data-fill]")!.style.transform = `scaleX(${part})`;
  }, []);
  /** The loading screen fades out before it is taken away */
  const [splash, setSplash] = useState(true);
  const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const panel = useRef<HTMLDivElement>(null);
  /** The paper over the scene */
  const [paper, setPaper] = useState<"prescription" | "bill" | null>(null);
  const show = (next: "prescription" | "bill") => setPaper((now) => (now === next ? null : next));
  /** How much of the screen the controls at the bottom cover, so the scene can look past them */
  const [covered, setCovered] = useState(0);
  const takeButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  /** The eyes stay here for a moment after an answer, to see the cover close or the line on the POS */
  const [stay, setStay] = useState<{ view: View; item: number | null } | null>(null);
  const [scanning, setScanning] = useState<number | null>(null);
  const [quantity, setQuantity] = useState("");
  const [asked, setAsked] = useState<"no" | "asking" | "yes">("no");
  /** The money or the card of the patient is in the student's hand */
  const [received, setReceived] = useState(false);
  const [amount, setAmount] = useState("");
  const [takes, setTakes] = useState(0);
  const [giving, setGiving] = useState(false);
  const [thanked, setThanked] = useState(false);
  const [fromPatient, setFromPatient] = useState(false);
  const [graphics, setGraphics] = useGraphics();
  const [settings, setSettings] = useState(false);
  /** The frames of the last second are written straight into the settings */
  const frames = useRef<HTMLSpanElement>(null);
  const onFrames = useCallback((perSecond: number) => { if (frames.current) frames.current.textContent = `${perSecond} fps`; }, []);
  const open = loaded || no3d;
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setSplash(false), 600);
    return () => window.clearTimeout(timer);
  }, [open]);
  useEffect(() => {
    bringVoice(patient.gender, [greeting, t.payBy.cash, t.payBy.card, t.change_right]);
    bringVoice("student", [t.sayTake(patient.gender), t.sayReady, t.sayAsk, t.sayThanks, t.sayGoodbye]);
  }, [patient.gender, greeting, t]);
  const { say, line } = useVoice(patient.gender, language, muted);

  const take = useCallback((next: Session) => {
    setSession(next);
    setDeadline(Date.now() + next.seconds_left * 1000);
    setTime(timeFor(next.seconds_left));
    if (next.status !== "active") void queryClient.invalidateQueries({ queryKey: ["digitalPharmacyCases"] });
  }, [queryClient]);

  const start = useMutation({
    mutationFn: () => startSession(student, patient.id),
    onSuccess: (next) => {
      setAtCounter(no3d);
      setGreeted(false);
      setHeld(null);
      setRack(null);
      setResult(null);
      setDraft(EMPTY_DRAFT);
      setStay(null);
      setScanning(null);
      setAsked("no");
      setReceived(false);
      setAmount("");
      setGiving(false);
      setThanked(false);
      take(next);
      if (!muted) ringBell();
    },
  });

  const answer = useMutation({
    mutationFn: (data: Answer) => sendAnswer(session!.token, data),
    onSuccess: (next, data) => {
      setResult(next);
      take(next.session);
      // The student may already have taken the next pack while this answer was on its way
      if (next.correct && data.step === "pick") setHeld((now) => (now?.id === data.medicine_id ? null : now));
      if (next.code === "picked" && data.step === "pick") {
        const found = next.session.shelf.find((medicine) => medicine.id === data.medicine_id);
        if (found) setPickedName(medicineName(found));
        setRack(null);
      }
      if (next.correct && STAYS[data.step]) setStay({ view: STEPS.find((one) => one.step === data.step)!.view, item: data.step === "label" ? data.item_id : null });
      if (next.correct && data.step === "label") setDraft(EMPTY_DRAFT);
      if (data.step === "bill") {
        setQuantity("");
        if (next.correct) setScanning(null);
      }
      if (!muted && (data.step === "bill" || data.step === "card")) beep(next.correct ? 1760 : 330, next.correct ? 0.12 : 0.3);
      if (data.step === "card" && !next.correct) setAmount("");
      const bill = next.session.bill;
      const question = next.session.question;
      const asks = question ? inLanguage(language, question.text, question.text_si) : "";
      const says = resultText(language, next, "");
      if (data.step === "counsel") void say(patientSays(says), patientSays(next.correct ? asks : ""));
      else if (question && session?.step !== "counsel") void say(iSay(t.sayReady), patientSays(asks));
      else if (data.step === "pay" && bill) void say(patientSays(!next.correct ? t.payBy[bill.method] : bill.method === "cash" ? t.hereIs(bill.cash) : ""));
      else if (data.step === "change") void say(patientSays(says));
      else if (data.step === "card" && next.correct) void say(patientSays(t.change_right));
    },
  });

  const status = session?.status;
  const token = session?.token;
  const active = status === "active";
  const ready = active && greeted;
  /** All is paid, and the patient waits for the medicines and a kind word */
  const leaves = status === "completed" && !thanked;

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setTime(timeFor((deadline - Date.now()) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [active, deadline]);

  // The server says when the patient is gone. While it still says active, this asks again.
  const timeOver = active && time === "over";
  useEffect(() => {
    if (!timeOver || !token) return;
    const ask = () => getSession(token).then(take).catch(() => undefined);
    void ask();
    const timer = window.setInterval(ask, 3000);
    return () => window.clearInterval(timer);
  }, [timeOver, token, take]);

  // The patient looks at the watch when two minutes are left, and again before going away
  const hurries = active && atCounter && time === "little";
  const lost = status === "lost" && atCounter;
  useEffect(() => { if (hurries) void say(patientSays(t.willItTakeLong)); }, [hurries, say, t]);
  useEffect(() => { if (lost) void say(patientSays(t.tooLong)); }, [lost, say, t]);

  const firstItem = session?.items.find((item) => !item.labelled)?.id;
  const part = `${session?.step}-${firstItem}-${session?.question?.id}`;
  useEffect(() => { panel.current?.scrollTo({ top: 0 }); }, [part]);
  useEffect(() => {
    if (!panel.current) return;
    const watch = new ResizeObserver(([entry]) => setCovered(Math.round(entry.borderBoxSize[0].blockSize)));
    watch.observe(panel.current);
    return () => watch.disconnect();
  }, []);
  const step = session?.step;
  useEffect(() => { setPaper(null); }, [step]);

  const arrive = useCallback(() => {
    setAtCounter(true);
    void say(patientSays(greeting));
  }, [greeting, say]);

  useEffect(() => {
    if (!stay) return;
    const timer = window.setTimeout(() => setStay(null), stay.item ? STAYS.label : stay.view === "card" ? STAYS.card : STAYS.bill);
    return () => window.clearTimeout(timer);
  }, [stay]);

  // Good news goes away by itself, a mistake stays until the next try
  useEffect(() => {
    if (!result?.correct) return;
    const timer = window.setTimeout(() => setResult(null), 2800);
    return () => window.clearTimeout(timer);
  }, [result]);

  const offers = !atCounter || lost ? null : active && !greeted ? "prescription" as const : ready && !received && !stay ? (step === "change" ? "cash" as const : step === "card" ? "card" as const : null) : null;
  /** Takes what the patient holds out */
  const takeOffer = () => {
    setTakes((count) => count + 1);
    if (offers === "prescription") {
      setGreeted(true);
      void say(iSay(t.sayTake(patient.gender)));
    } else {
      setReceived(true);
      void say(iSay(t.sayThanks));
    }
  };

  const onDose = (time: DoseTime, taps: number) => {
    const form = session?.items.find((item) => !item.labelled)?.medicine?.form ?? "";
    setDraft((now) => ({ ...now, doses: { ...now.doses, [time]: addDose(now.doses[time], taps, form) } }));
    setResult(null);
  };
  const onMeal = (meal: Meal) => {
    setDraft((now) => ({ ...now, meal }));
    setResult(null);
  };

  const scan = (item: number) => {
    setScanning(item);
    setQuantity("");
    setResult(null);
    if (!muted) window.setTimeout(() => beep(2400), SCAN_TIME);
  };
  const onQuantityKey = (key: string) => {
    if (answer.isPending || !scanning) return;
    if (key !== "OK") setQuantity(typed(quantity, key));
    else if (Number(quantity)) answer.mutate({ step: "bill", item_id: scanning, quantity: Number(quantity) });
  };
  const ask = async () => {
    if (!session?.bill) return;
    setAsked("asking");
    await say(iSay(t.sayAsk), patientSays(t.payBy[session.bill.method]));
    setAsked("yes");
  };
  const pay = (method: Method) => { if (!answer.isPending) answer.mutate({ step: "pay", method }); };
  const onMachineKey = (key: string) => {
    if (answer.isPending || step !== "card") return;
    if (!muted) beep(1200, 0.04);
    if (key !== "OK") setAmount(typed(amount, key));
    else if (Number(amount)) answer.mutate({ step: "card", amount: Number(amount) });
  };
  const thank = async () => {
    setGiving(true);
    await say(iSay(t.sayGoodbye));
    setThanked(true);
  };

  const hold = (medicine: Medicine | null) => {
    setHeld(medicine);
    setResult(null);
    // From the list the student goes to the rack as well
    const from = medicine && racksOf(session?.shelf ?? []).find((one) => one.medicines.some(({ id }) => id === medicine.id));
    if (from) setRack(from.name);
  };
  const walkTo = (name: string | null) => {
    setRack(name);
    setHeld(null);
    setResult(null);
  };

  const stage = STEPS.find((one) => one.step === session?.step);
  const view: View = stay ? stay.view : !ready || !stage || offers ? "patient" : asked === "asking" ? "close" : stage.view;
  const focus = stay?.item ?? (step === "label" && active ? session?.items.find((item) => !item.labelled)?.id ?? null : null);
  const mood = status === "completed" ? "happy" : status === "lost" || (result && !result.correct) ? "upset" : result?.correct ? "happy" : "calm";
  const error = start.error ?? answer.error;
  const talking = line?.who === "patient";
  const mine = line?.who === "student" ? line.text : null;
  const waiting = !!active && atCounter && !greeted;
  const speech = line?.who === "patient" ? line.text
    : !session || !atCounter ? null
    : !active ? null
      : !greeted ? greeting
        : session.step === "counsel" ? session.question && inLanguage(language, session.question.text, session.question.text_si)
          : session.step === "pay" && asked === "yes" && session.bill ? t.payBy[session.bill.method] : null;
  const props = session ? { session, t, language, busy: answer.isPending, onAnswer: (data: Answer) => answer.mutate(data) } : null;

  const showsPaper = ready && paper === "prescription";
  const showsBill = ready && paper === "bill" && !!session?.bill;
  const chip = "rounded-full bg-[#0c1715]/85 text-white shadow-lg";
  return (
    <div role="dialog" aria-modal="true" aria-label={t.title} lang={language} className="dark fixed inset-0 z-[70] overflow-hidden bg-[#0c1715] text-foreground">
      {/* The pharmacy fills the screen. All controls lie over it, as in a game. */}
      <div className={cn("absolute inset-0", no3d && "hidden")}>
        <SceneGuard note={t.no3d} onFail={() => { setNo3d(true); setAtCounter(true); }}>
          <PharmacyScene
            view={view} fromPatient={fromPatient && atCounter && (!!active || leaves)} replying={line?.who === "student"} gender={patient.gender} look={patient.look} inside={!!active || leaves} offers={offers} hasPaper={greeted} gives={giving} takes={takes} lost={lost} hurries={hurries} mood={mood} talking={talking} still={still}
            shelf={session?.shelf ?? []} items={giving ? [] : session?.items ?? []}
            held={held} onPick={hold} rack={rack} onRack={walkTo} session={session} language={language} onArrive={arrive} onProgress={onProgress} onReady={onReady}
            focus={focus} draft={draft} wrong={result?.wrong ?? []} onGuide={(tap) => ("time" in tap ? onDose(tap.time, 1) : onMeal(tap.meal))}
            till={{ scanning, quantity, choosing: asked === "yes", received, amount }} onScan={scan} onMethod={pay} onMachineKey={onMachineKey}
            onTake={takeOffer} takeButton={takeButton} covered={covered}
            visit={token ?? ""} graphics={graphics} onFrames={onFrames}
          />
        </SceneGuard>
      </div>
      {/* The scene keeps this at the paper in the patient's hand */}
      {offers && !no3d && (
        <button key={offers} ref={takeButton} type="button" style={{ visibility: "hidden" }} onClick={takeOffer} className="absolute left-0 top-0 z-10 flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white shadow-lg ring-4 ring-white/70 hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          <Hand className="h-5 w-5 motion-safe:animate-bounce" aria-hidden />{offers === "cash" ? t.takeMoney : offers === "card" ? t.takeCard : t.takePrescription}
        </button>
      )}

      {splash && <Splash t={t} bar={bar} gone={open} onLeave={onLeave} />}

      <div className={cn("pointer-events-none absolute inset-0 flex flex-col gap-2 p-2 sm:p-3", !open && "invisible")}>
        <header className="flex items-start gap-2 max-sm:flex-col-reverse max-sm:gap-1">
          <div className={cn(chip, "min-w-0 max-w-full px-4 py-1.5 max-sm:flex max-sm:gap-2 max-sm:py-1")}>
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="truncate text-xs text-white/80">{ready && stage ? `${Math.min(STAGES, STEPS.indexOf(stage) + 1)}/${STAGES} ${t.steps[stage.step]}` : t.title}</p>
          </div>
          <div className="pointer-events-auto ml-auto flex shrink-0 items-center justify-end gap-1.5 max-sm:w-full max-sm:justify-between max-sm:gap-0.5">
            {session && (
              <>
                <span className={cn(chip, "flex h-11 items-center px-3 text-sm tabular-nums")}><span className="max-sm:sr-only">{t.score}&nbsp;</span><Star className="mr-1 h-4 w-4 text-amber-400 sm:hidden" aria-hidden />{session.score}</span>
                <Countdown deadline={deadline} active={active} left={session.seconds_left} className={chip} />
              </>
            )}
            {ready && <Button variant="ghost" size="icon" className={cn(chip, "h-11 w-11 hover:bg-[#17594f] hover:text-white", showsPaper && "bg-emerald-700")} aria-label={t.prescription} aria-pressed={showsPaper} onClick={() => show("prescription")}><ClipboardList className="h-5 w-5" /></Button>}
            {(active || leaves) && atCounter && !no3d && <Button variant="ghost" className={cn(chip, "h-11 gap-1.5 px-3 text-sm hover:bg-[#17594f] hover:text-white", fromPatient && "bg-emerald-700")} aria-label={t.patientView} aria-pressed={fromPatient} onClick={() => setFromPatient(!fromPatient)}><Eye className="h-5 w-5" /><span className="max-sm:hidden">{t.patientView}</span></Button>}
            <Button variant="ghost" size="icon" className={cn(chip, "h-11 w-11 hover:bg-[#17594f] hover:text-white", settings && "bg-emerald-700")} aria-label={t.settings} aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings className="h-5 w-5" /></Button>
            <Button variant="ghost" size="icon" className={cn(chip, "h-11 w-11 hover:bg-[#17594f] hover:text-white")} aria-label={muted ? t.soundOn : t.soundOff} onClick={() => setMuted(!muted)}>{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</Button>
            <Button variant="ghost" size="icon" className={cn(chip, "h-11 w-11 hover:bg-[#17594f] hover:text-white")} aria-label={t.leave} onClick={onLeave}><X className="h-5 w-5" /></Button>
          </div>
        </header>
        {settings && (
          <section aria-label={t.settings} className="pointer-events-auto w-full max-w-sm shrink-0 space-y-3 self-end rounded-2xl bg-[#0c1715]/95 p-4 text-sm text-white shadow-2xl">
            <div className="flex items-center justify-between"><h2 className="font-semibold">{t.graphics}</h2><span ref={frames} className="text-xs tabular-nums text-white/75" /></div>
            <div role="group" aria-label={t.graphics} className="grid grid-cols-4 gap-1.5">
              {GRAPHICS.map((name: Graphics) => <Button key={name} variant={graphics === name ? "default" : "outline"} aria-pressed={graphics === name} className="h-11 px-1 text-xs" onClick={() => setGraphics(name)}>{t.graphicsNames[name]}</Button>)}
            </div>
            <p className="text-xs text-white/80">{t.graphicsHelp[graphics]}</p>
            <div className="flex items-center justify-between border-t border-white/15 pt-3"><h2 className="font-semibold">{t.language}</h2><LanguageButton language={language} onLanguage={onLanguage} className="border border-white/25 px-4" /></div>
          </section>
        )}

        <div className="flex flex-col items-center text-sm">
          {mine
            ? <p className="max-w-md rounded-2xl bg-[#17594f] px-4 py-2.5 text-white shadow-lg"><span className="font-semibold">{t.you}: </span>{mine}</p>
            : speech && <p className="max-w-md rounded-2xl bg-white px-4 py-2.5 text-slate-900 shadow-lg">{speech}</p>}
        </div>
        {session && (showsPaper || showsBill) && <div className="pointer-events-auto min-h-0 w-full max-w-[22rem] overflow-y-auto max-sm:self-center">{showsBill ? <Receipt session={session} t={t} /> : <Prescription session={session} t={t} />}</div>}

        <div className="mt-auto flex min-h-0 flex-col items-center gap-2">
          <div aria-live="polite" className="w-full max-w-md shrink-0">
            {ready && result && !error && (
              <p className={cn("flex items-start gap-2 rounded-2xl px-4 py-2.5 text-sm shadow-lg", result.correct ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900")}>
                {result.correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}{resultText(language, result, pickedName)}
              </p>
            )}
            {error && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-2.5 text-sm text-red-900 shadow-lg">{error.message}</p>}
          </div>
          <div ref={panel} className={cn("pointer-events-auto max-h-[46dvh] w-full empty:hidden overflow-y-auto rounded-2xl bg-[#0c1715]/90 p-3 text-white shadow-2xl landscape:max-h-[62dvh]", no3d && "max-h-none landscape:max-h-none", session?.step === "label" || session?.step === "counsel" ? "max-w-3xl" : session?.step === "pick" && active ? "max-w-xl" : "max-w-md")}>
            {!session && (
              <div className="space-y-3 text-center">
                <h1 className="text-lg font-semibold">{t.open}</h1>
                <p className="text-sm text-white/80">{no3d ? t.no3d : t.rules(name, patient.minutes)}</p>
                <Button className="h-12 w-full" disabled={start.isPending} onClick={() => { unlockSound(); start.mutate(); }}>{start.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DoorOpen className="mr-2 h-4 w-4" />}{t.call}</Button>
              </div>
            )}
            {active && !atCounter && <p className="text-center text-sm">{t.comingIn(name)}</p>}
            {waiting && (
              <div className="space-y-3 text-center">
                <p className="text-sm">{t.givesPrescription(name)}{!no3d && ` ${t.tapPrescription}`}</p>
                {no3d && <Button className="h-12 w-full" onClick={takeOffer}>{t.takePrescription}</Button>}
              </div>
            )}
            {ready && (offers === "cash" || offers === "card") && session?.bill && (
              <div className="space-y-2 text-center text-sm">
                <p>{offers === "cash" ? t.hereIs(session.bill.cash) : t.payBy.card}</p>
                {no3d && <Button className="h-12 w-full" onClick={takeOffer}>{offers === "cash" ? t.takeMoney : t.takeCard}</Button>}
              </div>
            )}
            {leaves && !stay && <Button className="h-12 w-full text-base" disabled={giving} onClick={() => void thank()}><HeartHandshake className="mr-2 h-5 w-5" />{t.thankPatient}</Button>}
            {ready && session && props && !offers && asked !== "asking" && (
              <div key={part}>
                {(session.step === "card" || session.step === "change") && <BillButton t={t} open={showsBill} onToggle={() => show("bill")} />}
                {session.step === "pick" && <PickPanel {...props} held={held} onHold={hold} rack={rack} onRack={walkTo} listOpen={no3d} />}
                {session.step === "label" && <LabelPanel {...props} wrong={result?.wrong ?? []} draft={draft} onDose={onDose} onMeal={onMeal} />}
                {session.step === "counsel" && <CounselPanel {...props} />}
                {session.step === "bill" && <ScanPanel {...props} scanning={scanning} quantity={quantity} onScan={scan} onKey={onQuantityKey} />}
                {session.step === "pay" && <PayPanel {...props} choosing={asked === "yes"} onAsk={() => void ask()} />}
                {session.step === "card" && <CardPanel {...props} amount={amount} onKey={onMachineKey} />}
                {session.step === "change" && <ChangePanel {...props} />}
              </div>
            )}
            {session && !active && !leaves && (
              <div className="space-y-3 text-center">
                <h1 className="text-lg font-semibold">{status === "completed" ? t.served(name) : t.left(name)}</h1>
                {status === "completed"
                  ? <><p className="text-4xl font-bold tabular-nums">{session.score}<span className="text-lg font-normal text-white/70"> / 100</span></p><p className="text-sm text-white/80">{t.mistakes(session.mistakes)}</p></>
                  : <p className="text-sm text-white/80">{t.timeOver}</p>}
                <div className="flex gap-2">
                  <Button variant="outline" className="h-12 flex-1" onClick={onLeave}>{t.otherPatients}</Button>
                  <Button className="h-12 flex-1" disabled={start.isPending} onClick={() => start.mutate()}>{t.serveAgain}</Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
