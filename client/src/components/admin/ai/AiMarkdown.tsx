import { memo } from "react";
import Link from "next/link";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * An answer can repeat text that a student wrote, so images and outside links are not shown:
 * opening one could send data to another site.
 */
const components: Components = {
  img: ({ alt }) => <>{alt}</>,
  a: ({ href, children }) => href?.startsWith("/admin/") ? <Link href={href} className="font-medium text-primary underline">{children}</Link> : <>{children}</>,
  p: ({ children }) => <p className="my-3 first:mt-0 last:mb-0">{children}</p>,
  h1: ({ children }) => <h3 className="mb-2 mt-5 text-lg font-semibold first:mt-0">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 mt-5 text-base font-semibold first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1 mt-4 font-semibold first:mt-0">{children}</h4>,
  h4: ({ children }) => <h4 className="mb-1 mt-4 font-semibold first:mt-0">{children}</h4>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="my-3 list-decimal space-y-1 pl-6">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="my-3 border-l-2 pl-4 text-muted-foreground">{children}</blockquote>,
  hr: () => <hr className="my-4" />,
  code: ({ children }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{children}</code>,
  pre: ({ children }) => <pre className="my-3 overflow-x-auto rounded-lg border bg-muted/50 p-3 text-sm [&>code]:bg-transparent [&>code]:p-0">{children}</pre>,
  table: ({ children }) => <div className="my-3 overflow-x-auto rounded-lg border"><table className="w-full text-sm">{children}</table></div>,
  thead: ({ children }) => <thead className="bg-muted/50">{children}</thead>,
  th: ({ children, style }) => <th style={style} className="whitespace-nowrap px-3 py-2 text-left font-medium">{children}</th>,
  td: ({ children, style }) => <td style={style} className="border-t px-3 py-2 align-top tabular-nums">{children}</td>,
};

export const AiMarkdown = memo(function AiMarkdown({ text }: { text: string }) {
  return <Markdown remarkPlugins={[remarkGfm]} components={components}>{text}</Markdown>;
});
