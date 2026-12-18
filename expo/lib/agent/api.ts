import { fetch as streamingFetch } from "expo/fetch";

import { serverStore } from "./config";
import { createSseParser } from "./sse";
import type {
  ArtifactOut,
  ConversationDetailOut,
  ConversationOut,
  HealthResponse,
  MemoryCreate,
  MemoryOut,
  MemoryUpdate,
  NoteCreate,
  NoteOut,
  NoteUpdate,
  NotificationOut,
  ReminderCreate,
  ReminderOut,
  ReminderUpdate,
  ScheduleCreate,
  ScheduleOut,
  ScheduleRunOut,
  ScheduleUpdate,
  TaskCreate,
  TaskOut,
  TaskUpdate,
  ToolCallTrace,
} from "./types";

const REQUEST_TIMEOUT = 15000;

export type ApiErrorKind = "setup" | "offline" | "missing" | "unavailable" | "rejected" | "failed";

/** Why a request to the agent did not work. `detail` is the agent's own wording, when it sent one. */
export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    public detail?: string,
  ) {
    super(kind);
  }
}

/** One plain sentence for a failed request, for the screen that made it. */
export function explain(error: unknown): string {
  const kind = error instanceof ApiError ? error.kind : "failed";
  switch (kind) {
    case "setup":
      return "Add your agent's address in Config first.";
    case "offline":
      return "Can't reach your agent. Check the address and your connection.";
    case "missing":
      return "That is no longer on your agent.";
    case "unavailable":
      return "Your agent is still starting. Try again in a moment.";
    default:
      return "Your agent couldn't do that. Try again.";
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  query?: Query;
  body?: unknown;
  /** Ask another address than the saved one, to try it before saving. */
  baseUrl?: string;
}

function buildUrl(path: string, { query, baseUrl }: RequestOptions): string {
  const base = baseUrl ?? serverStore.get().baseUrl;
  if (!base) throw new ApiError("setup");
  const pairs = Object.entries(query ?? {})
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return `${base}${path}${pairs.length ? `?${pairs.join("&")}` : ""}`;
}

async function failure(response: { status: number; json(): Promise<unknown> }): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  const detail = typeof body?.detail === "string" ? body.detail : undefined;
  if (response.status === 404) return new ApiError("missing", detail);
  if (response.status === 503) return new ApiError("unavailable", detail);
  if (response.status === 422 || response.status === 400) return new ApiError("rejected", detail);
  return new ApiError("failed", detail);
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const url = buildUrl(path, options);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      signal: controller.signal,
      headers: options.body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("offline");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw await failure(response);
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    // An address that answers with a web page is not the agent.
    throw new ApiError("offline");
  }
}

async function requestText(path: string): Promise<string> {
  const url = buildUrl(path, {});
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw await failure(response);
    return await response.text();
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError("offline");
  } finally {
    clearTimeout(timer);
  }
}

function resource<Out, Create, Update>(path: string) {
  return {
    list: (query?: Query) => request<Out[]>("GET", path, { query }),
    get: (id: string) => request<Out>("GET", `${path}/${id}`),
    create: (body: Create) => request<Out>("POST", path, { body }),
    update: (id: string, body: Update) => request<Out>("PATCH", `${path}/${id}`, { body }),
    remove: (id: string) => request<void>("DELETE", `${path}/${id}`),
  };
}

/** Every call the agent server offers, one function each. */
export const api = {
  health: (baseUrl?: string) => request<HealthResponse>("GET", "/api/health", { baseUrl }),

  conversations: {
    list: (query?: { limit?: number; offset?: number }) => request<ConversationOut[]>("GET", "/api/conversations", { query }),
    get: (id: string) => request<ConversationDetailOut>("GET", `/api/conversations/${id}`),
    create: (title?: string) => request<ConversationOut>("POST", "/api/conversations", { body: { title: title ?? null } }),
    rename: (id: string, title: string) => request<ConversationOut>("PATCH", `/api/conversations/${id}`, { body: { title } }),
    remove: (id: string) => request<void>("DELETE", `/api/conversations/${id}`),
  },

  notifications: {
    list: (query?: { unread_only?: boolean; limit?: number }) => request<NotificationOut[]>("GET", "/api/notifications", { query }),
    unreadCount: () => request<{ unread_count: number }>("GET", "/api/notifications/unread-count"),
    markRead: (id: string) => request<NotificationOut>("PATCH", `/api/notifications/${id}/read`),
    markAllRead: () => request<unknown>("POST", "/api/notifications/read-all"),
    remove: (id: string) => request<void>("DELETE", `/api/notifications/${id}`),
  },

  notes: resource<NoteOut, NoteCreate, NoteUpdate>("/api/notes"),
  tasks: resource<TaskOut, TaskCreate, TaskUpdate>("/api/tasks"),
  reminders: resource<ReminderOut, ReminderCreate, ReminderUpdate>("/api/reminders"),
  memories: resource<MemoryOut, MemoryCreate, MemoryUpdate>("/api/memories"),
  schedules: {
    ...resource<ScheduleOut, ScheduleCreate, ScheduleUpdate>("/api/schedules"),
    runs: (id: string) => request<ScheduleRunOut[]>("GET", `/api/schedules/${id}/runs`),
    runNow: (id: string) => request<ScheduleRunOut>("POST", `/api/schedules/${id}/run`),
  },

  artifacts: {
    list: (query?: { conversation_id?: string; limit?: number }) => request<ArtifactOut[]>("GET", "/api/artifacts", { query }),
    remove: (id: string) => request<void>("DELETE", `/api/artifacts/${id}`),
    /** Address of the file itself, for an image or a player. */
    fileUrl: (id: string) => buildUrl(`/api/artifacts/${id}`, {}),
    /** Address that saves the file under its own name when opened in a browser. */
    downloadUrl: (id: string) => buildUrl(`/api/artifacts/${id}/download`, {}),
    /** The words of a text document. */
    text: (id: string) => requestText(`/api/artifacts/${id}`),
  },
};

async function readEvents(
  url: string,
  init: { method: string; body?: string; signal: AbortSignal },
  onEvent: (event: string, data: unknown) => void,
) {
  let response: Awaited<ReturnType<typeof streamingFetch>>;
  try {
    response = await streamingFetch(url, {
      method: init.method,
      signal: init.signal,
      headers: init.body ? { Accept: "text/event-stream", "Content-Type": "application/json" } : { Accept: "text/event-stream" },
      body: init.body,
    });
  } catch {
    // Stopped by hand before the agent answered: nothing to report.
    if (init.signal.aborted) return;
    throw new ApiError("offline");
  }
  if (!response.ok) throw await failure(response);
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError("offline");
  const decoder = new TextDecoder();
  const feed = createSseParser((event, data) => {
    try {
      onEvent(event, JSON.parse(data));
    } catch {
      // A line that is not JSON carries nothing this app shows.
    }
  });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      feed(decoder.decode(value, { stream: true }));
    }
  } catch {
    if (!init.signal.aborted) throw new ApiError("offline");
  }
}

export interface ReplyHandlers {
  onToken(text: string): void;
  onToolStart(tool: ToolCallTrace): void;
  onToolEnd(id: string, output: string | null): void;
  onTitle(title: string): void;
  onDone(reply: { message_id: string; content: string; tool_calls: ToolCallTrace[] | null }): void;
  /** The agent itself reported a problem with this turn, in its own words. */
  onAgentError(detail: string): void;
}

/** Sends a message and reports the agent's reply as it is written. Resolves when the reply ends. */
export async function sendMessage(conversationId: string, content: string, handlers: ReplyHandlers, signal: AbortSignal) {
  const url = buildUrl(`/api/conversations/${conversationId}/messages`, {});
  await readEvents(url, { method: "POST", body: JSON.stringify({ content }), signal }, (event, data) => {
    const d = data as Record<string, unknown>;
    if (event === "token") handlers.onToken(String(d.content ?? ""));
    else if (event === "tool_start")
      handlers.onToolStart({ id: String(d.id), name: String(d.name), args: (d.args as Record<string, unknown>) ?? {}, status: "running" });
    else if (event === "tool_end") handlers.onToolEnd(String(d.id), d.output == null ? null : String(d.output));
    else if (event === "title_updated") handlers.onTitle(String(d.title ?? ""));
    else if (event === "done")
      handlers.onDone({
        message_id: String(d.message_id),
        content: String(d.content ?? ""),
        tool_calls: (d.tool_calls as ToolCallTrace[] | null) ?? null,
      });
    else if (event === "error") handlers.onAgentError(String(d.detail ?? ""));
  });
}

/** Keeps a line open to the agent and reports each alert the moment it happens. Resolves when the line drops. */
export async function listenForAlerts(onAlert: (alert: NotificationOut) => void, signal: AbortSignal) {
  await readEvents(buildUrl("/api/events", {}), { method: "GET", signal }, (event, data) => {
    if (event === "notification") onAlert(data as NotificationOut);
  });
}
