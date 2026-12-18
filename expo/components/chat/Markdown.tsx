import { Fragment, type ReactNode } from "react";
import { Linking, Text, View } from "react-native";

import { monoFont } from "@/lib/agent/format";

type Block =
  | { kind: "text"; text: string }
  | { kind: "heading"; text: string; level: number }
  | { kind: "item"; text: string; marker: string }
  | { kind: "code"; text: string }
  | { kind: "rule" };

function toBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let code: string[] | null = null;
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "text", text: paragraph.join("\n") });
    paragraph = [];
  };
  for (const line of source.replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) {
      if (code) {
        blocks.push({ kind: "code", text: code.join("\n") });
        code = null;
      } else {
        flush();
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      blocks.push({ kind: "rule" });
    } else if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
    } else if (item) {
      flush();
      blocks.push({ kind: "item", marker: /\d/.test(item[1]) ? item[1].replace(")", ".") : "•", text: item[2] });
    } else if (!line.trim()) {
      flush();
    } else {
      paragraph.push(line);
    }
  }
  flush();
  // A reply still being written can end inside a code block.
  if (code) blocks.push({ kind: "code", text: code.join("\n") });
  return blocks;
}

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <Text key={i} className="bg-secondary text-foreground" style={{ fontFamily: monoFont, fontSize: 15 }}>
          {part.slice(1, -1)}
        </Text>
      );
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return (
        <Text key={i} style={{ fontWeight: "600" }}>
          {part.slice(2, -2)}
        </Text>
      );
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return (
        <Text key={i} style={{ fontStyle: "italic" }}>
          {part.slice(1, -1)}
        </Text>
      );
    const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
    if (link)
      return (
        <Text key={i} accessibilityRole="link" className="text-foreground underline" onPress={() => Linking.openURL(link[2]).catch(() => {})}>
          {link[1]}
        </Text>
      );
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** The agent's reply as written text: paragraphs, headings, lists, code and links. */
export function Markdown({ children }: { children: string }) {
  return (
    <View className="gap-stack">
      {toBlocks(children).map((block, i) => {
        if (block.kind === "code")
          return (
            <View key={i} className="rounded-control bg-background p-item">
              <Text selectable className="text-foreground" style={{ fontFamily: monoFont, fontSize: 13, lineHeight: 19 }}>
                {block.text}
              </Text>
            </View>
          );
        if (block.kind === "rule") return <View key={i} className="my-inline h-hairline bg-border" />;
        if (block.kind === "heading")
          return (
            <Text key={i} selectable accessibilityRole="header" className="text-foreground" style={{ fontSize: block.level <= 2 ? 22 : 17, lineHeight: block.level <= 2 ? 28 : 22, fontWeight: "700" }}>
              {inline(block.text)}
            </Text>
          );
        if (block.kind === "item")
          return (
            <View key={i} className="flex-row gap-stack">
              <Text className="text-muted-foreground" style={{ fontSize: 17, lineHeight: 24, minWidth: 14, fontVariant: ["tabular-nums"] }}>
                {block.marker}
              </Text>
              <Text selectable className="flex-1 text-foreground" style={{ fontSize: 17, lineHeight: 24 }}>
                {inline(block.text)}
              </Text>
            </View>
          );
        return (
          <Text key={i} selectable className="text-foreground" style={{ fontSize: 17, lineHeight: 24 }}>
            {inline(block.text)}
          </Text>
        );
      })}
    </View>
  );
}

/** A reply as one plain line or two, for a list row: the marks of formatting removed. */
export function plainText(source: string): string {
  return source
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s*(#{1,6}|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/[`*_]{1,3}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
