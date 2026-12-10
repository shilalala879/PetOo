import { useState, type FormEvent } from 'react';
import {
  Building,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  MessageSquare,
  RotateCw,
  Settings,
  Syringe,
  Users,
} from 'lucide-react';
import { AccountSettingsPanel, PhaseModuleNotice } from '../../components/AccountSettingsPanel';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { authFetch } from '../../lib/firebase';

const VET_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: CalendarCheck },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'medical-records', label: 'Medical Records', icon: ClipboardList },
  { id: 'vaccinations', label: 'Vaccination Records', icon: Syringe },
  { id: 'followups', label: 'Follow-ups', icon: RotateCw },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'clinic-profile', label: 'Clinic Profile', icon: Building },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function VeterinarianDashboard() {
  const { profile, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');

  const vet = profile?.veterinarianProfile;
  const user = profile?.user;

  const [clinicName, setClinicName] = useState(vet?.clinicName ?? '');
  const [licenseNumber, setLicenseNumber] = useState(vet?.licenseNumber ?? '');
  const [specialization, setSpecialization] = useState(
    vet?.specialization ?? 'General Companion Medicine',
  );
  const [city, setCity] = useState(vet?.clinicCity ?? '');
  const [bio, setBio] = useState(vet?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveClinic = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const response = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          clinicName,
          licenseNumber,
          specialization,
          city,
          bio,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not update clinic profile.');
      }
      await refreshProfile();
      setSavedMsg('Veterinary and clinic profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell navItems={VET_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <p className="text-xs font-medium text-teal-800">Veterinarian Workspace</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Dr. {user?.fullName}
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Manage your clinical credentials, clinic details, and prepare for Phase 2 patient record workflows.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-200/80">
              <div>
                <span className="text-xs text-slate-500 block">Verification Status</span>
                <span
                  className={`mt-1 text-base font-semibold capitalize block ${
                    vet?.verificationStatus === 'verified'
                      ? 'text-emerald-700'
                      : vet?.verificationStatus === 'rejected'
                        ? 'text-red-700'
                        : 'text-amber-700'
                  }`}
                >
                  {vet?.verificationStatus ?? 'pending'}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Specialization</span>
                <span className="mt-1 text-sm font-medium text-slate-900 block">
                  {vet?.specialization || 'General Companion Medicine'}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Affiliated Clinic</span>
                <span className="mt-1 text-sm font-medium text-slate-900 block">
                  {vet?.clinicName || 'Not specified yet'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#F2F6F3] border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Complete your clinic profile for administrator verification
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Keep your veterinary license number and clinic information up to date for fast approval.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('clinic-profile')}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Edit Clinic Profile
            </button>
          </div>
        </div>
      )}

      {activeTab === 'appointments' && (
        <PhaseModuleNotice
          title="Clinic Appointments"
          description="Review incoming consultation requests, confirm time slots, and manage daily veterinary schedules."
          databaseModel="appointments"
        />
      )}
      {activeTab === 'patients' && (
        <PhaseModuleNotice
          title="Multi-Species Patients"
          description="Access patient charts across dogs, cats, birds, aquatic animals, rabbits, and reptiles with owner consent."
          databaseModel="pets + species"
        />
      )}
      {activeTab === 'medical-records' && (
        <PhaseModuleNotice
          title="Medical Records"
          description="Author structured examination findings, diagnoses, prescriptions, and treatment plans."
          databaseModel="pet_health_records"
        />
      )}
      {activeTab === 'vaccinations' && (
        <PhaseModuleNotice
          title="Vaccination Records"
          description="Log vaccine batch numbers, administration dates, and automated booster reminders."
          databaseModel="vaccinations"
        />
      )}
      {activeTab === 'followups' && (
        <PhaseModuleNotice
          title="Post-Visit Follow-ups"
          description="Coordinate recovery check-ins and care plan compliance with pet owners."
          databaseModel="care_schedules + appointments"
        />
      )}
      {activeTab === 'messages' && (
        <PhaseModuleNotice
          title="Owner Messages"
          description="Direct clinical messaging and pre-visit triage notes."
          databaseModel="notifications"
        />
      )}

      {activeTab === 'clinic-profile' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-semibold text-slate-900">Clinic &amp; Credential Profile</h2>
          <p className="mt-1 text-sm text-slate-600">
            Updates are saved directly to PostgreSQL and reviewed in the Administrator Verification queue.
          </p>

          <form onSubmit={handleSaveClinic} className="mt-6 space-y-4 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Clinic Name</label>
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="Greenleaf Veterinary Care"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Portland"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">License Number</label>
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="VET-90210"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Specialization</label>
                <input
                  type="text"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="Avian & Small Mammal Medicine"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Clinical Bio</label>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share your clinical focus and supported species..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                {error}
              </p>
            )}
            {savedMsg && (
              <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{savedMsg}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Clinic Profile'}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'settings' && <AccountSettingsPanel />}
    </DashboardShell>
  );
}
