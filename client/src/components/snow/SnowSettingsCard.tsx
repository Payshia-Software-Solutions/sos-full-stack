"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FormField } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { SNOW_PLACE_KEY } from "@/hooks/use-snow";
import { toast } from "@/hooks/use-toast";
import { getSnowPlace, saveSnowPlace } from "@/lib/actions/snow";
import { SNOW_PLACES, type SnowPlace } from "@/lib/snow-season";

/** Where it snows, for everyone. Only an Admin with full access can change it. */
export function SnowSettingsCard() {
  const queryClient = useQueryClient();
  const { access } = useAdminAccess();
  const [saving, setSaving] = useState<SnowPlace | null>(null);
  const { data: place, error, refetch } = useQuery({ queryKey: SNOW_PLACE_KEY, queryFn: getSnowPlace, staleTime: 5 * 60_000, retry: 1 });

  const save = async (next: SnowPlace) => {
    setSaving(next);
    try {
      queryClient.setQueryData(SNOW_PLACE_KEY, await saveSnowPlace(next));
      toast({ title: "Snow saved", description: next === "off" ? "It does not snow anywhere now." : `It snows here from December to 7 January: ${SNOW_PLACES[next].toLowerCase()}.` });
    } catch (problem) {
      toast({ variant: "destructive", title: "The snow was not saved", description: problem instanceof Error ? problem.message : "Try again." });
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Snow</CardTitle>
        <CardDescription>Falls every year from 1 December to 7 January, for everyone, and Santa flies by every two minutes. It is saved at once. Each person can turn it off for themselves with the snowflake button at the top.</CardDescription>
      </CardHeader>
      <CardContent>
        {place ? (
          <FormField id="snow-place" label="Where it snows" hint={access?.can_manage ? undefined : "Only an Admin with full access can change this."}>
            <Select value={saving ?? place} onValueChange={(value) => save(value as SnowPlace)} disabled={!access?.can_manage || saving !== null}>
              <SelectTrigger id="snow-place" className="sm:max-w-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(SNOW_PLACES).map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
        ) : error ? (
          <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
            <span className="text-destructive dark:text-red-400">{error.message}</span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : <Skeleton className="h-10 w-full sm:max-w-sm" />}
      </CardContent>
    </Card>
  );
}
