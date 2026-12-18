import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { createContext, useContext, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from "react-native";

import { api } from "@/lib/agent/api";
import { type ArtifactRef, describeArtifact, formatBytes, formatSeconds } from "@/lib/agent/artifacts";
import { monoFont } from "@/lib/agent/format";
import type { ArtifactOut } from "@/lib/agent/types";
import { ExpoAudio } from "@/lib/audio";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { hairline, useThemeColors } from "@/lib/theme";

/** The agent's own records of the files made in the chat on screen. */
export interface ChatFiles {
  /** False until the agent has answered which files this chat has. */
  loaded: boolean;
  byId: Record<string, ArtifactOut>;
}

export const ChatFilesContext = createContext<ChatFiles>({ loaded: false, byId: {} });

type Described = ReturnType<typeof describeArtifact>;

/** The files a reply made, each shown as what it is: a picture, a player, a document. */
export function Attachments({ refs }: { refs: ArtifactRef[] }) {
  const files = useContext(ChatFilesContext);
  if (!refs.length) return null;
  return (
    <View className="gap-stack">
      {refs.map((ref) => {
        const record = files.byId[ref.id];
        const file = describeArtifact(ref, record);
        // Nothing says yet what this file is: hold its place until the agent's list arrives.
        if (!record && !file.mime && !file.filename) {
          return files.loaded ? <Gone key={ref.id} /> : <View key={ref.id} accessibilityLabel="Loading file" className="h-[64px] rounded-control bg-muted" />;
        }
        if (files.loaded && !record && !ref.mime) return <Gone key={ref.id} />;
        if (file.type === "image") return <ImageAttachment key={ref.id} file={file} />;
        if (file.type === "audio") return <AudioAttachment key={ref.id} file={file} />;
        if (file.type === "text") return <DocumentAttachment key={ref.id} file={file} />;
        return <FileAttachment key={ref.id} file={file} />;
      })}
    </View>
  );
}

function Gone() {
  return (
    <View className="min-h-[44px] justify-center rounded-control bg-background px-item">
      <Text className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
        This file is no longer on your agent.
      </Text>
    </View>
  );
}

function open(file: Described) {
  router.push({ pathname: "/artifact/[id]", params: { id: file.id, name: file.filename ?? "", type: file.type } });
}

function ImageAttachment({ file }: { file: Described }) {
  const colors = useThemeColors();
  const [ratio, setRatio] = useState(4 / 3);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const label = file.prompt || file.filename || "Image";
  if (state === "error") {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Image didn't load. Try again"
        onPress={() => {
          setState("loading");
          setAttempt((n) => n + 1);
        }}
        className="min-h-[64px] flex-row items-center gap-item rounded-control bg-background px-item active:opacity-70"
      >
        <SymbolView {...symbolProps("photo", { android: "image" })} size={22} tintColor={colors.mutedForeground} />
        <Text className="flex-1 text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
          This image didn't load. Tap to try again.
        </Text>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Image: ${label}`} accessibilityHint="Opens the image" onPress={() => open(file)} className="active:opacity-80">
      <View className="overflow-hidden rounded-control bg-muted" style={{ aspectRatio: Math.min(Math.max(ratio, 0.6), 2.4), borderWidth: hairline, borderColor: colors.border }}>
        <Image
          key={attempt}
          source={{ uri: api.artifacts.fileUrl(file.id) }}
          style={{ flex: 1 }}
          contentFit="cover"
          transition={200}
          onLoad={(e) => {
            if (e.source.width > 0 && e.source.height > 0) setRatio(e.source.width / e.source.height);
            setState("ready");
          }}
          onError={() => setState("error")}
        />
      </View>
    </Pressable>
  );
}

// Only one recording plays at a time: starting one pauses the one before.
let pauseCurrent: (() => void) | null = null;

function AudioAttachment({ file }: { file: Described }) {
  const [started, setStarted] = useState(false);
  const caption = file.prompt || file.filename || "Recording";
  if (!ExpoAudio) {
    return (
      <View className="gap-inline rounded-control bg-background p-item">
        <Text numberOfLines={1} className="text-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
          {caption}
        </Text>
        <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
          Playing recordings needs the latest version of this app.
        </Text>
      </View>
    );
  }
  if (!started) {
    return <PlayerRow caption={caption} playing={false} loading={false} position={0} duration={file.seconds ?? 0} onToggle={() => setStarted(true)} />;
  }
  return <LivePlayer file={file} caption={caption} />;
}

function LivePlayer({ file, caption }: { file: Described; caption: string }) {
  const audio = ExpoAudio!;
  const player = audio.useAudioPlayer(api.artifacts.fileUrl(file.id), { updateInterval: 100 });
  const status = audio.useAudioPlayerStatus(player);
  const pause = () => {
    try {
      player.pause();
    } catch {
      // The player is already gone with its screen.
    }
  };
  const play = () => {
    if (pauseCurrent && pauseCurrent !== pause) pauseCurrent();
    pauseCurrent = pause;
    player.play();
  };

  // The first tap is what created this player, so it starts by itself.
  useEffect(() => {
    if (Platform.OS !== "web") audio.setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    play();
    return () => {
      if (pauseCurrent === pause) pauseCurrent = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  // At the end it goes back to the start, ready to be played again.
  useEffect(() => {
    if (!status.didJustFinish) return;
    pause();
    player.seekTo(0).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish]);

  const duration = status.duration > 0 ? status.duration : (file.seconds ?? 0);
  return (
    <PlayerRow
      caption={caption}
      playing={status.playing}
      loading={!status.isLoaded || (status.isBuffering && !status.playing)}
      position={status.currentTime}
      duration={duration}
      onToggle={() => (status.playing ? pause() : play())}
      onSeek={duration > 0 ? (share) => void player.seekTo(share * duration).catch(() => {}) : undefined}
    />
  );
}

interface PlayerRowProps {
  caption: string;
  playing: boolean;
  loading: boolean;
  position: number;
  duration: number;
  onToggle: () => void;
  /** Jump to a share of the recording, 0 to 1. */
  onSeek?: (share: number) => void;
}

function PlayerRow({ caption, playing, loading, position, duration, onToggle, onSeek }: PlayerRowProps) {
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);
  const share = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
  return (
    <View className="flex-row items-center gap-item rounded-control bg-background p-item">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? `Pause: ${caption}` : `Play: ${caption}`}
        onPress={() => {
          tick();
          onToggle();
        }}
        className="h-[48px] w-[48px] items-center justify-center rounded-full bg-primary active:opacity-80"
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.primaryForeground} />
        ) : playing ? (
          <View className="flex-row gap-[5px]">
            <View className="h-[16px] w-[5px] rounded-[2px] bg-primary-foreground" />
            <View className="h-[16px] w-[5px] rounded-[2px] bg-primary-foreground" />
          </View>
        ) : (
          // A triangle set a little right of centre, where a play mark looks centred.
          <View style={{ marginLeft: 4, borderLeftWidth: 15, borderTopWidth: 9, borderBottomWidth: 9, borderLeftColor: colors.primaryForeground, borderTopColor: "transparent", borderBottomColor: "transparent" }} />
        )}
      </Pressable>
      <View className="flex-1">
        <Text numberOfLines={1} className="text-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
          {caption}
        </Text>
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel="Position in the recording"
          accessibilityValue={{ text: `${formatSeconds(position)} of ${formatSeconds(duration)}` }}
          disabled={!onSeek}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onPress={(e) => {
            if (onSeek && width > 0) onSeek(Math.min(1, Math.max(0, e.nativeEvent.locationX / width)));
          }}
          className="h-[24px] justify-center"
          hitSlop={{ top: 10, bottom: 10 }}
        >
          <View className="h-[4px] overflow-hidden rounded-full bg-muted">
            <View className="h-[4px] rounded-full" style={{ width: `${share * 100}%`, backgroundColor: colors.accentText }} />
          </View>
        </Pressable>
        <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18, fontVariant: ["tabular-nums"] }}>
          {duration > 0 ? `${formatSeconds(position)} / ${formatSeconds(duration)}` : formatSeconds(position)}
        </Text>
      </View>
    </View>
  );
}

const PREVIEW_LIMIT = 300 * 1024;

function DocumentAttachment({ file }: { file: Described }) {
  const colors = useThemeColors();
  const [preview, setPreview] = useState<string | null>(null);
  const small = file.sizeBytes === undefined || file.sizeBytes <= PREVIEW_LIMIT;

  useEffect(() => {
    if (!small) return;
    let current = true;
    api.artifacts
      .text(file.id)
      .then((text) => {
        if (current) setPreview(text.trim().split("\n").slice(0, 6).join("\n").slice(0, 600));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [file.id, small]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${file.filename ?? "Document"}${file.sizeBytes ? `, ${formatBytes(file.sizeBytes)}` : ""}`}
      accessibilityHint="Opens the document"
      onPress={() => open(file)}
      className="gap-stack rounded-control bg-background p-item active:opacity-70"
    >
      <View className="min-h-[44px] flex-row items-center gap-item">
        <SymbolView {...symbolProps("doc.text")} size={24} tintColor={colors.mutedForeground} />
        <View className="flex-1">
          <Text numberOfLines={1} className="text-foreground" style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>
            {file.filename ?? "Document"}
          </Text>
          <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
            {formatBytes(file.sizeBytes) || "Text document"}
          </Text>
        </View>
        <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={colors.mutedForeground} />
      </View>
      {preview ? (
        <Text numberOfLines={6} className="text-muted-foreground" style={{ fontFamily: monoFont, fontSize: 13, lineHeight: 18 }}>
          {preview}
        </Text>
      ) : null}
    </Pressable>
  );
}

function FileAttachment({ file }: { file: Described }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${file.filename ?? "File"}${file.sizeBytes ? `, ${formatBytes(file.sizeBytes)}` : ""}`}
      accessibilityHint="Opens the file in your browser"
      onPress={() => Linking.openURL(api.artifacts.downloadUrl(file.id)).catch(() => {})}
      className="min-h-[64px] flex-row items-center gap-item rounded-control bg-background px-item active:opacity-70"
    >
      <SymbolView {...symbolProps("doc", { android: "draft" })} size={24} tintColor={colors.mutedForeground} />
      <View className="flex-1">
        <Text numberOfLines={1} className="text-foreground" style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>
          {file.filename ?? "File"}
        </Text>
        <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
          {formatBytes(file.sizeBytes) || "Opens in your browser"}
        </Text>
      </View>
      <SymbolView {...symbolProps("square.and.arrow.down")} size={18} tintColor={colors.mutedForeground} />
    </Pressable>
  );
}
