import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createBusinessStaffApi,
  fetchBusinessStaff,
  fetchBusinessStaffBookings,
  updateBusinessStaffApi,
} from '../../lib/marketplaceApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import type {
  BusinessBookingItem,
  BusinessStaffItem,
  BusinessStaffRole,
} from '../../types/petoo';

const ROLE_LABELS: Record<BusinessStaffRole, string> = {
  business_owner: 'Business Owner',
  business_manager: 'Business Manager',
  service_staff: 'Service Staff',
};

export function BusinessStaffSection({
  memberRole,
  onRefreshDashboard,
}: {
  memberRole?: BusinessStaffRole;
  onRefreshDashboard: () => Promise<void>;
}) {
  const canManageStaff = memberRole !== 'service_staff';
  const [staff, setStaff] = useState<BusinessStaffItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<BusinessStaffItem | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<BusinessStaffRole>('service_staff');
  const [specialization, setSpecialization] = useState('');
  const [availabilitySummary, setAvailabilitySummary] = useState('');

  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [staffHistory, setStaffHistory] = useState<Record<string, BusinessBookingItem[]>>({});
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchBusinessStaff();
      setStaff(res.staff);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load staff directory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openCreate = () => {
    setEditingMember(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setRole('service_staff');
    setSpecialization('');
    setAvailabilitySummary('Mon–Sat · 09:00–18:00');
    setFormOpen(true);
    setError(null);
  };

  const openEdit = (m: BusinessStaffItem) => {
    setEditingMember(m);
    setFullName(m.fullName);
    setEmail(m.email);
    setPhone(m.phone ?? '');
    setRole(m.role);
    setSpecialization(m.specialization ?? '');
    setAvailabilitySummary(m.availabilitySummary ?? '');
    setFormOpen(true);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      if (editingMember) {
        await updateBusinessStaffApi(editingMember.id, {
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          role,
          specialization: specialization.trim() || null,
          availabilitySummary: availabilitySummary.trim() || null,
        });
        setSuccess(`Updated team member "${fullName.trim()}".`);
      } else {
        await createBusinessStaffApi({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          role,
          specialization: specialization.trim() || null,
          availabilitySummary: availabilitySummary.trim() || null,
        });
        setSuccess(`Added "${fullName.trim()}" to your business team.`);
      }
      setFormOpen(false);
      setEditingMember(null);
      await Promise.all([loadStaff(), onRefreshDashboard()]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save staff member.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (m: BusinessStaffItem) => {
    setError(null);
    setSuccess(null);
    try {
      await updateBusinessStaffApi(m.id, { isActive: !m.isActive });
      await Promise.all([loadStaff(), onRefreshDashboard()]);
      setSuccess(m.isActive ? `${m.fullName} deactivated.` : `${m.fullName} reactivated.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update staff status.'));
    }
  };

  const toggleHistory = async (staffId: string) => {
    if (expandedStaffId === staffId) {
      setExpandedStaffId(null);
      return;
    }
    setExpandedStaffId(staffId);
    setLoadingHistoryId(staffId);
    try {
      const res = await fetchBusinessStaffBookings(staffId);
      setStaffHistory((prev) => ({ ...prev, [staffId]: res.bookings }));
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load staff booking history.'));
    } finally {
      setLoadingHistoryId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Staff &amp; Specialist Directory
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage groomers, trainers, sitters, and managers strictly scoped to your business.
            {!canManageStaff && ' Directory is read-only for Service Staff.'}
          </p>
        </div>
        {canManageStaff && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff Member</span>
          </button>
        )}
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

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#111827] border-2 border-violet-200 dark:border-violet-900 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {editingMember ? `Edit ${editingMember.fullName}` : 'Add Team Member'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Work Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Role *
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as BusinessStaffRole)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              >
                <option value="service_staff">Service Staff</option>
                <option value="business_manager">Business Manager</option>
                <option value="business_owner">Business Owner</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Specialization
              </label>
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="e.g. Feline Grooming & Avian Trim"
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Availability Notes
              </label>
              <input
                type="text"
                value={availabilitySummary}
                onChange={(e) => setAvailabilitySummary(e.target.value)}
                placeholder="Mon–Sat 9am–6pm"
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingMember ? 'Save Changes' : 'Add Member'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading staff...</p>
        ) : staff.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No additional team members added yet. Add groomers, trainers, or managers to assign bookings.
          </p>
        ) : (
          staff.map((m) => {
            const isOpen = expandedStaffId === m.id;
            const history = staffHistory[m.id] ?? [];
            return (
              <div key={m.id} className="p-5 sm:p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {m.fullName}
                      </p>
                      <span className="text-xs font-medium text-violet-700 dark:text-violet-400">
                        · {ROLE_LABELS[m.role]}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          m.isActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        · {m.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {m.email}
                      {m.phone ? ` · ${m.phone}` : ''}
                      {m.specialization ? ` · ${m.specialization}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {m.availabilitySummary || 'Standard business hours'} · Assigned:{' '}
                      {m.totalAssignedBookings ?? 0} · Completed: {m.completedAssignedBookings ?? 0}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleHistory(m.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Bookings</span>
                      {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {canManageStaff && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {m.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {m.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                    {loadingHistoryId === m.id ? (
                      <p className="text-xs text-slate-500">Loading assigned bookings...</p>
                    ) : history.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No bookings assigned to {m.fullName} yet.
                      </p>
                    ) : (
                      history.map((bk) => (
                        <div
                          key={bk.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-200/70 dark:border-slate-800 last:border-b-0"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {bk.serviceName} · {bk.customerName} ({bk.petName || 'Pet'})
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {bk.bookingDate} {bk.startTime} · {bk.status} ·{' '}
                            {formatMoneyFromCents(bk.totalPriceCents, bk.currency)}
                          </span>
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
  );
}
