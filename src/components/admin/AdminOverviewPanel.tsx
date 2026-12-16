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
import adminHeroPhoto from '../../assets/images/boutique_pet_sanctuary_1797428653095.jpg';
import type { AdminFullOverviewResponse, UserRole } from '../../types/petoo';

const ROLE_LABELS: Record<UserRole, string> = {
  pet_owner: 'Pet Owners',
  veterinarian: 'Veterinarians',
  business_owner: 'Pet Businesses',
  admin: 'Administrators',
};

const ROLE_BAR_COLORS: Record<UserRole, string> = {
  pet_owner: 'bg-[#A95025] dark:bg-[#D77A42]',
  veterinarian: 'bg-[#788653] dark:bg-[#A1AD75]',
  business_owner: 'bg-[#C47C4E] dark:bg-[#E9B78F]',
  admin: 'bg-[#60351F] dark:bg-[#C5A58C]',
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
      {/* Split Bento Governance Hero */}
      <div className="earthy-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
                Platform Administration
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                PetOo Governance Console
              </h2>
              <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl leading-relaxed">
                Live operational metrics across companion profiles, licensed veterinarians,
                marketplace businesses, and immutable governance audits.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateTab('analytics')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
              >
                <span>Platform Analytics</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('notifications')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Send Announcement</span>
              </button>
            </div>
          </div>

          {/* Primary KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-5 border-t border-[#E8D3BF] dark:border-[#57402F]">
            <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <div className="flex items-center justify-between text-xs text-[#876A55] dark:text-[#C5A58C]">
                <span>Total Users</span>
                <Users className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {loading ? '—' : m?.totalUsers ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                {loading
                  ? 'Loading...'
                  : `${m?.activeUsersCount ?? 0} active · ${m?.suspendedUsersCount ?? 0} suspended`}
              </p>
            </div>

            <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <div className="flex items-center justify-between text-xs text-[#876A55] dark:text-[#C5A58C]">
                <span>Registered Pets</span>
                <PawPrint className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {loading ? '—' : m?.registeredPetsCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                {loading
                  ? 'Loading...'
                  : `${m?.activeSpeciesCount ?? 0} active · ${m?.totalSpeciesCatalogCount ?? 0} catalog`}
              </p>
            </div>

            <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <div className="flex items-center justify-between text-xs text-[#876A55] dark:text-[#C5A58C]">
                <span>Bookings</span>
                <Calendar className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {loading ? '—' : m?.totalAppointments ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                {loading
                  ? 'Loading...'
                  : `${m?.vetAppointmentsCount ?? 0} vet · ${m?.marketplaceBookingsCount ?? 0} market`}
              </p>
            </div>

            <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
              <div className="flex items-center justify-between text-xs text-[#876A55] dark:text-[#C5A58C]">
                <span>Services</span>
                <Store className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {loading ? '—' : m?.publishedServicesCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                {loading
                  ? 'Loading...'
                  : `${m?.marketplaceServicesCount ?? 0} total · ${m?.reportedServicesCount ?? 0} flagged`}
              </p>
            </div>
          </div>
        </div>

        {/* Right Editorial Sanctuary Photography */}
        <div className="lg:col-span-4 relative min-h-56 lg:min-h-full bg-[#F0DCC8] dark:bg-[#402B1E]">
          <img
            src={adminHeroPhoto}
            alt="PetOo warm boutique care sanctuary"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#21150F]/85 via-[#21150F]/25 to-transparent" />
          <div className="relative h-full p-6 flex flex-col justify-end text-[#FFF9F2]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E9B78F]">
              Ecosystem Trust &amp; Safety
            </p>
            <p className="mt-1 font-display text-lg font-semibold leading-snug">
              Multi-species verification &amp; marketplace oversight
            </p>
            <p className="mt-1.5 text-xs text-[#F5E6D5]/90 tabular-nums">
              {m?.verifiedVetsCount ?? 0} verified vets · {m?.verifiedBusinessesCount ?? 0}{' '}
              verified partners
            </p>
          </div>
        </div>
      </div>

      {/* Verification & Governance Action Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('vet-verification')}
          className="earthy-card text-left p-5 rounded-3xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
              Veterinarian Queue
            </span>
            <ShieldCheck className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
            {loading ? '—' : m?.pendingVetVerifications ?? 0} pending
          </p>
          <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
            {m?.verifiedVetsCount ?? 0} verified clinicians · Review credentials
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('business-verification')}
          className="earthy-card text-left p-5 rounded-3xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
              Business Queue
            </span>
            <Building2 className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
            {loading ? '—' : m?.pendingBusinessVerifications ?? 0} pending
          </p>
          <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
            {m?.verifiedBusinessesCount ?? 0} active verified businesses · Review partners
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('reports')}
          className="earthy-card text-left p-5 rounded-3xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
              Inquiries &amp; Broadcasts
            </span>
            <MessageSquare className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
            {loading ? '—' : m?.totalInquiries ?? 0} inquiries
          </p>
          <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
            {m?.totalBroadcastsSent ?? 0} platform broadcasts delivered
          </p>
        </button>
      </div>

      {/* Role Distribution & Species Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="earthy-card rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Account Role Distribution
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
            >
              Manage Users
            </button>
          </div>
          <div className="mt-5 space-y-4">
            {(overview?.roleDistribution ?? []).map((item) => (
              <div key={item.role} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#60351F] dark:text-[#FFF1E3]">
                    {ROLE_LABELS[item.role]}
                  </span>
                  <span className="font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="h-2.5 bg-[#F0DCC8] dark:bg-[#402B1E] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${ROLE_BAR_COLORS[item.role]}`}
                    style={{ width: `${Math.max(item.percentage, item.count > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
            {!loading && (overview?.roleDistribution.length ?? 0) === 0 && (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">No user records yet.</p>
            )}
          </div>
        </div>

        <div className="earthy-card rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Registered Pets by Category
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('species')}
              className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
            >
              Manage Species
            </button>
          </div>
          <div className="mt-5 space-y-3.5">
            {loading ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                Loading species breakdown...
              </p>
            ) : (overview?.speciesBreakdown.length ?? 0) === 0 ? (
              <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-2">
                No pets are currently stored in PostgreSQL yet. Counts update automatically as pet
                owners register or sync companion profiles.
              </p>
            ) : (
              overview?.speciesBreakdown.map((item) => {
                const pct = Math.round((item.count / maxSpeciesCount) * 100);
                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#60351F] dark:text-[#FFF1E3]">
                        {item.category}
                      </span>
                      <span className="font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-2.5 bg-[#F0DCC8] dark:bg-[#402B1E] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#788653] dark:bg-[#A1AD75] rounded-full transition-all"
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
      <div className="earthy-card rounded-3xl p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Recent Platform Activity
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('audit-logs')}
            className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
          >
            View Full Audit Logs
          </button>
        </div>

        <div className="mt-4 divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
          {loading ? (
            <p className="py-4 text-xs text-[#876A55] dark:text-[#C5A58C]">
              Loading platform activity...
            </p>
          ) : (overview?.recentActivity.length ?? 0) === 0 ? (
            <div className="py-6 flex items-center gap-2.5 text-xs text-[#876A55] dark:text-[#C5A58C]">
              <ShieldAlert className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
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
                  <p className="font-medium text-[#60351F] dark:text-[#FFF1E3]">{log.summary}</p>
                  <p className="mt-0.5 text-[#876A55] dark:text-[#C5A58C]">
                    {log.action.replace(/_/g, ' ')} · {log.affectedEntity} ({log.entityId})
                  </p>
                </div>
                <div className="font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] shrink-0 tabular-nums">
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
