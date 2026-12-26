"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Calculator as CalculatorIcon, Check, Copy, Delete, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/hooks/use-toast";
import { calculate, EMPTY_CALCULATOR, keyOf, pressKey, showSum } from "@/lib/calculator";
import { cn } from "@/lib/utils";

const KEYS: { key: string; name?: string }[] = [
  { key: "clear", name: "Clear" }, { key: "back", name: "Delete the last character" }, { key: "%", name: "Percent" }, { key: "÷", name: "Divide" },
  { key: "7" }, { key: "8" }, { key: "9" }, { key: "×", name: "Multiply" },
  { key: "4" }, { key: "5" }, { key: "6" }, { key: "-", name: "Minus" },
  { key: "1" }, { key: "2" }, { key: "3" }, { key: "+", name: "Plus" },
  { key: "0" }, { key: ".", name: "Decimal point" }, { key: "=", name: "Equals" },
];
const LABELS: Record<string, string> = { clear: "C", "-": "−" };

/** A button that opens a calculator. It stays open while the page is used, and keeps its sum when it closes or the page changes. */
export function Calculator() {
  const [state, setState] = useState(EMPTY_CALCULATOR);
  const [copied, setCopied] = useState(false);
  const sumRef = useRef<HTMLParagraphElement>(null);

  const press = (key: string) => {
    setCopied(false);
    setState((current) => pressKey(current, key));
  };

  // A long sum shows its end, where the typing is
  useEffect(() => {
    if (sumRef.current) sumRef.current.scrollLeft = sumRef.current.scrollWidth;
  }, [state.text]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = keyOf(event.key);
    // On Copy and Close, Enter presses that button
    if (!key || (event.key === "Enter" && (event.target as HTMLElement).closest("[data-own-enter]"))) return;
    event.preventDefault();
    press(key);
  };

  const value = calculate(state.text);
  const isSum = /\d.*[+\-×÷%]/.test(state.text) && state.sum === undefined;
  const preview = isSum && value !== null && !Number.isNaN(value) ? `= ${showSum(String(value))}` : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
    } catch {
      toast({ variant: "destructive", title: "Could not copy", description: "The browser did not allow it. Select the result and copy it." });
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 text-muted-foreground" aria-label="Calculator" title="Calculator"><CalculatorIcon className="h-4 w-4" /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3" aria-label="Calculator" onKeyDown={onKeyDown}
        // The first key would take the focus ring; the panel itself takes the keyboard
        onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }}
        onInteractOutside={(event) => event.preventDefault()}>
        <div className="flex items-center justify-between pb-2">
          <h2 className="text-sm font-semibold">Calculator</h2>
          <div className="flex" data-own-enter>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={copy} disabled={value === null || Number.isNaN(value)}
              aria-label={copied ? "Result copied" : "Copy result"} title={copied ? "Copied" : "Copy result"}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
            <PopoverClose asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Close" title="Close"><X className="h-4 w-4" /></Button>
            </PopoverClose>
          </div>
        </div>

        <div className="mb-3 rounded-md border bg-background px-3 py-2 text-right tabular-nums">
          <p className="h-5 truncate text-sm text-muted-foreground">{state.sum !== undefined && `${showSum(state.sum)} =`}</p>
          <p ref={sumRef} className="no-scrollbar overflow-x-auto whitespace-nowrap text-2xl font-semibold">{showSum(state.text) || "0"}</p>
          <p className={cn("h-5 truncate text-sm", state.error ? "text-destructive dark:text-red-400" : "text-muted-foreground")}>{state.error ?? preview}</p>
          <p className="sr-only" role="status">{state.error ?? (state.sum !== undefined ? `Result ${showSum(state.text)}` : "")}</p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {KEYS.map(({ key, name }) => (
            <Button key={key} type="button" onClick={() => press(key)} aria-label={name}
              variant={key === "=" ? "default" : /^[\d.]$/.test(key) ? "outline" : "secondary"}
              className={cn("h-11 px-0 text-base", key === "0" && "col-span-2")}>
              {key === "back" ? <Delete className="h-5 w-5" /> : LABELS[key] ?? key}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
