import { api, listenForAlerts } from "./api";
import { onServerChange } from "./config";
import { afterUndoWindow, createStore, type LoadStatus, useStore } from "./store";
import type { NotificationOut } from "./types";

interface AlertsState {
  items: NotificationOut[];
  unread: number;
  status: LoadStatus;
  error: unknown;
}

const initial: AlertsState = { items: [], unread: 0, status: "idle", error: null };
const store = createStore(initial);
const hidden = new Set<string>();

onServerChange(() => {
  hidden.clear();
  store.set(initial);
});

const countUnread = (items: NotificationOut[]) => items.filter((a) => !a.read_at).length;

export function useAlerts(): AlertsState {
  return useStore(store);
}

export async function refreshAlerts() {
  if (store.get().status !== "ready") store.set((s) => ({ ...s, status: "loading", error: null }));
  try {
    const [list, count] = await Promise.all([api.notifications.list({ limit: 100 }), api.notifications.unreadCount()]);
    const items = list.filter((a) => !hidden.has(a.id));
    store.set({ items, unread: Math.max(count.unread_count, countUnread(items)), status: "ready", error: null });
  } catch (error) {
    store.set((s) => (s.status === "ready" ? s : { ...s, status: "error", error }));
    throw error;
  }
}

/** Marks one alert read here at once and tells the agent; puts it back if the agent never hears. */
export function markAlertRead(id: string) {
  const before = store.get();
  const alert = before.items.find((a) => a.id === id);
  if (!alert || alert.read_at) return;
  const readAt = new Date().toISOString();
  store.set((s) => ({ ...s, items: s.items.map((a) => (a.id === id ? { ...a, read_at: readAt } : a)), unread: Math.max(0, s.unread - 1) }));
  api.notifications.markRead(id).catch(() => {
    store.set((s) => ({ ...s, items: s.items.map((a) => (a.id === id ? { ...a, read_at: null } : a)), unread: s.unread + 1 }));
  });
}

export async function markAllAlertsRead() {
  const before = store.get();
  const readAt = new Date().toISOString();
  store.set((s) => ({ ...s, items: s.items.map((a) => (a.read_at ? a : { ...a, read_at: readAt })), unread: 0 }));
  try {
    await api.notifications.markAllRead();
  } catch (error) {
    store.set(before);
    throw error;
  }
}

/** Removes an alert from the list now and from the agent once Undo has lapsed. Returns the undo. */
export function deleteAlert(id: string): () => void {
  const index = store.get().items.findIndex((a) => a.id === id);
  const removed = store.get().items[index];
  if (!removed) return () => {};
  hidden.add(id);
  store.set((s) => ({ ...s, items: s.items.filter((a) => a.id !== id), unread: Math.max(0, s.unread - (removed.read_at ? 0 : 1)) }));
  const cancel = afterUndoWindow(() => {
    api.notifications
      .remove(id)
      .catch(() => {})
      .finally(() => {
        hidden.delete(id);
        refreshAlerts().catch(() => {});
      });
  });
  return () => {
    cancel();
    hidden.delete(id);
    store.set((s) => {
      const items = [...s.items];
      items.splice(Math.min(index, items.length), 0, removed);
      return { ...s, items, unread: s.unread + (removed.read_at ? 0 : 1) };
    });
  };
}

function receive(alert: NotificationOut) {
  store.set((s) => {
    if (s.items.some((a) => a.id === alert.id)) return s;
    return { ...s, items: [alert, ...s.items], unread: s.unread + (alert.read_at ? 0 : 1) };
  });
}

/**
 * Keeps alerts current while the app is open: loads them, then listens for new ones, and comes back by itself
 * after the line drops. Returns the function that stops it.
 */
export function watchAlerts(): () => void {
  const controller = new AbortController();
  let retry: ReturnType<typeof setTimeout> | undefined;
  let wait = 3000;
  const run = async () => {
    if (controller.signal.aborted) return;
    const started = Date.now();
    try {
      await refreshAlerts();
      await listenForAlerts(receive, controller.signal);
    } catch {
      // Unreachable for now; the next try is already planned below.
    }
    if (controller.signal.aborted) return;
    // A line that held for a while starts over quickly; one that keeps failing backs off to a minute.
    wait = Date.now() - started > 30000 ? 3000 : Math.min(wait * 2, 60000);
    retry = setTimeout(run, wait);
  };
  run();
  return () => {
    controller.abort();
    if (retry) clearTimeout(retry);
  };
}
