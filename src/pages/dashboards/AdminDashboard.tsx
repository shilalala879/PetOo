import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  History,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { AccountSettingsPanel } from '../../components/AccountSettingsPanel';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createAdminSpecies,
  fetchAdminDashboardOverview,
  fetchAdminUsersList,
  fetchAdminVerificationQueues,
  fetchAdminVetVerificationHistory,
  fetchAdminVetVerifications,
  fetchPlatformSpecies,
  suspendAdminVetAccount,
  updateAdminUserRoleStatus,
  updateAdminVetVerification,
  verifyAdminBusiness,
} from '../../lib/vetPortalApi';
import type {
  AccountStatus,
  DashboardOverviewData,
  SpeciesItem,
  UserProfile,
  UserRole,
  VetPortalProfile,
  VetVerificationHistoryItem,
} from '../../types/petoo';

const ADMIN_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'vet-verification', label: 'Veterinarian Verification', icon: ShieldCheck },
  { id: 'business-verification', label: 'Business Verification', icon: Building2 },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'platform', label: 'Platform Management', icon: Sliders },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface AdminBusinessRow {
  id: string;
  ownerName: string;
  ownerEmail: string;
  name: string;
  businessType: string;
  city: string | null;
  verificationStatus: 'pending' | 'verified' | 'rejected';
}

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
  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [vets, setVets] = useState<VetPortalProfile[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [historyByVet, setHistoryByVet] = useState<Record<string, VetVerificationHistoryItem[]>>({});
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiryRow[]>([]);
  const [speciesList, setSpeciesList] = useState<SpeciesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Add new species form
  const [newSlug, setNewSlug] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newCareDomain, setNewCareDomain] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creatingSpecies, setCreatingSpecies] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!profile?.user) return;
    setLoading(true);
    setActionError(null);
    try {
      const [ovRes, usersRes, verRes, pgVetsRes, spRes] = await Promise.all([
        fetchAdminDashboardOverview(),
        fetchAdminUsersList(),
        fetchAdminVerificationQueues(),
        fetchAdminVetVerifications(),
        fetchPlatformSpecies(),
      ]);

      setOverview(ovRes.overview);
      setUsersList(usersRes.users);
      setVets(pgVetsRes.veterinarians);
      setBusinesses(verRes.businesses);
      setInquiries(verRes.inquiries);
      setSpeciesList(spRes.species);
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to load admin data from PostgreSQL.'));
    } finally {
      setLoading(false);
    }
  }, [profile?.user]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateAdminUserRoleStatus(userId, { role });
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Failed to update role.'));
    }
  };

  const handleStatusChange = async (userId: string, accountStatus: AccountStatus) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateAdminUserRoleStatus(userId, { accountStatus });
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Failed to update status.'));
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
      setActionError('Please enter a review note explaining what additional information is needed.');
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

  const handleVerifyBusiness = async (businessId: string, status: 'verified' | 'rejected') => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await verifyAdminBusiness(businessId, status);
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Verification update failed.'));
    }
  };

  const handleAddSpecies = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setCreatingSpecies(true);
    try {
      await createAdminSpecies({
        slug: newSlug,
        name: newName,
        category: newCategory,
        careDomain: newCareDomain,
        description: newDescription,
      });
      setNewSlug('');
      setNewName('');
      setNewCategory('');
      setNewCareDomain('');
      setNewDescription('');
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Could not add species.'));
    } finally {
      setCreatingSpecies(false);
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
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
            <p className="text-xs font-medium text-teal-800 dark:text-teal-400">
              Platform Administration
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              PetOo Governance Console
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Authoritative totals queried from PostgreSQL across registered users, veterinarian and
              partner verification queues, supported animal species, and public inquiries.
            </p>

            <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Total Users</span>
                <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {loading ? '—' : overview?.totalUsers ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  Pending Vets
                </span>
                <span className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                  {loading ? '—' : overview?.pendingVetVerifications ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  Pending Businesses
                </span>
                <span className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                  {loading ? '—' : overview?.pendingBusinessVerifications ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  Active Species
                </span>
                <span className="mt-1 font-mono text-2xl font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                  {loading ? '—' : overview?.speciesCount ?? 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              User Management
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Assign platform roles and account status directly in the PostgreSQL users registry.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Email Verified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {usersList.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{u.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                      >
                        <option value="pet_owner">Pet Owner</option>
                        <option value="veterinarian">Veterinarian</option>
                        <option value="business_owner">Pet Business</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.accountStatus}
                        onChange={(e) =>
                          handleStatusChange(u.id, e.target.value as AccountStatus)
                        }
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                      >
                        <option value="active">Active</option>
                        <option value="pending_verification">Pending</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {u.emailVerified ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Verified
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Unverified</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'vet-verification' && (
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
                              className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md ${
                                v.verificationStatus === 'verified'
                                  ? 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
                                  : v.verificationStatus === 'rejected'
                                    ? 'text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800'
                                    : v.verificationStatus === 'requires_info'
                                      ? 'text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800'
                                      : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {v.verificationStatus === 'requires_info'
                                ? 'Additional Info Requested'
                                : v.verificationStatus === 'verified'
                                  ? 'Approved'
                                  : v.verificationStatus === 'rejected'
                                    ? 'Rejected'
                                    : 'Pending'}
                            </span>
                            {isSuspended && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold border rounded-md text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800">
                                Account Suspended
                              </span>
                            )}
                            {v.reverificationRequired && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold border rounded-md text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800">
                                Re-verification Triggered
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {v.email}
                            {v.phone ? ` · ${v.phone}` : ''}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {v.qualification || 'Qualification not specified'} · {v.specialization}{' '}
                            · <span className="tabular-nums">{v.yearsExperience}</span> yrs experience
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
                          onClick={() => handleVerifyVet(v, 'verified')}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyVet(v, 'requires_info')}
                          className="px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 whitespace-nowrap cursor-pointer"
                        >
                          Request Info
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyVet(v, 'rejected')}
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSuspendVet(v)}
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
                        onClick={() => toggleVetHistory(v.id)}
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
      )}

      {activeTab === 'business-verification' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Pet-Care Business Verification Queue
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Approve grooming studios, boarding centers, and pet-care providers.
          </p>
          <div className="mt-6 divide-y divide-slate-100 dark:divide-slate-800">
            {businesses.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                No business applications submitted yet.
              </p>
            ) : (
              businesses.map((b) => (
                <div
                  key={b.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{b.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Owner: {b.ownerName} ({b.ownerEmail}) · {b.businessType} ·{' '}
                      {b.city || 'No city'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Status: <strong className="capitalize">{b.verificationStatus}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleVerifyBusiness(b.id, 'verified')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyBusiness(b.id, 'rejected')}
                      className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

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

      {activeTab === 'platform' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Extensible Species Registry
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Add new companion animal species without changing application code or database
              structure.
            </p>

            <form
              onSubmit={handleAddSpecies}
              className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl"
            >
              <input
                type="text"
                required
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="Slug (e.g. amphibians)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Display Name (e.g. Amphibians)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
              <input
                type="text"
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category (e.g. Exotic)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
              <input
                type="text"
                required
                value={newCareDomain}
                onChange={(e) => setNewCareDomain(e.target.value)}
                placeholder="Care Domain (e.g. Mist humidity, water dechlorination)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
              <textarea
                required
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Short species care overview..."
                className="sm:col-span-2 px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
              <div>
                <button
                  type="submit"
                  disabled={creatingSpecies}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {creatingSpecies ? 'Adding Species...' : 'Add Species'}
                </button>
              </div>
            </form>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {speciesList.map((sp) => (
                <div
                  key={sp.id}
                  className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono">{sp.slug}</span>
                    <span>{sp.category}</span>
                  </div>
                  <p className="mt-1 font-display font-semibold text-slate-900 dark:text-slate-100">
                    {sp.name}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'settings' && <AccountSettingsPanel />}
    </DashboardShell>
  );
}
