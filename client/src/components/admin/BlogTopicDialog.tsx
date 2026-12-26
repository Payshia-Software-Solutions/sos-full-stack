"use client";

import { useState } from "react";
import { FormDialog, FormField } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";

/** Asks for the topic of a generated blog post. */
export function BlogTopicDialog({ open, onOpenChange, onGenerate }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGenerate: (topic: string) => void;
}) {
  const [topic, setTopic] = useState("Patient Counseling in Pharmacy");

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Generate a blog post"
      description="Replaces the title, slug, category and content in the form. Nothing is saved until you save the post."
      submitLabel="Generate post"
      submitDisabled={!topic.trim()}
      onSubmit={() => onGenerate(topic.trim())}
    >
      <FormField id="blog-topic" label="Topic" required>
        <Input id="blog-topic" value={topic} onChange={(event) => setTopic(event.target.value)} />
      </FormField>
    </FormDialog>
  );
}
