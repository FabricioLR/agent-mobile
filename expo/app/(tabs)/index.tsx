import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, Platform, Pressable, RefreshControl, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { ScreenTitle } from "@/components/ScreenTitle";
import { SkeletonRows } from "@/components/Skeleton";
import { TabActionFab } from "@/components/tab-action";
import { explain } from "@/lib/agent/api";
import { useServer } from "@/lib/agent/config";
import { refreshConversations, useConversations } from "@/lib/agent/conversations";
import { timeAgo } from "@/lib/agent/format";
import type { ConversationOut } from "@/lib/agent/types";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { NEW_CHAT, tabAction } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const colors = useThemeColors();
  const { baseUrl, ready } = useServer();
  const { items, status, error } = useConversations();
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (baseUrl) refreshConversations().catch(() => {});
    }, [baseUrl]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await refreshConversations().catch(() => {});
    setRefreshing(false);
  };

  const waiting = !ready || (baseUrl !== null && (status === "idle" || status === "loading"));
  const empty = waiting ? (
    <SkeletonRows />
  ) : !baseUrl ? (
    <EmptyState
      title="Connect your agent"
      description="Add its address once and your chats show up here."
      action={{ label: "Open Config", onPress: () => router.navigate("/config") }}
    />
  ) : status === "error" ? (
    <EmptyState title="Chats didn't load" description={explain(error)} action={{ label: "Try again", onPress: refresh }} />
  ) : (
    <EmptyState
      title="No chats yet"
      description="Ask your agent something to start one."
      action={{ label: "New chat", onPress: () => router.push(NEW_CHAT) }}
    />
  );

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={baseUrl && status === "ready" ? items : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => <ChatRow chat={item} first={index === 0} />}
        ListHeaderComponent={<ScreenTitle title="Chats" />}
        ListEmptyComponent={empty}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={baseUrl ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.mutedForeground} /> : undefined}
        contentContainerStyle={{
          ...readable,
          flexGrow: 1,
          paddingTop: Platform.OS === "ios" ? 0 : insets.top,
          // Android's New chat button floats over the last rows; they get room to scroll clear of it.
          paddingBottom: clearance + (Platform.OS === "android" ? 88 : 0),
        }}
      />
      <TabActionFab action={tabAction} />
    </View>
  );
}

function ChatRow({ chat, first }: { chat: ConversationOut; first: boolean }) {
  const colors = useThemeColors();
  // A chat the agent started itself (a schedule, a reminder) is marked as its own work.
  const byAgent = chat.source !== "" && !/^(web|chat|user|api|app|mobile)$/i.test(chat.source);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${chat.title}, ${timeAgo(chat.updated_at)}`}
      onPress={() => router.push(`/chat/${chat.id}`)}
      className="min-h-[64px] flex-row items-center gap-item pl-margin active:bg-secondary"
    >
      <View className="h-[40px] w-[40px] items-center justify-center rounded-full bg-secondary">
        <SymbolView
          {...(byAgent ? symbolProps("clock", { android: "schedule" }) : symbolProps("bubble.left", { android: "chat_bubble" }))}
          size={20}
          tintColor={colors.mutedForeground}
        />
      </View>
      <View className={first ? "min-h-[64px] flex-1 flex-row items-center gap-item pr-margin" : "min-h-[64px] flex-1 flex-row items-center gap-item border-t-hairline border-border pr-margin"}>
        <View className="flex-1 py-stack">
          <Text numberOfLines={2} className="text-foreground" style={{ fontSize: 17, lineHeight: 22 }}>
            {chat.title}
          </Text>
        </View>
        <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18, fontVariant: ["tabular-nums"] }}>
          {timeAgo(chat.updated_at)}
        </Text>
      </View>
    </Pressable>
  );
}
