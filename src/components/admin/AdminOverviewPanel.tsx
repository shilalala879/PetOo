import {
  Activity,
  ArrowUpRight,
  Building2,
  Calendar,
  Megaphone,
  MessageSquare,
  PawPrint,
  ShieldAlert,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import type { AdminFullOverviewResponse, UserRole } from '../../types/petoo';

const ROLE_LABELS: Record<UserRole, string> = {
  pet_owner: 'Pet Owners',
  veterinarian: 'Veterinarians',
  business_owner: 'Pet Businesses',
  admin: 'Administrators',
};

const ROLE_BAR_COLORS: Record<UserRole, string> = {
  pet_owner: 'bg-teal-600 dark:bg-teal-500',
  veterinarian: 'bg-sky-600 dark:bg-sky-500',
  business_owner: 'bg-amber-600 dark:bg-amber-500',
  admin: 'bg-slate-700 dark:bg-slate-400',
};

interface AdminOverviewPanelProps {
  overview: AdminFullOverviewResponse | null;
  loading: boolean;
  onNavigateTab: (tabId: string) => void;
}

export function AdminOverviewPanel({
  overview,
  loading,
  onNavigateTab,
}: AdminOverviewPanelProps) {
  const m = overview?.metrics;
  const maxSpeciesCount = Math.max(
    ...(overview?.speciesBreakdown.map((item) => item.count) ?? [0]),
    1,
  );

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-teal-800 dark:text-teal-400">
              Platform Administration
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              PetOo Governance Console
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Live operational telemetry queried directly from PostgreSQL across user accounts,
              registered multi-species companions, veterinary clinics, marketplace partners, and
              governance activity.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <span>Platform Analytics</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('notifications')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Send Announcement</span>
            </button>
          </div>
        </div>

        {/* Primary KPI Grid */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800">
          <div className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Total Users</span>
              <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : m?.totalUsers ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {loading
                ? 'Loading...'
                : `${m?.activeUsersCount ?? 0} active · ${m?.suspendedUsersCount ?? 0} suspended`}
            </p>
          </div>

          <div className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Registered Pets</span>
              <PawPrint className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : m?.registeredPetsCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {loading
                ? 'Loading...'
                : `${m?.activeSpeciesCount ?? 0} active species · ${m?.totalSpeciesCatalogCount ?? 0} catalog types`}
            </p>
          </div>

          <div className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Appointments &amp; Bookings</span>
              <Calendar className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : m?.totalAppointments ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {loading
                ? 'Loading...'
                : `${m?.vetAppointmentsCount ?? 0} vet · ${m?.marketplaceBookingsCount ?? 0} marketplace`}
            </p>
          </div>

          <div className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Marketplace Services</span>
              <Store className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : m?.publishedServicesCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {loading
                ? 'Loading...'
                : `${m?.marketplaceServicesCount ?? 0} total · ${m?.reportedServicesCount ?? 0} flagged`}
            </p>
          </div>
        </div>

        {/* Verification & Governance Action Strip */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('vet-verification')}
            className="text-left p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl hover:border-teal-600/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Veterinarian Queue
              </span>
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              {loading ? '—' : m?.pendingVetVerifications ?? 0} pending
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {m?.verifiedVetsCount ?? 0} verified clinicians · Review credentials
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('business-verification')}
            className="text-left p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl hover:border-teal-600/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Business Queue
              </span>
              <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              {loading ? '—' : m?.pendingBusinessVerifications ?? 0} pending
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {m?.verifiedBusinessesCount ?? 0} active verified businesses · Review partners
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="text-left p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200/80 dark:border-slate-800 rounded-xl hover:border-teal-600/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Inquiries &amp; Broadcasts
              </span>
              <MessageSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {loading ? '—' : m?.totalInquiries ?? 0} inquiries
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {m?.totalBroadcastsSent ?? 0} platform broadcasts delivered
            </p>
          </button>
        </div>
      </div>

      {/* Role Distribution & Species Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Account Role Distribution
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Manage Users
            </button>
          </div>
          <div className="mt-5 space-y-4">
            {(overview?.roleDistribution ?? []).map((item) => (
              <div key={item.role} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {ROLE_LABELS[item.role]}
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${ROLE_BAR_COLORS[item.role]}`}
                    style={{ width: `${Math.max(item.percentage, item.count > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
            {!loading && (overview?.roleDistribution.length ?? 0) === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">No user records yet.</p>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Registered Pets by Category
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('species')}
              className="text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Manage Species
            </button>
          </div>
          <div className="mt-5 space-y-3">
            {loading ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Loading species breakdown...
              </p>
            ) : (overview?.speciesBreakdown.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                No pets are currently stored in PostgreSQL yet. Counts update automatically as pet
                owners register or sync companion profiles.
              </p>
            ) : (
              overview?.speciesBreakdown.map((item) => {
                const pct = Math.round((item.count / maxSpeciesCount) * 100);
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {item.category}
                      </span>
                      <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-700 dark:bg-teal-500 rounded-full"
                        style={{ width: `${Math.max(pct, 6)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Immutable Platform Activity */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Recent Platform Activity
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('audit-logs')}
            className="text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
          >
            View Full Audit Logs
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
              Loading platform activity...
            </p>
          ) : (overview?.recentActivity.length ?? 0) === 0 ? (
            <div className="py-6 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                No administrative governance actions have been recorded yet. Updates to roles,
                species, verifications, broadcasts, and settings will appear here automatically.
              </span>
            </div>
          ) : (
            overview?.recentActivity.map((log) => (
              <div
                key={log.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{log.summary}</p>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    {log.action.replace(/_/g, ' ')} · {log.affectedEntity} ({log.entityId})
                  </p>
                </div>
                <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                  {new Date(log.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
