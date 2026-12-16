import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  History,
  LayoutDashboard,
  MessageSquare,
  PawPrint,
  Settings,
  ShieldCheck,
  Sliders,
  Store,
  Users,
} from 'lucide-react';
import { AccountSettingsPanel } from '../../components/AccountSettingsPanel';
import { AdminAnalyticsPanel } from '../../components/admin/AdminAnalyticsPanel';
import { AdminAuditLogsPanel } from '../../components/admin/AdminAuditLogsPanel';
import {
  AdminMarketplaceGovernancePanel,
  AdminMarketplaceVerificationPanel,
} from '../../components/admin/AdminMarketplacePanel';
import { AdminNotificationsPanel } from '../../components/admin/AdminNotificationsPanel';
import { AdminOverviewPanel } from '../../components/admin/AdminOverviewPanel';
import { AdminPlatformSettingsPanel } from '../../components/admin/AdminPlatformSettingsPanel';
import { AdminSpeciesPanel } from '../../components/admin/AdminSpeciesPanel';
import { AdminUsersPanel } from '../../components/admin/AdminUsersPanel';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { fetchAdminPlatformOverview } from '../../lib/adminPlatformApi';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchAdminVerificationQueues,
  fetchAdminVetRoleRequests,
  fetchAdminVetVerificationHistory,
  fetchAdminVetVerifications,
  reviewAdminVetRoleRequest,
  suspendAdminVetAccount,
  updateAdminVetVerification,
} from '../../lib/vetPortalApi';
import type {
  AdminFullOverviewResponse,
  VeterinarianRoleRequestItem,
  VetPortalProfile,
  VetVerificationHistoryItem,
} from '../../types/petoo';

const ADMIN_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'vet-verification', label: 'Veterinarian Verification', icon: ShieldCheck },
  { id: 'business-verification', label: 'Business Verification', icon: Building2 },
  { id: 'species', label: 'Species & Pets', icon: PawPrint },
  { id: 'marketplace', label: 'Marketplace', icon: Store },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'audit-logs', label: 'Audit Logs', icon: Activity },
  { id: 'platform-settings', label: 'Platform Settings', icon: Sliders },
  { id: 'reports', label: 'Inquiries', icon: MessageSquare },
  { id: 'settings', label: 'Account Settings', icon: Settings },
];

interface ContactInquiryRow {
  id: string;
  fullName: string;
  email: string;
  roleInterest: string;
  message: string;
  createdAt: string;
}

export function AdminDashboard() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState<AdminFullOverviewResponse | null>(null);
  const [vets, setVets] = useState<VetPortalProfile[]>([]);
  const [vetRoleRequests, setVetRoleRequests] = useState<VeterinarianRoleRequestItem[]>([]);
  const [roleRequestNotes, setRoleRequestNotes] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [historyByVet, setHistoryByVet] = useState<Record<string, VetVerificationHistoryItem[]>>({});
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [inquiries, setInquiries] = useState<ContactInquiryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!profile?.user) return;
    setLoading(true);
    setActionError(null);
    try {
      const [ovRes, verRes, pgVetsRes, roleReqRes] = await Promise.all([
        fetchAdminPlatformOverview(),
        fetchAdminVerificationQueues(),
        fetchAdminVetVerifications(),
        fetchAdminVetRoleRequests(),
      ]);

      setOverview(ovRes);
      setVets(pgVetsRes.veterinarians);
      setVetRoleRequests(roleReqRes.requests);
      setInquiries(verRes.inquiries);
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to load admin data from PostgreSQL.'));
    } finally {
      setLoading(false);
    }
  }, [profile?.user]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleReviewRoleRequest = async (
    reqItem: VeterinarianRoleRequestItem,
    decision: 'approve_pending_docs' | 'approve_verified' | 'reject',
  ) => {
    setActionError(null);
    setActionSuccess(null);
    const notes = roleRequestNotes[reqItem.id]?.trim() || null;
    try {
      await reviewAdminVetRoleRequest(reqItem.id, { decision, reviewNotes: notes });
      setRoleRequestNotes((prev) => ({ ...prev, [reqItem.id]: '' }));
      setActionSuccess(
        decision === 'reject'
          ? `Declined veterinarian role request for ${reqItem.fullName}.`
          : decision === 'approve_verified'
            ? `Approved and verified Dr. ${reqItem.fullName} for the Veterinarian Portal.`
            : `Updated ${reqItem.fullName} to Veterinarian (pending credential documents).`,
      );
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to review role-change request.'));
    }
  };

  const handleVerifyVet = async (
    vet: VetPortalProfile,
    status: 'verified' | 'rejected' | 'requires_info',
  ) => {
    setActionError(null);
    setActionSuccess(null);
    const note = reviewNotes[vet.id]?.trim() || '';
    if (status === 'requires_info' && !note) {
      setActionError(
        'Please enter a review note explaining what additional information is needed.',
      );
      return;
    }

    try {
      await updateAdminVetVerification(vet.id, status, note || null);
      setReviewNotes((prev) => ({ ...prev, [vet.id]: '' }));
      setActionSuccess(
        status === 'verified'
          ? `Dr. ${vet.fullName} approved and verified.`
          : status === 'requires_info'
            ? `Requested additional verification information from Dr. ${vet.fullName}.`
            : `Dr. ${vet.fullName} application rejected.`,
      );
      if (expandedHistoryIds[vet.id]) {
        const hist = await fetchAdminVetVerificationHistory(vet.id);
        setHistoryByVet((prev) => ({ ...prev, [vet.id]: hist.history }));
      }
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Verification update failed.'));
    }
  };

  const handleSuspendVet = async (vet: VetPortalProfile) => {
    setActionError(null);
    setActionSuccess(null);
    const isCurrentlySuspended = vet.accountStatus === 'suspended';
    const nextSuspended = !isCurrentlySuspended;
    const note = reviewNotes[vet.id]?.trim() || null;

    try {
      await suspendAdminVetAccount(vet.id, nextSuspended, note);
      setReviewNotes((prev) => ({ ...prev, [vet.id]: '' }));
      setActionSuccess(
        nextSuspended
          ? `Dr. ${vet.fullName} account suspended from clinical portal access.`
          : `Dr. ${vet.fullName} account reactivated.`,
      );
      if (expandedHistoryIds[vet.id]) {
        const hist = await fetchAdminVetVerificationHistory(vet.id);
        setHistoryByVet((prev) => ({ ...prev, [vet.id]: hist.history }));
      }
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to update veterinarian suspension state.'));
    }
  };

  const toggleVetHistory = async (vetId: string) => {
    const nextOpen = !expandedHistoryIds[vetId];
    setExpandedHistoryIds((prev) => ({ ...prev, [vetId]: nextOpen }));
    if (nextOpen) {
      setLoadingHistoryId(vetId);
      try {
        const res = await fetchAdminVetVerificationHistory(vetId);
        setHistoryByVet((prev) => ({ ...prev, [vetId]: res.history }));
      } catch (err) {
        setActionError(extractErrorMessage(err, 'Could not load audit history.'));
      } finally {
        setLoadingHistoryId(null);
      }
    }
  };

  return (
    <DashboardShell navItems={ADMIN_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {actionError && (
        <p
          role="alert"
          className="mb-6 text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3"
        >
          {actionError}
        </p>
      )}
      {actionSuccess && (
        <p
          role="status"
          className="mb-6 text-sm text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-2xl px-4 py-3"
        >
          {actionSuccess}
        </p>
      )}

      {activeTab === 'overview' && (
        <AdminOverviewPanel
          overview={overview}
          loading={loading}
          onNavigateTab={setActiveTab}
        />
      )}

      {activeTab === 'users' && (
        <AdminUsersPanel currentAdminId={profile?.user.id} onUpdated={loadAdminData} />
      )}

      {activeTab === 'vet-verification' && (
        <div className="space-y-6">
          {vetRoleRequests.length > 0 && (
            <div className="earthy-card rounded-3xl p-6 sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
                Role Transition Queue
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                Existing User Role-Change Requests (to Veterinarian)
              </h2>
              <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
                Existing Pet Owners or Business accounts applying for Veterinarian Portal access.
                Approving preserves all existing pet records.
              </p>
              <div className="mt-4 divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                {vetRoleRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          {reqItem.fullName}
                        </p>
                        <span className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
                          ({reqItem.email}) · Current: {reqItem.currentRole.replace('_', ' ')}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            reqItem.status === 'approved'
                              ? 'text-[#788653] dark:text-[#A1AD75]'
                              : reqItem.status === 'rejected'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-[#A95025] dark:text-[#E9B78F]'
                          }`}
                        >
                          · {reqItem.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        {reqItem.qualification || 'Qualification N/A'} · {reqItem.specialization} ·{' '}
                        <span className="tabular-nums">{reqItem.yearsExperience}</span> yrs ·
                        Clinic: {reqItem.clinicName} · License:{' '}
                        <span className="font-mono text-[#60351F] dark:text-[#FFF1E3]">
                          {reqItem.licenseNumber}
                        </span>
                      </p>
                      {reqItem.reviewNotes && (
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                          Review note: {reqItem.reviewNotes}
                        </p>
                      )}
                    </div>

                    {reqItem.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="text"
                          value={roleRequestNotes[reqItem.id] ?? ''}
                          onChange={(e) =>
                            setRoleRequestNotes((prev) => ({
                              ...prev,
                              [reqItem.id]: e.target.value,
                            }))
                          }
                          placeholder="Review note (optional)"
                          className="px-3 py-1.5 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl min-w-40 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleReviewRoleRequest(reqItem, 'approve_verified')}
                          className="px-3.5 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
                        >
                          Approve &amp; Verify
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleReviewRoleRequest(reqItem, 'approve_pending_docs')
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
                        >
                          Approve (Pending Docs)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewRoleRequest(reqItem, 'reject')}
                          className="px-3.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 rounded-xl hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="earthy-card rounded-3xl p-6 sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
              Clinical Governance
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Veterinarian Verification Queue
            </h2>
            <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
              Inspect veterinary degrees, registration numbers, clinic addresses, and uploaded
              documents. Approve, request more information, reject, or suspend practitioner access.
            </p>

            <div className="mt-6 divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
              {vets.length === 0 ? (
                <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-4">
                  No veterinarian applications submitted yet.
                </p>
              ) : (
                vets.map((v) => {
                  const isSuspended = v.accountStatus === 'suspended';
                  const historyOpen = Boolean(expandedHistoryIds[v.id]);
                  const historyItems = historyByVet[v.id] ?? [];

                  return (
                    <div key={v.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          {v.profilePhotoUrl ? (
                            <img
                              src={v.profilePhotoUrl}
                              alt={v.fullName}
                              referrerPolicy="no-referrer"
                              className="w-14 h-14 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center font-display font-bold text-[#A95025] dark:text-[#E9B78F] shrink-0">
                              {v.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                Dr. {v.fullName}
                              </p>
                              <span
                                className={`text-xs font-semibold ${
                                  v.verificationStatus === 'verified'
                                    ? 'text-[#788653] dark:text-[#A1AD75]'
                                    : v.verificationStatus === 'rejected'
                                      ? 'text-red-700 dark:text-red-400'
                                      : 'text-[#A95025] dark:text-[#E9B78F]'
                                }`}
                              >
                                ·{' '}
                                {v.verificationStatus === 'requires_info'
                                  ? 'Additional Info Requested'
                                  : v.verificationStatus === 'verified'
                                    ? 'Approved'
                                    : v.verificationStatus === 'rejected'
                                      ? 'Rejected'
                                      : 'Pending'}
                              </span>
                              {isSuspended && (
                                <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                                  · Account Suspended
                                </span>
                              )}
                              {v.reverificationRequired && (
                                <span className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                                  · Re-verification Triggered
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                              {v.email}
                              {v.phone ? ` · ${v.phone}` : ''}
                            </p>
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                              {v.qualification || 'Qualification not specified'} ·{' '}
                              {v.specialization} ·{' '}
                              <span className="tabular-nums">{v.yearsExperience}</span> yrs
                              experience
                            </p>
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                              Clinic: {v.clinicName || 'Not provided'}
                              {v.clinicAddress ? ` (${v.clinicAddress})` : ''}
                              {v.city ? ` · ${v.city}` : ''} · License:{' '}
                              <span className="font-mono text-[#60351F] dark:text-[#FFF1E3]">
                                {v.licenseNumber || 'Not provided'}
                              </span>
                            </p>
                            {v.infoRequestedReason && (
                              <p className="text-xs text-[#A95025] dark:text-[#E9B78F]">
                                Info requested: {v.infoRequestedReason}
                              </p>
                            )}
                            {v.rejectionReason && (
                              <p className="text-xs text-red-700 dark:text-red-400">
                                Rejection reason: {v.rejectionReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={reviewNotes[v.id] ?? ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [v.id]: e.target.value }))
                            }
                            placeholder="Reason / review note..."
                            className="px-3 py-1.5 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl min-w-48 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleVerifyVet(v, 'verified')}
                            className="px-3.5 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerifyVet(v, 'requires_info')}
                            className="px-3.5 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Request Info
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerifyVet(v, 'rejected')}
                            className="px-3.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 rounded-xl hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSuspendVet(v)}
                            className="px-3.5 py-1.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {isSuspended ? 'Reactivate Access' : 'Suspend Access'}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pl-0 sm:pl-17">
                        {v.documents && v.documents.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {v.documents.map((doc) => (
                              <a
                                key={doc.id}
                                href={doc.signedUrl}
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
                            No credential documents uploaded yet.
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => void toggleVetHistory(v.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Verification Audit History</span>
                          {historyOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {historyOpen && (
                        <div className="sm:ml-17 p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2">
                          {loadingHistoryId === v.id ? (
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                              Loading audit trail...
                            </p>
                          ) : historyItems.length === 0 ? (
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                              No verification transitions recorded yet.
                            </p>
                          ) : (
                            historyItems.map((item) => (
                              <div
                                key={item.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs border-b border-[#E8D3BF] dark:border-[#57402F] pb-2 last:border-b-0 last:pb-0"
                              >
                                <div>
                                  <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3] capitalize">
                                    {item.action.replace(/_/g, ' ')}
                                  </span>
                                  {item.summary && (
                                    <p className="text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                                      {item.summary}
                                    </p>
                                  )}
                                </div>
                                <div className="text-[#876A55] dark:text-[#C5A58C] font-mono text-[11px] shrink-0 tabular-nums capitalize">
                                  {item.actorRole.replace(/_/g, ' ')} ·{' '}
                                  {new Date(item.createdAt).toLocaleString()}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'business-verification' && (
        <AdminMarketplaceVerificationPanel onUpdated={loadAdminData} />
      )}

      {activeTab === 'species' && <AdminSpeciesPanel onUpdated={loadAdminData} />}

      {activeTab === 'marketplace' && <AdminMarketplaceGovernancePanel />}

      {activeTab === 'analytics' && <AdminAnalyticsPanel />}

      {activeTab === 'notifications' && <AdminNotificationsPanel onUpdated={loadAdminData} />}

      {activeTab === 'audit-logs' && <AdminAuditLogsPanel />}

      {activeTab === 'platform-settings' && <AdminPlatformSettingsPanel />}

      {activeTab === 'reports' && (
        <div className="earthy-card rounded-3xl p-6 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
            Public Inbox
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Contact &amp; Partnership Inquiries
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Messages submitted via the public landing page contact form.
          </p>
          <div className="mt-6 divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {inquiries.length === 0 ? (
              <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-4">
                No contact inquiries recorded yet.
              </p>
            ) : (
              inquiries.map((inq) => (
                <div key={inq.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {inq.fullName} ·{' '}
                      <span className="text-[#A95025] dark:text-[#E9B78F] font-medium">
                        {inq.roleInterest}
                      </span>
                    </p>
                    <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                      {new Date(inq.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">{inq.email}</p>
                  <p className="mt-2 text-sm text-[#60351F] dark:text-[#FFF1E3] leading-relaxed">
                    {inq.message}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'settings' && <AccountSettingsPanel />}
    </DashboardShell>
  );
}
