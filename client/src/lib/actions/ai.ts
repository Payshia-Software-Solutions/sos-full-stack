import { LMS_API_URL } from "@/lib/config";
import { createEventParser } from "@/lib/sse";

/** Where the login keeps the token of a staff user */
export const ADMIN_TOKEN_KEY = "admin_token";

export type AiProvider = "claude" | "openai";
export const AI_PROVIDERS: Record<AiProvider, { name: string; company: string; keyUrl: string }> = {
  claude: { name: "Claude", company: "Anthropic", keyUrl: "https://platform.claude.com/settings/keys" },
  openai: { name: "ChatGPT", company: "OpenAI", keyUrl: "https://platform.openai.com/api-keys" },
};

export type AiSettings = {
  /** The AI in use, or null when none is set up */
  provider: AiProvider | null;
  providers: Record<AiProvider, { model: string | null; has_key: boolean }>;
};
export type AiModel = { id: string; name: string };
export type AiStep = { purpose: string; sql?: string; ok?: boolean; rows?: number };
export type AiMessage = { role: "user" | "assistant"; content: string; steps: AiStep[]; error?: string };
export type AiChat = { id: string; title: string; updated_at: string };

type Admin = { admin_username: string; admin_password: string };

/** The token is missing, too old, or the password changed: a new login is needed. */
export class AiLockedError extends Error {}

const failure = async (response: Response) => {
  const body = await response.json().catch(() => null);
  const message = body?.error || `The request failed with status ${response.status}`;
  return response.status === 401 ? new AiLockedError(message) : new Error(message);
};

const request = async <T>(path: string, { token, body, method = body ? "POST" : "GET" }: { token?: string; body?: object; method?: string } = {}): Promise<T> => {
  const response = await fetch(`${LMS_API_URL}/ai/${path}`, {
    method,
    cache: "no-store",
    headers: { ...(body && { "Content-Type": "application/json" }), ...(token && { "X-Admin-Token": token }) },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response);
  return response.json();
};

export const getAiSettings = () => request<AiSettings>("settings/");

/** The models that the key can use. Without api_key, the saved key is used. */
export const getAiModels = (body: Admin & { provider: AiProvider; api_key: string }) => request<{ models: AiModel[] }>("models/", { body });

export const saveAiSettings = (body: Admin & { provider: AiProvider; api_key: string; model: string }) => request<AiSettings>("settings/", { method: "PUT", body });

export const getAiChats = async (token: string): Promise<AiChat[]> =>
  (await request<AiChat[]>("chats/", { token })).map((chat) => ({ ...chat, id: String(chat.id) }));

export const getAiChat = (token: string, id: string) => request<AiChat & { messages: AiMessage[] }>(`chats/${encodeURIComponent(id)}/`, { token });

export const deleteAiChat = (token: string, id: string) => request<unknown>(`chats/${encodeURIComponent(id)}/`, { method: "DELETE", token });

type AskHandlers = {
  onChat: (id: string) => void;
  onText: (text: string) => void;
  onStep: (step: AiStep) => void;
  /** Replaces the last step */
  onStepDone: (step: AiStep) => void;
};

/** Sends one message. The handlers run while the answer arrives; it throws when the answer ends with an error. */
export const askAi = async (token: string, body: { message: string; chat_id?: string }, handlers: AskHandlers, signal: AbortSignal) => {
  const response = await fetch(`${LMS_API_URL}/ai/ask/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Token": token },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) throw await failure(response);

  const parse = createEventParser();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error("The connection ended before the answer was finished. Try again.");
    for (const { event, data } of parse(value)) {
      if (event === "chat") handlers.onChat(data.id);
      if (event === "text") handlers.onText(data.text);
      if (event === "step") handlers.onStep(data);
      if (event === "step_done") handlers.onStepDone(data);
      if (event === "error") throw new Error(data.message);
      if (event === "done") return;
    }
  }
};
