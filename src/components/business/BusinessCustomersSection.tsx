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
      <div className="earthy-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Customer CRM
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Only pet owners who have booked with your business appear here, along with
            booking-relevant pet allergies and care notes.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#788653] dark:text-[#A1AD75] bg-[#F5E6D5]/80 dark:bg-[#402B1E] border border-[#788653]/35 dark:border-[#A1AD75]/35 rounded-2xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {loading ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          Loading customers...
        </div>
      ) : customers.length === 0 ? (
        <div className="earthy-card rounded-3xl p-8 text-center space-y-2">
          <Users className="w-8 h-8 text-[#876A55]/70 dark:text-[#C5A58C]/70 mx-auto" />
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
            No customer records yet. Customers are added automatically once a pet owner books one
            of your services.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {customers.map((cust) => {
            const expanded = expandedUid === cust.customerFirebaseUid;
            return (
              <div
                key={cust.customerFirebaseUid}
                className="earthy-card rounded-3xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {cust.fullName}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      {cust.email}
                      {cust.phone ? ` · ${cust.phone}` : ''}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-1 tabular-nums">
                      Bookings: {cust.totalBookings} · Completed: {cust.completedBookings} · Pets:{' '}
                      {cust.pets.map((p) => p.name).join(', ') || 'None listed'}
                      {cust.tags.length > 0 ? ` · Tags: ${cust.tags.join(', ')}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMessageCustomer(cust)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] cursor-pointer transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedUid(expanded ? null : cust.customerFirebaseUid)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                    >
                      <span>CRM &amp; History</span>
                      {expanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="pt-4 border-t border-[#E8D3BF] dark:border-[#57402F] grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-[#876A55] dark:text-[#C5A58C] mb-2">
                          Pets Linked via Bookings
                        </h4>
                        <div className="space-y-2">
                          {cust.pets.map((p) => (
                            <div
                              key={p.id}
                              className="p-3 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-xs space-y-0.5"
                            >
                              <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                {p.name} · {p.category} ({p.species})
                              </p>
                              {p.allergies && (
                                <p className="text-[#A95025] dark:text-[#E9B78F]">
                                  Allergies: {p.allergies}
                                </p>
                              )}
                              {p.specialCareRequirements && (
                                <p className="text-[#60351F]/90 dark:text-[#FFF1E3]/90">
                                  Care notes: {p.specialCareRequirements}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-[#876A55] dark:text-[#C5A58C] mb-2">
                          Booking History
                        </h4>
                        <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F] bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl px-3.5">
                          {cust.bookingHistory.map((h) => (
                            <div
                              key={h.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-[#60351F] dark:text-[#FFF1E3] font-medium">
                                {h.serviceName} ({h.petName || 'Pet'})
                              </span>
                              <span className="font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                                {h.bookingDate || h.scheduledAt.slice(0, 10)} · {h.status} ·{' '}
                                {formatMoneyFromCents(h.totalPriceCents, h.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-[#876A55] dark:text-[#C5A58C]">
                        Internal CRM Notes &amp; Tags
                      </h4>
                      <div>
                        <label className="block text-xs text-[#60351F] dark:text-[#FFF1E3] mb-1">
                          Tags (comma separated)
                        </label>
                        <input
                          type="text"
                          value={tagsDraft[cust.customerFirebaseUid] ?? cust.tags.join(', ')}
                          onChange={(e) =>
                            setTagsDraft((prev) => ({
                              ...prev,
                              [cust.customerFirebaseUid]: e.target.value,
                            }))
                          }
                          placeholder="VIP, Gentle Handling, Morning Slot"
                          className="w-full px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#60351F] dark:text-[#FFF1E3] mb-1">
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
                          className="w-full px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingUid === cust.customerFirebaseUid}
                        onClick={() => handleSaveNotes(cust)}
                        className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer transition-colors"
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
