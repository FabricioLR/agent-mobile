import AsyncStorage from "@react-native-async-storage/async-storage";

import { createStore, useStore } from "./store";

const STORAGE_KEY = "agent.serverUrl";

/** The address a fresh install starts with; the owner can change it on the Config screen. */
const DEFAULT_SERVER_URL =
  process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL?.trim().replace(/\/+$/, "") ||
  "https://agent.fabriciolr.online";

interface ServerState {
  /** Where the agent lives, without a trailing slash; null until one is saved. */
  baseUrl: string | null;
  /** False for the first moments after launch, while the saved address is read. */
  ready: boolean;
}

export const serverStore = createStore<ServerState>({ baseUrl: null, ready: false });

const resetters = new Set<() => void>();

/** Registers data to forget when the agent's address changes. */
export function onServerChange(reset: () => void) {
  resetters.add(reset);
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((saved) => serverStore.set({ baseUrl: saved || DEFAULT_SERVER_URL || null, ready: true }))
  .catch(() => serverStore.set({ baseUrl: DEFAULT_SERVER_URL || null, ready: true }));

export async function saveServerUrl(baseUrl: string | null) {
  if (baseUrl !== serverStore.get().baseUrl) resetters.forEach((reset) => reset());
  serverStore.set({ baseUrl, ready: true });
  if (baseUrl) await AsyncStorage.setItem(STORAGE_KEY, baseUrl);
  else await AsyncStorage.removeItem(STORAGE_KEY);
}

export function useServer(): ServerState {
  return useStore(serverStore);
}
