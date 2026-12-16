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

  const chartWidth = 680;
  const chartHeight = 180;
  const barGroupWidth = series.length > 0 ? chartWidth / series.length : chartWidth;

  return (
    <div className="space-y-6">
      <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
              <BarChart3 className="w-4 h-4" />
              <span>Real PostgreSQL Analytics</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Platform Growth, Clinical &amp; Marketplace Activity
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CalendarRange className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C]" />
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                  range === opt.value
                    ? 'bg-[#A95025] dark:bg-[#D77A42] border-[#A95025] dark:border-[#D77A42] text-[#FFF9F2] dark:text-[#21150F]'
                    : 'bg-[#F0DCC8] dark:bg-[#402B1E] border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#E8D3BF] dark:hover:bg-[#57402F]'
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
              className="p-2 text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}

        {/* Range Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">New Users</span>
            <p className="mt-1 font-mono text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {loading ? '—' : data?.summary.newUsersInRange ?? 0}
            </p>
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
              {data?.summary.totalUsersAllTime ?? 0} all-time
            </span>
          </div>
          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">Registered Pets</span>
            <p className="mt-1 font-mono text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {loading ? '—' : data?.summary.newPetsInRange ?? 0}
            </p>
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
              {data?.summary.totalPetsAllTime ?? 0} all-time
            </span>
          </div>
          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">Vet Appointments</span>
            <p className="mt-1 font-mono text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {loading ? '—' : data?.summary.vetAppointmentsInRange ?? 0}
            </p>
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
              {data?.vetActivity.completedAppointmentsInRange ?? 0} completed
            </span>
          </div>
          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
              Marketplace Bookings
            </span>
            <p className="mt-1 font-mono text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {loading ? '—' : data?.summary.marketplaceBookingsInRange ?? 0}
            </p>
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
              {data?.businessActivity.completedBookingsInRange ?? 0} completed
            </span>
          </div>
          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
              Clinical Consultations
            </span>
            <p className="mt-1 font-mono text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {loading ? '—' : data?.summary.consultationsInRange ?? 0}
            </p>
            <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
              {data?.vetActivity.verifiedCount ?? 0} verified vets
            </span>
          </div>
        </div>

        {/* Clean Responsive SVG Activity Time-Series Chart */}
        <div className="p-5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Activity Trends ({RANGE_OPTIONS.find((r) => r.value === range)?.label})
            </h3>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#60351F] dark:text-[#FFF1E3]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#A95025] dark:bg-[#D77A42] inline-block" />{' '}
                Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#788653] dark:bg-[#A1AD75] inline-block" />{' '}
                Pets
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#C47C4E] dark:bg-[#E9B78F] inline-block" />{' '}
                Vet Appts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#60351F] dark:bg-[#C5A58C] inline-block" />{' '}
                Bookings
              </span>
            </div>
          </div>

          {series.length === 0 ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-8 text-center">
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
                      className="text-[#E8D3BF] dark:text-[#57402F]"
                      strokeWidth={1}
                    />
                  );
                })}

                {series.map((pt, idx) => {
                  const groupX = idx * barGroupWidth;
                  const innerPad = Math.max(barGroupWidth * 0.14, 2);
                  const singleBarW = Math.max((barGroupWidth - innerPad * 2) / 4 - 1, 2);
                  const bars = [
                    { val: pt.userRegistrations, fill: '#A95025' },
                    { val: pt.petRegistrations, fill: '#788653' },
                    { val: pt.vetAppointments, fill: '#C47C4E' },
                    { val: pt.marketplaceBookings, fill: '#876A55' },
                  ];
                  const showLabel =
                    series.length <= 10 ||
                    idx === 0 ||
                    idx === series.length - 1 ||
                    idx % 5 === 0;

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
                          className="text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums"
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
        <div className="earthy-card rounded-3xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Veterinarian &amp; Business Operations
          </h3>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <p className="text-[#876A55] dark:text-[#C5A58C]">Veterinarians</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {data?.vetActivity.verifiedCount ?? 0} / {data?.vetActivity.totalProfiles ?? 0}
              </p>
              <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                Verified · {data?.vetActivity.pendingCount ?? 0} awaiting review
              </p>
            </div>

            <div className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <p className="text-[#876A55] dark:text-[#C5A58C]">Pet Businesses</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {data?.businessActivity.verifiedActiveCount ?? 0} /{' '}
                {data?.businessActivity.totalBusinesses ?? 0}
              </p>
              <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                Verified active · {data?.businessActivity.activeServicesCount ?? 0} services live
              </p>
            </div>
          </div>

          <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-xs space-y-1">
            <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Booking Fee Summary (Quoted Marketplace Value)
            </p>
            <p className="font-mono text-base font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
              {data?.businessActivity.confirmedOrCompletedGrossCents !== null &&
              data?.businessActivity.confirmedOrCompletedGrossCents !== undefined
                ? formatMoneyFromCents(data.businessActivity.confirmedOrCompletedGrossCents, 'INR')
                : 'No bookings recorded in range'}
            </p>
            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
              Paid settlements recorded: {data?.businessActivity.paidSettlementCount ?? 0}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              User Distribution
            </p>
            {(data?.roleDistribution ?? []).map((item) => (
              <div key={item.role} className="flex items-center justify-between text-xs">
                <span className="text-[#876A55] dark:text-[#C5A58C]">
                  {ROLE_LABELS[item.role]}
                </span>
                <span className="font-mono text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                  {item.count} ({item.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="earthy-card rounded-3xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Service Popularity Leaderboard
          </h3>
          {(data?.servicePopularity.length ?? 0) === 0 ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
              No marketplace services published yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
              {data?.servicePopularity.map((svc) => (
                <div
                  key={svc.serviceId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#60351F] dark:text-[#FFF1E3] truncate">
                      {svc.title}
                    </p>
                    <p className="text-[#876A55] dark:text-[#C5A58C]">{svc.category}</p>
                  </div>
                  <div className="font-mono text-right shrink-0 tabular-nums">
                    <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {svc.bookingsCount} bookings
                    </p>
                    <p className="text-[11px] text-[#788653] dark:text-[#A1AD75]">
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
        <div className="earthy-card rounded-2xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0 mt-0.5" />
          <ul className="text-xs text-[#876A55] dark:text-[#C5A58C] space-y-1">
            {data?.dataNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
