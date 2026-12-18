import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type ChatFiles, ChatFilesContext } from "@/components/chat/Attachments";
import { Message } from "@/components/chat/Message";
import type { ChatItem } from "@/components/chat/types";
import { EmptyState, HeaderActions } from "@/components/native";
import { SkeletonThread } from "@/components/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { api, explain, sendMessage } from "@/lib/agent/api";
import { deleteConversation, patchConversation, upsertConversation } from "@/lib/agent/conversations";
import type { MessageOut } from "@/lib/agent/types";
import { impact, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const NEW = "new";

function toItem(message: MessageOut): ChatItem {
  return {
    id: message.id,
    role: message.role === "user" ? "user" : "assistant",
    content: message.content,
    tools: message.tool_calls ?? [],
  };
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();

  const [title, setTitle] = useState(id === NEW ? "New chat" : "Chat");
  const [items, setItems] = useState<ChatItem[]>([]);
  const [load, setLoad] = useState<{ state: "loading" | "ready" } | { state: "error"; message: string }>({ state: id === NEW ? "ready" : "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<ChatFiles>({ loaded: false, byId: {} });

  // What the agent knows about this chat's images, recordings and documents.
  const loadFiles = useCallback((chatId: string) => {
    api.artifacts
      .list({ conversation_id: chatId, limit: 200 })
      .then((list) => setFiles({ loaded: true, byId: Object.fromEntries(list.map((file) => [file.id.toLowerCase(), file])) }))
      // Without the list, files are still shown from what each reply says about them.
      .catch(() => {});
  }, []);

  // A chat this screen created itself is already on screen: its new address must not reload it.
  const createdHere = useRef<string | null>(null);
  const reply = useRef<AbortController | null>(null);
  const input = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (id === NEW || id === createdHere.current) return;
    let current = true;
    setLoad({ state: "loading" });
    loadFiles(id);
    api.conversations
      .get(id)
      .then((chat) => {
        if (!current) return;
        setTitle(chat.title);
        setItems(chat.messages.filter((m) => m.role === "user" || m.role === "assistant" || m.role === "ai" || m.role === "human").map(toItem));
        setLoad({ state: "ready" });
      })
      .catch((e) => {
        if (current) setLoad({ state: "error", message: explain(e) });
      });
    return () => {
      current = false;
    };
  }, [id, attempt, loadFiles]);

  // Leaving the screen stops listening; the agent keeps the finished reply for the next visit.
  useEffect(() => () => reply.current?.abort(), []);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    impact();
    setDraft("");
    setSending(true);
    const stamp = Date.now();
    const questionId = `local-question-${stamp}`;
    const replyId = `local-reply-${stamp}`;
    setItems((all) => [
      ...all,
      { id: questionId, role: "user", content, tools: [] },
      { id: replyId, role: "assistant", content: "", tools: [], pending: true },
    ]);
    const patch = (change: (item: ChatItem) => ChatItem) => setItems((all) => all.map((item) => (item.id === replyId ? change(item) : item)));
    const controller = new AbortController();
    reply.current = controller;
    let ended = false;
    try {
      let chatId = id;
      if (chatId === NEW) {
        const chat = await api.conversations.create();
        chatId = chat.id;
        createdHere.current = chat.id;
        upsertConversation(chat);
        router.setParams({ id: chat.id });
      }
      const target = chatId;
      await sendMessage(
        target,
        content,
        {
          onToken: (piece) => patch((item) => ({ ...item, content: item.content + piece })),
          onToolStart: (tool) => patch((item) => ({ ...item, tools: [...item.tools.filter((t) => t.id !== tool.id), tool] })),
          onToolEnd: (toolId, output) =>
            patch((item) => ({ ...item, tools: item.tools.map((t) => (t.id === toolId ? { ...t, output, status: "completed" } : t)) })),
          onTitle: (next) => {
            setTitle(next);
            patchConversation(target, { title: next });
          },
          onDone: (final) => {
            ended = true;
            patch((item) => ({ ...item, content: final.content || item.content, tools: final.tool_calls ?? item.tools, pending: false }));
          },
          onAgentError: (detail) => {
            ended = true;
            patch((item) => ({ ...item, pending: false, error: detail ? `Your agent ran into a problem: ${detail}` : "Your agent ran into a problem." }));
          },
        },
        controller.signal,
      );
      if (!ended) {
        // Stopped by hand, or the line dropped mid-reply: keep what arrived.
        patch((item) => ({
          ...item,
          pending: false,
          tools: item.tools.map((t) => (t.status === "running" ? { ...t, status: "stopped" } : t)),
          error: controller.signal.aborted ? undefined : "The connection dropped before the reply finished.",
          retry: controller.signal.aborted ? undefined : { text: content, questionId },
        }));
      }
      patchConversation(target, { updated_at: new Date().toISOString() });
      loadFiles(target);
    } catch (e) {
      patch((item) => ({ ...item, pending: false, error: explain(e), retry: { text: content, questionId } }));
    } finally {
      reply.current = null;
      setSending(false);
    }
  };

  const retry = (failed: ChatItem) => {
    if (!failed.retry) return;
    const { text, questionId } = failed.retry;
    setItems((all) => all.filter((item) => item.id !== failed.id && item.id !== questionId));
    send(text);
  };

  const remove = () => {
    const undo = deleteConversation(id);
    if (router.canGoBack()) router.back();
    else router.replace("/");
    toast.show({ message: "Chat deleted", action: { label: "Undo", onPress: undo } });
  };

  // The list is drawn bottom-up, so the newest turn stays in view as it grows.
  const newestFirst = useMemo(() => [...items].reverse(), [items]);
  const canSend = draft.trim().length > 0 && load.state === "ready";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title,
          headerBackTitle: "Chats",
          headerShadowVisible: false,
          headerStyle: Platform.OS === "web" ? { backgroundColor: colors.background } : undefined,
        }}
      />
      {id !== NEW && !sending ? <HeaderActions actions={[{ icon: "trash", label: "Delete chat", onPress: remove }]} /> : null}

      {load.state === "loading" ? (
        <View className="flex-1" style={readable}>
          <SkeletonThread />
        </View>
      ) : load.state === "error" ? (
        <EmptyState title="This chat didn't load" description={load.message} action={{ label: "Try again", onPress: () => setAttempt((n) => n + 1) }} />
      ) : items.length === 0 ? (
        <Pressable accessible={false} className="flex-1 items-center justify-center gap-stack px-margin" onPress={() => input.current?.focus()}>
          <Text accessibilityRole="header" className="text-center text-foreground" style={{ fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.4 }}>
            Ask your agent
          </Text>
          <Text className="text-center text-muted-foreground" style={{ fontSize: 15, lineHeight: 20 }}>
            You'll see each step it takes as it works.
          </Text>
        </Pressable>
      ) : (
        <ChatFilesContext.Provider value={files}>
          <FlatList
            inverted
            data={newestFirst}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <Message item={item} onRetry={retry} />}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            contentContainerStyle={{ ...readable, paddingHorizontal: 16, paddingVertical: 16, gap: 12 }}
          />
        </ChatFilesContext.Provider>
      )}

      <View className="bg-background px-inset pt-stack" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
        <View className="flex-row items-end gap-stack" style={readable}>
          <TextInput
            ref={input}
            value={draft}
            onChangeText={setDraft}
            multiline
            rows={1}
            autoFocus={id === NEW}
            placeholder="Message your agent"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Message your agent"
            className="max-h-[140px] min-h-[48px] flex-1 rounded-card bg-input px-inset text-foreground"
            style={{ fontSize: 17, lineHeight: 22, paddingTop: 13, paddingBottom: 13 }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={sending ? "Stop the reply" : "Send"}
            accessibilityState={{ disabled: !sending && !canSend }}
            disabled={!sending && !canSend}
            onPress={() => {
              if (sending) {
                tick();
                reply.current?.abort();
              } else send(draft);
            }}
            className="h-[48px] w-[48px] items-center justify-center rounded-full active:opacity-80"
            style={{ backgroundColor: sending ? colors.secondary : canSend ? colors.primary : colors.input }}
          >
            {sending ? (
              <View className="h-[14px] w-[14px] rounded-[3px] bg-foreground" />
            ) : (
              <SymbolView
                {...symbolProps("arrow.up", { android: "arrow_upward", weight: "semibold" })}
                size={22}
                tintColor={canSend ? colors.primaryForeground : colors.mutedForeground}
              />
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
