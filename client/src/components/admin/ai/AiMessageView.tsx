"use client";

import { memo, useState } from "react";
import { Check, ChevronRight, Copy, Loader2, Search, TriangleAlert } from "lucide-react";
import { AiMarkdown } from "@/components/admin/ai/AiMarkdown";
import { Button } from "@/components/ui/button";
import type { AiMessage, AiStep } from "@/lib/actions/ai";

/** What the AI looked up. Opens to show the query, so that a figure can be checked. */
function Step({ step, running }: { step: AiStep; running: boolean }) {
  const icon = running ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : step.ok === false ? <TriangleAlert className="h-4 w-4 shrink-0" /> : <Search className="h-4 w-4 shrink-0" />;
  const result = running ? "looking…" : step.ok === false ? "did not work" : `${step.rows ?? 0} ${step.rows === 1 ? "row" : "rows"}`;
  return (
    <details className="group text-sm text-muted-foreground">
      <summary className="flex w-fit max-w-full cursor-pointer list-none items-center gap-2 rounded py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {icon}
        <span className="min-w-0 break-words">{step.purpose}, {result}</span>
        {step.sql && <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-90" />}
      </summary>
      {step.sql && <pre className="my-1 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/50 p-3 font-mono text-xs">{step.sql}</pre>}
    </details>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Button type="button" variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-muted-foreground" onClick={copy}>
      {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}
    </Button>
  );
}

export const AiMessageView = memo(function AiMessageView({ message: { role, content, steps, error }, running = false }: { message: AiMessage; running?: boolean }) {
  if (role === "user") {
    return <div className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-secondary px-4 py-2.5 text-secondary-foreground">{content}</div>;
  }
  const lookingUp = running && steps.length > 0 && steps[steps.length - 1].ok === undefined;
  return (
    <div className="min-w-0 space-y-2 leading-relaxed">
      {steps.length > 0 && <div>{steps.map((step, index) => <Step key={index} step={step} running={running && step.ok === undefined} />)}</div>}
      {content && <div className="break-words"><AiMarkdown text={content} /></div>}
      {running && !lookingUp && <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin" />{content ? "Writing…" : "Thinking…"}</p>}
      {error && <p className="rounded-lg border border-destructive/40 px-4 py-3 text-sm text-destructive dark:text-red-400" role="alert">{error}</p>}
      {!running && content && <CopyButton text={content} />}
    </div>
  );
});
