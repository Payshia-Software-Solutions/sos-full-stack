import { cn } from "@/lib/utils";

/** The first letters of the first and last name. */
const initials = (name: string) => {
  const words = name.replace(/[^\p{L}\p{M}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 && words[words.length - 1]].map((word) => (word ? [...word][0] : "")).join("").toUpperCase();
};

/** A round mark with the initials of a student. The name is always beside it, so screen readers skip it. */
export function StudentAvatar({ name, className }: { name: string | null | undefined; className?: string }) {
  return (
    <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary", className)}>
      {initials(name ?? "") || "?"}
    </span>
  );
}
