import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Search,
  Users,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchBusinessCustomers,
  openBusinessChatConversation,
  saveBusinessCustomerNotes,
} from '../../lib/marketplaceApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import type { BusinessCustomerItem } from '../../types/petoo';

export function BusinessCustomersSection({
  onOpenChat,
}: {
  onOpenChat: (conversationId?: string) => void;
}) {
  const [customers, setCustomers] = useState<BusinessCustomerItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [tagsDraft, setTagsDraft] = useState<Record<string, string>>({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadCustomers = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const res = await fetchBusinessCustomers(q);
      setCustomers(res.customers);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load customer CRM records.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadCustomers(search.trim() || undefined);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search, loadCustomers]);

  const handleSaveNotes = async (cust: BusinessCustomerItem) => {
    setError(null);
    setSuccess(null);
    setSavingUid(cust.customerFirebaseUid);
    try {
      const rawTags = tagsDraft[cust.customerFirebaseUid] ?? cust.tags.join(', ');
      const tags = rawTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);
      await saveBusinessCustomerNotes(cust.customerFirebaseUid, {
        notes: (notesDraft[cust.customerFirebaseUid] ?? cust.notes).trim() || null,
        tags,
      });
      await loadCustomers(search.trim() || undefined);
      setSuccess(`Saved CRM notes for ${cust.fullName}.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not save customer notes.'));
    } finally {
      setSavingUid(null);
    }
  };

  const handleMessageCustomer = async (cust: BusinessCustomerItem) => {
    try {
      const res = await openBusinessChatConversation({
        ownerFirebaseUid: cust.customerFirebaseUid,
      });
      onOpenChat(res.conversation.id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not start conversation.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Customer CRM
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Only pet owners who have booked with your business appear here, along with booking-relevant pet allergies and care notes.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
          Loading customers...
        </div>
      ) : customers.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No customer records yet. Customers are added automatically once a pet owner books one of your services.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {customers.map((cust) => {
            const expanded = expandedUid === cust.customerFirebaseUid;
            return (
              <div
                key={cust.customerFirebaseUid}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {cust.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {cust.email}
                      {cust.phone ? ` · ${cust.phone}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
                      Bookings: {cust.totalBookings} · Completed: {cust.completedBookings} · Pets:{' '}
                      {cust.pets.map((p) => p.name).join(', ') || 'None listed'}
                      {cust.tags.length > 0 ? ` · Tags: ${cust.tags.join(', ')}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMessageCustomer(cust)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-800 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedUid(expanded ? null : cust.customerFirebaseUid)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>CRM &amp; History</span>
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                          Pets Linked via Bookings
                        </h4>
                        <div className="space-y-2">
                          {cust.pets.map((p) => (
                            <div
                              key={p.id}
                              className="p-3 bg-[#FAF8FF] dark:bg-[#17132B] border border-violet-200/60 dark:border-violet-900/50 rounded-xl text-xs space-y-0.5"
                            >
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {p.name} · {p.category} ({p.species})
                              </p>
                              {p.allergies && (
                                <p className="text-amber-800 dark:text-amber-300">
                                  Allergies: {p.allergies}
                                </p>
                              )}
                              {p.specialCareRequirements && (
                                <p className="text-slate-600 dark:text-slate-300">
                                  Care notes: {p.specialCareRequirements}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                          Booking History
                        </h4>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl px-3">
                          {cust.bookingHistory.map((h) => (
                            <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                              <span className="text-slate-800 dark:text-slate-200 font-medium">
                                {h.serviceName} ({h.petName || 'Pet'})
                              </span>
                              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                {h.bookingDate || h.scheduledAt.slice(0, 10)} · {h.status} ·{' '}
                                {formatMoneyFromCents(h.totalPriceCents, h.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Internal CRM Notes &amp; Tags
                      </h4>
                      <div>
                        <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                          Tags (comma separated)
                        </label>
                        <input
                          type="text"
                          value={
                            tagsDraft[cust.customerFirebaseUid] ?? cust.tags.join(', ')
                          }
                          onChange={(e) =>
                            setTagsDraft((prev) => ({
                              ...prev,
                              [cust.customerFirebaseUid]: e.target.value,
                            }))
                          }
                          placeholder="VIP, Gentle Handling, Morning Slot"
                          className="w-full px-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                          Care &amp; Preference Notes
                        </label>
                        <textarea
                          rows={4}
                          value={notesDraft[cust.customerFirebaseUid] ?? cust.notes}
                          onChange={(e) =>
                            setNotesDraft((prev) => ({
                              ...prev,
                              [cust.customerFirebaseUid]: e.target.value,
                            }))
                          }
                          placeholder="Preferred groomer, sensitivity notes, pickup preferences..."
                          className="w-full px-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingUid === cust.customerFirebaseUid}
                        onClick={() => handleSaveNotes(cust)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl disabled:opacity-60 cursor-pointer"
                      >
                        {savingUid === cust.customerFirebaseUid ? 'Saving...' : 'Save CRM Notes'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
