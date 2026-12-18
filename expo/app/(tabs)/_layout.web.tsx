import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { TAB_ACTION_ROUTE } from "@/components/tab-action";
import { useAlerts } from "@/lib/agent/alerts";
import { tabAction, tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

export default function TabsLayout() {
  const colors = useThemeColors();
  const { unread } = useAlerts();
  return (
    <Tabs
      screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accentText }}
      tabBar={(props) => <FloatingTabBar {...props} action={tabAction} />}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarBadge: tab.name === "alerts" && unread > 0 ? unread : undefined,
            tabBarIcon: ({ color, size }) => <SymbolView name={{ web: tab.md }} tintColor={color} size={size} />,
          }}
        />
      ))}
      <Tabs.Screen name={TAB_ACTION_ROUTE} options={{ href: null }} />
    </Tabs>
  );
}
