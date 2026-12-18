import { Pressable, Text, View } from "react-native";

import { useThemeColors } from "@/lib/theme";

interface ScreenTitleProps {
  title: string;
  /** One text action at the trailing end, such as "Read all". */
  action?: { label: string; onPress: () => void };
}

/** The large title at the top of a tab's own screen. */
export function ScreenTitle({ title, action }: ScreenTitleProps) {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-end px-margin pb-item pt-stack">
      <Text accessibilityRole="header" className="flex-1 text-foreground" style={{ fontSize: 34, lineHeight: 41, fontWeight: "700", letterSpacing: -0.6 }}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8} className="min-h-[44px] justify-center active:opacity-60">
          <Text style={{ fontSize: 17, lineHeight: 22, color: colors.accentText }}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
