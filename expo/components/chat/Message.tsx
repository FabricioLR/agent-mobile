import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { useThemeColors } from "@/lib/theme";

import { Markdown } from "./Markdown";
import { ToolTrace } from "./ToolTrace";
import type { ChatItem } from "./types";

/** One turn of the thread: the person's question on their side, the agent's work and answer on its own. */
export function Message({ item, onRetry }: { item: ChatItem; onRetry: (item: ChatItem) => void }) {
  const colors = useThemeColors();
  if (item.role === "user") {
    return (
      <View className="max-w-[86%] self-end rounded-card bg-primary px-inset py-item">
        <Text selectable className="text-primary-foreground" style={{ fontSize: 17, lineHeight: 24 }}>
          {item.content}
        </Text>
      </View>
    );
  }
  const working = item.pending && !item.content;
  return (
    <View className="gap-item rounded-card bg-card p-inset">
      {item.tools.length ? (
        <View className="gap-stack">
          {item.tools.map((tool) => (
            <ToolTrace key={tool.id} tool={tool} />
          ))}
        </View>
      ) : null}
      {item.content ? <Markdown>{item.content}</Markdown> : null}
      {working ? (
        <View accessibilityLiveRegion="polite" className="min-h-[24px] flex-row items-center gap-stack">
          <ActivityIndicator size="small" color={colors.mutedForeground} />
          <Text className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
            {item.tools.some((t) => t.status === "running") ? "Working on it…" : "Thinking…"}
          </Text>
        </View>
      ) : null}
      {item.error ? (
        <View className="gap-stack">
          <Text accessibilityLiveRegion="polite" className="text-destructive" style={{ fontSize: 15, lineHeight: 20 }}>
            {item.error}
          </Text>
          {item.retry ? (
            <Button variant="tinted" className="self-start" onPress={() => onRetry(item)}>
              Try again
            </Button>
          ) : null}
        </View>
      ) : null}
      {!item.content && !item.error && !item.pending && !item.tools.length ? (
        <Text className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
          Stopped before the agent answered.
        </Text>
      ) : null}
    </View>
  );
}
