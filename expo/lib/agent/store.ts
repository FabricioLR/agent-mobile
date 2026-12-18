import { useSyncExternalStore } from "react";

export interface Store<T> {
  get(): T;
  set(next: T | ((current: T) => T)): void;
  subscribe(listener: () => void): () => void;
}

/** A value shared between screens; `useStore` re-renders a component when it changes. */
export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      value = typeof next === "function" ? (next as (current: T) => T)(value) : next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** How long an Undo stays on offer before a delete reaches the agent. */
export const UNDO_WINDOW = 6000;

/** Runs `commit` after the Undo window; the returned function cancels it. */
export function afterUndoWindow(commit: () => void): () => void {
  const timer = setTimeout(commit, UNDO_WINDOW);
  return () => clearTimeout(timer);
}

export type LoadStatus = "idle" | "loading" | "ready" | "error";
