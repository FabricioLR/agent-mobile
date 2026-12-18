import { useEffect } from "react";
import { AppState } from "react-native";

import { watchAlerts } from "@/lib/agent/alerts";
import { useServer } from "@/lib/agent/config";

/** While the app is open and has an agent to talk to, keeps its alerts current. Draws nothing. */
export function AgentLive() {
  const { baseUrl } = useServer();
  useEffect(() => {
    if (!baseUrl) return;
    let stop: (() => void) | null = AppState.currentState === "background" ? null : watchAlerts();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && !stop) stop = watchAlerts();
      else if (state === "background" && stop) {
        stop();
        stop = null;
      }
    });
    return () => {
      subscription.remove();
      stop?.();
    };
  }, [baseUrl]);
  return null;
}
