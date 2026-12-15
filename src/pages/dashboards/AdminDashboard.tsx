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
          className="mb-6 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {actionError}
        </p>
      )}
      {actionSuccess && (
        <p
          role="status"
          className="mb-6 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3"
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
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Existing User Role-Change Requests (to Veterinarian)
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Existing Pet Owners or Business accounts applying for Veterinarian Portal access. Approving preserves all existing pet records.
              </p>
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {vetRoleRequests.map((reqItem) => (
                  <div key={reqItem.id} className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {reqItem.fullName}
                        </p>
                        <span className="text-xs font-medium text-slate-500">
                          ({reqItem.email}) · Current: {reqItem.currentRole.replace('_', ' ')}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            reqItem.status === 'approved'
                              ? 'text-emerald-700'
                              : reqItem.status === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          · {reqItem.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {reqItem.qualification || 'Qualification N/A'} · {reqItem.specialization} ·{' '}
                        {reqItem.yearsExperience} yrs · Clinic: {reqItem.clinicName} · License:{' '}
                        <span className="font-mono">{reqItem.licenseNumber}</span>
                      </p>
                      {reqItem.reviewNotes && (
                        <p className="text-xs text-slate-500">Review note: {reqItem.reviewNotes}</p>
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
                          className="px-3 py-1.5 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg min-w-40"
                        />
                        <button
                          type="button"
                          onClick={() => void handleReviewRoleRequest(reqItem, 'approve_verified')}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                        >
                          Approve &amp; Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewRoleRequest(reqItem, 'approve_pending_docs')}
                          className="px-3 py-1.5 text-xs font-semibold text-sky-800 border border-sky-200 rounded-lg hover:bg-sky-50 cursor-pointer"
                        >
                          Approve (Pending Docs)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewRoleRequest(reqItem, 'reject')}
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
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

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Veterinarian Verification Queue
            </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect veterinary degrees, registration numbers, clinic addresses, and uploaded
            documents. Approve, request more information, reject, or suspend practitioner access.
          </p>
          <div className="mt-6 divide-y divide-slate-100 dark:divide-slate-800">
            {vets.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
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
                            className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-[#F2F6F3] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-display font-bold text-teal-800 dark:text-teal-300 shrink-0">
                            {v.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              Dr. {v.fullName}
                            </p>
                            <span
                              className={`text-xs font-semibold ${
                                v.verificationStatus === 'verified'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : v.verificationStatus === 'rejected'
                                    ? 'text-red-700 dark:text-red-400'
                                    : v.verificationStatus === 'requires_info'
                                      ? 'text-sky-700 dark:text-sky-400'
                                      : 'text-amber-700 dark:text-amber-400'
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
                              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                                · Re-verification Triggered
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {v.email}
                            {v.phone ? ` · ${v.phone}` : ''}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {v.qualification || 'Qualification not specified'} · {v.specialization}{' '}
                            · <span className="tabular-nums">{v.yearsExperience}</span> yrs
                            experience
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Clinic: {v.clinicName || 'Not provided'}
                            {v.clinicAddress ? ` (${v.clinicAddress})` : ''}
                            {v.city ? ` · ${v.city}` : ''} · License:{' '}
                            <span className="font-mono text-slate-800 dark:text-slate-200">
                              {v.licenseNumber || 'Not provided'}
                            </span>
                          </p>
                          {v.infoRequestedReason && (
                            <p className="text-xs text-sky-800 dark:text-sky-300">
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
                          className="px-3 py-1.5 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg min-w-48"
                        />
                        <button
                          type="button"
                          onClick={() => void handleVerifyVet(v, 'verified')}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyVet(v, 'requires_info')}
                          className="px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 whitespace-nowrap cursor-pointer"
                        >
                          Request Info
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyVet(v, 'rejected')}
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSuspendVet(v)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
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
                              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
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
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          No credential documents uploaded yet.
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => void toggleVetHistory(v.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 cursor-pointer"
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
                      <div className="sm:ml-17 p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                        {loadingHistoryId === v.id ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Loading audit trail...
                          </p>
                        ) : historyItems.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No verification transitions recorded yet.
                          </p>
                        ) : (
                          historyItems.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs border-b border-slate-200/70 dark:border-slate-800 pb-2 last:border-b-0 last:pb-0"
                            >
                              <div>
                                <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                                  {item.action.replace(/_/g, ' ')}
                                </span>
                                {item.summary && (
                                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                                    {item.summary}
                                  </p>
                                )}
                              </div>
                              <div className="text-slate-400 dark:text-slate-500 font-mono text-[11px] shrink-0 tabular-nums capitalize">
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
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Contact &amp; Partnership Inquiries
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Messages submitted via the public landing page contact form.
          </p>
          <div className="mt-6 divide-y divide-slate-100 dark:divide-slate-800">
            {inquiries.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                No contact inquiries recorded yet.
              </p>
            ) : (
              inquiries.map((inq) => (
                <div key={inq.id} className="py-4">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {inq.fullName} ·{' '}
                      <span className="text-teal-800 dark:text-teal-400 font-normal">
                        {inq.roleInterest}
                      </span>
                    </p>
                    <span className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                      {new Date(inq.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{inq.email}</p>
                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{inq.message}</p>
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
