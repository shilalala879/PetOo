import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Pill,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import vetClinicCarePhoto from '../../assets/images/vet_clinic_care_1796891677429.jpg';
import { AccountSettingsPanel } from '../../components/AccountSettingsPanel';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { PortalMessagesSection } from '../../components/shared/PortalMessagesSection';
import { VetAppointmentsSection } from '../../components/vet/VetAppointmentsSection';
import { VetAvailabilitySection } from '../../components/vet/VetAvailabilitySection';
import { VetConsultationsPrescriptionsSection } from '../../components/vet/VetConsultationsPrescriptionsSection';
import { VetPatientsSection } from '../../components/vet/VetPatientsSection';
import { VetProfileOnboardingSection } from '../../components/vet/VetProfileOnboardingSection';
import { VetReviewsSection } from '../../components/vet/VetReviewsSection';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchVetDashboard,
  fetchVetPatients,
  fetchVetPortalMe,
  markAllPortalNotificationsReadApi,
} from '../../lib/vetPortalApi';
import type {
  VetAuthorizedPatientSummary,
  VetDashboardData,
  VetPortalProfile,
} from '../../types/petoo';

const VET_NAV: DashboardNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'patients', label: 'My Patients', icon: Users },
  { id: 'appointments', label: 'Appointments', icon: CalendarCheck },
  { id: 'consultations', label: 'Consultations', icon: ClipboardList },
  { id: 'prescriptions', label: 'Prescriptions', icon: Pill },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'availability', label: 'Availability', icon: CalendarClock },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'profile', label: 'My Profile', icon: UserCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const CLINICAL_GATED_TABS = new Set([
  'patients',
  'appointments',
  'consultations',
  'prescriptions',
  'messages',
  'availability',
  'reviews',
]);

export function VeterinarianDashboard() {
  const { profile, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');

  const [vetProfile, setVetProfile] = useState<VetPortalProfile | null>(null);
  const [dashboard, setDashboard] = useState<VetDashboardData | null>(null);
  const [quickPatients, setQuickPatients] = useState<VetAuthorizedPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cross-tab navigation helpers
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [consultPetId, setConsultPetId] = useState<string | null>(null);
  const [consultApptId, setConsultApptId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const meRes = await fetchVetPortalMe();
      setVetProfile(meRes.profile);
      if (meRes.profile.verificationStatus === 'verified') {
        const [dashRes, ptsRes] = await Promise.all([fetchVetDashboard(), fetchVetPatients()]);
        setDashboard(dashRes);
        setQuickPatients(ptsRes.patients);
      } else {
        setDashboard(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load veterinarian portal.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  const isVerified = vetProfile?.verificationStatus === 'verified';
  const isRejected = vetProfile?.verificationStatus === 'rejected';
  const isRequiresInfo = vetProfile?.verificationStatus === 'requires_info';
  const isSuspended = vetProfile?.accountStatus === 'suspended';
  const hasClinicalAccess = isVerified && !isSuspended;

  const quickContacts = useMemo(() => {
    const seen = new Set<string>();
    return quickPatients
      .filter((p) => {
        if (seen.has(p.ownerFirebaseUid)) return false;
        seen.add(p.ownerFirebaseUid);
        return true;
      })
      .map((p) => ({
        id: p.ownerFirebaseUid,
        label: p.ownerName,
        sublabel: `Patient: ${p.name} (${p.species})`,
        petId: p.petId,
      }));
  }, [quickPatients]);

  const handleMarkAllRead = async () => {
    try {
      await markAllPortalNotificationsReadApi();
      await loadPortalData();
    } catch {
      // ignore non-fatal notification mark errors
    }
  };

  const maxWeeklyCount = useMemo(() => {
    if (!dashboard?.analytics?.weeklyActivity?.length) return 1;
    return Math.max(
      1,
      ...dashboard.analytics.weeklyActivity.map((d) =>
        Math.max(d.appointmentsCount, d.consultationsCount),
      ),
    );
  }, [dashboard?.analytics?.weeklyActivity]);

  return (
    <DashboardShell navItems={VET_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {error && (
        <p
          role="alert"
          className="mb-6 text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}

      {/* Pending / Requires Info / Rejected / Suspended Gate Banner */}
      {!loading && vetProfile && !hasClinicalAccess && (
        <div
          className={`mb-6 earthy-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isSuspended || isRejected
              ? 'border-red-300 dark:border-red-800'
              : isRequiresInfo
                ? 'border-[#A95025]/55 dark:border-[#D77A42]/55'
                : 'border-[#E9B78F] dark:border-[#8C5B36]'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <ShieldAlert
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                isSuspended || isRejected
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-[#A95025] dark:text-[#E9B78F]'
              }`}
            />
            <div>
              <h2 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                {isSuspended
                  ? 'Veterinarian Portal Access Suspended'
                  : isRejected
                    ? 'Veterinarian Application Rejected'
                    : isRequiresInfo
                      ? 'Additional Verification Information Requested'
                      : vetProfile.reverificationRequired
                        ? 'Credentials Updated — Re-Verification Pending'
                        : 'Account Pending Administrator Verification'}
              </h2>
              <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl">
                {isSuspended
                  ? vetProfile.rejectionReason ||
                    'Your clinical portal access has been temporarily suspended by a platform administrator.'
                  : isRejected
                    ? vetProfile.rejectionReason ||
                      'Your application was not approved. Please update your credentials and documents in My Profile.'
                    : isRequiresInfo
                      ? vetProfile.infoRequestedReason ||
                        'An administrator requested updated license or clinic documentation. Please review and update your profile.'
                      : 'Only verified veterinarians can access patient charts, appointments, consultations, prescriptions, and clinical messaging. Complete your credentials and documents while an administrator reviews your profile.'}
              </p>
            </div>
          </div>
          {!isSuspended && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={refreshingStatus}
                onClick={async () => {
                  setRefreshingStatus(true);
                  try {
                    await Promise.all([refreshProfile(), loadPortalData()]);
                  } finally {
                    setRefreshingStatus(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] whitespace-nowrap cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                <span>{refreshingStatus ? 'Refreshing...' : 'Refresh Status'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] whitespace-nowrap cursor-pointer transition-colors"
              >
                Update My Profile
              </button>
            </div>
          )}
        </div>
      )}

      {/* Gated Clinical Tab Blocker */}
      {!loading && !hasClinicalAccess && CLINICAL_GATED_TABS.has(activeTab) ? (
        <div className="earthy-card rounded-3xl p-10 text-center space-y-3">
          <Lock className="w-10 h-10 text-[#876A55] dark:text-[#C5A58C] mx-auto" />
          <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            {isSuspended
              ? 'Clinical Workspace Suspended'
              : 'Clinical Workspace Locked Pending Verification'}
          </h2>
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C] max-w-lg mx-auto">
            {isSuspended
              ? 'Contact platform administration to review your account status before resuming patient care workflows.'
              : 'Patient management, appointments, consultations, prescriptions, clinic availability, and client messaging unlock automatically once an administrator verifies your veterinary license.'}
          </p>
          {!isSuspended && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-4 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] cursor-pointer transition-colors"
              >
                Go to My Profile &amp; Upload Credentials
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Warm Earthy Bento Hero Welcome + Photography + 6-Metric Clinical Overview */}
              <div className="earthy-card rounded-3xl overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                        {hasClinicalAccess ? (
                          <ShieldCheck className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
                        ) : (
                          <Clock className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
                        )}
                        <span>
                          {hasClinicalAccess
                            ? 'Verified Veterinary Portal'
                            : isRequiresInfo
                              ? 'Action Required · Verification Info'
                              : 'Veterinarian Onboarding'}
                        </span>
                      </div>

                      <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        Dr. {vetProfile?.fullName || profile?.user.fullName}
                      </h2>
                      <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C]">
                        {vetProfile?.clinicName || 'Clinic details pending'} ·{' '}
                        {vetProfile?.specialization || 'General Companion Medicine'}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-2.5">
                        {hasClinicalAccess && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveTab('appointments')}
                              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] whitespace-nowrap cursor-pointer transition-colors"
                            >
                              Manage Appointments
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('patients')}
                              className="px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] whitespace-nowrap cursor-pointer transition-colors"
                            >
                              View Patients
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('availability')}
                              className="px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] whitespace-nowrap cursor-pointer transition-colors"
                            >
                              Availability
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('profile')}
                          className="px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] whitespace-nowrap cursor-pointer transition-colors"
                        >
                          My Profile
                        </button>
                      </div>
                    </div>

                    {/* 6-Metric Clinical Overview */}
                    <div className="bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Today&apos;s Appointments
                        </span>
                        <span className="mt-1 font-mono text-2xl font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums block">
                          {loading ? '—' : dashboard?.stats.todayAppointmentsCount ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Assigned Patients
                        </span>
                        <span className="mt-1 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                          {loading ? '—' : dashboard?.stats.totalAssignedPatients ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Upcoming Appointments
                        </span>
                        <span className="mt-1 font-mono text-2xl font-semibold text-[#788653] dark:text-[#A1AD75] tabular-nums block">
                          {loading ? '—' : dashboard?.stats.upcomingAppointmentsCount ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Pending Requests
                        </span>
                        <span className="mt-1 font-mono text-2xl font-semibold text-[#A95025] dark:text-[#D77A42] tabular-nums block">
                          {loading ? '—' : dashboard?.stats.pendingRequestsCount ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Consultations
                        </span>
                        <span className="mt-1 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                          {loading ? '—' : dashboard?.stats.completedConsultationsCount ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] block">
                          Follow-Ups
                        </span>
                        <span className="mt-1 font-mono text-2xl font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                          {loading ? '—' : dashboard?.stats.followUpAppointmentsCount ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Photography Panel */}
                  <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full overflow-hidden">
                    <img
                      src={vetClinicCarePhoto}
                      alt="Veterinarian caring for a companion animal during a clinic checkup"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#21150F]/85 via-[#21150F]/25 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-6 text-[#FFF9F2]">
                      <p className="text-[11px] uppercase tracking-wider font-semibold text-[#E9B78F]">
                        Clinical Care Studio
                      </p>
                      <p className="mt-1 font-display text-lg font-semibold leading-snug">
                        Trusted consultations, verified records, and calmer clinic days.
                      </p>
                      {vetProfile?.city && (
                        <p className="mt-1.5 text-xs text-[#FFF1E3]/80">
                          {vetProfile.clinicName || 'Veterinary Practice'} · {vetProfile.city}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {hasClinicalAccess && dashboard && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left: Today's Schedule, Upcoming Appointments, Consultations */}
                  <div className="lg:col-span-7 space-y-6">
                    <div className="earthy-card rounded-3xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          Today&apos;s Schedule
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('appointments')}
                          className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                        >
                          Manage Schedule &rarr;
                        </button>
                      </div>
                      {(dashboard.todaysSchedule?.length ?? 0) === 0 ? (
                        <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-3">
                          No visits scheduled for today.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                          {(dashboard.todaysSchedule ?? []).map((a) => (
                            <div
                              key={a.id}
                              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                  {a.petName} ({a.petSpecies})
                                </p>
                                <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                                  Owner: {a.ownerName} · {a.reason}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                                  {a.startTime.slice(0, 5)} – {a.endTime.slice(0, 5)}
                                </p>
                                <span className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C] capitalize">
                                  {a.status === 'pending' ? 'Requested' : a.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="earthy-card rounded-3xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          Upcoming Appointments
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('appointments')}
                          className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                        >
                          Open Schedule &rarr;
                        </button>
                      </div>
                      {dashboard.upcomingAppointments.length === 0 ? (
                        <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-3">
                          No upcoming confirmed appointments scheduled yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                          {dashboard.upcomingAppointments.map((a) => (
                            <div
                              key={a.id}
                              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                  {a.petName} ({a.petSpecies})
                                </p>
                                <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                                  Owner: {a.ownerName} · {a.reason}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-xs font-semibold text-[#788653] dark:text-[#A1AD75] tabular-nums">
                                  {a.appointmentDate} · {a.startTime.slice(0, 5)}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPatientId(a.petId);
                                    setActiveTab('patients');
                                  }}
                                  className="text-xs text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#E9B78F] cursor-pointer"
                                >
                                  View Chart
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="earthy-card rounded-3xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          Recent Consultations &amp; Activity
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('consultations')}
                          className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                        >
                          All Consultations &rarr;
                        </button>
                      </div>
                      {dashboard.recentConsultations.length === 0 &&
                      dashboard.recentActivity.length === 0 ? (
                        <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-3">
                          Recent clinical consultations and patient updates will appear here.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.recentConsultations.map((c) => (
                            <div
                              key={c.id}
                              className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                  {c.petName} ({c.petSpecies})
                                </p>
                                <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                                  {c.diagnosis}
                                </p>
                              </div>
                              <span className="font-mono text-xs text-[#876A55] dark:text-[#C5A58C] shrink-0 tabular-nums">
                                {c.consultationDate}
                              </span>
                            </div>
                          ))}
                          {dashboard.recentActivity.slice(0, 4).map((act) => (
                            <div
                              key={act.id}
                              className="flex items-center justify-between gap-3 text-xs text-[#876A55] dark:text-[#C5A58C] pt-1"
                            >
                              <span className="flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5 text-[#A95025] dark:text-[#D77A42]" />
                                <strong className="text-[#60351F] dark:text-[#FFF1E3]">
                                  {act.title}
                                </strong>{' '}
                                · {act.subtitle}
                              </span>
                              <span className="font-mono text-[#876A55] dark:text-[#C5A58C] shrink-0 tabular-nums">
                                {new Date(act.timestamp).toLocaleDateString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Pending Requests, Practice Analytics & Notifications */}
                  <div className="lg:col-span-5 space-y-6">
                    <div className="earthy-card rounded-3xl p-6">
                      <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-3">
                        Pending Appointment Requests
                      </h3>
                      {dashboard.pendingRequests.length === 0 ? (
                        <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
                          No pending appointment requests at the moment.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.pendingRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                  {req.petName} ({req.petSpecies})
                                </p>
                                <span className="font-mono text-xs text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                                  {req.appointmentDate} {req.startTime.slice(0, 5)}
                                </span>
                              </div>
                              <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                                {req.ownerName} · {req.reason}
                              </p>
                              <button
                                type="button"
                                onClick={() => setActiveTab('appointments')}
                                className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                              >
                                Review Request &rarr;
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Practice Analytics */}
                    {dashboard.analytics && (
                      <div className="earthy-card rounded-3xl p-6 space-y-5">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                            Practice Analytics
                          </h3>
                          <span className="text-[11px] font-mono text-[#876A55] dark:text-[#C5A58C]">
                            Last 7 days
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-2 text-center">
                          <div className="p-2.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl">
                            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                              Requested
                            </p>
                            <p className="font-mono text-sm font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                              {dashboard.analytics.statusBreakdown.requested}
                            </p>
                          </div>
                          <div className="p-2.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl">
                            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                              Confirmed
                            </p>
                            <p className="font-mono text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                              {dashboard.analytics.statusBreakdown.confirmed}
                            </p>
                          </div>
                          <div className="p-2.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl">
                            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                              Completed
                            </p>
                            <p className="font-mono text-sm font-semibold text-[#788653] dark:text-[#A1AD75] tabular-nums">
                              {dashboard.analytics.statusBreakdown.completed}
                            </p>
                          </div>
                          <div className="p-2.5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl">
                            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                              Closed
                            </p>
                            <p className="font-mono text-sm font-semibold text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                              {dashboard.analytics.statusBreakdown.cancelledOrRejected}
                            </p>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] text-[#876A55] dark:text-[#C5A58C] mb-2">
                            <span>Weekly Appointments vs Consultations</span>
                            <span className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-sm bg-[#A95025] dark:bg-[#D77A42] inline-block" />
                                Appts
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-sm bg-[#788653] dark:bg-[#A1AD75] inline-block" />
                                Consults
                              </span>
                            </span>
                          </div>
                          <div className="grid grid-cols-7 gap-2 items-end h-20 pt-2">
                            {dashboard.analytics.weeklyActivity.map((day) => (
                              <div key={day.date} className="flex flex-col items-center gap-1">
                                <div className="w-full flex items-end justify-center gap-1 h-12">
                                  <div
                                    title={`${day.label}: ${day.appointmentsCount} appointments`}
                                    className="w-2 rounded-t bg-[#A95025] dark:bg-[#D77A42]"
                                    style={{
                                      height: `${Math.max(
                                        8,
                                        Math.round((day.appointmentsCount / maxWeeklyCount) * 100),
                                      )}%`,
                                    }}
                                  />
                                  <div
                                    title={`${day.label}: ${day.consultationsCount} consultations`}
                                    className="w-2 rounded-t bg-[#788653] dark:bg-[#A1AD75]"
                                    style={{
                                      height: `${Math.max(
                                        8,
                                        Math.round((day.consultationsCount / maxWeeklyCount) * 100),
                                      )}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-[10px] font-mono text-[#876A55] dark:text-[#C5A58C]">
                                  {day.label}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {dashboard.analytics.speciesBreakdown.length > 0 && (
                          <div className="pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-1.5">
                            <p className="text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C]">
                              Patient Species Mix
                            </p>
                            {dashboard.analytics.speciesBreakdown.map((item) => (
                              <div
                                key={item.category}
                                className="flex items-center justify-between text-xs"
                              >
                                <span className="text-[#60351F]/90 dark:text-[#FFF1E3]/90">
                                  {item.category}
                                </span>
                                <span className="font-mono text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                                  {item.count}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="earthy-card rounded-3xl p-6">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2">
                          <Bell className="w-4 h-4 text-[#A95025] dark:text-[#D77A42]" />
                          Portal Notifications
                        </h3>
                        {dashboard.notifications.some((n) => !n.isRead) && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark read
                          </button>
                        )}
                      </div>
                      {dashboard.notifications.length === 0 ? (
                        <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">All caught up.</p>
                      ) : (
                        <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                          {dashboard.notifications.slice(0, 5).map((n) => (
                            <div key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                              <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                                {n.title}
                              </p>
                              <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                                {n.message}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'patients' && (
            <VetPatientsSection
              initialPetId={selectedPatientId}
              onClearInitialPet={() => setSelectedPatientId(null)}
              onOpenConversation={(convId) => {
                setActiveConversationId(convId);
                setActiveTab('messages');
              }}
            />
          )}

          {activeTab === 'appointments' && (
            <VetAppointmentsSection
              onOpenPatientChart={(petId) => {
                setSelectedPatientId(petId);
                setActiveTab('patients');
              }}
              onStartConsultation={(petId, apptId) => {
                setConsultPetId(petId);
                setConsultApptId(apptId);
                setActiveTab('consultations');
              }}
              onOpenConversation={(convId) => {
                setActiveConversationId(convId);
                setActiveTab('messages');
              }}
              onAppointmentUpdated={loadPortalData}
            />
          )}

          {activeTab === 'consultations' && (
            <VetConsultationsPrescriptionsSection
              mode="consultations"
              preselectedPetId={consultPetId}
              preselectedAppointmentId={consultApptId}
              onOpenPatientChart={(petId) => {
                setSelectedPatientId(petId);
                setActiveTab('patients');
              }}
            />
          )}

          {activeTab === 'prescriptions' && (
            <VetConsultationsPrescriptionsSection
              mode="prescriptions"
              onOpenPatientChart={(petId) => {
                setSelectedPatientId(petId);
                setActiveTab('patients');
              }}
            />
          )}

          {activeTab === 'messages' && (
            <PortalMessagesSection
              role="veterinarian"
              currentUserUid={profile?.user.firebaseUid ?? ''}
              initialConversationId={activeConversationId}
              quickContacts={quickContacts}
            />
          )}

          {activeTab === 'availability' && <VetAvailabilitySection />}

          {activeTab === 'reviews' && <VetReviewsSection />}

          {activeTab === 'profile' && vetProfile && (
            <VetProfileOnboardingSection
              vetProfile={vetProfile}
              onProfileUpdated={(updated) => {
                setVetProfile(updated);
                loadPortalData();
              }}
            />
          )}

          {activeTab === 'settings' && <AccountSettingsPanel />}
        </>
      )}
    </DashboardShell>
  );
}
