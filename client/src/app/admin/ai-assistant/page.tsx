"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, History, Plus, Search, Settings, Sparkles, Square, SquarePen, Trash2 } from "lucide-react";
import { AiMessageView } from "@/components/admin/ai/AiMessageView";
import { SnowScene } from "@/components/admin/ai/SnowScene";
import { EmptyState, useConfirm } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { ADMIN_TOKEN_KEY, AI_PROVIDERS, AiLockedError, askAi, deleteAiChat, getAiChat, getAiChats, getAiSettings, type AiChat, type AiMessage } from "@/lib/actions/ai";
import { cn } from "@/lib/utils";

const MAX_MESSAGE = 8000;
const EXAMPLES = [
  "How much did we collect this month, by course?",
  "Which batches have the most students with a balance due?",
  "List the payment slips that wait for more than 7 days",
  "How many convocation bookings are not fully paid?",
];

/** Fills the space below the top bar. The negative margin takes back the free space that the layout leaves below a page. */
const FULL_HEIGHT = "-mb-28 h-[calc(100dvh-11rem)] md:-mb-16 md:h-[calc(100dvh-4rem)]";

/** The login gives the token. A login from before the AI Assistant has none, and a token ends after 30 days. */
function LogInAgain() {
  const { logout } = useAuth();
  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <EmptyState title="Log in again to use the AI Assistant" description="Your login is too old for this page. You only need to do this once." action={<Button size="sm" onClick={logout}>Log in again</Button>} />
    </div>
  );
}

function greeting(name: string | undefined) {
  const hour = new Date().getHours();
  if (hour < 5) return "Hello, night owl";
  const first = name?.trim().split(/\s+/)[0];
  return `Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}${first ? `, ${first}` : ""}`;
}

function ChatList({ chats, loading, currentId, onOpen, onDelete }: {
  chats: AiChat[] | undefined;
  loading: boolean;
  currentId: string | null;
  onOpen: (id: string | null) => void;
  onDelete: (chat: AiChat) => void;
}) {
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const found = chats?.filter(({ title }) => title.toLowerCase().includes(words));
  const row = "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground";
  return (
    <div className="flex min-h-0 flex-1 flex-col p-2">
      <button type="button" onClick={() => onOpen(null)} className={cn(row, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", currentId === null && "bg-accent text-accent-foreground")}><Plus className="h-4 w-4" />New chat</button>
      <label className={cn(row, "cursor-text focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring")}>
        <Search className="h-4 w-4 shrink-0" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Search your chats" className="w-full min-w-0 bg-transparent outline-none placeholder:text-current" />
      </label>
      <h2 className="px-3 pb-1 pt-5 text-xs font-medium text-muted-foreground">Recents</h2>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && <div className="space-y-2 px-3 py-1">{[0, 1, 2].map((line) => <Skeleton key={line} className="h-6" />)}</div>}
        {found?.length === 0 && <p className="px-3 py-1 text-sm text-muted-foreground">{words ? "No chat found." : "Your chats are saved here. Only you can see them."}</p>}
        <ul>
          {found?.map((chat) => (
            <li key={chat.id} className={cn("group flex items-center rounded-lg pr-1 hover:bg-accent hover:text-accent-foreground", chat.id === currentId && "bg-accent text-accent-foreground")}>
              <button type="button" onClick={() => onOpen(chat.id)} aria-current={chat.id === currentId ? "true" : undefined} title={chat.title}
                className="min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                {chat.title}
              </button>
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100" onClick={() => onDelete(chat)} aria-label={`Delete ${chat.title}`} title="Delete">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Composer({ running, model, onSend, onStop }: { running: boolean; model: ReactNode; onSend: (text: string) => void; onStop: () => void }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  // As high as the text, up to the max-height of the box
  useEffect(() => {
    if (!ref.current) return;
    ref.current.style.height = "auto";
    ref.current.style.height = `${ref.current.scrollHeight}px`;
  }, [text]);

  const send = () => {
    if (running || !text.trim()) return;
    onSend(text.trim());
    setText("");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // While a Sinhala or Tamil keyboard builds a letter, Enter belongs to the keyboard
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); send(); }} data-snow-ledge className="rounded-2xl border bg-card p-3 shadow-sm focus-within:border-ring">
      <textarea ref={ref} autoFocus rows={1} maxLength={MAX_MESSAGE} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown}
        aria-label="Your question" placeholder="How can I help you today?" className="block max-h-48 min-h-12 w-full resize-none bg-transparent px-1 text-base leading-6 outline-none placeholder:text-muted-foreground" />
      <div className="mt-2 flex items-center justify-end gap-3">
        {model}
      {running
        ? <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0 rounded-xl" onClick={onStop} aria-label="Stop" title="Stop"><Square className="h-3.5 w-3.5 fill-current" /></Button>
        : <Button type="submit" size="icon" className="h-9 w-9 shrink-0 rounded-xl" disabled={!text.trim()} aria-label="Send" title="Send"><ArrowUp className="h-4 w-4" /></Button>}
      </div>
    </form>
  );
}

function Assistant({ token, onLocked }: { token: string; onLocked: () => void }) {
  const queryClient = useQueryClient();
  const { user, staffUser } = useAuth();
  const { access } = useAdminAccess();
  const { confirm, confirmDialog } = useConfirm();
  const urlChat = useSearchParams().get("chat");
  const [chatId, setChatId] = useState(urlChat);
  // The chat that this page put in the address itself
  const written = useRef(urlChat);
  /** The chat of the last question, newer than the saved copy */
  const [live, setLive] = useState<{ chatId: string | null; messages: AiMessage[] } | null>(null);
  const [running, setRunning] = useState(false);
  const [showList, setShowList] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  const settings = useQuery({ queryKey: ["ai-settings"], queryFn: getAiSettings });
  const chats = useQuery({ queryKey: ["ai-chats", token], queryFn: () => getAiChats(token), retry: false });
  const isLive = live !== null && live.chatId === chatId;
  const saved = useQuery({ queryKey: ["ai-chat", token, chatId], queryFn: () => getAiChat(token, chatId!), enabled: chatId !== null && !isLive, retry: false });
  const messages = isLive ? live.messages : saved.data?.messages ?? [];

  const locked = chats.error instanceof AiLockedError || saved.error instanceof AiLockedError;
  useEffect(() => {
    if (locked) onLocked();
  }, [locked, onLocked]);

  const stop = useCallback(() => abort.current?.abort(), []);
  useEffect(() => stop, [stop]);

  const show = (id: string | null, replace = false) => {
    written.current = id;
    setChatId(id);
    window.history[replace ? "replaceState" : "pushState"](null, "", id ? `?chat=${id}` : window.location.pathname);
  };
  const open = (id: string | null) => {
    stop();
    setLive(null);
    setShowList(false);
    atBottom.current = true;
    if (id !== chatId) show(id);
  };

  // The browser's back button
  useEffect(() => {
    if (urlChat === written.current) return;
    written.current = urlChat;
    stop();
    setLive(null);
    setChatId(urlChat);
  }, [urlChat, stop]);

  // Follow the answer, unless the user scrolled up to read
  useEffect(() => {
    if (atBottom.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [messages]);

  const send = async (text: string) => {
    const controller = new AbortController();
    abort.current = controller;
    atBottom.current = true;
    setRunning(true);
    setLive({ chatId, messages: [...messages, { role: "user", content: text, steps: [] }, { role: "assistant", content: "", steps: [] }] });
    const change = (update: (answer: AiMessage) => Partial<AiMessage>) => {
      // After Stop or a change of chat, late parts of the old answer are dropped
      if (controller.signal.aborted) return;
      setLive((now) => now && { ...now, messages: now.messages.map((message, index) => (index === now.messages.length - 1 ? { ...message, ...update(message) } : message)) });
    };
    try {
      await askAi(token, { message: text, ...(chatId && { chat_id: chatId }) }, {
        onChat: (id) => {
          if (controller.signal.aborted || id === chatId) return;
          setLive((now) => now && { ...now, chatId: id });
          show(id, true);
          queryClient.invalidateQueries({ queryKey: ["ai-chats"] });
        },
        onText: (part) => change(({ content }) => ({ content: content + part })),
        onStep: (step) => change(({ steps }) => ({ steps: [...steps, step] })),
        onStepDone: (step) => change(({ steps }) => ({ steps: [...steps.slice(0, -1), step] })),
      }, controller.signal);
    } catch (error) {
      if (error instanceof AiLockedError) onLocked();
      else change(() => ({ error: error instanceof Error ? error.message : "Something went wrong. Try again." }));
    } finally {
      if (abort.current === controller) {
        abort.current = null;
        setRunning(false);
      }
      queryClient.invalidateQueries({ queryKey: ["ai-chats"] });
      // The server saves the answer a moment later; the next visit to the chat reads it again
      queryClient.removeQueries({ queryKey: ["ai-chat"], type: "inactive" });
    }
  };

  const remove = (chat: AiChat) => confirm({
    title: `Delete the chat "${chat.title}"?`,
    description: "The questions and answers are removed for good.",
    confirmLabel: "Delete chat",
    destructive: true,
    onConfirm: async () => {
      await deleteAiChat(token, chat.id);
      queryClient.invalidateQueries({ queryKey: ["ai-chats"] });
      if (chat.id === chatId) open(null);
    },
  });

  const list = <ChatList chats={chats.data} loading={chats.isPending} currentId={chatId} onOpen={open} onDelete={remove} />;
  const provider = settings.data?.provider;

  const isNew = !chatId && messages.length === 0;
  const modelName = provider && `${AI_PROVIDERS[provider].name} · ${settings.data?.providers[provider].model}`;
  const input = settings.isError ? (
    <div className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm" role="alert">{settings.error.message}<Button variant="outline" size="sm" onClick={() => settings.refetch()}>Try again</Button></div>
  ) : settings.data && !provider ? (
    <div data-snow-ledge className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-4 text-sm">
      <p>The AI is not set up yet. {access?.can_manage ? "Add an API key and choose a model." : "Ask an Admin to add an API key in Settings."}</p>
      {access?.can_manage && <Button asChild size="sm"><Link href="/admin/settings"><Settings className="mr-2 h-4 w-4" />Open Settings</Link></Button>}
    </div>
  ) : (
    <Composer key={chatId === null || isLive ? "current" : chatId} running={running} onSend={send} onStop={stop}
      model={modelName && (access?.can_manage
        ? <Link href="/admin/settings" title="Change the AI in Settings" className="min-w-0 truncate text-xs text-muted-foreground hover:text-foreground">{modelName}</Link>
        : <span className="min-w-0 truncate text-xs text-muted-foreground">{modelName}</span>)} />
  );

  return (
    <>
      <Sheet open={showList} onOpenChange={setShowList}>
        <SheetContent side="left" className="flex w-72 flex-col p-0 pt-10">
          <SheetTitle className="sr-only">Your chats</SheetTitle>
          <SheetDescription className="sr-only">Open an earlier chat or start a new one.</SheetDescription>
          {list}
        </SheetContent>
      </Sheet>

      <section className="relative flex min-w-0 flex-1 flex-col">
        {isNew && <SnowScene />}
        <div className="flex h-14 shrink-0 items-center gap-1 px-3">
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setShowList(true)}><History className="mr-2 h-4 w-4" />History</Button>
          {!isNew && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => open(null)}><SquarePen className="mr-2 h-4 w-4" />New chat</Button>}
        </div>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" onScroll={({ currentTarget: box }) => { atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80; }}>
          <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-6 px-4 py-6">
            {messages.map((message, index) => <AiMessageView key={index} message={message} running={running && isLive && index === messages.length - 1} />)}
            {chatId && !isLive && saved.isPending && <div className="space-y-4"><Skeleton className="ml-auto h-10 w-1/2" /><Skeleton className="h-24" /></div>}
            {!isLive && saved.isError && <EmptyState title="This chat did not open" description={saved.error.message} action={<Button variant="outline" size="sm" onClick={() => open(null)}>New chat</Button>} />}
            {isNew && (
              <div className="my-auto select-none py-10">
                <h1 className="mb-9 flex items-center justify-center gap-3 text-center font-serif text-3xl md:text-4xl"><Sparkles className="h-8 w-8 shrink-0 text-primary" strokeWidth={1.5} aria-hidden />{greeting((staffUser ?? user)?.name)}</h1>
                {input}
                {provider && (
                  <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => send(example)} className="rounded-xl border px-4 py-3 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{example}</button>)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {!isNew && (
          <div className="mx-auto w-full max-w-3xl px-4 pb-3">
            {input}
            <p className="mt-2 text-center text-xs text-muted-foreground">AI can make mistakes. Check important figures.</p>
          </div>
        )}
      </section>
      {confirmDialog}
    </>
  );
}

/** Closes the sidebar while this page is open, and opens it again after. */
function useClosedSidebar() {
  const { open, setOpen } = useSidebar();
  const first = useRef({ open, setOpen });
  useEffect(() => {
    const sidebar = first.current;
    if (!sidebar.open) return;
    sidebar.setOpen(false);
    // setOpen also saves the state for the next visit. This page must not change what the user chose.
    document.cookie = "sidebar_state=true; path=/; max-age=604800";
    return () => sidebar.setOpen(true);
  }, []);
}

function AiAssistantPage() {
  useClosedSidebar();
  const [token, setToken] = useState<string | null>();

  useEffect(() => setToken(localStorage.getItem(ADMIN_TOKEN_KEY)), []);
  const lock = useCallback(() => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken(null);
  }, []);

  return (
    <div className={cn("flex min-h-[24rem] overflow-hidden", FULL_HEIGHT)}>
      {token === undefined ? null : token ? <Assistant key={token} token={token} onLocked={lock} /> : <LogInAgain />}
    </div>
  );
}

export default function Page() {
  return <Suspense><AiAssistantPage /></Suspense>;
}
