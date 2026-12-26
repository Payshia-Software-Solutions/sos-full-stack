"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquareQuote, X } from "lucide-react";
import { FormDialog } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getWinpharmaCommonReasons } from "@/lib/actions/games";

/** The feedback a student gets: common reasons, kept by id. */
export function ReasonPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const { data: reasons, error } = useQuery({ queryKey: ["winpharmaCommonReasons"], queryFn: getWinpharmaCommonReasons });

  const textOf = (id: string) => reasons?.find((item) => String(item.id) === id)?.reason ?? `Reason ${id}`;
  const matching = reasons?.filter((item) => item.reason.toLowerCase().includes(search.trim().toLowerCase()));

  const start = () => {
    setPicked(value);
    setSearch("");
    setOpen(true);
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((id) => (
            <li key={id} className="flex items-start gap-2 rounded-md border bg-muted/50 py-2 pl-3 pr-1 text-sm">
              <span className="line-clamp-3 min-w-0 flex-1" title={textOf(id)}>{textOf(id)}</span>
              <Button type="button" variant="ghost" size="icon" className="-my-1 h-7 w-7 shrink-0" aria-label={`Remove feedback: ${textOf(id).slice(0, 60)}`}
                onClick={() => onChange(value.filter((other) => other !== id))}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" className="w-full" onClick={start}>
        <MessageSquareQuote className="mr-2 h-4 w-4" /> {value.length ? "Change feedback" : "Pick feedback"}
      </Button>

      <FormDialog open={open} onOpenChange={setOpen} title="Pick feedback" description="Tick everything the student has to correct."
        submitLabel={picked.length ? `Use ${picked.length} selected` : "Use no feedback"} onSubmit={() => onChange(picked)}>
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search feedback" aria-label="Search feedback"
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} />
        <div className="mt-3 divide-y">
          {matching?.map((item) => {
            const id = String(item.id);
            return (
              <label key={id} className="flex cursor-pointer items-start gap-3 rounded px-2 py-3 text-sm hover:bg-muted">
                <Checkbox className="mt-0.5" checked={picked.includes(id)}
                  onCheckedChange={(ticked) => setPicked((ids) => (ticked ? [...ids, id] : ids.filter((other) => other !== id)))} />
                <span className="line-clamp-4 min-w-0" title={item.reason}>{item.reason}</span>
              </label>
            );
          })}
        </div>
        {matching?.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No feedback matches.</p>}
        {!reasons && <p className="py-8 text-center text-sm text-muted-foreground">{error ? error.message : "Loading feedback…"}</p>}
      </FormDialog>
    </div>
  );
}
