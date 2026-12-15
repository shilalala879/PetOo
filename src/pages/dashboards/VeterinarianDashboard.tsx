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
          className="mb-6 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}

      {/* Pending / Requires Info / Rejected / Suspended Gate Banner */}
      {!loading && vetProfile && !hasClinicalAccess && (
        <div
          className={`mb-6 bg-white dark:bg-[#111827] border rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isSuspended || isRejected
              ? 'border-red-300 dark:border-red-800'
              : isRequiresInfo
                ? 'border-sky-300 dark:border-sky-800'
                : 'border-amber-300 dark:border-amber-800'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <ShieldAlert
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                isSuspended || isRejected
                  ? 'text-red-700 dark:text-red-400'
                  : isRequiresInfo
                    ? 'text-sky-700 dark:text-sky-400'
                    : 'text-amber-700 dark:text-amber-400'
              }`}
            />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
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
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                <span>{refreshingStatus ? 'Refreshing...' : 'Refresh Status'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
              >
                Update My Profile
              </button>
            </div>
          )}
        </div>
      )}

      {/* Gated Clinical Tab Blocker */}
      {!loading && !hasClinicalAccess && CLINICAL_GATED_TABS.has(activeTab) ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Lock className="w-10 h-10 text-slate-400 dark:text-slate-500 mx-auto" />
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {isSuspended
              ? 'Clinical Workspace Suspended'
              : 'Clinical Workspace Locked Pending Verification'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            {isSuspended
              ? 'Contact platform administration to review your account status before resuming patient care workflows.'
              : 'Patient management, appointments, consultations, prescriptions, clinic availability, and client messaging unlock automatically once an administrator verifies your veterinary license.'}
          </p>
          {!isSuspended && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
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
              {/* Hero Welcome + KPI Strip */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-400">
                      {hasClinicalAccess ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                      )}
                      <span>
                        {hasClinicalAccess
                          ? 'Verified Veterinary Portal'
                          : isRequiresInfo
                            ? 'Action Required · Verification Info'
                            : 'Veterinarian Onboarding'}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                      Dr. {vetProfile?.fullName || profile?.user.fullName}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                      {vetProfile?.clinicName || 'Clinic details pending'} ·{' '}
                      {vetProfile?.specialization || 'General Companion Medicine'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {hasClinicalAccess && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveTab('appointments')}
                          className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                        >
                          Manage Appointments
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('patients')}
                          className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          View Patients
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('availability')}
                          className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          Availability
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      My Profile
                    </button>
                  </div>
                </div>

                {/* 6-Metric Clinical Overview */}
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Today&apos;s Appointments
                    </span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                      {loading ? '—' : dashboard?.stats.todayAppointmentsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Assigned Patients
                    </span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {loading ? '—' : dashboard?.stats.totalAssignedPatients ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Upcoming Appointments
                    </span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                      {loading ? '—' : dashboard?.stats.upcomingAppointmentsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Pending Requests
                    </span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {loading ? '—' : dashboard?.stats.pendingRequestsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Consultations
                    </span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {loading ? '—' : dashboard?.stats.completedConsultationsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      Follow-Ups
                    </span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {loading ? '—' : dashboard?.stats.followUpAppointmentsCount ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              {hasClinicalAccess && dashboard && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left: Today's Schedule, Upcoming Appointments, Consultations & Practice Analytics */}
                  <div className="lg:col-span-7 space-y-6">
                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          Today&apos;s Schedule
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('appointments')}
                          className="text-xs font-semibold text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Manage Schedule &rarr;
                        </button>
                      </div>
                      {(dashboard.todaysSchedule?.length ?? 0) === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                          No visits scheduled for today.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {(dashboard.todaysSchedule ?? []).map((a) => (
                            <div
                              key={a.id}
                              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {a.petName} ({a.petSpecies})
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  Owner: {a.ownerName} · {a.reason}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-xs font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                                  {a.startTime.slice(0, 5)} – {a.endTime.slice(0, 5)}
                                </p>
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize">
                                  {a.status === 'pending' ? 'Requested' : a.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          Upcoming Appointments
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('appointments')}
                          className="text-xs font-semibold text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Open Schedule &rarr;
                        </button>
                      </div>
                      {dashboard.upcomingAppointments.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                          No upcoming confirmed appointments scheduled yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {dashboard.upcomingAppointments.map((a) => (
                            <div
                              key={a.id}
                              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {a.petName} ({a.petSpecies})
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  Owner: {a.ownerName} · {a.reason}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-xs font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                                  {a.appointmentDate} · {a.startTime.slice(0, 5)}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPatientId(a.petId);
                                    setActiveTab('patients');
                                  }}
                                  className="text-xs text-slate-600 dark:text-slate-400 hover:text-teal-800 dark:hover:text-teal-300 cursor-pointer"
                                >
                                  View Chart
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          Recent Consultations &amp; Activity
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('consultations')}
                          className="text-xs font-semibold text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          All Consultations &rarr;
                        </button>
                      </div>
                      {dashboard.recentConsultations.length === 0 &&
                      dashboard.recentActivity.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                          Recent clinical consultations and patient updates will appear here.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.recentConsultations.map((c) => (
                            <div
                              key={c.id}
                              className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {c.petName} ({c.petSpecies})
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-400">
                                  {c.diagnosis}
                                </p>
                              </div>
                              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                {c.consultationDate}
                              </span>
                            </div>
                          ))}
                          {dashboard.recentActivity.slice(0, 4).map((act) => (
                            <div
                              key={act.id}
                              className="flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 pt-1"
                            >
                              <span className="flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                <strong className="text-slate-800 dark:text-slate-200">
                                  {act.title}
                                </strong>{' '}
                                · {act.subtitle}
                              </span>
                              <span className="font-mono text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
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
                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                        Pending Appointment Requests
                      </h3>
                      {dashboard.pendingRequests.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          No pending appointment requests at the moment.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.pendingRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {req.petName} ({req.petSpecies})
                                </p>
                                <span className="font-mono text-xs text-amber-800 dark:text-amber-400 tabular-nums">
                                  {req.appointmentDate} {req.startTime.slice(0, 5)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {req.ownerName} · {req.reason}
                              </p>
                              <button
                                type="button"
                                onClick={() => setActiveTab('appointments')}
                                className="text-xs font-semibold text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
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
                      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                            Practice Analytics
                          </h3>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            Last 7 days
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-2 text-center">
                          <div className="p-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg">
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Requested
                            </p>
                            <p className="font-mono text-sm font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                              {dashboard.analytics.statusBreakdown.requested}
                            </p>
                          </div>
                          <div className="p-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg">
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Confirmed
                            </p>
                            <p className="font-mono text-sm font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                              {dashboard.analytics.statusBreakdown.confirmed}
                            </p>
                          </div>
                          <div className="p-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg">
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Completed
                            </p>
                            <p className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {dashboard.analytics.statusBreakdown.completed}
                            </p>
                          </div>
                          <div className="p-2 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg">
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Closed
                            </p>
                            <p className="font-mono text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                              {dashboard.analytics.statusBreakdown.cancelledOrRejected}
                            </p>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                            <span>Weekly Appointments vs Consultations</span>
                            <span className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-sm bg-teal-600 inline-block" />
                                Appts
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-sm bg-amber-500 inline-block" />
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
                                    className="w-2 rounded-t bg-teal-600 dark:bg-teal-500"
                                    style={{
                                      height: `${Math.max(
                                        8,
                                        Math.round((day.appointmentsCount / maxWeeklyCount) * 100),
                                      )}%`,
                                    }}
                                  />
                                  <div
                                    title={`${day.label}: ${day.consultationsCount} consultations`}
                                    className="w-2 rounded-t bg-amber-500 dark:bg-amber-400"
                                    style={{
                                      height: `${Math.max(
                                        8,
                                        Math.round((day.consultationsCount / maxWeeklyCount) * 100),
                                      )}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  {day.label}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {dashboard.analytics.speciesBreakdown.length > 0 && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Patient Species Mix
                            </p>
                            {dashboard.analytics.speciesBreakdown.map((item) => (
                              <div
                                key={item.category}
                                className="flex items-center justify-between text-xs"
                              >
                                <span className="text-slate-700 dark:text-slate-300">
                                  {item.category}
                                </span>
                                <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                                  {item.count}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                          Portal Notifications
                        </h3>
                        {dashboard.notifications.some((n) => !n.isRead) && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark read
                          </button>
                        )}
                      </div>
                      {dashboard.notifications.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          All caught up.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {dashboard.notifications.slice(0, 5).map((n) => (
                            <div key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {n.title}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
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
