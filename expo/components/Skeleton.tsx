import { View } from "react-native";

const WIDTHS = ["72%", "54%", "83%", "46%", "66%", "58%"] as const;

/** Rows in the shape of a list that is still on its way. */
export function SkeletonRows({ count = 6, detail = false }: { count?: number; detail?: boolean }) {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar" className="px-margin">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="min-h-[64px] flex-row items-center gap-item">
          <View className="h-[40px] w-[40px] rounded-full bg-muted" />
          <View className="flex-1 gap-stack">
            <View className="h-[14px] rounded-full bg-muted" style={{ width: WIDTHS[i % WIDTHS.length] }} />
            {detail ? <View className="h-[12px] rounded-full bg-muted opacity-60" style={{ width: WIDTHS[(i + 3) % WIDTHS.length] }} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** A thread that is still on its way: a question, then an answer. */
export function SkeletonThread() {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar" className="gap-inset px-margin pt-inset">
      <View className="h-[52px] w-[70%] self-end rounded-card bg-muted" />
      <View className="gap-stack rounded-card bg-card p-inset">
        <View className="h-[14px] w-[88%] rounded-full bg-muted" />
        <View className="h-[14px] w-[76%] rounded-full bg-muted" />
        <View className="h-[14px] w-[52%] rounded-full bg-muted" />
      </View>
    </View>
  );
}
