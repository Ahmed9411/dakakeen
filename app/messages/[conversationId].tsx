import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import {
  getConversation,
  getMessages,
  sendMessage as sendMessageApi,
  sendImageMessage as sendImageMessageApi,
  markConversationSeen,
  markDelivered,
  counterpartProfile,
} from '../../src/services/messaging';
import type { Conversation, Message } from '../../src/types';

const QUICK_REPLIES = [
  'Is this available?',
  'Best price?',
  'Can you deliver?',
];

const SCREEN_WIDTH = Dimensions.get('window').width;
const BUBBLE_IMAGE_WIDTH = Math.min(SCREEN_WIDTH * 0.62, 240);

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatScreen() {
  const { user } = useAuth();
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // Local URI of an image the user picked but hasn't sent yet. When set,
  // a preview tile renders above the input bar with a remove button.
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  // Full-screen viewer for tap-to-zoom on already-sent images.
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  const listRef = useRef<FlatList<Message>>(null);

  // Mark as seen when this screen mounts and any time the message list
  // changes while we're focused — keeps the inbox badge accurate.
  const markSeen = useCallback(() => {
    if (conversationId) markConversationSeen(conversationId);
  }, [conversationId]);

  // Initial load — conversation header + messages.
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      const [{ data: convData, error: convErr }, { data: msgData, error: msgErr }] = await Promise.all([
        getConversation(conversationId),
        getMessages(conversationId, 200),
      ]);
      if (cancelled) return;
      // Show a clear error instead of an indefinite loading spinner if
      // the conversation isn't readable (RLS) or doesn't exist.
      if (!convData) {
        const msg =
          (convErr as any)?.message ??
          (msgErr as any)?.message ??
          'Conversation not found or you don’t have access to it.';
        setLoadError(msg);
        setLoading(false);
        return;
      }
      setConversation(convData);
      setMessages(msgData);
      setLoading(false);
      markSeen();
    })();
    return () => { cancelled = true; };
  }, [conversationId, markSeen]);

  // Realtime — INSERTs add messages, UPDATEs flip delivered/seen flags
  // so the sender's bubble shows the new tick state without a refetch.
  useEffect(() => {
    if (!isSupabaseConfigured || !conversationId || !user?.id) return;
    const channel = supabase
      .channel(`chat-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        payload => {
          const msg = payload.new as Message;
          setMessages(prev => {
            // Skip if we already have it (e.g. the sender's optimistic-by-RPC).
            if (prev.some(m => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          // Recipient ack: mark as delivered, and as seen since the screen
          // is open. Sender's client will pick up the UPDATE event below.
          if (msg.sender_id !== user.id) {
            markDelivered([msg.id]);
            markSeen();
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        payload => {
          const updated = payload.new as Message;
          setMessages(prev => prev.map(m => (m.id === updated.id ? { ...m, ...updated } : m)));
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [conversationId, user?.id, markSeen]);

  // Lets the user pick a photo from their library. The picked URI sits
  // in `pendingImage` until they tap Send — that way they can review or
  // remove it, and add an optional caption first.
  const pickImage = useCallback(async () => {
    if (sending) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photo access to attach images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as const,
      quality: 0.85,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets[0]) {
      setPendingImage(result.assets[0].uri);
    }
  }, [sending]);

  const handleSend = useCallback(async (overrideBody?: string) => {
    if (!conversationId || !user?.id || sending) return;
    const body = (overrideBody ?? draft).trim();
    const hasImage = !!pendingImage;
    if (!body && !hasImage) return;

    setSending(true);

    // Image messages send body as caption (optional). Text messages
    // require body. Drafts are cleared up front so the input is
    // responsive; restored below if the request fails.
    setDraft('');
    const localPending = pendingImage;
    setPendingImage(null);

    const { data, error } = hasImage
      ? await sendImageMessageApi(conversationId, user.id, localPending!, body)
      : await sendMessageApi(conversationId, user.id, body);

    setSending(false);

    if (error) {
      const msg = (error as any)?.message ?? 'Could not send the message.';
      console.warn('[chat] send failed:', error);
      // Restore the user's draft + pending image so nothing is lost.
      setDraft(body);
      if (localPending) setPendingImage(localPending);
      Alert.alert('Send failed', msg);
      return;
    }
    if (data) {
      setMessages(prev => (prev.some(m => m.id === data.id) ? prev : [...prev, data]));
    }
  }, [draft, pendingImage, conversationId, user?.id, sending]);

  const other = conversation && user ? counterpartProfile(conversation, user.id) : null;
  const showQuickReplies = messages.length === 0 && !loading;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <SafeAreaView style={styles.root} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          {other?.avatar_url ? (
            <Image source={{ uri: other.avatar_url }} style={styles.headerAvatar} />
          ) : (
            <View style={[styles.headerAvatar, styles.headerAvatarPh]}>
              <Text style={styles.headerInitials}>
                {(other?.full_name ?? 'U').split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase()}
              </Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.headerName} numberOfLines={1}>
              {other?.full_name ?? 'Loading…'}
            </Text>
            {conversation?.product?.name && (
              <Text style={styles.headerSub} numberOfLines={1}>
                About: {conversation.product.name}
              </Text>
            )}
          </View>
          {conversation?.product?.id && (
            <TouchableOpacity
              onPress={() => router.push(`/product/${conversation.product!.id}`)}
              style={styles.headerProductBtn}
            >
              <Ionicons name="cube-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Messages */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : loadError ? (
          <View style={styles.center}>
            <Ionicons name="lock-closed-outline" size={48} color={colors.error} />
            <Text style={styles.errorTitle}>Can’t open this chat</Text>
            <Text style={styles.errorBody}>{loadError}</Text>
            <TouchableOpacity
              style={styles.errorBtn}
              onPress={() => router.replace('/messages')}
            >
              <Text style={styles.errorBtnText}>Back to inbox</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={m => m.id}
            contentContainerStyle={styles.messagesContent}
            // Keep newest at the bottom and stick the scroll there.
            onContentSizeChange={() => {
              if (messages.length > 0) listRef.current?.scrollToEnd({ animated: true });
            }}
            onLayout={() => {
              if (messages.length > 0) listRef.current?.scrollToEnd({ animated: false });
            }}
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <Ionicons name="chatbubbles-outline" size={42} color={colors.border} />
                <Text style={styles.emptyChatTitle}>Say hello 👋</Text>
                <Text style={styles.emptyChatSub}>
                  Tap a quick reply below or type your own message.
                </Text>
              </View>
            }
            renderItem={({ item, index }) => {
              const isMine = item.sender_id === user?.id;
              const prev = messages[index - 1];
              // Group consecutive messages from the same sender within 5 min.
              const grouped =
                prev &&
                prev.sender_id === item.sender_id &&
                new Date(item.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000;
              const status: 'sent' | 'delivered' | 'seen' =
                item.seen_at ? 'seen' : item.delivered_at ? 'delivered' : 'sent';

              const isImage = item.message_type === 'image' && !!item.image_url;

              return (
                <View
                  style={[
                    styles.bubbleRow,
                    isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs,
                    grouped && styles.bubbleRowGrouped,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      isMine ? styles.bubbleMine : styles.bubbleTheirs,
                      isImage && styles.bubbleImage,
                    ]}
                  >
                    {isImage && (
                      <Pressable
                        onPress={() => setViewerUrl(item.image_url!)}
                        style={styles.bubbleImageWrap}
                      >
                        <Image
                          source={{ uri: item.image_url! }}
                          style={styles.bubbleImageImg}
                          resizeMode="cover"
                        />
                      </Pressable>
                    )}
                    {!!item.body && (
                      <Text
                        style={[
                          isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs,
                          isImage && styles.bubbleCaption,
                        ]}
                      >
                        {item.body}
                      </Text>
                    )}
                    <View style={styles.bubbleMeta}>
                      <Text
                        style={[
                          styles.bubbleTime,
                          isMine ? styles.bubbleTimeMine : styles.bubbleTimeTheirs,
                        ]}
                      >
                        {formatTime(item.created_at)}
                      </Text>
                      {isMine && <StatusTicks status={status} />}
                    </View>
                  </View>
                </View>
              );
            }}
          />
        )}

        {/* Quick replies — only on an empty chat */}
        {showQuickReplies && (
          <View style={styles.quickReplies}>
            {QUICK_REPLIES.map(q => (
              <TouchableOpacity
                key={q}
                style={styles.quickReply}
                onPress={() => handleSend(q)}
                activeOpacity={0.85}
              >
                <Text style={styles.quickReplyText}>{q}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Pending image preview — sits above the input bar so the user
            can review and remove before sending, with optional caption. */}
        {pendingImage && (
          <View style={styles.previewTile}>
            <Image source={{ uri: pendingImage }} style={styles.previewImg} />
            <View style={styles.previewBody}>
              <Text style={styles.previewLabel}>Photo ready</Text>
              <Text style={styles.previewSub}>Add a caption (optional) and send.</Text>
            </View>
            <TouchableOpacity
              onPress={() => setPendingImage(null)}
              style={styles.previewRemove}
              hitSlop={8}
            >
              <Ionicons name="close" size={16} color={colors.white} />
            </TouchableOpacity>
          </View>
        )}

        {/* Input bar — attachment + auto-resize text + send */}
        <View style={styles.inputBar}>
          <TouchableOpacity
            style={styles.attachBtn}
            onPress={pickImage}
            disabled={sending}
            activeOpacity={0.85}
          >
            <Ionicons name="image-outline" size={22} color={colors.primary} />
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={pendingImage ? 'Add a caption…' : 'Type a message…'}
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={2000}
          />

          <TouchableOpacity
            style={[
              styles.sendBtn,
              ((!draft.trim() && !pendingImage) || sending) && styles.sendBtnDisabled,
            ]}
            onPress={() => handleSend()}
            disabled={(!draft.trim() && !pendingImage) || sending}
            activeOpacity={0.85}
          >
            {sending ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <Ionicons name="send" size={18} color={colors.white} />
            )}
          </TouchableOpacity>
        </View>

        {/* Full-screen image viewer */}
        <Modal
          visible={!!viewerUrl}
          transparent
          animationType="fade"
          onRequestClose={() => setViewerUrl(null)}
        >
          <Pressable style={styles.viewerOverlay} onPress={() => setViewerUrl(null)}>
            {viewerUrl && (
              <Image source={{ uri: viewerUrl }} style={styles.viewerImg} resizeMode="contain" />
            )}
            <TouchableOpacity
              style={styles.viewerClose}
              onPress={() => setViewerUrl(null)}
              hitSlop={12}
            >
              <Ionicons name="close" size={26} color={colors.white} />
            </TouchableOpacity>
          </Pressable>
        </Modal>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function StatusTicks({ status }: { status: 'sent' | 'delivered' | 'seen' }) {
  if (status === 'sent') {
    return <Ionicons name="checkmark" size={13} color="rgba(255,255,255,0.7)" style={styles.tick} />;
  }
  // Delivered = double tick; Seen = double tick blue.
  const color = status === 'seen' ? '#4FC3F7' : 'rgba(255,255,255,0.7)';
  return (
    <View style={[styles.tick, styles.doubleTick]}>
      <Ionicons name="checkmark-done" size={14} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xxl },

  errorTitle: { ...typography.h3, color: colors.text, marginTop: spacing.sm },
  errorBody:  { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  errorBtn: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xxl,
    paddingVertical: 12,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary,
  },
  errorBtnText: { fontSize: 14, fontWeight: '700', color: colors.white },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    backgroundColor: colors.surfaceElevated,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface },
  headerAvatarPh: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  headerInitials: { fontSize: 14, fontWeight: '700', color: colors.primary },
  headerName: { fontSize: 15, fontWeight: '700', color: colors.text },
  headerSub: { fontSize: 11, color: colors.primary, fontWeight: '600' },
  headerProductBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Messages list
  messagesContent: {
    padding: spacing.lg,
    gap: 4,
    flexGrow: 1,
  },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xxl,
  },
  emptyChatTitle: { ...typography.h3, color: colors.text },
  emptyChatSub: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },

  bubbleRow: { flexDirection: 'row', marginBottom: 2 },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubbleRowTheirs: { justifyContent: 'flex-start' },
  bubbleRowGrouped: { marginTop: 0 },

  bubble: {
    maxWidth: '78%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    ...shadows.sm,
  },
  bubbleMine: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  bubbleTheirs: {
    backgroundColor: colors.surfaceElevated,
    borderBottomLeftRadius: 6,
  },
  // Image bubbles get tighter padding so the photo dominates.
  bubbleImage: { padding: 4 },
  bubbleImageWrap: {
    width: BUBBLE_IMAGE_WIDTH,
    height: BUBBLE_IMAGE_WIDTH,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  bubbleImageImg: { width: '100%', height: '100%' },
  bubbleCaption: { marginTop: 6, paddingHorizontal: 6 },
  bubbleTextMine:   { fontSize: 14, color: colors.white,    lineHeight: 19 },
  bubbleTextTheirs: { fontSize: 14, color: colors.text,     lineHeight: 19 },
  bubbleMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 2,
    gap: 4,
  },
  bubbleTime: { fontSize: 10 },
  bubbleTimeMine:   { color: 'rgba(255,255,255,0.78)' },
  bubbleTimeTheirs: { color: colors.textMuted },
  tick: { marginLeft: 1 },
  doubleTick: { },

  // Quick replies
  quickReplies: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  quickReply: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  quickReplyText: { fontSize: 12, fontWeight: '600', color: colors.primary },

  // Input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingBottom: Platform.OS === 'ios' ? spacing.md : spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    backgroundColor: colors.surfaceElevated,
  },
  attachBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: colors.border },

  // Pending-image preview tile
  previewTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  previewImg: {
    width: 56,
    height: 56,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
  },
  previewBody: { flex: 1, gap: 2 },
  previewLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  previewSub:   { fontSize: 11, color: colors.textMuted },
  previewRemove: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Full-screen viewer
  viewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerImg: { width: '100%', height: '100%' },
  viewerClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
