import { NativeTabs } from "expo-router/native-tabs";

import { usePlatformTabsOptions } from "@/components/native";
import { tabActionTrigger } from "@/components/tab-action-trigger";
import { useAlerts } from "@/lib/agent/alerts";
import { tabAction, tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

export default function TabsLayout() {
  const platform = usePlatformTabsOptions();
  const colors = useThemeColors();
  const { unread } = useAlerts();
  return (
    <NativeTabs {...platform} tintColor={colors.accentText} labelVisibilityMode="labeled">
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
          {tab.name === "alerts" && unread > 0 ? <NativeTabs.Trigger.Badge>{String(unread)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
      {tabActionTrigger(tabAction)}
    </NativeTabs>
  );
}
