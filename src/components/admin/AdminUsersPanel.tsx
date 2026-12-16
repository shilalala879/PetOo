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
      <div className="earthy-card rounded-3xl overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-[#E8D3BF] dark:border-[#57402F] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
                Directory &amp; Access Control
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                User Management &amp; Role Governance
              </h2>
              <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
                Search accounts, inspect registered activity and status history, change roles, or
                suspend and reactivate platform access. The last active administrator is protected
                against accidental lockout.
              </p>
            </div>
            <span className="font-mono text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums shrink-0">
              {loading ? 'Loading...' : `${users.length} account(s)`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, email, phone, or UID..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
              className="px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
              className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C] shrink-0"
            >
              Audit Reason (optional):
            </label>
            <input
              id="admin-user-reason"
              type="text"
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              placeholder="Applied to the next role or suspension change (recorded in account history)..."
              className="flex-1 px-3 py-1.5 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="text-xs text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-xl px-3.5 py-2.5"
            >
              {success}
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F0DCC8]/65 dark:bg-[#402B1E]/65 text-xs text-[#876A55] dark:text-[#C5A58C] border-b border-[#E8D3BF] dark:border-[#57402F]">
              <tr>
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Account Status</th>
                <th className="py-3 px-4 font-medium">Registered</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
              {!loading && users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 px-4 text-center text-xs text-[#876A55] dark:text-[#C5A58C]"
                  >
                    No user accounts matched the current filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  const busy = updatingId === u.id;
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-[#F5E6D5]/55 dark:hover:bg-[#21150F]/55 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-[#60351F] dark:text-[#FFF1E3]">
                            {u.fullName}
                          </p>
                          {isSelf && (
                            <span className="text-[11px] font-semibold text-[#A95025] dark:text-[#E9B78F]">
                              · You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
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
                          className="px-2.5 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl disabled:opacity-60 focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
                          className={`px-2.5 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#21150F] border rounded-xl disabled:opacity-60 focus:outline-none ${
                            u.accountStatus === 'suspended'
                              ? 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                              : u.accountStatus === 'pending_verification'
                                ? 'border-[#A95025]/50 dark:border-[#E9B78F]/50 text-[#A95025] dark:text-[#E9B78F]'
                                : 'border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3]'
                          }`}
                        >
                          <option value="active">Active</option>
                          <option value="pending_verification">Pending Verification</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={loadingDetailId === u.id}
                            onClick={() => void inspectUser(u.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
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
                            className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer disabled:opacity-50 ${
                              u.accountStatus === 'suspended'
                                ? 'text-[#5B683B] dark:text-[#A1AD75] border-[#788653]/40 dark:border-[#A1AD75]/40 bg-[#788653]/10 dark:bg-[#A1AD75]/10 hover:bg-[#788653]/20'
                                : 'text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100/70 dark:hover:bg-red-950/50'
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
        <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
                <Shield className="w-3.5 h-3.5" />
                <span>Account Inspection</span>
              </div>
              <h3 className="mt-1 font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                {selectedDetail.user.fullName}
              </h3>
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                {selectedDetail.user.email} · Role: {ROLE_LABELS[selectedDetail.user.role]} ·
                Status: {STATUS_LABELS[selectedDetail.user.accountStatus]}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                UID: {selectedDetail.user.firebaseUid} · Registered{' '}
                {new Date(selectedDetail.user.createdAt).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              aria-label="Close user inspector"
              className="p-2 text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">Synced Pets</span>
              <p className="mt-1 font-mono text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {selectedDetail.activitySummary.petsCount}
              </p>
            </div>
            <div className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                Vet Appointments
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {selectedDetail.activitySummary.appointmentsCount}
              </p>
            </div>
            <div className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                Marketplace Bookings
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {selectedDetail.activitySummary.marketplaceBookingsCount}
              </p>
            </div>
            <div className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                Unread Notifications
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {selectedDetail.activitySummary.unreadNotificationsCount}
              </p>
            </div>
          </div>

          {(selectedDetail.activitySummary.veterinarianProfile ||
            selectedDetail.activitySummary.businessProfile ||
            selectedDetail.activitySummary.pets.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {selectedDetail.activitySummary.pets.length > 0 && (
                <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-2">
                    Synced Companions
                  </p>
                  <ul className="space-y-1 text-[#876A55] dark:text-[#C5A58C]">
                    {selectedDetail.activitySummary.pets.map((p) => (
                      <li key={p.id}>
                        {p.name} · {p.category} ({p.species}) · {p.petStatus}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedDetail.activitySummary.veterinarianProfile && (
                <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Linked Veterinarian Profile
                  </p>
                  <p className="text-[#876A55] dark:text-[#C5A58C]">
                    Clinic:{' '}
                    {selectedDetail.activitySummary.veterinarianProfile.clinicName || 'Not set'} ·
                    Status: {selectedDetail.activitySummary.veterinarianProfile.verificationStatus}
                  </p>
                </div>
              )}

              {selectedDetail.activitySummary.businessProfile && (
                <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-1">
                    Linked Business Profile
                  </p>
                  <p className="text-[#876A55] dark:text-[#C5A58C]">
                    {selectedDetail.activitySummary.businessProfile.name} (
                    {selectedDetail.activitySummary.businessProfile.businessType}) · Verification:{' '}
                    {selectedDetail.activitySummary.businessProfile.verificationStatus}
                  </p>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-2">
              <History className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
              <span>Account Role &amp; Status History</span>
            </div>
            {selectedDetail.statusHistory.length === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                No role or account status transitions recorded for this account yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl overflow-hidden">
                {selectedDetail.statusHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#60351F] dark:text-[#FFF1E3]">
                        Role: {h.previousRole} → {h.newRole} · Status: {h.previousStatus} →{' '}
                        {h.newStatus}
                      </p>
                      {h.reason && (
                        <p className="text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                          Reason: {h.reason}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums shrink-0">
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
