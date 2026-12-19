"use client";

import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Ellipsis, LoaderCircle, Sparkles, Square, SquarePen, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialogContent, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ask, deleteConversation, selectConversation, setAssistantOpen, stopAnswer, suggestedQuestions, useAssistantStore, type AssistantMessage } from "@/lib/assistant";
import { useAppState } from "@/lib/queries";

/*
 * AI assistant (demo): a collapsible panel beside the page for every role. Answers come from lib/assistant.ts.
 */

function Answer({ message, inSheet }: { message: Extract<AssistantMessage, { from: "assistant" }>; inSheet: boolean }) {
  if (message.status === "thinking") {
    return (
      <div className="grid gap-ds-xxs text-ds-sm text-ds-text-secondary">
        <span>Analyzing…</span>
        <span className="flex items-center gap-ds-xs">
          <LoaderCircle aria-hidden className="size-ds-base animate-spin motion-reduce:animate-none" />
          {message.step}
        </span>
      </div>
    );
  }
  if (message.status === "stopped") return <p className="text-ds-sm text-ds-text-secondary">You stopped this answer.</p>;
  const { text, items, link } = message.answer;
  return (
    <div className="grid grid-cols-1 gap-ds-xs text-ds-base text-ds-text">
      <p>{text}</p>
      {items?.length ? (
        <ul className="grid grid-cols-1 gap-ds-xs rounded-ds-lg border border-ds-border-secondary bg-ds-bg-container p-ds-sm">
          {items.map((item, index) => (
            <li key={index} className="grid min-w-0">
              <span>{item.title}</span>
              {item.detail ? <span className="text-ds-sm text-ds-text-secondary">{item.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {link ? (
        <Button asChild variant="secondary" size="sm" className="justify-self-start">
          <Link href={link.href} onNavigate={() => inSheet && setAssistantOpen(false)}>
            {link.label}
            <ArrowUpRight aria-hidden className="size-ds-control-xs" />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

function AssistantChat({ inSheet = false }: { inSheet?: boolean }) {
  const { data: state } = useAppState();
  const { conversations, active } = useAssistantStore();
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // Each role keeps its own conversations, so an answer never shows data another role can't see.
  const mine = conversations.filter((item) => item.role === state.role);
  const conversation = mine.find((item) => item.id === active[state.role]);
  const messages = conversation?.messages ?? [];
  const last = messages[messages.length - 1];
  const thinking = last?.from === "assistant" && last.status === "thinking" ? last : undefined;
  const progress = `${conversation?.id}-${messages.length}-${last?.from === "assistant" ? last.status : ""}`;

  const toEnd = () => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  };
  useLayoutEffect(toEnd, [progress]);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);

  const send = (text: string) => {
    if (thinking) return;
    ask(text, state);
    setDraft("");
    input.current?.focus();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (thinking) stopAnswer(thinking.id);
    else send(draft);
  };
  const startNew = () => {
    selectConversation(state.role);
    input.current?.focus();
  };
  const close = () => {
    setAssistantOpen(false);
    // The button that opened the panel is back once the panel is gone.
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-assistant-trigger]")?.focus());
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-ds-xxs py-ds-sm pl-ds-xs pr-ds-xs">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" className="min-w-0 shrink justify-start px-ds-xs font-ds-strong text-ds-text" aria-label={`Conversation: ${conversation?.title ?? "New conversation"}`}>
              <span className="truncate">{conversation?.title ?? "New conversation"}</span>
              <ChevronDown aria-hidden className="size-ds-base shrink-0 text-ds-text-secondary" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-ds-notification w-ds-sidebar overflow-y-auto">
            {mine.length === 0 ? <p className="px-ds-sm py-ds-xs text-ds-sm text-ds-text-secondary">Your conversations show up here.</p> : null}
            {mine.map((item) => (
              <DropdownMenuItem key={item.id} onSelect={() => selectConversation(state.role, item.id)}>
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {item.id === conversation?.id ? <Check aria-label="Open now" className="size-ds-control-xs shrink-0 text-ds-primary" /> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="flex-1" />
        <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label="New conversation" title="New conversation" disabled={!conversation} onClick={startNew}>
          <SquarePen aria-hidden className="size-ds-base" />
        </Button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label="Conversation options" title="More">
              <Ellipsis aria-hidden className="size-ds-base" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem destructive icon={Trash2} disabled={!conversation} onSelect={() => setConfirming(true)}>
              Delete conversation
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label="Close AI assistant" title="Close" onClick={close}>
          <X aria-hidden className="size-ds-base" />
        </Button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={log}
          role="log"
          aria-label="Conversation"
          tabIndex={0}
          onScroll={(event) => {
            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
            setAtEnd(scrollHeight - scrollTop - clientHeight < 24);
          }}
          className="flex h-full flex-col gap-ds-base overflow-y-auto px-ds-base py-ds-xs outline-none [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary"
        >
          {messages.length === 0 ? (
            <div className="my-auto grid grid-cols-1 gap-ds-base">
              <div className="grid justify-items-center gap-ds-xxs text-center">
                <span aria-hidden className="mb-ds-xs grid size-ds-control-lg place-items-center rounded-ds-full bg-ds-primary-bg text-ds-primary">
                  <Sparkles className="size-ds-md" />
                </span>
                <h2 className="text-ds-lg font-ds-strong text-ds-text">How can I help?</h2>
                <p className="text-ds-sm text-ds-text-secondary">Ask about your work in peopleDesk, or start with one of these.</p>
              </div>
              <ul className="grid grid-cols-1 gap-ds-xs">
                {suggestedQuestions(state.role).map((question) => (
                  <li key={question}>
                    <Button type="button" variant="secondary" className="h-auto min-h-ds-control w-full justify-start whitespace-normal px-ds-sm text-left text-ds-sm" onClick={() => send(question)}>
                      {question}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            messages.map((message) =>
              message.from === "user" ? (
                <p key={message.id} className="ml-ds-xl self-end whitespace-pre-wrap rounded-ds-xl bg-ds-fill-secondary px-ds-sm py-ds-xs text-ds-base text-ds-text [overflow-wrap:anywhere]">
                  <span className="sr-only">You: </span>
                  {message.text}
                </p>
              ) : (
                <Answer key={message.id} message={message} inSheet={inSheet} />
              ),
            )
          )}
        </div>
        {!atEnd && messages.length ? (
          <Button type="button" size="icon" variant="secondary" aria-label="Scroll to the latest message" className="absolute bottom-ds-xs left-1/2 -translate-x-1/2 rounded-ds-full shadow-ds-tertiary" onClick={toEnd}>
            <ArrowDown aria-hidden className="size-ds-base" />
          </Button>
        ) : null}
      </div>

      <form onSubmit={submit} className="grid shrink-0 gap-ds-xs p-ds-sm">
        <div className="flex items-end gap-ds-xs rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-xxs focus-within:ring-2 focus-within:ring-ds-primary">
          <textarea
            ref={input}
            rows={1}
            value={draft}
            aria-label="Message the AI assistant"
            placeholder="Type your message…"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter also confirms a word while typing Vietnamese, so it only sends outside of that.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send(draft);
              }
            }}
            className="field-sizing-content max-h-ds-dropdown min-h-ds-control min-w-0 flex-1 resize-none bg-transparent px-ds-xs py-ds-xxs text-ds-base text-ds-text outline-none placeholder:text-ds-text-secondary"
          />
          <Button type="submit" size="icon" className="shrink-0 rounded-ds-full" disabled={!thinking && !draft.trim()} aria-label={thinking ? "Stop the answer" : "Send"}>
            {thinking ? <Square aria-hidden className="size-ds-sm fill-current" /> : <ArrowUp aria-hidden className="size-ds-base" />}
          </Button>
        </div>
        <p className="text-center text-ds-xs text-ds-text-secondary">Demo assistant, answers use sample data.</p>
      </form>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <ConfirmDialogContent
          title="Delete this conversation?"
          description="Its messages are removed for good."
          footer={
            <>
              <DialogClose asChild><Button type="button" variant="secondary">Cancel</Button></DialogClose>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  if (conversation) deleteConversation(conversation.id);
                  setConfirming(false);
                }}
              >
                Delete
              </Button>
            </>
          }
        />
      </Dialog>
    </>
  );
}

const SURFACE = "flex flex-col bg-linear-to-b from-ds-primary-bg to-ds-bg-container to-30%";

/** Beside the page on wide windows (see useAssistantLayout). */
export function AssistantPanel() {
  return (
    <aside aria-label="AI assistant" className={`sticky top-0 h-dvh w-ds-screen-xs shrink-0 border-l border-ds-border-secondary ${SURFACE}`}>
      <AssistantChat />
    </aside>
  );
}

/** Over the page on smaller screens. */
export function AssistantSheet({ open }: { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={setAssistantOpen}>
      <DialogContent hideClose className={`inset-y-0 left-auto right-0 h-dvh max-h-none w-[min(var(--spacing-ds-sidebar-lg),100vw)] translate-x-0 translate-y-0 gap-0 overflow-hidden rounded-none p-0 ${SURFACE}`}>
        <DialogTitle className="sr-only">AI assistant</DialogTitle>
        <DialogDescription className="sr-only">Ask about your work in peopleDesk.</DialogDescription>
        <AssistantChat inSheet />
      </DialogContent>
    </Dialog>
  );
}
