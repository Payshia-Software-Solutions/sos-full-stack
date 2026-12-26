"use client";

import { useState } from "react";
import { ExternalLink, FileX, RotateCw } from "lucide-react";
import { EmptyState } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const FILES_URL = "https://content-provider.pharmacollege.lk/content-provider/uploads/winpharma-submissions/";

/** The photo or PDF a student sent. A photo takes the full width and can be turned. */
export function SubmissionFile({ name, studentNumber }: { name: string; studentNumber: string }) {
  const [turns, setTurns] = useState(0);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [broken, setBroken] = useState(false);

  const url = FILES_URL + encodeURIComponent(name);
  const isPdf = name.toLowerCase().endsWith(".pdf");
  const sideways = turns % 2 === 1 && size !== null;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <h2 className="font-semibold">Submitted work</h2>
        <div className="flex gap-2">
          {!isPdf && !broken && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTurns((count) => (count + 1) % 4)}>
              <RotateCw className="mr-2 h-4 w-4" /> Rotate
            </Button>
          )}
          <Button variant="outline" size="sm" asChild>
            <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" /> Open file</a>
          </Button>
        </div>
      </div>
      {isPdf ? (
        <iframe src={`${url}#toolbar=0`} title={`Work of ${studentNumber}`} className="h-[70vh] w-full lg:h-[calc(100vh-15rem)]" />
      ) : broken ? (
        <EmptyState icon={FileX} title="The file could not be shown" description="Use Open file to try it in a new tab." />
      ) : (
        <div className="h-[70vh] overflow-auto bg-muted/50 p-4 lg:h-[calc(100vh-15rem)]">
          <div style={{ containerType: "inline-size" }}>
            {/* A turned photo still takes up its old space, so the box around it gets the turned shape */}
            <div className="relative mx-auto" style={sideways ? { width: `min(100cqw, ${size.height}px)`, aspectRatio: `${size.height} / ${size.width}` } : undefined}>
              <img
                src={url}
                alt={`Work of ${studentNumber}`}
                onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                onError={() => setBroken(true)}
                className={sideways ? "absolute left-1/2 top-1/2 max-w-none" : "mx-auto h-auto max-w-full"}
                style={sideways
                  ? { height: `min(100cqw, ${size.height}px)`, width: "auto", transform: `translate(-50%, -50%) rotate(${turns * 90}deg)` }
                  : { transform: `rotate(${turns * 90}deg)` }}
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
