import { api } from "./api";
import { onServerChange } from "./config";
import { afterUndoWindow, createStore, type LoadStatus, useStore } from "./store";
import type { ConversationOut } from "./types";

interface ConversationsState {
  items: ConversationOut[];
  status: LoadStatus;
  error: unknown;
}

const initial: ConversationsState = { items: [], status: "idle", error: null };
const store = createStore(initial);
// Chats removed on this phone whose delete has not reached the agent yet.
const hidden = new Set<string>();

onServerChange(() => {
  hidden.clear();
  store.set(initial);
});

const newestFirst = (items: ConversationOut[]) =>
  [...items].filter((c) => !hidden.has(c.id)).sort((a, b) => b.updated_at.localeCompare(a.updated_at));

export function useConversations(): ConversationsState {
  return useStore(store);
}

export async function refreshConversations() {
  if (store.get().status !== "ready") store.set((s) => ({ ...s, status: "loading", error: null }));
  try {
    const items = await api.conversations.list({ limit: 100 });
    store.set({ items: newestFirst(items), status: "ready", error: null });
  } catch (error) {
    // A list already on screen stays; only a first load shows the failure.
    store.set((s) => (s.status === "ready" ? s : { ...s, status: "error", error }));
    throw error;
  }
}

/** Adds a chat to the list, or updates the one already there. */
export function upsertConversation(conversation: ConversationOut) {
  store.set((s) => ({ ...s, items: newestFirst([conversation, ...s.items.filter((c) => c.id !== conversation.id)]) }));
}

export function patchConversation(id: string, patch: Partial<ConversationOut>) {
  store.set((s) => ({ ...s, items: newestFirst(s.items.map((c) => (c.id === id ? { ...c, ...patch } : c))) }));
}

/** Removes a chat from the list now and from the agent once Undo has lapsed. Returns the undo. */
export function deleteConversation(id: string): () => void {
  const removed = store.get().items.find((c) => c.id === id);
  hidden.add(id);
  store.set((s) => ({ ...s, items: s.items.filter((c) => c.id !== id) }));
  const cancel = afterUndoWindow(() => {
    api.conversations
      .remove(id)
      .catch(() => {})
      .finally(() => {
        hidden.delete(id);
        refreshConversations().catch(() => {});
      });
  });
  return () => {
    cancel();
    hidden.delete(id);
    if (removed) upsertConversation(removed);
  };
}
