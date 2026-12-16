import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Eraser,
  History,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authFetch } from '../../lib/firebase';
import { getCarePlannerDashboardFs } from '../../lib/firestore-service';
import type {
  AiChatResponse,
  AiConversationDetailResponse,
  AiConversationItem,
  AiMessageItem,
  PetRecord,
} from '../../types/petoo';
import { getCategoryIcon, PetAvatar } from '../SpeciesIllustration';
import { AiMarkdownText } from './AiMarkdownText';
import { getSuggestedQuestions } from './aiSuggestions';

const HolographicAiOrb3D = lazy(() => import('../three/HolographicAiOrb3D'));

interface PetOoAssistantSectionProps {
  pets: PetRecord[];
  onBackToDashboard: () => void;
  onAddPet: () => void;
}

const MAX_MESSAGE_CHARS = 2000;

function formatRelativeTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatConversationDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function PetOoAssistantSection({
  pets,
  onBackToDashboard,
  onAddPet,
}: PetOoAssistantSectionProps) {
  const { profile } = useAuth();
  const uid = profile?.user.firebaseUid;

  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AiConversationItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessageItem[]>([]);

  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [syncingWorkspace, setSyncingWorkspace] = useState(false);

  const [inputText, setInputText] = useState('');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<{
    message: string;
    retryable: boolean;
    failedPrompt: string | null;
  } | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);

  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [showSuggestionsInThread, setShowSuggestionsInThread] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasInitializedDefaultPet = useRef(false);

  const selectedPet = useMemo(
    () => (selectedPetId ? pets.find((p) => p.id === selectedPetId) ?? null : null),
    [pets, selectedPetId],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  );

  const suggestedQuestions = useMemo(
    () => getSuggestedQuestions(selectedPet),
    [selectedPet],
  );

  const clientTimezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    [],
  );

  useEffect(() => {
    if (!hasInitializedDefaultPet.current && pets.length > 0 && !activeConversationId) {
      hasInitializedDefaultPet.current = true;
      setSelectedPetId(pets[0].id);
    }
  }, [pets, activeConversationId]);

  const syncWorkspaceContext = useCallback(async () => {
    if (!uid) return;
    setSyncingWorkspace(true);
    try {
      let plannerData = null;
      try {
        plannerData = await getCarePlannerDashboardFs(uid, { timezone: clientTimezone });
      } catch {
        // Proceed with pet profiles even if planner snapshot fails
      }

      await authFetch('/api/ai/sync-workspace', {
        method: 'POST',
        body: JSON.stringify({
          pets: pets.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            species: p.species,
            breed: p.breed,
            gender: p.gender,
            dateOfBirth: p.dateOfBirth,
            approximateAge: p.approximateAge,
            color: p.color,
            weight: p.weight,
            foodPreferences: p.foodPreferences,
            dietaryRestrictions: p.dietaryRestrictions,
            allergies: p.allergies,
            specialCareRequirements: p.specialCareRequirements,
            activityLevel: p.activityLevel,
            description: p.description,
            sterilizationStatus: p.sterilizationStatus,
            petStatus: p.petStatus,
          })),
          careSchedules: plannerData?.schedules.slice(0, 60).map((s) => ({
            id: s.id,
            petId: s.petId,
            title: s.title,
            description: s.description,
            taskType: s.taskType,
            scheduledTime: s.scheduledTime,
            priority: s.priority,
            repeatFrequency: s.repeatFrequency,
            startDate: s.startDate,
            endDate: s.endDate,
            timezone: s.timezone,
            isActive: s.isActive,
          })),
          careTasks: plannerData?.tasks.slice(0, 150).map((t) => ({
            id: t.id,
            petId: t.petId,
            title: t.title,
            description: t.description,
            taskType: t.taskType,
            scheduledDate: t.scheduledDate,
            scheduledTime: t.scheduledTime,
            timezone: t.timezone,
            priority: t.priority,
            status: t.status,
          })),
          careCompletions: plannerData?.completions.slice(0, 100).map((c) => ({
            id: c.id,
            taskId: c.taskId,
            petId: c.petId,
            completedAt: c.completedAt,
            notes: c.notes,
          })),
        }),
      });
    } catch {
      // Non-blocking background sync
    } finally {
      setSyncingWorkspace(false);
    }
  }, [uid, pets, clientTimezone]);

  useEffect(() => {
    void syncWorkspaceContext();
  }, [syncWorkspaceContext]);

  const loadConversations = useCallback(async () => {
    if (!uid) return;
    setLoadingConversations(true);
    setHistoryError(null);
    try {
      const res = await authFetch('/api/ai/conversations');
      const data = (await res.json().catch(() => ({}))) as {
        conversations?: AiConversationItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load conversation history.');
      }
      setConversations(data.conversations ?? []);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : 'Unable to load conversation history.',
      );
    } finally {
      setLoadingConversations(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending, chatError]);

  const handleOpenConversation = async (conv: AiConversationItem) => {
    setActiveConversationId(conv.id);
    setSelectedPetId(conv.petId ?? null);
    setChatError(null);
    setConfirmClear(false);
    setConfirmDeleteId(null);
    setMobileHistoryOpen(false);
    setLoadingMessages(true);

    try {
      const res = await authFetch(`/api/ai/conversations/${conv.id}`);
      const data = (await res.json().catch(() => ({}))) as Partial<AiConversationDetailResponse> & {
        error?: string;
      };
      if (!res.ok || !data.conversation) {
        throw new Error(data.error || 'Unable to load conversation messages.');
      }
      setMessages(data.messages ?? []);
      setConversations((prev) =>
        prev.map((c) => (c.id === data.conversation!.id ? data.conversation! : c)),
      );
    } catch (err) {
      setChatError({
        message: err instanceof Error ? err.message : 'Unable to load conversation messages.',
        retryable: false,
        failedPrompt: null,
      });
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleStartNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setChatError(null);
    setConfirmClear(false);
    setConfirmDeleteId(null);
    setRenamingId(null);
    setShowSuggestionsInThread(false);
    setMobileHistoryOpen(false);
    textareaRef.current?.focus();
  };

  const handleSelectPetMode = (nextPetId: string | null) => {
    setSelectedPetId(nextPetId);
    setChatError(null);
    if (activeConversation && activeConversation.petId !== nextPetId) {
      setActiveConversationId(null);
      setMessages([]);
      setConfirmClear(false);
    }
  };

  const submitPrompt = async (promptText: string, clearComposer = true) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_CHARS) {
      setChatError({
        message: `Questions must be ${MAX_MESSAGE_CHARS.toLocaleString()} characters or fewer.`,
        retryable: false,
        failedPrompt: null,
      });
      return;
    }

    setSending(true);
    setChatError(null);
    setConfirmClear(false);
    setShowSuggestionsInThread(false);
    if (clearComposer) {
      setInputText('');
    }

    try {
      await syncWorkspaceContext();

      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConversationId,
          petId: selectedPetId,
          message: trimmed,
          timezone: clientTimezone,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<AiChatResponse> & {
        error?: string;
        retryable?: boolean;
      };

      if (!res.ok || !data.conversation || !data.userMessage || !data.assistantMessage) {
        setChatError({
          message:
            data.error || 'PetOo AI Assistant could not complete your request right now.',
          retryable: data.retryable !== false,
          failedPrompt: trimmed,
        });
        return;
      }

      const savedConv = data.conversation;
      setActiveConversationId(savedConv.id);
      setMessages((prev) => [...prev, data.userMessage!, data.assistantMessage!]);
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== savedConv.id);
        return [savedConv, ...filtered];
      });
    } catch (err) {
      setChatError({
        message:
          err instanceof Error
            ? err.message
            : 'Network error while contacting PetOo AI Assistant.',
        retryable: true,
        failedPrompt: trimmed,
      });
    } finally {
      setSending(false);
    }
  };

  const handleRetryFailed = () => {
    if (!chatError?.failedPrompt || sending) return;
    void submitPrompt(chatError.failedPrompt, false);
  };

  const handleStartRename = (conv: AiConversationItem) => {
    setRenamingId(conv.id);
    setRenameDraft(conv.conversationTitle);
    setConfirmDeleteId(null);
  };

  const handleSaveRename = async (conversationId: string) => {
    const clean = renameDraft.trim();
    if (!clean || savingRename) return;
    setSavingRename(true);
    try {
      const res = await authFetch(`/api/ai/conversations/${conversationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        conversation?: AiConversationItem;
        error?: string;
      };
      if (!res.ok || !data.conversation) {
        throw new Error(data.error || 'Unable to rename conversation.');
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                conversationTitle: data.conversation!.conversationTitle,
                updatedAt: data.conversation!.updatedAt,
              }
            : c,
        ),
      );
      setRenamingId(null);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to rename conversation.');
    } finally {
      setSavingRename(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    if (deletingId) return;
    setDeletingId(conversationId);
    try {
      const res = await authFetch(`/api/ai/conversations/${conversationId}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to delete conversation.');
      }
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setConfirmDeleteId(null);
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
        setChatError(null);
      }
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to delete conversation.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearCurrentChat = async () => {
    if (!activeConversationId) {
      setMessages([]);
      setChatError(null);
      setConfirmClear(false);
      return;
    }
    if (clearingChat) return;
    setClearingChat(true);
    try {
      const res = await authFetch(`/api/ai/conversations/${activeConversationId}/clear`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to clear conversation messages.');
      }
      setMessages([]);
      setChatError(null);
      setConfirmClear(false);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId
            ? { ...c, messageCount: 0, lastMessagePreview: null, updatedAt: new Date().toISOString() }
            : c,
        ),
      );
    } catch (err) {
      setChatError({
        message: err instanceof Error ? err.message : 'Unable to clear chat messages.',
        retryable: false,
        failedPrompt: null,
      });
    } finally {
      setClearingChat(false);
    }
  };

  const SelectedCategoryIcon = getCategoryIcon(
    selectedPet?.category ?? 'Other Companion Animals',
  );

  const orbState = sending ? 'thinking' : messages.length > 0 ? 'active' : 'idle';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-[#7151D9]/12 dark:border-[#A78BFA]/15 flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
            Conversation History
          </h3>
          <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">Saved chats across your pets</p>
        </div>
        <button
          type="button"
          onClick={handleStartNewChat}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          New Chat
        </button>
      </div>

      {historyError && (
        <div className="m-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start justify-between gap-2">
          <span>{historyError}</span>
          <button
            type="button"
            onClick={() => void loadConversations()}
            className="font-semibold underline shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {loadingConversations ? (
          <div className="p-4 space-y-2.5">
            <div className="h-12 rounded-xl bg-[#E7DEFF]/50 dark:bg-[#30294B]/60" />
            <div className="h-12 rounded-xl bg-[#E7DEFF]/40 dark:bg-[#30294B]/45" />
            <div className="h-12 rounded-xl bg-[#E7DEFF]/30 dark:bg-[#30294B]/30" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-4 text-center">
            <p className="text-xs font-medium text-[#29243D] dark:text-[#F6F3FF]">
              No saved conversations yet
            </p>
            <p className="mt-1 text-xs text-[#77718B] dark:text-[#AAA5C1]">
              Select a pet or use General Chat to ask your first question.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const isRenaming = renamingId === conv.id;
            const isConfirmingDelete = confirmDeleteId === conv.id;

            return (
              <div
                key={conv.id}
                className={`rounded-xl border transition-colors ${
                  isActive
                    ? 'bg-[#E7DEFF]/70 dark:bg-[#30294B] border-[#7151D9]/35 dark:border-[#A78BFA]/45'
                    : 'bg-[#F5F2FF]/60 dark:bg-[#11101D]/60 border-[#7151D9]/12 dark:border-[#A78BFA]/15 hover:border-[#7151D9]/35'
                }`}
              >
                {isRenaming ? (
                  <div className="p-2.5 space-y-2">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      maxLength={120}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveRename(conv.id);
                        } else if (e.key === 'Escape') {
                          setRenamingId(null);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#201C35] border border-[#7151D9]/30 dark:border-[#A78BFA]/30 rounded-lg text-[#29243D] dark:text-[#F6F3FF] focus:outline-none focus:border-[#7151D9]"
                      aria-label="Rename conversation title"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="px-2 py-1 text-xs text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveRename(conv.id)}
                        disabled={savingRename || !renameDraft.trim()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-md disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : isConfirmingDelete ? (
                  <div className="p-2.5 space-y-2">
                    <p className="text-xs font-medium text-[#29243D] dark:text-[#F6F3FF]">
                      Delete this conversation permanently?
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-xs text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        disabled={deletingId === conv.id}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md disabled:opacity-50 cursor-pointer"
                      >
                        {deletingId === conv.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenConversation(conv)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
                        {conv.conversationTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#77718B] dark:text-[#AAA5C1] truncate">
                        {conv.petName ? `${conv.petName} · ${conv.petSpecies}` : 'General Chat'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatConversationDate(conv.updatedAt)}
                        </span>
                      </p>
                      {conv.lastMessagePreview && (
                        <p className="mt-1 text-[11px] text-[#77718B] dark:text-[#AAA5C1] line-clamp-1">
                          {conv.lastMessagePreview}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartRename(conv)}
                        title="Rename conversation"
                        aria-label={`Rename ${conv.conversationTitle}`}
                        className="p-1.5 rounded-md text-[#77718B] dark:text-[#AAA5C1] hover:text-[#7151D9] dark:hover:text-[#66D9E8] hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(conv.id);
                          setRenamingId(null);
                        }}
                        title="Delete conversation"
                        aria-label={`Delete ${conv.conversationTitle}`}
                        className="p-1.5 rounded-md text-[#77718B] dark:text-[#AAA5C1] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Holographic AI Workspace Header */}
      <div className="universe-surface rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Suspense
              fallback={
                <div className="w-[72px] h-[72px] rounded-full bg-gradient-to-br from-[#7151D9] via-[#A78BFA] to-[#66D9E8] flex items-center justify-center text-white shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
              }
            >
              <HolographicAiOrb3D state={orbState} size={72} />
            </Suspense>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToDashboard}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#7151D9] dark:text-[#C4B5FD] bg-[#F5F2FF] dark:bg-[#30294B] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-lg hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Dashboard
                </button>
                <span className="text-xs font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
                  {sending ? 'Thinking...' : messages.length > 0 ? 'Session Active' : 'Ready'}
                </span>
              </div>
              <h2 className="mt-1.5 font-display text-lg sm:text-xl font-bold text-[#29243D] dark:text-[#F6F3FF]">
                PetOo AI Assistant
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[#77718B] dark:text-[#AAA5C1]">
                Species-aware guidance for dogs, cats, birds, fish, rabbits, small mammals, and
                reptiles.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF] bg-[#F5F2FF] dark:bg-[#30294B] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] whitespace-nowrap cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              History ({conversations.length})
            </button>
            <button
              type="button"
              onClick={handleStartNewChat}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-4 items-start">
        <aside className="hidden lg:block universe-surface rounded-3xl h-[calc(100vh-15.5rem)] min-h-[540px] max-h-[760px] overflow-hidden">
          {renderSidebarContent()}
        </aside>

        {mobileHistoryOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-[#11101D]/60"
              onClick={() => setMobileHistoryOpen(false)}
            />
            <div className="relative w-80 max-w-[88vw] bg-white dark:bg-[#201C35] h-full border-r border-[#7151D9]/18 dark:border-[#A78BFA]/20 z-10 flex flex-col">
              <div className="px-4 py-3 border-b border-[#7151D9]/12 dark:border-[#A78BFA]/15 flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                  Saved Conversations
                </span>
                <button
                  type="button"
                  onClick={() => setMobileHistoryOpen(false)}
                  aria-label="Close conversation history"
                  className="p-1.5 rounded-lg text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">{renderSidebarContent()}</div>
            </div>
          </div>
        )}

        {/* Active Chat Workspace */}
        <section className="universe-surface rounded-3xl flex flex-col h-[calc(100vh-15.5rem)] min-h-[540px] max-h-[760px] overflow-hidden">
          <div className="p-4 border-b border-[#7151D9]/12 dark:border-[#A78BFA]/15 bg-[#F5F2FF]/70 dark:bg-[#11101D]/55 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {selectedPet ? (
                  <PetAvatar
                    photoUrl={selectedPet.primaryPhotoUrl}
                    name={selectedPet.name}
                    category={selectedPet.category}
                    className="w-10 h-10 rounded-xl border border-[#7151D9]/20 dark:border-[#A78BFA]/25 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl border border-[#7151D9]/20 dark:border-[#A78BFA]/25 bg-white dark:bg-[#201C35] flex items-center justify-center shrink-0">
                    <SelectedCategoryIcon className="w-5 h-5 text-[#7151D9] dark:text-[#66D9E8]" />
                  </div>
                )}

                <div className="min-w-0 flex-1 max-w-md">
                  <label
                    htmlFor="assistant-pet-selector"
                    className="block text-[11px] font-medium text-[#77718B] dark:text-[#AAA5C1]"
                  >
                    Active Pet Context
                  </label>
                  <select
                    id="assistant-pet-selector"
                    value={selectedPetId ?? 'general'}
                    onChange={(e) => {
                      const val = e.target.value;
                      handleSelectPetMode(val === 'general' ? null : val);
                    }}
                    className="mt-0.5 w-full px-3 py-1.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] bg-white dark:bg-[#201C35] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8] cursor-pointer"
                  >
                    <option value="general">General Pet Care Chat (No specific pet)</option>
                    {pets.map((pet) => (
                      <option key={pet.id} value={pet.id}>
                        {pet.name} — {pet.species} ({pet.category})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeConversation && (
                  <button
                    type="button"
                    onClick={() => handleStartRename(activeConversation)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] bg-white dark:bg-[#201C35] border border-[#7151D9]/18 dark:border-[#A78BFA]/22 rounded-xl hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] whitespace-nowrap cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#77718B] dark:text-[#AAA5C1]" />
                    Rename
                  </button>
                )}

                {(messages.length > 0 || activeConversation) && !confirmClear && (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    disabled={sending || messages.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] bg-white dark:bg-[#201C35] border border-[#7151D9]/18 dark:border-[#A78BFA]/22 rounded-xl hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5 text-[#77718B] dark:text-[#AAA5C1]" />
                    Clear Chat
                  </button>
                )}

                {confirmClear && (
                  <div className="inline-flex items-center gap-1.5 bg-white dark:bg-[#201C35] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl px-2.5 py-1">
                    <span className="text-xs text-[#29243D] dark:text-[#F6F3FF] whitespace-nowrap">
                      Clear messages?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2 py-0.5 text-xs text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleClearCurrentChat()}
                      disabled={clearingChat}
                      className="px-2 py-0.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                    >
                      {clearingChat ? 'Clearing...' : 'Confirm'}
                    </button>
                  </div>
                )}

                {pets.length === 0 && (
                  <button
                    type="button"
                    onClick={onAddPet}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] bg-[#E7DEFF]/70 dark:bg-[#30294B] border border-[#7151D9]/25 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Pet Profile
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#77718B] dark:text-[#AAA5C1]">
              <p className="truncate">
                {selectedPet ? (
                  <>
                    Using{' '}
                    <span className="font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                      {selectedPet.name}
                    </span>
                    ’s profile{selectedPet.allergies ? ' · Allergies noted' : ''} · Care Planner
                    tasks · Health records{syncingWorkspace ? ' (syncing latest...)' : ''}
                  </>
                ) : (
                  'General mode · Multi-species educational guidance without individual pet records'
                )}
              </p>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSuggestionsInThread((v) => !v)}
                  className="text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline whitespace-nowrap cursor-pointer"
                >
                  {showSuggestionsInThread ? 'Hide quick prompts' : 'Suggested questions'}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {loadingMessages ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-medium text-[#77718B] dark:text-[#AAA5C1]">
                  Loading conversation history...
                </p>
              </div>
            ) : messages.length === 0 ? (
              <div className="max-w-2xl mx-auto py-4 space-y-6">
                <div className="space-y-2">
                  <h3 className="font-display text-lg font-bold text-[#29243D] dark:text-[#F6F3FF]">
                    {selectedPet
                      ? `Ask about ${selectedPet.name}`
                      : 'Ask a General Pet Care Question'}
                  </h3>
                  <p className="text-sm text-[#77718B] dark:text-[#AAA5C1] leading-relaxed">
                    {selectedPet
                      ? `PetOo AI Assistant checks ${selectedPet.name}’s profile (${selectedPet.species}), allergies, Care Planner routines, and logged health records relevant to your question — without inventing missing details.`
                      : 'Get reliable general care, nutrition safety, behavior, and habitat information across dogs, cats, birds, fish, rabbits, small mammals, reptiles, and other companions.'}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#77718B] dark:text-[#AAA5C1] uppercase tracking-wider">
                    Suggested Questions
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {suggestedQuestions.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={sending}
                        onClick={() => void submitPrompt(prompt)}
                        className="p-3.5 text-left text-xs sm:text-sm font-medium text-[#29243D] dark:text-[#F6F3FF] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#7151D9]/18 dark:border-[#A78BFA]/20 rounded-2xl hover:border-[#7151D9] dark:hover:border-[#66D9E8] hover:bg-[#E7DEFF]/45 dark:hover:bg-[#30294B] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {showSuggestionsInThread && (
                  <div className="p-3.5 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#7151D9]/18 dark:border-[#A78BFA]/22 rounded-2xl space-y-2">
                    <p className="text-xs font-semibold text-[#77718B] dark:text-[#AAA5C1]">
                      Quick Follow-Up Ideas
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {suggestedQuestions.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sending}
                          onClick={() => void submitPrompt(prompt)}
                          className="p-2.5 text-left text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] bg-white dark:bg-[#201C35] border border-[#7151D9]/18 dark:border-[#A78BFA]/22 rounded-xl hover:border-[#7151D9] dark:hover:border-[#66D9E8] disabled:opacity-50 cursor-pointer"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const sources = msg.contextSummary?.sourcesUsed ?? [];
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                          isUser
                            ? 'bg-gradient-to-br from-[#7151D9] to-[#5E41C4] text-white rounded-br-sm shadow-sm'
                            : 'bg-[#F5F2FF]/85 dark:bg-[#11101D]/85 border border-[#7151D9]/16 dark:border-[#A78BFA]/20 text-[#29243D] dark:text-[#F6F3FF] rounded-bl-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 mb-1.5">
                          <span
                            className={`text-[11px] font-semibold ${
                              isUser
                                ? 'text-[#E7DEFF]'
                                : 'text-[#0E9AA7] dark:text-[#66D9E8]'
                            }`}
                          >
                            {isUser
                              ? 'You'
                              : msg.contextSummary?.petName
                                ? `PetOo AI · ${msg.contextSummary.petName}`
                                : 'PetOo AI Assistant'}
                          </span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              isUser
                                ? 'text-[#E7DEFF]/90'
                                : 'text-[#77718B] dark:text-[#AAA5C1]'
                            }`}
                          >
                            {formatRelativeTime(msg.createdAt)}
                          </span>
                        </div>

                        {isUser ? (
                          <p className="text-sm whitespace-pre-wrap leading-relaxed text-white">
                            {msg.messageContent}
                          </p>
                        ) : (
                          <>
                            <AiMarkdownText content={msg.messageContent} />
                            {sources.length > 0 && (
                              <p className="mt-3 pt-2.5 border-t border-[#7151D9]/12 dark:border-[#A78BFA]/18 text-[11px] text-[#77718B] dark:text-[#AAA5C1]">
                                Sources referenced: {sources.join(' · ')}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-bl-sm px-4 py-3.5 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#0E9AA7]/30 dark:border-[#66D9E8]/30">
                  <p className="text-xs font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
                    PetOo AI Assistant
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-sm text-[#77718B] dark:text-[#AAA5C1]">
                    <RefreshCw className="w-3.5 h-3.5 text-[#7151D9] dark:text-[#66D9E8] animate-spin shrink-0" />
                    <span>
                      {selectedPet
                        ? `Reviewing ${selectedPet.name}’s profile and preparing a careful response...`
                        : 'Preparing species-aware care guidance...'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {chatError && (
              <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-red-900 dark:text-red-200">
                      Could not complete response
                    </p>
                    <p className="mt-0.5 text-xs text-red-700 dark:text-red-300">
                      {chatError.message}
                    </p>
                  </div>
                </div>
                {chatError.retryable && chatError.failedPrompt && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    disabled={sending}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t border-[#7151D9]/12 dark:border-[#A78BFA]/15 bg-white dark:bg-[#201C35] space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt(inputText);
              }}
              className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label htmlFor="ai-message-input" className="sr-only">
                  Ask PetOo AI Assistant
                </label>
                <textarea
                  ref={textareaRef}
                  id="ai-message-input"
                  rows={2}
                  value={inputText}
                  maxLength={MAX_MESSAGE_CHARS}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submitPrompt(inputText);
                    }
                  }}
                  disabled={sending}
                  placeholder={
                    selectedPet
                      ? `Ask about ${selectedPet.name}'s care, nutrition, behavior, or upcoming vet questions...`
                      : 'Ask about general pet care, safe foods, habitat upkeep, or species habits...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F5F2FF] dark:bg-[#11101D] border border-[#7151D9]/20 dark:border-[#A78BFA]/22 text-[#29243D] dark:text-[#F6F3FF] placeholder:text-[#77718B]/70 dark:placeholder:text-[#AAA5C1]/60 rounded-xl focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8] resize-none disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 h-[44px] text-sm font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </button>
            </form>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-[#77718B] dark:text-[#AAA5C1]">
              <p>
                Educational guidance only — does not diagnose conditions, prescribe medications, or
                replace veterinary care. Owner notes and veterinarian-verified records are
                distinguished automatically.
              </p>
              <span className="font-mono tabular-nums shrink-0 self-end sm:self-auto">
                {inputText.length} / {MAX_MESSAGE_CHARS}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
