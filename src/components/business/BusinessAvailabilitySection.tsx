import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarOff, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createBusinessAvailabilityApi,
  deleteBusinessAvailabilityApi,
  fetchBusinessAvailability,
  fetchBusinessOwnServices,
  fetchBusinessStaff,
} from '../../lib/marketplaceApi';
import type {
  BusinessAvailabilityRule,
  BusinessPortalProfile,
  BusinessServiceItem,
  BusinessStaffItem,
  BusinessStaffRole,
} from '../../types/petoo';

const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function BusinessAvailabilitySection({
  business,
  memberRole,
}: {
  business: BusinessPortalProfile;
  memberRole?: BusinessStaffRole;
}) {
  const canManageAvailability = memberRole !== 'service_staff';
  const [rules, setRules] = useState<BusinessAvailabilityRule[]>([]);
  const [services, setServices] = useState<BusinessServiceItem[]>([]);
  const [staff, setStaff] = useState<BusinessStaffItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [ruleKind, setRuleKind] = useState<'weekly' | 'specific_date' | 'holiday_block'>('weekly');
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [specificDate, setSpecificDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState('60');
  const [maxConcurrentBookings, setMaxConcurrentBookings] = useState('1');
  const [serviceId, setServiceId] = useState<string>('');
  const [staffId, setStaffId] = useState<string>('');
  const [blockReason, setBlockReason] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [availRes, svcRes, staffRes] = await Promise.all([
        fetchBusinessAvailability(),
        fetchBusinessOwnServices(),
        fetchBusinessStaff(),
      ]);
      setRules(availRes.availability);
      setServices(svcRes.services.filter((s) => !s.isArchived));
      setStaff(staffRes.staff.filter((m) => m.isActive));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load availability rules.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const isHolidayBlock = ruleKind === 'holiday_block';
      await createBusinessAvailabilityApi({
        serviceId: serviceId || null,
        staffId: staffId || null,
        dayOfWeek: ruleKind === 'weekly' ? dayOfWeek : null,
        specificDate: ruleKind !== 'weekly' ? specificDate : null,
        startTime,
        endTime,
        slotDurationMinutes: Number(slotDurationMinutes) || 60,
        maxConcurrentBookings: Number(maxConcurrentBookings) || 1,
        timezone: business.timezone || 'Asia/Kolkata',
        isAvailable: !isHolidayBlock,
        blockReason: isHolidayBlock ? blockReason.trim() || 'Holiday / Unavailable' : null,
      });
      setBlockReason('');
      await loadData();
      setSuccess(
        isHolidayBlock ? 'Unavailable / holiday block recorded.' : 'Availability window saved.',
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save availability rule.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ruleId: string) => {
    setError(null);
    setSuccess(null);
    try {
      await deleteBusinessAvailabilityApi(ruleId);
      await loadData();
      setSuccess('Rule removed.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to remove rule.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Availability &amp; Holiday Blocks
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure weekly hours, date-specific schedules, staff capacity, and holiday blocks in{' '}
          <span className="font-mono text-xs">{business.timezone || 'Asia/Kolkata'}</span>. Pet owners can only book open slots.
          {!canManageAvailability && ' Schedule rules are read-only for Service Staff.'}
        </p>

        {canManageAvailability && (
        <form onSubmit={handleCreate} className="mt-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'weekly' as const, label: 'Weekly Recurring Window' },
              { id: 'specific_date' as const, label: 'Specific Date Window' },
              { id: 'holiday_block' as const, label: 'Block Holiday / Leave' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setRuleKind(mode.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  ruleKind === mode.id
                    ? mode.id === 'holiday_block'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-violet-700 text-white border-violet-700'
                    : 'bg-[#FAFBF9] dark:bg-[#0B1120] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ruleKind === 'weekly' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Day of Week
                </label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                >
                  {DAY_LABELS.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Time
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Time
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>

            {ruleKind !== 'holiday_block' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Max Concurrent Bookings
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxConcurrentBookings}
                  onChange={(e) => setMaxConcurrentBookings(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Block Reason
                </label>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="e.g. Public Holiday / Maintenance"
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Scope: Service (optional)
              </label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              >
                <option value="">All Business Services</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Scope: Staff Member (optional)
              </label>
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              >
                <option value="">Any Available Staff</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>
            {ruleKind !== 'holiday_block' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Slot Step (minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={slotDurationMinutes}
                  onChange={(e) => setSlotDurationMinutes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl tabular-nums"
                />
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-2.5"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-2.5 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl disabled:opacity-60 cursor-pointer"
          >
            {ruleKind === 'holiday_block' ? (
              <CalendarOff className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>
              {saving
                ? 'Saving...'
                : ruleKind === 'holiday_block'
                  ? 'Add Unavailable Block'
                  : 'Add Availability Window'}
            </span>
          </button>
        </form>
        )}
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Configured Schedule &amp; Block Rules
        </h3>
        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <p className="text-sm text-slate-500 py-4">Loading availability rules...</p>
          ) : rules.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              No custom rules configured yet. Your business defaults to your operating hours, and adding explicit windows lets you control concurrency and holiday blocks.
            </p>
          ) : (
            rules.map((rule) => (
              <div
                key={rule.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!rule.isAvailable ? (
                      <CalendarOff className="w-4 h-4 text-red-600 dark:text-red-400" />
                    ) : (
                      <Clock className="w-4 h-4 text-violet-700 dark:text-violet-400" />
                    )}
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {rule.specificDate
                        ? `Date: ${rule.specificDate}`
                        : rule.dayOfWeek !== null
                          ? DAY_LABELS[rule.dayOfWeek]
                          : 'Recurring'}{' '}
                      ·{' '}
                      <span className="font-mono tabular-nums">
                        {rule.startTime}–{rule.endTime}
                      </span>
                    </span>
                    {!rule.isAvailable && (
                      <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                        Blocked ({rule.blockReason || 'Unavailable'})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rule.serviceName ? `Service: ${rule.serviceName}` : 'All services'} ·{' '}
                    {rule.staffName ? `Staff: ${rule.staffName}` : 'Any staff'}
                    {rule.isAvailable
                      ? ` · Max ${rule.maxConcurrentBookings} concurrent · ${rule.slotDurationMinutes}m steps`
                      : ''}
                  </p>
                </div>

                {canManageAvailability && (
                  <button
                    type="button"
                    onClick={() => handleDelete(rule.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 self-start sm:self-auto cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
