import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { monoFont } from "@/lib/agent/format";
import type { ToolCallTrace } from "@/lib/agent/types";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const OUTPUT_LIMIT = 4000;

/** `web_search: "site:github.com …"`: the step and the first thing it was given. */
function summary(tool: ToolCallTrace): string {
  const first = Object.values(tool.args ?? {}).find((value) => typeof value === "string" || typeof value === "number");
  return first === undefined ? tool.name : `${tool.name}: ${typeof first === "string" ? `"${first}"` : first}`;
}

/** One step the agent ran, as its console prints it; tap to read what went in and what came back. */
export function ToolTrace({ tool }: { tool: ToolCallTrace }) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const status = tool.status.toLowerCase();
  const done = status === "completed" || status === "success" || status === "done";
  const failed = status === "error" || status === "failed";
  const tone = done ? colors.positive : failed ? colors.destructive : colors.mutedForeground;
  const args = tool.args && Object.keys(tool.args).length ? JSON.stringify(tool.args, null, 2) : null;
  const output = tool.output ? (tool.output.length > OUTPUT_LIMIT ? `${tool.output.slice(0, OUTPUT_LIMIT)}…` : tool.output) : null;
  const web = /search|web|fetch|browse|http/i.test(tool.name);
  return (
    <View className="overflow-hidden rounded-control bg-background">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${summary(tool)}, ${done ? "completed" : failed ? "failed" : status === "running" ? "running" : "stopped"}`}
        onPress={() => {
          tick();
          setOpen((v) => !v);
        }}
        className="min-h-[44px] flex-row items-center gap-stack px-item active:opacity-70"
      >
        <SymbolView {...symbolProps(open ? "chevron.down" : "chevron.right")} size={14} tintColor={colors.mutedForeground} />
        <SymbolView {...(web ? symbolProps("globe", { android: "language" }) : symbolProps("wrench.and.screwdriver", { android: "build" }))} size={16} tintColor={colors.mutedForeground} />
        <Text numberOfLines={open ? undefined : 1} className="flex-1 py-stack text-foreground" style={{ fontFamily: monoFont, fontSize: 13, lineHeight: 18 }}>
          {summary(tool)}
        </Text>
        <View className="rounded-full px-stack py-inline" style={{ backgroundColor: `${tone}26` }}>
          <Text style={{ color: tone, fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 0.3 }}>
            {done ? "COMPLETED" : failed ? "FAILED" : status === "running" ? "RUNNING" : "STOPPED"}
          </Text>
        </View>
      </Pressable>
      {open ? (
        <View className="gap-stack px-item pb-item">
          {args ? <Printed label="Given" text={args} /> : null}
          {output ? <Printed label="Returned" text={output} /> : null}
          {!args && !output ? (
            <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
              {done ? "Nothing came back." : "Still working."}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Printed({ label, text }: { label: string; text: string }) {
  return (
    <View className="gap-inline">
      <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
        {label}
      </Text>
      <Text selectable className="text-foreground" style={{ fontFamily: monoFont, fontSize: 13, lineHeight: 18 }}>
        {text}
      </Text>
    </View>
  );
}
