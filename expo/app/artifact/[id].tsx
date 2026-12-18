import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Markdown } from "@/components/chat/Markdown";
import { EmptyState, HeaderActions } from "@/components/native";
import { api, explain } from "@/lib/agent/api";
import { monoFont } from "@/lib/agent/format";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

/** One file the agent made, at full size: a picture to look at closely or a document to read. */
export default function ArtifactScreen() {
  const { id, name, type } = useLocalSearchParams<{ id: string; name?: string; type?: string }>();
  const colors = useThemeColors();
  const title = name || (type === "image" ? "Image" : "Document");
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title,
          headerBackTitle: "Chat",
          headerShadowVisible: false,
          headerStyle: Platform.OS === "web" ? { backgroundColor: colors.background } : undefined,
        }}
      />
      <HeaderActions
        actions={[{ icon: "square.and.arrow.down", label: "Download", onPress: () => void Linking.openURL(api.artifacts.downloadUrl(id)).catch(() => {}) }]}
      />
      {type === "image" ? <ImageView id={id} label={title} /> : <TextView id={id} markdown={/\.(md|markdown)$/i.test(name ?? "")} />}
    </View>
  );
}

function ImageView({ id, label }: { id: string; label: string }) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  if (failed) {
    return (
      <EmptyState
        title="This image didn't load"
        description="Check your connection to your agent."
        action={{
          label: "Try again",
          onPress: () => {
            setFailed(false);
            setAttempt((n) => n + 1);
          },
        }}
      />
    );
  }
  return (
    // Pinch to look closer on iPhone; Android and the web show the whole picture.
    <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent bouncesZoom contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }}>
      <Image
        key={attempt}
        accessibilityLabel={label}
        source={{ uri: api.artifacts.fileUrl(id) }}
        style={{ flex: 1, minHeight: 320 }}
        contentFit="contain"
        transition={200}
        onError={() => setFailed(true)}
      />
    </ScrollView>
  );
}

function TextView({ id, markdown }: { id: string; markdown: boolean }) {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<{ status: "loading" } | { status: "ready"; text: string } | { status: "error"; message: string }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    api.artifacts
      .text(id)
      .then((text) => {
        if (current) setState({ status: "ready", text });
      })
      .catch((e) => {
        if (current) setState({ status: "error", message: explain(e) });
      });
    return () => {
      current = false;
    };
  }, [id, attempt]);

  if (state.status === "error") {
    return <EmptyState title="This document didn't load" description={state.message} action={{ label: "Try again", onPress: () => setAttempt((n) => n + 1) }} />;
  }
  if (state.status === "loading") {
    return (
      <View accessibilityLabel="Loading" accessibilityRole="progressbar" className="gap-item p-margin" style={readable}>
        {["92%", "78%", "86%", "54%", "81%", "66%"].map((width, i) => (
          <View key={i} className="h-[14px] rounded-full bg-muted" style={{ width: width as `${number}%` }} />
        ))}
      </View>
    );
  }
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: 20, paddingBottom: 20 + insets.bottom }}>
      {!state.text.trim() ? (
        <Text className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
          This document is empty.
        </Text>
      ) : markdown ? (
        <Markdown>{state.text}</Markdown>
      ) : (
        <Text selectable className="text-foreground" style={{ fontFamily: monoFont, fontSize: 14, lineHeight: 21 }}>
          {state.text}
        </Text>
      )}
    </ScrollView>
  );
}
