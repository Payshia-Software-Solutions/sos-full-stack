"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ConfirmDialog, FormDialog } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getAllDistricts } from "@/lib/actions/locations";
import { getStudentDetailsByUsername } from "@/lib/actions/users";
import { compareProfile, requestName, type ProfileEditRequest, type ProfileField } from "@/lib/profile-edits";
import { cn } from "@/lib/utils";

const NOT_SET = <span className="font-normal text-muted-foreground">Not set</span>;

function FieldRows({ fields }: { fields: ProfileField[] }) {
  return fields.map(({ field, label, before, after, changed }) => (
    <TableRow key={field} className="hover:bg-transparent">
      <TableCell className="py-2 text-muted-foreground">{label}</TableCell>
      <TableCell className={cn("break-words py-2", changed && before && "text-muted-foreground line-through")}>{before || NOT_SET}</TableCell>
      <TableCell className={cn("break-words py-2", changed && "bg-primary/10 font-medium")}>
        {after || (changed ? <span className="text-destructive dark:text-red-400">Will be removed</span> : NOT_SET)}
      </TableCell>
    </TableRow>
  ));
}

/** Shows what a student wants to change, next to the profile as it is, to approve or reject it. */
export function ProfileEditDialog({ request, onClose, onApprove, onReject }: {
  request: ProfileEditRequest;
  onClose: () => void;
  onApprove: () => Promise<unknown>;
  onReject: () => Promise<unknown>;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [showSame, setShowSame] = useState(false);

  const profile = useQuery({
    queryKey: ["studentDetails", request.username],
    queryFn: () => getStudentDetailsByUsername(request.username),
    retry: 1,
  });
  const districts = useQuery({ queryKey: ["districts"], queryFn: getAllDistricts, staleTime: Infinity });

  const names = Object.fromEntries((districts.data ?? []).map((district) => [String(district.id), district.name_en]));
  const fields = compareProfile(request, profile.data, names);
  const changes = fields.filter((field) => field.changed);
  const same = fields.filter((field) => !field.changed);

  return (
    <>
      <FormDialog open onOpenChange={(open) => !open && onClose()}
        title={requestName(request)}
        description={`${request.username} · asked ${request.updated_at.slice(0, 16)}`}
        submitLabel="Approve changes"
        submitDisabled={profile.isPending}
        onSubmit={onApprove}
        otherAction={<Button type="button" variant="outline" className="text-destructive hover:text-destructive dark:text-red-400" onClick={() => setRejecting(true)}>Reject</Button>}
      >
        {profile.isPending ? (
          <div className="space-y-3">{[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-8 w-full" />)}</div>
        ) : (
          <div className="space-y-4">
            {profile.isError && (
              <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2 text-sm" role="alert">
                <span>The profile as it is now could not be loaded, so every value looks new.</span>
                <Button type="button" variant="outline" size="sm" onClick={() => profile.refetch()}>Try again</Button>
              </div>
            )}
            {changes.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground">Nothing is different from the profile as it is now.</p>
            ) : (
              <p className="text-sm text-muted-foreground">{changes.length === 1 ? "1 change" : `${changes.length} changes`}</p>
            )}
            {(changes.length > 0 || showSame) && (
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-9 w-[28%]">Field</TableHead>
                    <TableHead className="h-9">Now</TableHead>
                    <TableHead className="h-9">Requested</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <FieldRows fields={changes} />
                  {showSame && <FieldRows fields={same} />}
                </TableBody>
              </Table>
            )}
            {same.length > 0 && (
              <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" aria-expanded={showSame} onClick={() => setShowSame(!showSame)}>
                {showSame ? "Hide what stays the same" : `Show ${same.length} that stay the same`}
              </Button>
            )}
          </div>
        )}
      </FormDialog>

      <ConfirmDialog open={rejecting} onOpenChange={setRejecting}
        title={`Reject the changes of ${request.username}?`}
        description="The profile stays as it is. The student can send a new request."
        confirmLabel="Reject changes" destructive
        onConfirm={async () => {
          await onReject();
          onClose();
        }} />
    </>
  );
}
