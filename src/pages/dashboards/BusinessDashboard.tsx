import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Clock,
  CreditCard,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Settings,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { AccountSettingsPanel } from '../../components/AccountSettingsPanel';
import { BusinessAvailabilitySection } from '../../components/business/BusinessAvailabilitySection';
import { BusinessBookingsSection } from '../../components/business/BusinessBookingsSection';
import { BusinessCustomersSection } from '../../components/business/BusinessCustomersSection';
import { BusinessMessagesSection } from '../../components/business/BusinessMessagesSection';
import { BusinessOnboardingSection } from '../../components/business/BusinessOnboardingSection';
import { BusinessReviewsSection } from '../../components/business/BusinessReviewsSection';
import { BusinessServicesSection } from '../../components/business/BusinessServicesSection';
import { BusinessStaffSection } from '../../components/business/BusinessStaffSection';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchBusinessDashboardOverview,
  fetchBusinessPortalMe,
} from '../../lib/marketplaceApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import type {
  BusinessCategoryItem,
  BusinessDashboardOverviewResponse,
  BusinessPortalProfile,
  BusinessVerificationDocItem,
} from '../../types/petoo';

const BUSINESS_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'services', label: 'Services', icon: Briefcase },
  { id: 'bookings', label: 'Bookings', icon: CalendarRange },
  { id: 'availability', label: 'Availability', icon: Clock },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'staff', label: 'Staff', icon: UserCheck },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'business-profile', label: 'Business Profile', icon: Building2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BusinessDashboard() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    initialTab && BUSINESS_NAV.some((item) => item.id === initialTab) ? initialTab : 'overview',
  );
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [business, setBusiness] = useState<BusinessPortalProfile | null>(null);
  const [documents, setDocuments] = useState<BusinessVerificationDocItem[]>([]);
  const [categories, setCategories] = useState<BusinessCategoryItem[]>([]);
  const [auditHistory, setAuditHistory] = useState<
    Array<{ id: string; action: string; summary: string; createdAt: string }>
  >([]);
  const [overview, setOverview] = useState<BusinessDashboardOverviewResponse | null>(null);

  const loadWorkspace = useCallback(async () => {
    setError(null);
    try {
      const [meRes, dashRes] = await Promise.all([
        fetchBusinessPortalMe(),
        fetchBusinessDashboardOverview(),
      ]);
      setBusiness(meRes.business);
      setDocuments(meRes.documents);
      setCategories(meRes.categories);
      setAuditHistory(meRes.auditHistory);
      setOverview(dashRes);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load business workspace from PostgreSQL.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const canManageBusiness =
    !overview ||
    overview.memberRole === 'business_owner' ||
    overview.memberRole === 'business_manager';

  const handleOpenChat = (conversationId?: string) => {
    if (conversationId) {
      setSelectedConversationId(conversationId);
    }
    setActiveTab('messages');
  };

  return (
    <DashboardShell navItems={BUSINESS_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {error && (
        <p
          role="alert"
          className="mb-6 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}

      {loading || !business ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading PetOo Business Workspace...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              {/* Hero Summary Card */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {business.logoUrl ? (
                      <img
                        src={business.logoUrl}
                        alt={business.name}
                        className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300 flex items-center justify-center font-display font-bold text-xl shrink-0">
                        {business.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                        <span className="text-violet-700 dark:text-violet-400">
                          {business.businessType}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span
                          className={`capitalize font-semibold ${
                            business.isSuspended
                              ? 'text-red-700 dark:text-red-400'
                              : business.verificationStatus === 'verified'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : business.verificationStatus === 'rejected'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {business.isSuspended
                            ? 'Suspended'
                            : business.verificationStatus.replace('_', ' ')}
                        </span>
                        {business.city && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="text-slate-500 dark:text-slate-400">{business.city}</span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                        {business.name}
                      </h2>
                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                        {business.verificationStatus === 'verified'
                          ? 'Your storefront is verified and discoverable by pet parents across the PetOo Marketplace.'
                          : 'Complete your onboarding details and upload registration documents so an administrator can verify your storefront.'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {canManageBusiness && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('services')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Service
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <CalendarRange className="w-3.5 h-3.5" />
                      Manage Bookings
                    </button>
                    {canManageBusiness && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveTab('staff')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Manage Staff
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('business-profile')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Edit Profile
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Real KPI Grid */}
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Total Bookings
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {overview.metrics.totalBookings}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Pending Requests
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {overview.metrics.pendingBookings}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Confirmed
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {overview.metrics.confirmedBookings}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Customers
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {overview.metrics.totalCustomers}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Published Services
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-violet-700 dark:text-violet-400 tabular-nums">
                      {overview.metrics.publishedServicesCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Average Rating
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {overview.metrics.averageRating ? `${overview.metrics.averageRating.toFixed(1)}★` : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Honest Revenue & Payment Notice */}
              <div className="bg-[#FAF8FF] dark:bg-[#17132B] border border-violet-200/80 dark:border-violet-900/60 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CreditCard className="w-5 h-5 text-violet-700 dark:text-violet-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Recorded Paid Revenue:{' '}
                      <span className="font-mono tabular-nums">
                        {formatMoneyFromCents(
                          overview.paymentSummary.recordedRevenueCents,
                          overview.paymentSummary.currency,
                        )}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {overview.paymentSummary.notice ||
                        'Online payment gateway is not enabled yet. Bookings record agreed INR rates without fabricating revenue.'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  Paid bookings: {overview.paymentSummary.paidBookingsCount}
                </span>
              </div>

              {/* Popular Services & Upcoming Bookings */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Upcoming Appointments
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="text-xs font-semibold text-violet-700 dark:text-violet-400 cursor-pointer"
                    >
                      View All &rarr;
                    </button>
                  </div>
                  {overview.upcomingAppointments.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      No upcoming bookings scheduled yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.upcomingAppointments.map((bk) => (
                        <div key={bk.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {bk.serviceName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {bk.customerName || 'Pet Parent'} · {bk.petName || 'Pet'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                              {bk.bookingDate} {bk.startTime}
                            </p>
                            <p className="text-[11px] capitalize text-violet-700 dark:text-violet-400">
                              {bk.status}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Popular Services
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('services')}
                      className="text-xs font-semibold text-violet-700 dark:text-violet-400 cursor-pointer"
                    >
                      Manage Catalog &rarr;
                    </button>
                  </div>
                  {overview.popularServices.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      Add your first service to populate service metrics.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.popularServices.map((svc) => (
                        <div key={svc.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {svc.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {svc.category} · {svc.isActive ? 'Published' : 'Draft'}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {formatMoneyFromCents(svc.priceCents, svc.currency)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {svc.bookingCount} bookings
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Reviews & Recent Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Recent Reviews
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reviews')}
                      className="text-xs font-semibold text-violet-700 dark:text-violet-400 cursor-pointer"
                    >
                      All Reviews &rarr;
                    </button>
                  </div>
                  {overview.recentReviews.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      No customer reviews yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.recentReviews.map((rev) => (
                        <div key={rev.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {rev.authorName} · <span className="text-amber-600">{rev.rating}.0★</span>
                            </span>
                            <span className="text-slate-400 font-mono tabular-nums">
                              {new Date(rev.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {rev.comment && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {rev.comment}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-violet-700 dark:text-violet-400" />
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Recent Workspace Activity
                    </h3>
                  </div>
                  {overview.recentActivity.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      Recent profile updates, service changes, and bookings will appear here.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.recentActivity.slice(0, 6).map((act) => (
                        <div key={act.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                          <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{act.summary}</span>
                          </span>
                          <span className="text-slate-400 font-mono tabular-nums shrink-0">
                            {new Date(act.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'services' && (
            <BusinessServicesSection
              business={business}
              categories={categories}
              memberRole={overview?.memberRole}
              onRefreshDashboard={loadWorkspace}
            />
          )}

          {activeTab === 'bookings' && (
            <BusinessBookingsSection
              memberRole={overview?.memberRole}
              onOpenChat={handleOpenChat}
              onRefreshDashboard={loadWorkspace}
            />
          )}

          {activeTab === 'availability' && (
            <BusinessAvailabilitySection business={business} memberRole={overview?.memberRole} />
          )}

          {activeTab === 'customers' && (
            <BusinessCustomersSection onOpenChat={handleOpenChat} />
          )}

          {activeTab === 'staff' && (
            <BusinessStaffSection
              memberRole={overview?.memberRole}
              onRefreshDashboard={loadWorkspace}
            />
          )}

          {activeTab === 'reviews' && (
            <BusinessReviewsSection
              memberRole={overview?.memberRole}
              onRefreshDashboard={loadWorkspace}
            />
          )}

          {activeTab === 'messages' && (
            <BusinessMessagesSection
              perspective="business"
              selectedConversationId={selectedConversationId}
            />
          )}

          {activeTab === 'business-profile' && (
            <BusinessOnboardingSection
              business={business}
              documents={documents}
              categories={categories}
              auditHistory={auditHistory}
              memberRole={overview?.memberRole}
              onUpdated={loadWorkspace}
            />
          )}

          {activeTab === 'settings' && <AccountSettingsPanel />}
        </>
      )}
    </DashboardShell>
  );
}
