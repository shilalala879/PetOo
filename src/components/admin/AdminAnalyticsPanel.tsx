import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CalendarRange, Info, RefreshCw } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import { fetchAdminPlatformAnalytics } from '../../lib/adminPlatformApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import type {
  AdminAnalyticsRange,
  AdminPlatformAnalyticsResponse,
  UserRole,
} from '../../types/petoo';

const RANGE_OPTIONS: Array<{ value: AdminAnalyticsRange; label: string }> = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'all', label: 'All Time' },
];

const ROLE_LABELS: Record<UserRole, string> = {
  pet_owner: 'Pet Owners',
  veterinarian: 'Veterinarians',
  business_owner: 'Pet Businesses',
  admin: 'Administrators',
};

export function AdminAnalyticsPanel() {
  const [range, setRange] = useState<AdminAnalyticsRange>('30d');
  const [data, setData] = useState<AdminPlatformAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminPlatformAnalytics(range);
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load platform analytics.'));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const series = data?.timeSeries ?? [];
  const maxSeriesVal = Math.max(
    1,
    ...series.flatMap((pt) => [
      pt.userRegistrations,
      pt.petRegistrations,
      pt.vetAppointments,
      pt.marketplaceBookings,
    ]),
  );

  // Sample visible bar labels when there are 30 points
  const chartWidth = 680;
  const chartHeight = 180;
  const barGroupWidth = series.length > 0 ? chartWidth / series.length : chartWidth;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-400">
              <BarChart3 className="w-4 h-4" />
              <span>Real PostgreSQL Analytics</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Platform Growth, Clinical &amp; Marketplace Activity
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CalendarRange className="w-4 h-4 text-slate-400" />
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  range === opt.value
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-[#FAFBF9] dark:bg-[#0B1120] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              aria-label="Refresh analytics"
              className="p-1.5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3.5 py-2.5"
          >
            {error}
          </p>
        )}

        {/* Range Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">New Users</span>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : data?.summary.newUsersInRange ?? 0}
            </p>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {data?.summary.totalUsersAllTime ?? 0} all-time
            </span>
          </div>
          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Registered Pets</span>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : data?.summary.newPetsInRange ?? 0}
            </p>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {data?.summary.totalPetsAllTime ?? 0} all-time
            </span>
          </div>
          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Vet Appointments</span>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : data?.summary.vetAppointmentsInRange ?? 0}
            </p>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {data?.vetActivity.completedAppointmentsInRange ?? 0} completed
            </span>
          </div>
          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Marketplace Bookings
            </span>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : data?.summary.marketplaceBookingsInRange ?? 0}
            </p>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {data?.businessActivity.completedBookingsInRange ?? 0} completed
            </span>
          </div>
          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Clinical Consultations
            </span>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : data?.summary.consultationsInRange ?? 0}
            </p>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {data?.vetActivity.verifiedCount ?? 0} verified vets
            </span>
          </div>
        </div>

        {/* Clean Responsive SVG Activity Time-Series Chart */}
        <div className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Activity Trends ({RANGE_OPTIONS.find((r) => r.value === range)?.label})
            </h3>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" /> Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 inline-block" /> Pets
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-600 inline-block" /> Vet Appts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" /> Bookings
              </span>
            </div>
          </div>

          {series.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No dated records within this window.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight + 28}`}
                className="w-full min-w-[520px] h-52"
                role="img"
                aria-label="Platform activity trends chart"
              >
                {/* Horizontal reference lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                  const y = chartHeight - step * (chartHeight - 16);
                  return (
                    <line
                      key={step}
                      x1={0}
                      x2={chartWidth}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeWidth={1}
                    />
                  );
                })}

                {series.map((pt, idx) => {
                  const groupX = idx * barGroupWidth;
                  const innerPad = Math.max(barGroupWidth * 0.14, 2);
                  const singleBarW = Math.max((barGroupWidth - innerPad * 2) / 4 - 1, 2);
                  const bars = [
                    { val: pt.userRegistrations, fill: '#0D9488' },
                    { val: pt.petRegistrations, fill: '#0284C7' },
                    { val: pt.vetAppointments, fill: '#D97706' },
                    { val: pt.marketplaceBookings, fill: '#6366F1' },
                  ];
                  const showLabel =
                    series.length <= 10 || idx === 0 || idx === series.length - 1 || idx % 5 === 0;

                  return (
                    <g key={pt.period}>
                      {bars.map((b, bIdx) => {
                        const barH = (b.val / maxSeriesVal) * (chartHeight - 20);
                        const x = groupX + innerPad + bIdx * (singleBarW + 1);
                        const y = chartHeight - barH;
                        return (
                          <rect
                            key={bIdx}
                            x={x}
                            y={y}
                            width={singleBarW}
                            height={Math.max(barH, b.val > 0 ? 3 : 0)}
                            rx={1.5}
                            fill={b.fill}
                          >
                            <title>{`${pt.period}: ${b.val}`}</title>
                          </rect>
                        );
                      })}
                      {showLabel && (
                        <text
                          x={groupX + barGroupWidth / 2}
                          y={chartHeight + 18}
                          textAnchor="middle"
                          fontSize="9"
                          fill="currentColor"
                          className="text-slate-400 dark:text-slate-500 font-mono"
                        >
                          {pt.period.length === 10 ? pt.period.slice(5) : pt.period}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Role Distribution, Vet & Business Activity, Service Popularity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Veterinarian &amp; Business Operations
          </h3>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
              <p className="text-slate-500 dark:text-slate-400">Veterinarians</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {data?.vetActivity.verifiedCount ?? 0} / {data?.vetActivity.totalProfiles ?? 0}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Verified · {data?.vetActivity.pendingCount ?? 0} awaiting review
              </p>
            </div>

            <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
              <p className="text-slate-500 dark:text-slate-400">Pet Businesses</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {data?.businessActivity.verifiedActiveCount ?? 0} /{' '}
                {data?.businessActivity.totalBusinesses ?? 0}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Verified active · {data?.businessActivity.activeServicesCount ?? 0} services live
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl text-xs space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Booking Fee Summary (Quoted Marketplace Value)
            </p>
            <p className="font-mono text-base font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
              {data?.businessActivity.confirmedOrCompletedGrossCents !== null &&
              data?.businessActivity.confirmedOrCompletedGrossCents !== undefined
                ? formatMoneyFromCents(data.businessActivity.confirmedOrCompletedGrossCents, 'INR')
                : 'No bookings recorded in range'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Paid settlements recorded: {data?.businessActivity.paidSettlementCount ?? 0}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              User Distribution
            </p>
            {(data?.roleDistribution ?? []).map((item) => (
              <div key={item.role} className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">{ROLE_LABELS[item.role]}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {item.count} ({item.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Service Popularity Leaderboard
          </h3>
          {(data?.servicePopularity.length ?? 0) === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No marketplace services published yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data?.servicePopularity.map((svc) => (
                <div
                  key={svc.serviceId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {svc.title}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">{svc.category}</p>
                  </div>
                  <div className="font-mono text-right shrink-0 tabular-nums">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {svc.bookingsCount} bookings
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {svc.completedCount} completed
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transparent Data Provenance Notes */}
      {(data?.dataNotes.length ?? 0) > 0 && (
        <div className="bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
            {data?.dataNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
