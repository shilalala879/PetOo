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
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');

  const [vetProfile, setVetProfile] = useState<VetPortalProfile | null>(null);
  const [dashboard, setDashboard] = useState<VetDashboardData | null>(null);
  const [quickPatients, setQuickPatients] = useState<VetAuthorizedPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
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

  return (
    <DashboardShell navItems={VET_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {error && (
        <p role="alert" className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {/* Pending / Rejected Verification Gate Banner */}
      {!loading && vetProfile && !isVerified && (
        <div className="mb-6 bg-white border border-amber-300 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <ShieldAlert
              className={`w-6 h-6 shrink-0 mt-0.5 ${isRejected ? 'text-red-700' : 'text-amber-700'}`}
            />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isRejected
                  ? 'Veterinarian Application Rejected'
                  : 'Account Pending Administrator Verification'}
              </h2>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                {isRejected
                  ? vetProfile.rejectionReason ||
                    'Your application was not approved. Please update your credentials and documents in My Profile.'
                  : 'Only verified veterinarians can access patient charts, appointments, consultations, prescriptions, and clinical messaging. Complete your credentials and documents while an administrator reviews your profile.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Complete My Profile
          </button>
        </div>
      )}

      {/* Gated Clinical Tab Blocker */}
      {!loading && !isVerified && CLINICAL_GATED_TABS.has(activeTab) ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <Lock className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Clinical Workspace Locked Pending Verification
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Patient management, appointments, consultations, prescriptions, clinic availability, and client messaging unlock automatically once an administrator verifies your veterinary license.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Go to My Profile &amp; Upload Credentials
            </button>
          </div>
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Hero Welcome + KPI Strip */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
                      {isVerified ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-700" />
                      )}
                      <span>
                        {isVerified ? 'Verified Veterinary Portal' : 'Veterinarian Onboarding'}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                      Dr. {vetProfile?.fullName || profile?.user.fullName}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600">
                      {vetProfile?.clinicName || 'Clinic details pending'} ·{' '}
                      {vetProfile?.specialization || 'General Companion Medicine'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {isVerified && (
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
                          className="px-4 py-2 text-xs font-semibold text-slate-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          View Patients
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('availability')}
                      className="px-4 py-2 text-xs font-semibold text-slate-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                    >
                      Availability
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className="px-4 py-2 text-xs font-semibold text-slate-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                    >
                      My Profile
                    </button>
                  </div>
                </div>

                {/* 5-Metric Clinical Overview */}
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-6 border-t border-slate-200/80">
                  <div>
                    <span className="text-xs text-slate-500 block">Assigned Patients</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {loading ? '—' : dashboard?.stats.totalAssignedPatients ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Upcoming Appointments</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
                      {loading ? '—' : dashboard?.stats.upcomingAppointmentsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Pending Requests</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                      {loading ? '—' : dashboard?.stats.pendingRequestsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Completed Consultations</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {loading ? '—' : dashboard?.stats.completedConsultationsCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Follow-Ups</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {loading ? '—' : dashboard?.stats.followUpAppointmentsCount ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              {isVerified && dashboard && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left: Upcoming Appointments & Pending Requests */}
                  <div className="lg:col-span-7 space-y-6">
                    <div className="bg-white border border-slate-200 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Upcoming Appointments
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('appointments')}
                          className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                        >
                          Open Schedule &rarr;
                        </button>
                      </div>
                      {dashboard.upcomingAppointments.length === 0 ? (
                        <p className="text-sm text-slate-500 py-3">
                          No upcoming confirmed appointments scheduled yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {dashboard.upcomingAppointments.map((a) => (
                            <div
                              key={a.id}
                              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  {a.petName} ({a.petSpecies})
                                </p>
                                <p className="text-xs text-slate-500">
                                  Owner: {a.ownerName} · {a.reason}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
                                  {a.appointmentDate} · {a.startTime.slice(0, 5)}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPatientId(a.petId);
                                    setActiveTab('patients');
                                  }}
                                  className="text-xs text-slate-600 hover:text-teal-800 cursor-pointer"
                                >
                                  View Chart
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Recent Consultations &amp; Activity
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('consultations')}
                          className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                        >
                          All Consultations &rarr;
                        </button>
                      </div>
                      {dashboard.recentConsultations.length === 0 &&
                      dashboard.recentActivity.length === 0 ? (
                        <p className="text-sm text-slate-500 py-3">
                          Recent clinical consultations and patient updates will appear here.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.recentConsultations.map((c) => (
                            <div
                              key={c.id}
                              className="p-3.5 bg-[#FAFBF9] border border-slate-200 rounded-xl flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  {c.petName} ({c.petSpecies})
                                </p>
                                <p className="text-xs text-slate-600">{c.diagnosis}</p>
                              </div>
                              <span className="font-mono text-xs text-slate-500 shrink-0 tabular-nums">
                                {c.consultationDate}
                              </span>
                            </div>
                          ))}
                          {dashboard.recentActivity.slice(0, 4).map((act) => (
                            <div
                              key={act.id}
                              className="flex items-center justify-between gap-3 text-xs text-slate-600 pt-1"
                            >
                              <span className="flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5 text-teal-700" />
                                <strong>{act.title}</strong> · {act.subtitle}
                              </span>
                              <span className="font-mono text-slate-400 shrink-0">
                                {new Date(act.timestamp).toLocaleDateString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Pending Requests, Quick Shortcuts & Notifications */}
                  <div className="lg:col-span-5 space-y-6">
                    <div className="bg-white border border-slate-200 rounded-2xl p-6">
                      <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                        Pending Appointment Requests
                      </h3>
                      {dashboard.pendingRequests.length === 0 ? (
                        <p className="text-sm text-slate-500">
                          No pending appointment requests at the moment.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.pendingRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 bg-[#FAFBF9] border border-slate-200 rounded-xl space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-slate-900">
                                  {req.petName} ({req.petSpecies})
                                </p>
                                <span className="font-mono text-xs text-amber-800">
                                  {req.appointmentDate} {req.startTime.slice(0, 5)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600">
                                {req.ownerName} · {req.reason}
                              </p>
                              <button
                                type="button"
                                onClick={() => setActiveTab('appointments')}
                                className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                              >
                                Review Request &rarr;
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-6">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
                          <Bell className="w-4 h-4 text-teal-700" />
                          Portal Notifications
                        </h3>
                        {dashboard.notifications.some((n) => !n.isRead) && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark read
                          </button>
                        )}
                      </div>
                      {dashboard.notifications.length === 0 ? (
                        <p className="text-sm text-slate-500">All caught up.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {dashboard.notifications.slice(0, 5).map((n) => (
                            <div key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                              <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                              <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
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
