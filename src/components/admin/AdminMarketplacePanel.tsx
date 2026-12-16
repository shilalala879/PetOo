import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  History,
  Plus,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  adminSuspendMarketplaceBusiness,
  adminVerifyMarketplaceBusiness,
  fetchAdminBusinessHistory,
  fetchAdminMarketplaceBookings,
  fetchAdminMarketplaceBusinesses,
  fetchAdminMarketplaceCategories,
  fetchAdminMarketplaceModeration,
  moderateAdminReview,
  moderateAdminService,
  saveAdminMarketplaceCategory,
} from '../../lib/marketplaceApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import type {
  AdminMarketplaceBusinessRow,
  BusinessBookingItem,
  BusinessCategoryItem,
  BusinessReviewItem,
  BusinessServiceItem,
  VerificationStatus,
} from '../../types/petoo';

export function AdminMarketplaceVerificationPanel({
  onUpdated,
}: {
  onUpdated: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [businesses, setBusinesses] = useState<AdminMarketplaceBusinessRow[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [historyMap, setHistoryMap] = useState<
    Record<
      string,
      Array<{
        id: string;
        actorFirebaseUid: string;
        actorRole: string;
        action: string;
        summary: string;
        createdAt: string;
      }>
    >
  >({});
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminMarketplaceBusinesses(statusFilter);
      setBusinesses(res.businesses);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load business applications.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBusinesses();
  }, [loadBusinesses]);

  const handleVerify = async (biz: AdminMarketplaceBusinessRow, status: VerificationStatus) => {
    setError(null);
    setSuccess(null);
    const reason = notes[biz.id]?.trim() || null;
    if ((status === 'requires_info' || status === 'rejected') && !reason) {
      setError(`Please enter a note explaining the ${status.replace('_', ' ')} decision.`);
      return;
    }
    try {
      await adminVerifyMarketplaceBusiness(biz.id, { status, reason });
      setNotes((prev) => ({ ...prev, [biz.id]: '' }));
      await Promise.all([loadBusinesses(), onUpdated()]);
      setSuccess(`Updated ${biz.name} verification status to ${status.replace('_', ' ')}.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update business verification.'));
    }
  };

  const handleSuspendToggle = async (biz: AdminMarketplaceBusinessRow) => {
    setError(null);
    setSuccess(null);
    const nextSuspended = !biz.isSuspended;
    const reason = notes[biz.id]?.trim() || null;
    try {
      await adminSuspendMarketplaceBusiness(biz.id, {
        suspended: nextSuspended,
        reason,
      });
      setNotes((prev) => ({ ...prev, [biz.id]: '' }));
      await Promise.all([loadBusinesses(), onUpdated()]);
      setSuccess(
        nextSuspended
          ? `${biz.name} suspended from the PetOo Marketplace.`
          : `${biz.name} reactivated.`,
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update business suspension state.'));
    }
  };

  const toggleHistory = async (businessId: string) => {
    if (openHistoryId === businessId) {
      setOpenHistoryId(null);
      return;
    }
    setOpenHistoryId(businessId);
    try {
      const res = await fetchAdminBusinessHistory(businessId);
      setHistoryMap((prev) => ({ ...prev, [businessId]: res.history }));
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load audit history.'));
    }
  };

  return (
    <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
            Partner Onboarding
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Pet-Care Business Verification Queue
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Inspect registration numbers, signed documents, and service areas before granting
            verified marketplace visibility.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'pending', 'requires_info', 'verified', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl border capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] border-[#A95025] dark:border-[#D77A42]'
                  : 'bg-[#F0DCC8] dark:bg-[#402B1E] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:bg-[#E8D3BF] dark:hover:bg-[#57402F]'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-2.5"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-2xl px-4 py-2.5 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
        {loading ? (
          <p className="py-6 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Loading business applications...
          </p>
        ) : businesses.length === 0 ? (
          <p className="py-6 text-sm text-[#876A55] dark:text-[#C5A58C]">
            No businesses match this verification status.
          </p>
        ) : (
          businesses.map((b) => (
            <div key={b.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
              <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {b.name}
                    </p>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        b.verificationStatus === 'verified'
                          ? 'text-[#788653] dark:text-[#A1AD75]'
                          : b.verificationStatus === 'rejected'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-[#A95025] dark:text-[#E9B78F]'
                      }`}
                    >
                      · {b.verificationStatus.replace('_', ' ')}
                    </span>
                    {b.isSuspended && (
                      <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                        · Suspended
                      </span>
                    )}
                    {b.reverificationRequired && (
                      <span className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                        · Re-verification Triggered
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                    Owner: {b.ownerName} ({b.ownerEmail}) · {b.businessType} ·{' '}
                    {b.city || 'No city'} · Reg #: {b.registrationNumber || 'Not provided'}
                  </p>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                    Services: {b.serviceCount} · Bookings: {b.bookingCount} · Species:{' '}
                    {b.supportedSpecies.join(', ')}
                  </p>
                  {b.infoRequestedReason && (
                    <p className="text-xs text-[#A95025] dark:text-[#E9B78F]">
                      Info requested: {b.infoRequestedReason}
                    </p>
                  )}
                  {b.rejectionReason && (
                    <p className="text-xs text-red-700 dark:text-red-400">
                      Rejection reason: {b.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={notes[b.id] ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [b.id]: e.target.value }))}
                    placeholder="Reason / admin note..."
                    className="px-3 py-1.5 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl min-w-44 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                  />
                  <button
                    type="button"
                    onClick={() => handleVerify(b, 'verified')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerify(b, 'requires_info')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
                  >
                    Request Info
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerify(b, 'rejected')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 rounded-xl hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSuspendToggle(b)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
                  >
                    {b.isSuspended ? 'Reactivate' : 'Suspend'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {b.documents.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {b.documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={doc.signedUrl || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>
                          {doc.documentCategory}: {doc.documentName}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                    No verification documents uploaded yet.
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => toggleHistory(b.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Audit History</span>
                  {openHistoryId === b.id ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {openHistoryId === b.id && (
                <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2">
                  {(historyMap[b.id] ?? []).length === 0 ? (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      No audit entries recorded yet.
                    </p>
                  ) : (
                    (historyMap[b.id] ?? []).map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs border-b border-[#E8D3BF] dark:border-[#57402F] pb-2 last:border-b-0 last:pb-0"
                      >
                        <span className="text-[#60351F] dark:text-[#FFF1E3]">
                          <strong className="capitalize">{h.action.replace(/_/g, ' ')}</strong> ·{' '}
                          <span className="text-[#876A55] dark:text-[#C5A58C]">{h.summary}</span>
                        </span>
                        <span className="font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums shrink-0">
                          {new Date(h.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminMarketplaceGovernancePanel() {
  const [subTab, setSubTab] = useState<'categories' | 'moderation' | 'bookings'>('categories');
  const [categories, setCategories] = useState<BusinessCategoryItem[]>([]);
  const [reportedServices, setReportedServices] = useState<BusinessServiceItem[]>([]);
  const [reviews, setReviews] = useState<BusinessReviewItem[]>([]);
  const [bookings, setBookings] = useState<BusinessBookingItem[]>([]);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadGovernance = useCallback(async () => {
    setError(null);
    try {
      const [catRes, modRes, bkRes] = await Promise.all([
        fetchAdminMarketplaceCategories(),
        fetchAdminMarketplaceModeration(),
        fetchAdminMarketplaceBookings(),
      ]);
      setCategories(catRes.categories);
      setReportedServices(modRes.reportedServices);
      setReviews(modRes.reviews);
      setBookings(bkRes.bookings);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load marketplace governance data.'));
    }
  }, []);

  useEffect(() => {
    loadGovernance();
  }, [loadGovernance]);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    setError(null);
    setSuccess(null);
    try {
      await saveAdminMarketplaceCategory({
        name: catName.trim(),
        description: catDesc.trim(),
        displayOrder: categories.length + 1,
        isActive: true,
      });
      setCatName('');
      setCatDesc('');
      await loadGovernance();
      setSuccess('Marketplace category added.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add category.'));
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCategory = async (cat: BusinessCategoryItem) => {
    try {
      await saveAdminMarketplaceCategory({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageKey: cat.imageKey,
        displayOrder: cat.displayOrder,
        isActive: !cat.isActive,
      });
      await loadGovernance();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update category.'));
    }
  };

  return (
    <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
            Marketplace Oversight
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Marketplace Governance
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Manage service categories, moderate reported services and reviews, and audit bookings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'categories' as const, label: 'Categories' },
            {
              id: 'moderation' as const,
              label: `Moderation (${reportedServices.length + reviews.filter((r) => r.moderationStatus === 'reported').length})`,
            },
            { id: 'bookings' as const, label: `Bookings (${bookings.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer tabular-nums ${
                subTab === t.id
                  ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] border-[#A95025] dark:border-[#D77A42]'
                  : 'bg-[#F0DCC8] dark:bg-[#402B1E] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:bg-[#E8D3BF] dark:hover:bg-[#57402F]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-2.5"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-2xl px-4 py-2.5"
        >
          {success}
        </p>
      )}

      {subTab === 'categories' && (
        <div className="space-y-4">
          <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category Name"
              className="px-3.5 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
            <input
              type="text"
              required
              minLength={4}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short description..."
              className="px-3.5 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
            <button
              type="submit"
              disabled={savingCat}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{savingCat ? 'Saving...' : 'Add Category'}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((c) => (
              <div
                key={c.id}
                className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl flex items-start justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                    {c.name}
                  </p>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5 line-clamp-2">
                    {c.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleCategory(c)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-xl border shrink-0 transition-colors cursor-pointer ${
                    c.isActive
                      ? 'text-[#5B683B] dark:text-[#A1AD75] border-[#788653]/40 dark:border-[#A1AD75]/40 bg-[#788653]/10 dark:bg-[#A1AD75]/10'
                      : 'text-[#876A55] dark:text-[#C5A58C] border-[#E8D3BF] dark:border-[#57402F]'
                  }`}
                >
                  {c.isActive ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'moderation' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-2 tabular-nums">
              Reported Services ({reportedServices.length})
            </h3>
            {reportedServices.length === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                No reported services currently queued.
              </p>
            ) : (
              <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                {reportedServices.map((svc) => (
                  <div
                    key={svc.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                        {svc.name} · {svc.category}
                      </p>
                      <p className="text-xs text-[#A95025] dark:text-[#E9B78F]">
                        Report reason: {svc.reportedReason}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateAdminService(svc.id, 'clear_report');
                          await loadGovernance();
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
                      >
                        Clear Report
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateAdminService(svc.id, 'unpublish');
                          await loadGovernance();
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 rounded-xl hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                      >
                        Unpublish Service
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-2 tabular-nums">
              Customer Reviews Moderation ({reviews.length})
            </h3>
            {reviews.length === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                No marketplace reviews submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                        {rev.authorName} · {rev.rating}.0★ ·{' '}
                        <span className="capitalize text-xs font-normal text-[#876A55] dark:text-[#C5A58C]">
                          {rev.moderationStatus}
                        </span>
                      </p>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        {rev.comment || '(No written comment)'}
                        {rev.reportReason ? ` · Report: ${rev.reportReason}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateAdminReview(rev.id, 'approve');
                          await loadGovernance();
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-[#5B683B] dark:text-[#A1AD75] border border-[#788653]/40 dark:border-[#A1AD75]/40 bg-[#788653]/10 dark:bg-[#A1AD75]/10 rounded-xl hover:bg-[#788653]/20 transition-colors cursor-pointer"
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateAdminReview(rev.id, 'hide');
                          await loadGovernance();
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 rounded-xl hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'bookings' && (
        <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
          {bookings.length === 0 ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-4">
              No marketplace bookings recorded yet.
            </p>
          ) : (
            bookings.slice(0, 30).map((bk) => (
              <div
                key={bk.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                    {bk.serviceName}
                  </span>{' '}
                  · <span className="text-[#876A55] dark:text-[#C5A58C]">{bk.businessName}</span> ·{' '}
                  <span className="text-[#876A55] dark:text-[#C5A58C]">{bk.customerName}</span>
                </div>
                <div className="font-mono text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                  {bk.bookingDate || bk.scheduledAt.slice(0, 10)} {bk.startTime} ·{' '}
                  <strong className="capitalize text-[#A95025] dark:text-[#E9B78F]">
                    {bk.status}
                  </strong>{' '}
                  · {formatMoneyFromCents(bk.totalPriceCents, bk.currency)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
