"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getBatches } from "@/lib/actions/courses";
import { cn } from "@/lib/utils";

export const useBatches = () => useQuery({ queryKey: ["allBatches"], queryFn: getBatches, staleTime: 1000 * 60 * 5 });

const GENERAL = "General inquiry, no course chosen";

/** Picks a batch by name or code. An empty value is a general inquiry. */
export function CoursePicker({ id, value, onChange }: { id: string; value: string; onChange: (courseCode: string) => void }) {
  const [open, setOpen] = useState(false);
  const { data: batches = [], isPending, isError } = useBatches();
  const chosen = batches.find((batch) => batch.courseCode === value || batch.id === value);

  const choose = (courseCode: string) => {
    onChange(courseCode);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
          <span className="truncate">{value ? chosen?.name ?? value : GENERAL}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search by course name or code" />
          <CommandList>
            <CommandEmpty>{isPending ? "Loading courses..." : isError ? "Could not load the courses." : "No course found."}</CommandEmpty>
            <CommandGroup>
              <CommandItem value={GENERAL} onSelect={() => choose("")}>
                <Check className={cn("mr-2 h-4 w-4 shrink-0", value && "opacity-0")} />{GENERAL}
              </CommandItem>
              {batches.map((batch) => (
                <CommandItem key={batch.id} value={`${batch.name} ${batch.courseCode}`} onSelect={() => choose(batch.courseCode)}>
                  <Check className={cn("mr-2 h-4 w-4 shrink-0", batch !== chosen && "opacity-0")} />{batch.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
