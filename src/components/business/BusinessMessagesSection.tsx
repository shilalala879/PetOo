import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchBusinessChatConversations,
  fetchBusinessChatMessages,
  markBusinessChatReadApi,
  sendBusinessChatMessageApi,
} from '../../lib/marketplaceApi';
import type {
  BusinessChatConversationItem,
  BusinessChatMessageItem,
} from '../../types/petoo';

export function BusinessMessagesSection({
  perspective,
  selectedConversationId,
}: {
  perspective: 'business' | 'owner';
  selectedConversationId?: string | null;
}) {
  const [conversations, setConversations] = useState<BusinessChatConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(selectedConversationId ?? null);
  const [messages, setMessages] = useState<BusinessChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetchBusinessChatConversations(perspective);
      setConversations(res.conversations);
      setActiveId((prev) => {
        if (
          selectedConversationId &&
          res.conversations.some((c) => c.id === selectedConversationId)
        ) {
          return selectedConversationId;
        }
        if (prev && res.conversations.some((c) => c.id === prev)) return prev;
        return res.conversations[0]?.id ?? null;
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load conversations.'));
    } finally {
      setLoadingConvos(false);
    }
  }, [perspective, selectedConversationId]);

  const loadMessages = useCallback(async (convoId: string) => {
    try {
      const res = await fetchBusinessChatMessages(convoId);
      setMessages(res.messages);
      await markBusinessChatReadApi(convoId).catch(() => undefined);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load messages.'));
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    loadMessages(activeId);
    const interval = window.setInterval(() => {
      loadMessages(activeId);
      loadConversations();
    }, 6000);
    return () => window.clearInterval(interval);
  }, [activeId, loadMessages, loadConversations]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await sendBusinessChatMessageApi(activeId, draft.trim());
      setDraft('');
      await Promise.all([loadMessages(activeId), loadConversations()]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to send message.'));
    } finally {
      setSending(false);
    }
  };

  const activeConvo = conversations.find((c) => c.id === activeId) ?? null;

  return (
    <div className="universe-surface rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[480px]">
      <div className="border-b md:border-b-0 md:border-r border-[#7151D9]/12 dark:border-[#A78BFA]/15 flex flex-col">
        <div className="p-4 border-b border-[#7151D9]/10 dark:border-[#A78BFA]/15">
          <h3 className="font-display text-base font-bold text-[#29243D] dark:text-[#F6F3FF]">
            {perspective === 'business' ? 'Customer Messages' : 'Business Inquiries'}
          </h3>
          <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
            Direct PostgreSQL-backed messaging
          </p>
        </div>
        <div className="flex-1 divide-y divide-[#7151D9]/10 dark:divide-[#A78BFA]/12 overflow-y-auto">
          {loadingConvos ? (
            <p className="p-4 text-xs text-[#77718B] dark:text-[#AAA5C1]">Loading threads...</p>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-[#7151D9]/35 dark:text-[#A78BFA]/35 mx-auto" />
              <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                {perspective === 'business'
                  ? 'Messages from customers or initiated from Bookings / Customers will appear here.'
                  : 'Open any verified pet business profile and click “Message Business” to start a conversation.'}
              </p>
            </div>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  activeId === c.id
                    ? 'bg-[#E7DEFF]/65 dark:bg-[#30294B]'
                    : 'hover:bg-[#F5F2FF]/80 dark:hover:bg-[#30294B]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
                    {c.counterpartName}
                  </p>
                  {c.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold bg-[#7151D9] text-white rounded-md font-mono tabular-nums">
                      {c.unreadCount}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] truncate mt-1">
                  {c.lastMessageText || 'Conversation opened'}
                </p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="md:col-span-2 flex flex-col">
        {activeConvo ? (
          <>
            <div className="p-4 border-b border-[#7151D9]/10 dark:border-[#A78BFA]/15 flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                  {activeConvo.counterpartName}
                </p>
                <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                  Last activity {new Date(activeConvo.lastMessageAt).toLocaleString()}
                </p>
              </div>
            </div>

            {error && (
              <p role="alert" className="mx-4 mt-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px] bg-[#F5F2FF]/60 dark:bg-[#11101D]/65">
              {messages.length === 0 ? (
                <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] text-center py-8">
                  Send a message to start the conversation.
                </p>
              ) : (
                messages.map((m) => {
                  const isMine =
                    (perspective === 'business' && m.senderRole === 'business') ||
                    (perspective === 'owner' && m.senderRole === 'pet_owner');
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm ${
                          isMine
                            ? 'bg-[#7151D9] text-white rounded-br-sm'
                            : 'bg-white dark:bg-[#201C35] border border-[#7151D9]/16 dark:border-[#A78BFA]/22 text-[#29243D] dark:text-[#F6F3FF] rounded-bl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.messageText}</p>
                        <p
                          className={`mt-1 text-[10px] font-mono tabular-nums ${
                            isMine ? 'text-[#E7DEFF]' : 'text-[#77718B] dark:text-[#AAA5C1]'
                          }`}
                        >
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="p-3 border-t border-[#7151D9]/12 dark:border-[#A78BFA]/15 bg-white dark:bg-[#201C35] flex items-center gap-2"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 px-3.5 py-2 text-sm bg-[#F5F2FF] dark:bg-[#11101D] border border-[#7151D9]/20 dark:border-[#A78BFA]/22 text-[#29243D] dark:text-[#F6F3FF] rounded-xl focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#77718B] dark:text-[#AAA5C1]">
            Select a conversation to view messages.
          </div>
        )}
      </div>
    </div>
  );
}
