"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { AdminPasswordField } from "@/components/admin/AdminPasswordField";
import { FormDialog, FormField, SearchSelect, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { toast } from "@/hooks/use-toast";
import { AI_PROVIDERS, getAiModels, getAiSettings, saveAiSettings, type AiModel, type AiProvider, type AiSettings } from "@/lib/actions/ai";

const DEFAULT_MODEL = "claude-opus-5-6";
const PROVIDERS = Object.keys(AI_PROVIDERS) as AiProvider[];

function AiSettingsDialog({ settings, onClose }: { settings: AiSettings; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [provider, setProvider] = useState<AiProvider>(settings.provider ?? "claude");
  const [apiKey, setApiKey] = useState("");
  const [password, setPassword] = useState("");
  const [model, setModel] = useState(settings.providers[provider].model ?? "");
  const [models, setModels] = useState<AiModel[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();

  const { name, company, keyUrl } = AI_PROVIDERS[provider];
  const hasKey = settings.providers[provider].has_key;
  const request = { provider, api_key: apiKey.trim(), admin_username: user?.username ?? "", admin_password: password };

  const changeProvider = (next: AiProvider) => {
    setProvider(next);
    setApiKey("");
    setModel(settings.providers[next].model ?? "");
    setModels(null);
    setLoadError(undefined);
  };

  const loadModels = async () => {
    setLoading(true);
    setLoadError(undefined);
    try {
      const { models: found } = await getAiModels(request);
      setModels(found);
      if (!found.some(({ id }) => id === model)) setModel(found.find(({ id }) => id === DEFAULT_MODEL)?.id ?? found[0]?.id ?? "");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "The models did not load. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    queryClient.setQueryData(["ai-settings"], await saveAiSettings({ ...request, model }));
    toast({ title: "AI saved", description: `The AI Assistant now uses ${name} (${model}).` });
  };

  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} title="Set up the AI Assistant" submitLabel="Save AI" submitDisabled={!model || loading} onSubmit={save}
      description={`Questions, and the college data needed to answer them, go to ${company}. This includes student details such as names, phone numbers and NIC numbers.`}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="ai-provider" label="AI" required>
          <Select value={provider} onValueChange={(value) => changeProvider(value as AiProvider)}>
            <SelectTrigger id="ai-provider"><SelectValue /></SelectTrigger>
            <SelectContent>{PROVIDERS.map((id) => <SelectItem key={id} value={id}>{AI_PROVIDERS[id].name} ({AI_PROVIDERS[id].company})</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="ai-key" label={`${company} API key`} required={!hasKey}
          hint={hasKey ? "A key is saved. Leave this empty to keep it." : <>Create one at <a href={keyUrl} target="_blank" rel="noopener noreferrer" className="underline">{new URL(keyUrl).hostname}</a>. {company} charges for its use.</>}>
          <Input id="ai-key" type="password" autoComplete="off" data-1p-ignore data-lpignore="true" spellCheck={false} required={!hasKey} value={apiKey}
            onChange={(event) => { setApiKey(event.target.value); setModels(null); }} />
        </FormField>
        <AdminPasswordField value={password} onChange={setPassword} />
        <FormField id="ai-model" label="Model" required error={loadError} hint={models ? `${models.length} models work with this key.` : "Load the list to check the key and choose a model."}>
          <div className="flex gap-2">
            {models
              ? <SearchSelect id="ai-model" value={model} onChange={setModel} options={models.map(({ id, name: label }) => ({ value: id, label, note: label === id ? undefined : id }))} searchPlaceholder="Search models" emptyText="No model found." />
              : <Input id="ai-model" readOnly value={model} placeholder="Not chosen" />}
            <Button type="button" variant="outline" onClick={loadModels} disabled={loading || !password || (!hasKey && !apiKey.trim())}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{models ? "Reload" : "Load models"}
            </Button>
          </div>
        </FormField>
      </div>
    </FormDialog>
  );
}

/** Which AI the AI Assistant page uses. Only an Admin with full access can change it. */
export function AiSettingsCard() {
  const { access } = useAdminAccess();
  const [editing, setEditing] = useState(false);
  const { data: settings, error, refetch } = useQuery({ queryKey: ["ai-settings"], queryFn: getAiSettings });

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle>AI Assistant</CardTitle>
        <CardDescription>The AI model and API key for the AI Assistant page. The AI can read college data, and cannot change it.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <div className="space-y-2 text-sm" role="alert">
            <p className="text-destructive dark:text-red-400">{error.message}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : !settings ? <Skeleton className="h-16 w-full" /> : (
          <ul className="divide-y rounded-lg border text-sm">
            {PROVIDERS.map((id) => {
              const { model, has_key } = settings.providers[id];
              return (
                <li key={id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{AI_PROVIDERS[id].name}</p>
                    <p className="break-all text-muted-foreground">{model ?? "No API key"}</p>
                  </div>
                  {has_key && <StatusBadge status={settings.provider === id ? "In use" : "Key saved"} tone={settings.provider === id ? "success" : "neutral"} />}
                </li>
              );
            })}
          </ul>
        )}
        {access?.can_manage
          ? <Button variant="outline" className="w-full" disabled={!settings} onClick={() => setEditing(true)}>{settings?.provider ? "Change AI" : "Set up AI"}</Button>
          : <p className="text-sm text-muted-foreground">Only an Admin with full access can change this.</p>}
      </CardContent>
      {editing && settings && <AiSettingsDialog settings={settings} onClose={() => setEditing(false)} />}
    </Card>
  );
}
