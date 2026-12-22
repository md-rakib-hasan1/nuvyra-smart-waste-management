"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

type Message = { id: number; role: "user" | "assistant"; text: string };
type AssistantReply = { answer: string };

const MIN_QUESTION_LENGTH = 3;
const MAX_QUESTION_LENGTH = 2000;
const starterQuestions = [
  "Which NUVYRA category accepts cardboard?",
  "How should I prepare plastic waste for pickup?",
  "Explain the collection and payment process.",
  "How can I reduce household waste?",
];
const welcomeText = "Hello! I can help explain NUVYRA's active waste categories, recycling and collection workflow, and ways to reduce waste. I cannot view or change your personal requests or payment information.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseReply(value: unknown): AssistantReply | null {
  if (
    !isRecord(value) ||
    value.success !== true ||
    typeof value.message !== "string" ||
    value.message.trim().length === 0 ||
    !isRecord(value.data) ||
    typeof value.data.answer !== "string" ||
    value.data.answer.trim().length === 0
  ) {
    return null;
  }
  return { answer: value.data.answer.trim() };
}

function assistantError(cause: unknown): { message: string; retryable: boolean } {
  if (cause instanceof ApiError && cause.status === 400) {
    return {
      message: "Please check your question. It must be between 3 and 2,000 characters.",
      retryable: false,
    };
  }
  if (cause instanceof ApiError && cause.status === 502) {
    return {
      message: "The assistant could not generate a response just now. Please try again.",
      retryable: true,
    };
  }
  if (cause instanceof ApiError && cause.status === 503) {
    return {
      message: "The assistant is temporarily unavailable. Please try again later.",
      retryable: true,
    };
  }
  if (cause instanceof ApiError && cause.status === 500) {
    return {
      message: "The assistant encountered a server error. Please try again.",
      retryable: true,
    };
  }
  return {
    message: "We could not reach the assistant. Check your connection and try again.",
    retryable: true,
  };
}

export function CustomerAiAssistant() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, role: "assistant", text: welcomeText },
  ]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const sequenceRef = useRef(0);
  const messageIdRef = useRef(1);
  const pendingRef = useRef(false);
  const mountedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
    };
  }, []);

  async function sendQuestion(rawQuestion: string, appendUser: boolean) {
    if (pendingRef.current) return;
    const question = rawQuestion.trim();
    if (question.length < MIN_QUESTION_LENGTH || question.length > MAX_QUESTION_LENGTH) {
      setError({
        message: "Your question must be between 3 and 2,000 characters.",
        retryable: false,
      });
      textareaRef.current?.focus();
      return;
    }

    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setError(null);
    setFailedQuestion(null);
    const sequence = ++sequenceRef.current;
    if (appendUser) {
      setMessages((current) => [
        ...current,
        { id: messageIdRef.current++, role: "user", text: question },
      ]);
    }

    try {
      const response = await apiFetch<unknown>("/api/recycling-assistant/ask", {
        method: "POST",
        token,
        body: { question },
      });
      const parsed = parseReply(response);
      if (!parsed) throw new Error("Unexpected assistant response");
      if (!mountedRef.current || sequence !== sequenceRef.current) return;
      setMessages((current) => [
        ...current,
        { id: messageIdRef.current++, role: "assistant", text: parsed.answer },
      ]);
      setDraft((current) => (current.trim() === question ? "" : current));
      setError(null);
      setFailedQuestion(null);
    } catch (cause) {
      if (!mountedRef.current || sequence !== sequenceRef.current) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      const nextError = assistantError(cause);
      setError(nextError);
      setFailedQuestion(nextError.retryable ? question : null);
      if (appendUser) setDraft((current) => (current.trim() ? current : question));
    } finally {
      pendingRef.current = false;
      if (mountedRef.current && sequence === sequenceRef.current) setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuestion(draft, true);
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void sendQuestion(draft, true);
    }
  }

  function clearConversation() {
    if (pendingRef.current) return;
    sequenceRef.current += 1;
    setMessages([{ id: messageIdRef.current++, role: "assistant", text: welcomeText }]);
    setDraft("");
    setError(null);
    setFailedQuestion(null);
  }

  const trimmedLength = draft.trim().length;

  return (
    <section className="mx-auto grid w-full max-w-5xl gap-5">
      <header className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-secondary/35 px-5 py-6 shadow-sm sm:px-7 sm:py-8">
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Waste & recycling guidance</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">AI Assistant</h2>
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-accent text-accent-foreground">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.75 13.9 9.1l5.35 1.9-5.35 1.9L12 18.25l-1.9-5.35-5.35-1.9 5.35-1.9L12 3.75Z" />
              <path strokeLinecap="round" d="m19 15 .85 2.15L22 18l-2.15.85L19 21l-.85-2.15L16 18l2.15-.85L19 15Z" />
            </svg>
          </span>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Ask about active NUVYRA waste categories, recycling, the collection and payment workflow, or practical ways to reduce waste.</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">General guidance only. Local recycling rules can vary. The assistant cannot access or change your personal requests or payment information.</p>
      </header>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border">
          <div className="grid gap-1">
            <CardTitle>Conversation</CardTitle>
            <CardDescription>Messages stay in this page session and are not saved as chat history.</CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={pending || messages.length <= 1} onClick={clearConversation}>Clear conversation</Button>
        </CardHeader>
        <CardContent className="grid gap-4 p-4 sm:p-6">
          <div
            role="log"
            aria-label="AI Assistant conversation"
            aria-live="polite"
            aria-relevant="additions text"
            aria-busy={pending}
            className="grid max-h-[min(58vh,38rem)] min-h-72 content-start gap-3 overflow-y-auto rounded-xl border border-border bg-muted/30 p-3 sm:min-h-96 sm:p-5"
          >
            {messages.map((message) => (
              <article key={message.id} aria-label={message.role === "user" ? "Your message" : "AI Assistant message"} className={`max-w-[92%] rounded-2xl border px-4 py-3 text-sm leading-6 sm:max-w-[82%] ${message.role === "user" ? "ml-auto border-primary/20 bg-primary text-primary-foreground" : "mr-auto border-border bg-card text-card-foreground"}`}>
                <p className="mb-1 text-xs font-semibold opacity-75">{message.role === "user" ? "You" : "NUVYRA Assistant"}</p>
                <p className="whitespace-pre-wrap break-words">{message.text}</p>
              </article>
            ))}
            {pending ? (
              <div role="status" aria-live="polite" className="mr-auto grid w-fit gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                <span>NUVYRA Assistant is thinking…</span>
                <span aria-hidden="true" className="flex gap-1"><span className="size-1.5 animate-pulse rounded-full bg-primary" /><span className="size-1.5 animate-pulse rounded-full bg-primary [animation-delay:150ms]" /><span className="size-1.5 animate-pulse rounded-full bg-primary [animation-delay:300ms]" /></span>
              </div>
            ) : null}
          </div>

          <div className="grid gap-2">
            <p className="text-sm font-medium">Try a starter question</p>
            <div className="flex flex-wrap gap-2">
              {starterQuestions.map((question) => (
                <Button key={question} type="button" variant="outline" size="sm" disabled={pending} className="h-auto min-h-9 whitespace-normal text-left" onClick={() => { setDraft(question); setError(null); textareaRef.current?.focus(); }}>{question}</Button>
              ))}
            </div>
          </div>

          {error ? (
            <div role="alert" className="grid gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-foreground sm:flex sm:items-center sm:justify-between">
              <p>{error.message}</p>
              {error.retryable && failedQuestion ? <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void sendQuestion(failedQuestion, false)}>Retry question</Button> : null}
            </div>
          ) : null}

          <form className="grid gap-2" onSubmit={submit}>
            <label htmlFor="assistant-question" className="text-sm font-medium">Your question</label>
            <textarea
              ref={textareaRef}
              id="assistant-question"
              value={draft}
              onChange={(event) => { setDraft(event.target.value); if (error && !failedQuestion) setError(null); }}
              onKeyDown={handleTextareaKeyDown}
              minLength={MIN_QUESTION_LENGTH}
              maxLength={MAX_QUESTION_LENGTH}
              rows={3}
              disabled={pending}
              aria-describedby="assistant-question-help assistant-question-count"
              aria-invalid={Boolean(error && !failedQuestion)}
              placeholder="Describe an item or ask about collection and recycling…"
              className="min-h-24 w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm leading-6 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-muted"
            />
            <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <p id="assistant-question-help">Questions must be 3–2,000 characters. Press Ctrl+Enter or Command+Enter to send.</p>
              <p id="assistant-question-count" className={trimmedLength > MAX_QUESTION_LENGTH ? "text-destructive" : "tabular-nums"}>{trimmedLength} / {MAX_QUESTION_LENGTH}</p>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={pending || trimmedLength < MIN_QUESTION_LENGTH || trimmedLength > MAX_QUESTION_LENGTH}>
                {pending ? <><Skeleton aria-hidden="true" className="size-3 rounded-full bg-primary-foreground/40" /> Asking…</> : "Ask assistant"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
