"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const MAX_SHOWN = 50;

/** A text field with suggestions below it. The text can also be one that is not in the list. When it cannot, use SearchSelect. */
export function SuggestInput({ value, onChange, onPick, suggestions, ...input }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
  /** Runs in place of onChange when a suggestion is picked. */
  onPick?: (value: string) => void;
  suggestions: string[];
}) {
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  /** After typing only matches are listed. Before that, all are, so that a filled field can be changed. */
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);

  const text = typed ? value.trim().toLowerCase() : "";
  const matching = open ? suggestions.filter((item) => item.toLowerCase().includes(text)).slice(0, MAX_SHOWN) : [];
  const shown = matching.length > 0;

  // In a popup the list can open below the visible part
  useEffect(() => {
    if (shown) list.current?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  const show = () => {
    setOpen(true);
    setTyped(false);
    setActive(-1);
  };

  const pick = (item: string) => {
    (onPick ?? onChange)(item);
    setOpen(false);
  };

  const move = (index: number) => {
    setActive(index);
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) show();
      else if (shown) move((active + (event.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + matching.length) % matching.length);
    } else if (event.key === "Enter" && shown && active >= 0) {
      event.preventDefault();
      pick(matching[active]);
    } else if (event.key === "Escape" && shown) {
      // FormDialog stays open while the list is open
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="relative" onBlur={() => setOpen(false)}>
      <Input
        {...input}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setTyped(true);
          setActive(-1);
        }}
        onClick={() => !open && show()}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul ref={list} id={listId} role="listbox" className="absolute z-50 mt-1 max-h-48 w-full min-w-56 overflow-y-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md">
          {matching.map((item, index) => (
            <li
              key={`${item}-${index}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={cn("cursor-pointer rounded-sm px-2 py-1.5 hover:bg-accent hover:text-accent-foreground", index === active && "bg-accent text-accent-foreground")}
              // Keeps the focus in the field, so the click comes before the list closes
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
