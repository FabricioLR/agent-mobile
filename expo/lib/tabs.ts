import type { TabAction } from "@/components/tab-action-shared";

/** The app's places, in order. Both tab layouts draw from this list. */
export const tabs = [
  { name: "index", title: "Chats", sf: { default: "bubble.left.and.bubble.right", selected: "bubble.left.and.bubble.right.fill" }, md: "forum" },
  { name: "alerts", title: "Alerts", sf: { default: "bell", selected: "bell.fill" }, md: "notifications" },
  { name: "config", title: "Config", sf: { default: "gearshape", selected: "gearshape.fill" }, md: "settings" },
] as const;

/** The route that starts a chat no one has written in yet. */
export const NEW_CHAT = "/chat/new" as const;

export const tabAction: TabAction = { title: "New chat", sf: "square.and.pencil", md: "edit_square", web: "edit_square", href: NEW_CHAT };
