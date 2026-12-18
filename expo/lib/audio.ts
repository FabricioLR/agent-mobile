import { requireOptionalNativeModule } from "expo";
import type * as AudioModule from "expo-audio";
import { Platform } from "react-native";

/** Sound playback; null on an installed app that was built before playback was added. */
export const ExpoAudio: typeof AudioModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExpoAudio") ? require("expo-audio") : null;
