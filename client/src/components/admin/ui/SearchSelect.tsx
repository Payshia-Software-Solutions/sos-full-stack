"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type SearchSelectOption = {
  value: string;
  label: string;
  /** Shown after the label and searched too, such as a code. */
  note?: string;
};

/** A dropdown with a search box, for lists too long to scroll, such as batches. For a few choices use Select. */
export function SearchSelect({ id, label, value, onChange, options, placeholder = "Select", searchPlaceholder = "Search", emptyText = "Nothing found.", className }: {
  id?: string;
  /** Names the dropdown for screen readers when it has no visible label. */
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  /** Shown when no option matches, or while the options load. */
  emptyText?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  const shown = chosen ? (chosen.note ? `${chosen.label} (${chosen.note})` : chosen.label) : value || placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} aria-label={label && `${label}: ${shown}`}
          title={shown} className={cn("w-full justify-start gap-2 font-normal", className)}>
          <span className="truncate">{chosen?.label ?? shown}</span>
          {chosen?.note && <span className="shrink-0 text-muted-foreground">{chosen.note}</span>}
          <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-64 p-0" align="start">
        <Command defaultValue={chosen && `${chosen.label} ${chosen.note ?? ""}`.trim()}>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem key={option.value} value={`${option.label} ${option.note ?? ""}`.trim()}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}>
                  <Check className={cn("mr-2 h-4 w-4 shrink-0", option !== chosen && "opacity-0")} aria-hidden />
                  <span className="min-w-0 flex-1">{option.label}</span>
                  {option.note && <span className="ml-2 shrink-0 text-muted-foreground">{option.note}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
