import { useState, type FormEvent } from 'react';
import {
  Briefcase,
  Building2,
  CalendarRange,
  CheckCircle2,
  LayoutDashboard,
  Settings,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { AccountSettingsPanel, PhaseModuleNotice } from '../../components/AccountSettingsPanel';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { authFetch } from '../../lib/firebase';

const BUSINESS_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'services', label: 'Services', icon: Briefcase },
  { id: 'bookings', label: 'Bookings', icon: CalendarRange },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'staff', label: 'Staff', icon: UserCheck },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'business-profile', label: 'Business Profile', icon: Building2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BusinessDashboard() {
  const { profile, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');

  const biz = profile?.businessProfile;
  const user = profile?.user;

  const [businessName, setBusinessName] = useState(biz?.name ?? '');
  const [businessType, setBusinessType] = useState(biz?.businessType ?? 'Pet Care & Grooming');
  const [city, setCity] = useState(biz?.city ?? '');
  const [description, setDescription] = useState(biz?.description ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveBusiness = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const response = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          businessName,
          businessType,
          city,
          description,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not update business profile.');
      }
      await refreshProfile();
      setSavedMsg('Business profile updated in PostgreSQL.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell navItems={BUSINESS_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <p className="text-xs font-medium text-teal-800">Pet-Care Business Workspace</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {biz?.name || user?.fullName}
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Your business account is synced in PetOo’s main PostgreSQL database and ready for service catalogs and bookings in Phase 2.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-200/80">
              <div>
                <span className="text-xs text-slate-500 block">Verification Status</span>
                <span
                  className={`mt-1 text-base font-semibold capitalize block ${
                    biz?.verificationStatus === 'verified'
                      ? 'text-emerald-700'
                      : biz?.verificationStatus === 'rejected'
                        ? 'text-red-700'
                        : 'text-amber-700'
                  }`}
                >
                  {biz?.verificationStatus ?? 'pending'}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Category</span>
                <span className="mt-1 text-sm font-medium text-slate-900 block">
                  {biz?.businessType || 'Pet Care & Grooming'}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Location</span>
                <span className="mt-1 text-sm font-medium text-slate-900 block">
                  {biz?.city || 'Not specified yet'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#F2F6F3] border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Keep your studio profile updated
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Verified businesses appear in Pet Owner service discovery once approved by an administrator.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('business-profile')}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Edit Business Profile
            </button>
          </div>
        </div>
      )}

      {activeTab === 'services' && (
        <PhaseModuleNotice
          title="Service Catalog"
          description="Publish grooming, boarding, daycare, training, and aquarium/exotic sitting packages tagged by supported species."
          databaseModel="services"
        />
      )}
      {activeTab === 'bookings' && (
        <PhaseModuleNotice
          title="Client Bookings"
          description="Accept, reschedule, and track incoming pet-care bookings with full pet care notes."
          databaseModel="bookings"
        />
      )}
      {activeTab === 'customers' && (
        <PhaseModuleNotice
          title="Customers"
          description="View returning pet parents, household species profiles, and past booking history."
          databaseModel="users + pets + bookings"
        />
      )}
      {activeTab === 'staff' && (
        <PhaseModuleNotice
          title="Staff Directory"
          description="Assign groomers, trainers, and care specialists to incoming service appointments."
          databaseModel="businesses + staff"
        />
      )}
      {activeTab === 'reviews' && (
        <PhaseModuleNotice
          title="Verified Reviews"
          description="Monitor verified feedback from pet owners after completed bookings."
          databaseModel="reviews"
        />
      )}

      {activeTab === 'business-profile' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-semibold text-slate-900">Business Profile</h2>
          <p className="mt-1 text-sm text-slate-600">
            Update your business details stored in the PostgreSQL database.
          </p>

          <form onSubmit={handleSaveBusiness} className="mt-6 space-y-4 max-w-xl">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Business Name</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Service Category</label>
                <input
                  type="text"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your pet-care studio and the species you support..."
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
              {saving ? 'Saving...' : 'Save Business Profile'}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'settings' && <AccountSettingsPanel />}
    </DashboardShell>
  );
}
