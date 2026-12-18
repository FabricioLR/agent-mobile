import type { ToolCallTrace } from "@/lib/agent/types";

/** One turn in a thread as the screen holds it. */
export interface ChatItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** The steps the agent ran for this reply, in order. */
  tools: ToolCallTrace[];
  /** The reply is still being written. */
  pending?: boolean;
  /** Why the reply did not finish, in plain words. */
  error?: string;
  /** The question to send again from the Retry button, with the id of its own bubble. */
  retry?: { text: string; questionId: string };
}
