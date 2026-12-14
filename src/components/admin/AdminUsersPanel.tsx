import { useCallback, useEffect, useState } from 'react';
import { Eye, History, Search, Shield, X } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchAdminUserDetail,
  searchAdminPlatformUsers,
  updateAdminUserGovernance,
} from '../../lib/adminPlatformApi';
import type {
  AccountStatus,
  AdminUserDetailResponse,
  UserProfile,
  UserRole,
} from '../../types/petoo';

interface AdminUsersPanelProps {
  currentAdminId?: string;
  onUpdated?: () => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  pet_owner: 'Pet Owner',
  veterinarian: 'Veterinarian',
  business_owner: 'Pet Business',
  admin: 'Administrator',
};

const STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Active',
  pending_verification: 'Pending Verification',
  suspended: 'Suspended',
};

export function AdminUsersPanel({ currentAdminId, onUpdated }: AdminUsersPanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [reasonNote, setReasonNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminUserDetailResponse | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await searchAdminPlatformUsers({
        search: searchInput,
        role: roleFilter,
        status: statusFilter,
      });
      setUsers(res.users);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load users registry.'));
    } finally {
      setLoading(false);
    }
  }, [searchInput, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUsers();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  const inspectUser = async (userId: string) => {
    setLoadingDetailId(userId);
    setError(null);
    try {
      const detail = await fetchAdminUserDetail(userId);
      setSelectedDetail(detail);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load user details.'));
    } finally {
      setLoadingDetailId(null);
    }
  };

  const applyUserUpdate = async (
    targetUser: UserProfile,
    updates: { role?: UserRole; accountStatus?: AccountStatus },
  ) => {
    setError(null);
    setSuccess(null);
    setUpdatingId(targetUser.id);
    try {
      await updateAdminUserGovernance(targetUser.id, {
        ...updates,
        reason: reasonNote.trim() || null,
      });
      setReasonNote('');
      setSuccess(`Updated account governance for ${targetUser.email}.`);
      await loadUsers();
      if (selectedDetail?.user.id === targetUser.id) {
        const refreshed = await fetchAdminUserDetail(targetUser.id);
        setSelectedDetail(refreshed);
      }
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update user role or account status.'));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                User Management &amp; Role Governance
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Search accounts, inspect registered activity and status history, change roles, or
                suspend and reactivate platform access. The last active administrator is protected
                against accidental lockout.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {loading ? 'Loading...' : `${users.length} account(s)`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, email, phone, or UID..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="px-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
            >
              <option value="all">All Roles</option>
              <option value="pet_owner">Pet Owners</option>
              <option value="veterinarian">Veterinarians</option>
              <option value="business_owner">Pet Businesses</option>
              <option value="admin">Administrators</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by account status"
              className="px-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending_verification">Pending Verification</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label
              htmlFor="admin-user-reason"
              className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0"
            >
              Audit Reason (optional):
            </label>
            <input
              id="admin-user-reason"
              type="text"
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              placeholder="Applied to the next role or suspension change (recorded in account history)..."
              className="flex-1 px-3 py-1.5 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3.5 py-2.5"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3.5 py-2.5"
            >
              {success}
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Account Status</th>
                <th className="py-3 px-4 font-medium">Registered</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {!loading && users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No user accounts matched the current filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  const busy = updatingId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {u.fullName}
                          </p>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-teal-800 dark:text-teal-400">
                              · You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {u.email}
                          {u.emailVerified ? ' · Verified email' : ' · Unverified email'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.role}
                          disabled={busy}
                          onChange={(e) =>
                            void applyUserUpdate(u, { role: e.target.value as UserRole })
                          }
                          aria-label={`Role for ${u.email}`}
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg disabled:opacity-60"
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
                          disabled={busy}
                          onChange={(e) =>
                            void applyUserUpdate(u, {
                              accountStatus: e.target.value as AccountStatus,
                            })
                          }
                          aria-label={`Account status for ${u.email}`}
                          className={`px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border rounded-lg disabled:opacity-60 ${
                            u.accountStatus === 'suspended'
                              ? 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                              : u.accountStatus === 'pending_verification'
                                ? 'border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <option value="active">Active</option>
                          <option value="pending_verification">Pending Verification</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={loadingDetailId === u.id}
                            onClick={() => void inspectUser(u.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{loadingDetailId === u.id ? 'Loading...' : 'Inspect'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void applyUserUpdate(u, {
                                accountStatus:
                                  u.accountStatus === 'suspended' ? 'active' : 'suspended',
                              })
                            }
                            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-50 ${
                              u.accountStatus === 'suspended'
                                ? 'text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                : 'text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/40'
                            }`}
                          >
                            {u.accountStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Activity & Status History Inspector */}
      {selectedDetail && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-400">
                <Shield className="w-3.5 h-3.5" />
                <span>Account Inspection</span>
              </div>
              <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {selectedDetail.user.fullName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedDetail.user.email} · Role: {ROLE_LABELS[selectedDetail.user.role]} ·
                Status: {STATUS_LABELS[selectedDetail.user.accountStatus]}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-400 dark:text-slate-500">
                UID: {selectedDetail.user.firebaseUid} · Registered{' '}
                {new Date(selectedDetail.user.createdAt).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              aria-label="Close user inspector"
              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Synced Pets</span>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {selectedDetail.activitySummary.petsCount}
              </p>
            </div>
            <div className="p-3 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Vet Appointments
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {selectedDetail.activitySummary.appointmentsCount}
              </p>
            </div>
            <div className="p-3 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Marketplace Bookings
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {selectedDetail.activitySummary.marketplaceBookingsCount}
              </p>
            </div>
            <div className="p-3 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Unread Notifications
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {selectedDetail.activitySummary.unreadNotificationsCount}
              </p>
            </div>
          </div>

          {(selectedDetail.activitySummary.veterinarianProfile ||
            selectedDetail.activitySummary.businessProfile ||
            selectedDetail.activitySummary.pets.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {selectedDetail.activitySummary.pets.length > 0 && (
                <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-2">
                    Synced Companions
                  </p>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                    {selectedDetail.activitySummary.pets.map((p) => (
                      <li key={p.id}>
                        {p.name} · {p.category} ({p.species}) · {p.petStatus}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedDetail.activitySummary.veterinarianProfile && (
                <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Linked Veterinarian Profile
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Clinic:{' '}
                    {selectedDetail.activitySummary.veterinarianProfile.clinicName ||
                      'Not set'}{' '}
                    · Status:{' '}
                    {selectedDetail.activitySummary.veterinarianProfile.verificationStatus}
                  </p>
                </div>
              )}

              {selectedDetail.activitySummary.businessProfile && (
                <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Linked Business Profile
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    {selectedDetail.activitySummary.businessProfile.name} (
                    {selectedDetail.activitySummary.businessProfile.businessType}) · Verification:{' '}
                    {selectedDetail.activitySummary.businessProfile.verificationStatus}
                  </p>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              <History className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Account Role &amp; Status History</span>
            </div>
            {selectedDetail.statusHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No role or account status transitions recorded for this account yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {selectedDetail.statusHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 bg-[#FAFBF9] dark:bg-[#0B1120] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        Role: {h.previousRole} → {h.newRole} · Status: {h.previousStatus} →{' '}
                        {h.newStatus}
                      </p>
                      {h.reason && (
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                          Reason: {h.reason}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                      {new Date(h.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
