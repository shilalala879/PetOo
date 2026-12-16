import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, CheckCheck, MessageSquare, Plus, RefreshCw, Send } from 'lucide-react';
import {
  fetchChatConversations,
  fetchChatMessages,
  markChatConversationReadApi,
  openChatConversation,
  sendChatMessageApi,
} from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import type { ChatConversationItem, ChatMessageItem } from '../../types/petoo';

export interface QuickContactOption {
  id: string;
  label: string;
  sublabel?: string;
  petId?: string;
}

export function PortalMessagesSection({
  role,
  currentUserUid,
  initialConversationId,
  quickContacts = [],
}: {
  role: 'veterinarian' | 'pet_owner';
  currentUserUid: string;
  initialConversationId?: string | null;
  quickContacts?: QuickContactOption[];
}) {
  const [conversations, setConversations] = useState<ChatConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showNewPicker, setShowNewPicker] = useState(false);
  const [pickedTargetId, setPickedTargetId] = useState('');
  const [startingConvo, setStartingConvo] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetchChatConversations(role);
      setConversations(res.conversations);
      setSelectedId((prev) => {
        if (prev && res.conversations.some((c) => c.id === prev)) return prev;
        if (initialConversationId && res.conversations.some((c) => c.id === initialConversationId)) {
          return initialConversationId;
        }
        return res.conversations[0]?.id ?? null;
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load conversations.'));
    } finally {
      setLoadingConvos(false);
    }
  }, [role, initialConversationId]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMessages(true);
    try {
      const [res] = await Promise.all([
        fetchChatMessages(convId),
        markChatConversationReadApi(convId).catch(() => undefined),
      ]);
      setMessages(res.messages);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load messages.'));
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedId(initialConversationId);
    }
  }, [initialConversationId]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeConversation = conversations.find((c) => c.id === selectedId) ?? null;

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !messageText.trim()) return;
    setSending(true);
    setError(null);
    try {
      const { message } = await sendChatMessageApi(selectedId, messageText.trim());
      setMessages((prev) => [...prev, message]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedId
            ? {
                ...c,
                lastMessagePreview: message.messageText.slice(0, 120),
                lastMessageAt: message.createdAt,
              }
            : c,
        ),
      );
      setMessageText('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to send message.'));
    } finally {
      setSending(false);
    }
  };

  const handleStartConversation = async () => {
    if (!pickedTargetId) return;
    const contact = quickContacts.find((c) => c.id === pickedTargetId);
    if (!contact) return;
    setStartingConvo(true);
    setError(null);
    try {
      const res = await openChatConversation(
        role === 'veterinarian'
          ? { ownerFirebaseUid: contact.id, petId: contact.petId ?? null }
          : { veterinarianProfileId: contact.id, petId: contact.petId ?? null },
      );
      await loadConversations();
      setSelectedId(res.conversation.id);
      setShowNewPicker(false);
      setPickedTargetId('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not start conversation.'));
    } finally {
      setStartingConvo(false);
    }
  };

  return (
    <div className="earthy-card rounded-3xl overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-[#E8D3BF] dark:border-[#57402F] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            {role === 'veterinarian' ? 'Client & Patient Messages' : 'Veterinary Messages'}
          </h2>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
            Direct, private communication with verified care partners and read receipts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {quickContacts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowNewPicker((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Message
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              loadConversations();
              if (selectedId) loadMessages(selectedId);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] whitespace-nowrap cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {showNewPicker && quickContacts.length > 0 && (
        <div className="px-5 py-4 bg-[#F0DCC8]/60 dark:bg-[#21150F]/70 border-b border-[#E8D3BF] dark:border-[#57402F] flex flex-col sm:flex-row sm:items-center gap-3">
          <select
            value={pickedTargetId}
            onChange={(e) => setPickedTargetId(e.target.value)}
            className="flex-1 px-3.5 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
          >
            <option value="">
              {role === 'veterinarian'
                ? 'Select authorized pet owner...'
                : 'Select verified veterinarian...'}
            </option>
            {quickContacts.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
                {opt.sublabel ? ` — ${opt.sublabel}` : ''}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!pickedTargetId || startingConvo}
              onClick={handleStartConversation}
              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {startingConvo ? 'Opening...' : 'Start Chat'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewPicker(false)}
              className="px-3 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="px-5 py-3 bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E8D3BF] dark:border-[#57402F] divide-y divide-[#E8D3BF]/75 dark:divide-[#57402F]/75 max-h-56 lg:max-h-[520px] overflow-y-auto">
          {loadingConvos ? (
            <div className="p-6 text-sm text-[#876A55] dark:text-[#C5A58C]">
              Loading conversations...
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-[#A95025]/45 dark:text-[#E9B78F]/45 mx-auto" />
              <p className="text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
                No conversations yet
              </p>
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                {role === 'veterinarian'
                  ? 'Conversations appear once pet owners book appointments or message your clinic.'
                  : 'Start a conversation directly from a verified veterinarian profile or appointment.'}
              </p>
            </div>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === selectedId;
              const counterpartName =
                role === 'veterinarian' ? conv.ownerName : `Dr. ${conv.vetName}`;
              const subLine =
                role === 'veterinarian'
                  ? conv.petName
                    ? `Patient: ${conv.petName}`
                    : 'Pet Owner'
                  : conv.vetClinicName || 'Veterinary Clinic';

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedId(conv.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F0DCC8] dark:bg-[#402B1E]'
                      : 'hover:bg-[#F5E6D5]/65 dark:hover:bg-[#402B1E]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                      {counterpartName}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] px-1.5 py-0.5 rounded-md tabular-nums">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#788653] dark:text-[#A1AD75] mt-0.5 truncate">
                    {subLine}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] truncate">
                      {conv.lastMessagePreview || 'No messages yet'}
                    </p>
                    <span className="text-[11px] font-mono text-[#876A55] dark:text-[#C5A58C] shrink-0 tabular-nums">
                      {new Date(conv.lastMessageAt).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col bg-[#F5E6D5]/45 dark:bg-[#21150F]/65 max-h-[520px]">
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="w-10 h-10 text-[#A95025]/40 dark:text-[#E9B78F]/40" />
              <p className="mt-3 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
                Select a conversation
              </p>
              <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] max-w-xs">
                Review clinical pre-visit messages, care clarifications, and follow-up updates.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 bg-[#FFF9F2] dark:bg-[#302016] border-b border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                    {role === 'veterinarian'
                      ? activeConversation.ownerName
                      : `Dr. ${activeConversation.vetName}`}
                  </p>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                    {activeConversation.petName
                      ? `Regarding ${activeConversation.petName}`
                      : activeConversation.vetClinicName || 'Direct Clinical Consultation Chat'}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {loadingMessages ? (
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] text-center py-6">
                    Loading message history...
                  </p>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] text-center py-6">
                    No messages sent yet. Write a message below to begin.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderFirebaseUid === currentUserUid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed border ${
                            isMine
                              ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] border-[#A95025] dark:border-[#D77A42] rounded-br-sm'
                              : 'bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] rounded-bl-sm'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.messageText}</p>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums px-1">
                          <span>
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isMine &&
                            (msg.isRead ? (
                              <span className="inline-flex items-center gap-0.5 text-[#788653] dark:text-[#A1AD75]">
                                <CheckCheck className="w-3 h-3" />
                                Read
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" />
                                Sent
                              </span>
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-4 bg-[#FFF9F2] dark:bg-[#302016] border-t border-[#E8D3BF] dark:border-[#57402F] flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Write a message..."
                  maxLength={2500}
                  className="flex-1 px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                />
                <button
                  type="submit"
                  disabled={sending || !messageText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
