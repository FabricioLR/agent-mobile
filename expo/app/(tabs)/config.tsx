import { useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { ScreenTitle } from "@/components/ScreenTitle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { api, explain } from "@/lib/agent/api";
import { saveServerUrl, useServer } from "@/lib/agent/config";
import { monoFont } from "@/lib/agent/format";
import type { HealthResponse } from "@/lib/agent/types";
import { normalizeServerUrl } from "@/lib/agent/url";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { keyboardScrollProps } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Health = { state: "none" } | { state: "loading" } | { state: "ready"; data: HealthResponse } | { state: "error"; message: string };

export default function ConfigScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const colors = useThemeColors();
  const toast = useToast();
  const { baseUrl, ready } = useServer();
  const [address, setAddress] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [health, setHealth] = useState<Health>({ state: "none" });
  const [refreshing, setRefreshing] = useState(false);

  // The saved address fills the field once it has been read.
  useEffect(() => {
    if (ready) setAddress(baseUrl ?? "");
  }, [ready, baseUrl]);

  const check = useCallback(async () => {
    if (!baseUrl) return setHealth({ state: "none" });
    setHealth((h) => (h.state === "ready" ? h : { state: "loading" }));
    try {
      setHealth({ state: "ready", data: await api.health() });
    } catch (e) {
      setHealth({ state: "error", message: explain(e) });
    }
  }, [baseUrl]);

  useFocusEffect(
    useCallback(() => {
      check();
    }, [check]),
  );

  const connect = async () => {
    const url = normalizeServerUrl(address);
    if (!url) return setFieldError("Enter the address your agent runs at, like agent.example.com.");
    setFieldError(null);
    setConnecting(true);
    try {
      const data = await api.health(url);
      await saveServerUrl(url);
      setAddress(url);
      setHealth({ state: "ready", data });
      success();
      toast.show({ message: `Connected to ${data.agent_name}`, symbol: "checkmark.circle.fill" });
    } catch {
      setFieldError("No agent answered at this address. Check it, and that this phone can reach it.");
    } finally {
      setConnecting(false);
    }
  };

  const forget = async () => {
    const previous = baseUrl;
    await saveServerUrl(null);
    setHealth({ state: "none" });
    setAddress("");
    toast.show({ message: "Address removed", action: previous ? { label: "Undo", onPress: () => void saveServerUrl(previous) } : undefined });
  };

  const refresh = async () => {
    setRefreshing(true);
    await check();
    setRefreshing(false);
  };

  const unchanged = baseUrl !== null && normalizeServerUrl(address) === baseUrl;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <ScrollView
        {...keyboardScrollProps}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={baseUrl ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.mutedForeground} /> : undefined}
        contentContainerStyle={{ ...readable, paddingTop: Platform.OS === "ios" ? 0 : insets.top, paddingBottom: clearance + 32 }}
      >
        <ScreenTitle title="Config" />

        <View className="gap-stack px-margin">
          <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
            Agent address
          </Text>
          <Input
            value={address}
            onChangeText={(text) => {
              setAddress(text);
              setFieldError(null);
            }}
            placeholder="agent.example.com"
            accessibilityLabel="Agent address"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            textContentType="URL"
            returnKeyType="go"
            onSubmitEditing={connect}
            editable={!connecting}
            style={{ fontSize: 17 }}
          />
          {fieldError ? (
            <Text accessibilityLiveRegion="polite" className="text-destructive" style={{ fontSize: 15, lineHeight: 20 }}>
              {fieldError}
            </Text>
          ) : null}
          <Button className="mt-inline min-h-[52px]" onPress={connect} disabled={connecting || !address.trim()} style={{ opacity: connecting || !address.trim() ? 0.5 : 1 }}>
            {connecting ? "Connecting…" : unchanged ? "Check again" : "Connect"}
          </Button>
        </View>

        {health.state === "loading" ? <StatusSkeleton /> : null}
        {health.state === "error" ? (
          <View className="mt-group gap-stack px-margin">
            <Text className="text-foreground" style={{ fontSize: 17, lineHeight: 22, fontWeight: "600" }}>
              Not connected
            </Text>
            <Text className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
              {health.message}
            </Text>
          </View>
        ) : null}
        {health.state === "ready" ? <Status data={health.data} /> : null}

        {baseUrl ? (
          <View className="mt-group px-margin">
            <Button variant="ghost" onPress={forget}>
              Remove this address
            </Button>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Status({ data }: { data: HealthResponse }) {
  const colors = useThemeColors();
  const healthy = data.status === "ok";
  const services = Object.entries(data.services ?? {});
  return (
    <>
      <View className="mt-group px-margin">
        <View className="flex-row items-center gap-item">
          <View className="h-[12px] w-[12px] rounded-full" style={{ backgroundColor: healthy ? colors.positive : colors.caution }} />
          <Text className="flex-1 text-foreground" style={{ fontSize: 22, lineHeight: 28, fontWeight: "700" }}>
            {data.agent_name}
          </Text>
        </View>
        <Text className="mt-inline text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
          {healthy ? "Running" : "Running, but something needs a look"}
        </Text>
      </View>

      <View className="mx-margin mt-inset rounded-card bg-card px-inset">
        <Fact label="Model" value={`${data.llm_provider} / ${data.llm_model}`} mono first />
        <Fact label="Memory search" value={`${data.embedding_provider} / ${data.embedding_model}`} mono />
        <Fact label="Time zone" value={data.timezone} />
      </View>

      {services.length ? (
        <>
          <Text className="mb-stack ml-margin mt-group text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
            Services
          </Text>
          <View className="mx-margin rounded-card bg-card px-inset">
            {services.map(([name, service], i) => (
              <View key={name} className={i ? "min-h-[52px] flex-row items-center gap-item border-t-hairline border-border py-stack" : "min-h-[52px] flex-row items-center gap-item py-stack"}>
                <SymbolView
                  {...(service.ok ? symbolProps("checkmark.circle.fill", { android: "check_circle" }) : symbolProps("exclamationmark.triangle.fill", { android: "warning" }))}
                  size={20}
                  tintColor={service.ok ? colors.positive : colors.caution}
                />
                <View className="flex-1">
                  <Text className="text-foreground" style={{ fontSize: 17, lineHeight: 22 }}>
                    {name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}
                  </Text>
                  {service.detail && !service.ok ? (
                    <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
                      {service.detail}
                    </Text>
                  ) : null}
                </View>
                <Text className="text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
                  {service.ok ? "Working" : "Down"}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

function Fact({ label, value, mono, first }: { label: string; value: string; mono?: boolean; first?: boolean }) {
  return (
    <View className={first ? "min-h-[52px] justify-center gap-inline py-stack" : "min-h-[52px] justify-center gap-inline border-t-hairline border-border py-stack"}>
      <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 18 }}>
        {label}
      </Text>
      <Text selectable className="text-foreground" style={mono ? { fontSize: 15, lineHeight: 20, fontFamily: monoFont } : { fontSize: 17, lineHeight: 22 }}>
        {value}
      </Text>
    </View>
  );
}

function StatusSkeleton() {
  return (
    <View accessibilityLabel="Checking your agent" accessibilityRole="progressbar" className="mt-group gap-inset px-margin">
      <View className="h-[24px] w-[55%] rounded-full bg-muted" />
      <View className="gap-item rounded-card bg-card p-inset">
        <View className="h-[14px] w-[70%] rounded-full bg-muted" />
        <View className="h-[14px] w-[58%] rounded-full bg-muted" />
        <View className="h-[14px] w-[40%] rounded-full bg-muted" />
      </View>
    </View>
  );
}
