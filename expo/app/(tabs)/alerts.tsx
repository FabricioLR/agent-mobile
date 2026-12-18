import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, Platform, Pressable, RefreshControl, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { plainText } from "@/components/chat/Markdown";
import { ScreenTitle } from "@/components/ScreenTitle";
import { SkeletonRows } from "@/components/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { deleteAlert, markAlertRead, markAllAlertsRead, refreshAlerts, useAlerts } from "@/lib/agent/alerts";
import { explain } from "@/lib/agent/api";
import { useServer } from "@/lib/agent/config";
import { timeAgo } from "@/lib/agent/format";
import type { NotificationOut } from "@/lib/agent/types";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

export default function AlertsScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const colors = useThemeColors();
  const toast = useToast();
  const { baseUrl, ready } = useServer();
  const { items, unread, status, error } = useAlerts();
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (baseUrl) refreshAlerts().catch(() => {});
    }, [baseUrl]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await refreshAlerts().catch(() => {});
    setRefreshing(false);
  };

  const readAll = () => {
    tick();
    markAllAlertsRead().catch((e) => toast.show({ message: explain(e) }));
  };

  const open = (alert: NotificationOut) => {
    markAlertRead(alert.id);
    if (alert.conversation_id) router.push(`/chat/${alert.conversation_id}`);
  };

  const remove = (alert: NotificationOut) => {
    const undo = deleteAlert(alert.id);
    toast.show({ message: "Alert deleted", action: { label: "Undo", onPress: undo } });
  };

  const waiting = !ready || (baseUrl !== null && (status === "idle" || status === "loading"));
  const empty = waiting ? (
    <SkeletonRows count={5} detail />
  ) : !baseUrl ? (
    <EmptyState
      title="Connect your agent"
      description="Reminders and finished scheduled work show up here."
      action={{ label: "Open Config", onPress: () => router.navigate("/config") }}
    />
  ) : status === "error" ? (
    <EmptyState title="Alerts didn't load" description={explain(error)} action={{ label: "Try again", onPress: refresh }} />
  ) : (
    <EmptyState title="Nothing new" description="Reminders and finished scheduled work show up here." />
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      data={baseUrl && status === "ready" ? items : []}
      keyExtractor={(item) => item.id}
      renderItem={({ item, index }) => <AlertRow alert={item} first={index === 0} onOpen={open} onDelete={remove} />}
      ListHeaderComponent={<ScreenTitle title="Alerts" action={unread > 0 ? { label: "Read all", onPress: readAll } : undefined} />}
      ListEmptyComponent={empty}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={baseUrl ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.mutedForeground} /> : undefined}
      contentContainerStyle={{ ...readable, flexGrow: 1, paddingTop: Platform.OS === "ios" ? 0 : insets.top, paddingBottom: clearance }}
    />
  );
}

interface AlertRowProps {
  alert: NotificationOut;
  first: boolean;
  onOpen: (alert: NotificationOut) => void;
  onDelete: (alert: NotificationOut) => void;
}

function AlertRow({ alert, first, onOpen, onDelete }: AlertRowProps) {
  const colors = useThemeColors();
  const unread = !alert.read_at;
  const reminder = /remind/i.test(alert.kind);
  return (
    <View className="flex-row items-stretch">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${unread ? "Unread. " : ""}${alert.title}. ${plainText(alert.body)}. ${timeAgo(alert.created_at)}`}
        accessibilityHint={alert.conversation_id ? "Opens the chat" : undefined}
        onPress={() => onOpen(alert)}
        className="min-h-[64px] flex-1 flex-row items-start gap-item pl-margin active:bg-secondary"
      >
        <View className="mt-item h-[40px] w-[40px] items-center justify-center rounded-full" style={{ backgroundColor: unread ? colors.primary : colors.secondary }}>
          <SymbolView
            {...(reminder ? symbolProps("bell.fill", { android: "notifications" }) : symbolProps("clock.fill", { android: "schedule" }))}
            size={20}
            tintColor={unread ? colors.primaryForeground : colors.mutedForeground}
          />
        </View>
        <View className={first ? "flex-1 gap-inline py-item" : "flex-1 gap-inline border-t-hairline border-border py-item"}>
          <View className="flex-row items-baseline gap-stack">
            <Text className="flex-1 text-foreground" style={{ fontSize: 17, lineHeight: 22, fontWeight: unread ? "600" : "400" }}>
              {alert.title}
            </Text>
            <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18, fontVariant: ["tabular-nums"] }}>
              {timeAgo(alert.created_at)}
            </Text>
          </View>
          {alert.body ? (
            <Text numberOfLines={3} className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
              {plainText(alert.body)}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete alert: ${alert.title}`}
        onPress={() => onDelete(alert)}
        className="min-h-[44px] min-w-[52px] items-center justify-center active:opacity-60"
      >
        <SymbolView {...symbolProps("xmark", { android: "close" })} size={16} tintColor={colors.mutedForeground} />
      </Pressable>
    </View>
  );
}
