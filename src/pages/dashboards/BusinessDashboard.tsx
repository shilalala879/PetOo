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
import businessPetGroomingPhoto from '../../assets/images/business_pet_grooming_1796891677867.jpg';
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
          className="mb-6 text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}

      {loading || !business ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          Loading PetOo Business Workspace...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              {/* Warm Earthy Bento Hero Summary Card */}
              <div className="earthy-card rounded-3xl overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-start gap-4">
                        {business.logoUrl ? (
                          <img
                            src={business.logoUrl}
                            alt={business.name}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] text-[#A95025] dark:text-[#E9B78F] flex items-center justify-center font-display font-bold text-xl shrink-0">
                            {business.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                            <span className="text-[#A95025] dark:text-[#E9B78F] font-semibold">
                              {business.businessType}
                            </span>
                            <span className="text-[#876A55]/60 dark:text-[#C5A58C]/60">·</span>
                            <span
                              className={`capitalize font-semibold ${
                                business.isSuspended
                                  ? 'text-red-700 dark:text-red-400'
                                  : business.verificationStatus === 'verified'
                                    ? 'text-[#788653] dark:text-[#A1AD75]'
                                    : business.verificationStatus === 'rejected'
                                      ? 'text-red-700 dark:text-red-400'
                                      : 'text-[#A95025] dark:text-[#E9B78F]'
                              }`}
                            >
                              {business.isSuspended
                                ? 'Suspended'
                                : business.verificationStatus.replace('_', ' ')}
                            </span>
                            {business.city && (
                              <>
                                <span className="text-[#876A55]/60 dark:text-[#C5A58C]/60">·</span>
                                <span className="text-[#876A55] dark:text-[#C5A58C]">
                                  {business.city}
                                </span>
                              </>
                            )}
                          </div>
                          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3] truncate">
                            {business.name}
                          </h2>
                          <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl">
                            {business.verificationStatus === 'verified'
                              ? 'Your storefront is verified and discoverable by pet parents across the PetOo Marketplace.'
                              : 'Complete your onboarding details and upload registration documents so an administrator can verify your storefront.'}
                          </p>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div className="mt-5 flex flex-wrap gap-2">
                        {canManageBusiness && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('services')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Service
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('bookings')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] cursor-pointer transition-colors"
                        >
                          <CalendarRange className="w-3.5 h-3.5" />
                          Manage Bookings
                        </button>
                        {canManageBusiness && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveTab('staff')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] cursor-pointer transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Manage Staff
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('business-profile')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                            >
                              Edit Profile
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Real KPI Grid */}
                    <div className="bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Total Bookings
                        </span>
                        <span className="mt-1 font-mono text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                          {overview.metrics.totalBookings}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Pending Requests
                        </span>
                        <span className="mt-1 font-mono text-2xl font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums block">
                          {overview.metrics.pendingBookings}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Confirmed
                        </span>
                        <span className="mt-1 font-mono text-2xl font-bold text-[#788653] dark:text-[#A1AD75] tabular-nums block">
                          {overview.metrics.confirmedBookings}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Customers
                        </span>
                        <span className="mt-1 font-mono text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                          {overview.metrics.totalCustomers}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Published Services
                        </span>
                        <span className="mt-1 font-mono text-2xl font-bold text-[#A95025] dark:text-[#D77A42] tabular-nums block">
                          {overview.metrics.publishedServicesCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Average Rating
                        </span>
                        <span className="mt-1 font-mono text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                          {overview.metrics.averageRating
                            ? `${overview.metrics.averageRating.toFixed(1)}★`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Photography Panel */}
                  <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full overflow-hidden">
                    <img
                      src={business.coverPhotoUrl || businessPetGroomingPhoto}
                      alt={`${business.name} studio showcase`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#21150F]/85 via-[#21150F]/25 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-6 text-[#FFF9F2]">
                      <p className="text-[11px] uppercase tracking-wider font-semibold text-[#E9B78F]">
                        Marketplace Partner Studio
                      </p>
                      <p className="mt-1 font-display text-lg font-semibold leading-snug">
                        Warm hospitality, verified bookings, and seamless pet parent care.
                      </p>
                      {business.location && (
                        <p className="mt-1.5 text-xs text-[#FFF1E3]/80">{business.location}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Honest Revenue & Payment Notice */}
              <div className="bg-[#F0DCC8]/65 dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CreditCard className="w-5 h-5 text-[#A95025] dark:text-[#E9B78F] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      Recorded Paid Revenue:{' '}
                      <span className="font-mono tabular-nums">
                        {formatMoneyFromCents(
                          overview.paymentSummary.recordedRevenueCents,
                          overview.paymentSummary.currency,
                        )}
                      </span>
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                      {overview.paymentSummary.notice ||
                        'Online payment gateway is not enabled yet. Bookings record agreed INR rates without fabricating revenue.'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums shrink-0">
                  Paid bookings: {overview.paymentSummary.paidBookingsCount}
                </span>
              </div>

              {/* Popular Services & Upcoming Bookings */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="earthy-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      Upcoming Appointments
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                    >
                      View All &rarr;
                    </button>
                  </div>
                  {overview.upcomingAppointments.length === 0 ? (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-4">
                      No upcoming bookings scheduled yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                      {overview.upcomingAppointments.map((bk) => (
                        <div key={bk.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                              {bk.serviceName}
                            </p>
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] truncate">
                              {bk.customerName || 'Pet Parent'} · {bk.petName || 'Pet'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-mono font-medium text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                              {bk.bookingDate} {bk.startTime}
                            </p>
                            <p className="text-[11px] capitalize font-medium text-[#A95025] dark:text-[#E9B78F]">
                              {bk.status}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="earthy-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      Popular Services
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('services')}
                      className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                    >
                      Manage Catalog &rarr;
                    </button>
                  </div>
                  {overview.popularServices.length === 0 ? (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-4">
                      Add your first service to populate service metrics.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                      {overview.popularServices.map((svc) => (
                        <div key={svc.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                              {svc.name}
                            </p>
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                              {svc.category} · {svc.isActive ? 'Published' : 'Draft'}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="font-mono text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                              {formatMoneyFromCents(svc.priceCents, svc.currency)}
                            </p>
                            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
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
                <div className="earthy-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      Recent Reviews
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reviews')}
                      className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                    >
                      All Reviews &rarr;
                    </button>
                  </div>
                  {overview.recentReviews.length === 0 ? (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-4">
                      No customer reviews yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                      {overview.recentReviews.map((rev) => (
                        <div key={rev.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                              {rev.authorName} ·{' '}
                              <span className="text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                                {rev.rating}.0★
                              </span>
                            </span>
                            <span className="text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
                              {new Date(rev.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {rev.comment && (
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] line-clamp-2">
                              {rev.comment}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="earthy-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[#A95025] dark:text-[#D77A42]" />
                    <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      Recent Workspace Activity
                    </h3>
                  </div>
                  {overview.recentActivity.length === 0 ? (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-4">
                      Recent profile updates, service changes, and bookings will appear here.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                      {overview.recentActivity.slice(0, 6).map((act) => (
                        <div
                          key={act.id}
                          className="py-2.5 flex items-start justify-between gap-2 text-xs"
                        >
                          <span className="text-[#60351F]/90 dark:text-[#FFF1E3]/90 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75] shrink-0" />
                            <span>{act.summary}</span>
                          </span>
                          <span className="text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums shrink-0">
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
