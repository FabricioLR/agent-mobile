// Globals React Native sets up at launch that its types leave out. Only the native type check reads this file.
declare const performance: { now(): number };
declare function queueMicrotask(callback: () => void): void;
// Built into the phone's JavaScript engine (Expo's own streams in expo/src/winter use it): bytes of a streamed reply into text.
declare class TextDecoder {
  constructor(label?: string);
  decode(input?: Uint8Array, options?: { stream?: boolean }): string;
}
