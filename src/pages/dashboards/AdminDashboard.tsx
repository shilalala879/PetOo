import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Building2,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { AccountSettingsPanel } from '../../components/AccountSettingsPanel';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  adminCreatePlatformSpeciesFs,
  adminUpdateUserRoleAndStatusFs,
  adminVerifyBusinessFs,
  adminVerifyVeterinarianFs,
  getFirestoreDashboardOverview,
  listAdminUsersFs,
  listAdminVerificationQueuesFs,
  listPlatformSpeciesFs,
} from '../../lib/firestore-service';
import {
  fetchAdminVetVerifications,
  updateAdminVetVerification,
} from '../../lib/vetPortalApi';
import type {
  DashboardOverviewData,
  SpeciesItem,
  UserProfile,
  UserRole,
  VetPortalProfile,
} from '../../types/petoo';

const ADMIN_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'vet-verification', label: 'Veterinarian Verification', icon: ShieldCheck },
  { id: 'business-verification', label: 'Business Verification', icon: Building2 },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'platform', label: 'Platform Management', icon: Sliders },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface AdminBusinessRow {
  id: string;
  ownerName: string;
  ownerEmail: string;
  name: string;
  businessType: string;
  city: string | null;
  verificationStatus: 'pending' | 'verified' | 'rejected';
}

interface ContactInquiryRow {
  id: string;
  fullName: string;
  email: string;
  roleInterest: string;
  message: string;
  createdAt: string;
}

export function AdminDashboard() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [vets, setVets] = useState<VetPortalProfile[]>([]);
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiryRow[]>([]);
  const [speciesList, setSpeciesList] = useState<SpeciesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add new species form
  const [newSlug, setNewSlug] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newCareDomain, setNewCareDomain] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creatingSpecies, setCreatingSpecies] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!profile?.user) return;
    setLoading(true);
    try {
      const [ovData, usersData, verData, pgVetsRes, spData] = await Promise.all([
        getFirestoreDashboardOverview(profile.user),
        listAdminUsersFs(),
        listAdminVerificationQueuesFs(),
        fetchAdminVetVerifications().catch(() => ({ veterinarians: [] as VetPortalProfile[] })),
        listPlatformSpeciesFs(),
      ]);

      setOverview(ovData);
      setUsersList(usersData);
      setVets(pgVetsRes.veterinarians);
      setBusinesses(verData.businesses);
      setInquiries(verData.inquiries);
      setSpeciesList(spData);
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to load admin data.'));
    } finally {
      setLoading(false);
    }
  }, [profile?.user]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRoleChange = async (userId: string, role: UserRole) => {
    if (!profile?.user) return;
    setActionError(null);
    try {
      await adminUpdateUserRoleAndStatusFs(profile.user.firebaseUid, userId, { role });
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Failed to update role.'));
    }
  };

  const handleStatusChange = async (
    userId: string,
    accountStatus: 'active' | 'pending_verification' | 'suspended',
  ) => {
    if (!profile?.user) return;
    setActionError(null);
    try {
      await adminUpdateUserRoleAndStatusFs(profile.user.firebaseUid, userId, { accountStatus });
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Failed to update status.'));
    }
  };

  const handleVerifyVet = async (
    vet: VetPortalProfile,
    status: 'verified' | 'rejected',
  ) => {
    setActionError(null);
    try {
      const reason = status === 'rejected' ? rejectionReasons[vet.id]?.trim() || null : null;
      await updateAdminVetVerification(vet.id, status, reason);
      await adminVerifyVeterinarianFs(vet.firebaseUid, status).catch(() => undefined);
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Verification update failed.'));
    }
  };

  const handleVerifyBusiness = async (businessId: string, status: 'verified' | 'rejected') => {
    setActionError(null);
    try {
      await adminVerifyBusinessFs(businessId, status);
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Verification update failed.'));
    }
  };

  const handleAddSpecies = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setCreatingSpecies(true);
    try {
      await adminCreatePlatformSpeciesFs({
        slug: newSlug,
        name: newName,
        category: newCategory,
        careDomain: newCareDomain,
        description: newDescription,
      });
      setNewSlug('');
      setNewName('');
      setNewCategory('');
      setNewCareDomain('');
      setNewDescription('');
      await loadAdminData();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Could not add species.'));
    } finally {
      setCreatingSpecies(false);
    }
  };

  return (
    <DashboardShell navItems={ADMIN_NAV} activeTab={activeTab} onSelectTab={setActiveTab}>
      {actionError && (
        <p role="alert" className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {actionError}
        </p>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <p className="text-xs font-medium text-teal-800">Platform Administration</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              PetOo Governance Console
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Real-time totals queried from Cloud Firestore across registered users, partner verification
              queues, supported animal species, and public inquiries.
            </p>

            <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-200/80">
              <div>
                <span className="text-xs text-slate-500 block">Total Users</span>
                <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {loading ? '—' : overview?.totalUsers ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Pending Vets</span>
                <span className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                  {loading ? '—' : overview?.pendingVetVerifications ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Pending Businesses</span>
                <span className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                  {loading ? '—' : overview?.pendingBusinessVerifications ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Active Species</span>
                <span className="mt-1 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
                  {loading ? '—' : overview?.speciesCount ?? 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-200">
            <h2 className="font-display text-xl font-semibold text-slate-900">User Management</h2>
            <p className="mt-1 text-sm text-slate-600">
              Assign roles and account status directly in the Cloud Firestore users collection.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Email Verified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="pet_owner">Pet Owner</option>
                        <option value="veterinarian">Veterinarian</option>
                        <option value="business_owner">Pet Business</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.accountStatus}
                        onChange={(e) =>
                          handleStatusChange(
                            u.id,
                            e.target.value as 'active' | 'pending_verification' | 'suspended',
                          )
                        }
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="active">Active</option>
                        <option value="pending_verification">Pending</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {u.emailVerified ? (
                        <span className="text-emerald-700 font-medium">Verified</span>
                      ) : (
                        <span className="text-slate-500">Unverified</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'vet-verification' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Veterinarian Verification Queue
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Inspect veterinary degrees, registration numbers, clinic addresses, and uploaded verification documents before approving practitioners.
          </p>
          <div className="mt-6 divide-y divide-slate-100">
            {vets.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No veterinarian applications submitted yet.</p>
            ) : (
              vets.map((v) => (
                <div key={v.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      {v.profilePhotoUrl ? (
                        <img
                          src={v.profilePhotoUrl}
                          alt={v.fullName}
                          className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-[#F2F6F3] border border-slate-200 flex items-center justify-center font-display font-bold text-teal-800 shrink-0">
                          {v.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">Dr. {v.fullName}</p>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md capitalize ${
                              v.verificationStatus === 'verified'
                                ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                : v.verificationStatus === 'rejected'
                                  ? 'text-red-800 bg-red-50 border-red-200'
                                  : 'text-amber-800 bg-amber-50 border-amber-200'
                            }`}
                          >
                            {v.verificationStatus}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {v.email}
                          {v.phone ? ` · ${v.phone}` : ''}
                        </p>
                        <p className="text-xs text-slate-600">
                          {v.qualification || 'Qualification not specified'} · {v.specialization} ·{' '}
                          {v.yearsExperience} yrs experience
                        </p>
                        <p className="text-xs text-slate-500">
                          Clinic: {v.clinicName || 'Not provided'}
                          {v.clinicAddress ? ` (${v.clinicAddress})` : ''}
                          {v.city ? ` · ${v.city}` : ''} · License:{' '}
                          <span className="font-mono text-slate-800">
                            {v.licenseNumber || 'Not provided'}
                          </span>
                        </p>
                        {v.rejectionReason && (
                          <p className="text-xs text-red-700">
                            Rejection reason: {v.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={rejectionReasons[v.id] ?? ''}
                        onChange={(e) =>
                          setRejectionReasons((prev) => ({ ...prev, [v.id]: e.target.value }))
                        }
                        placeholder="Optional rejection reason..."
                        className="px-3 py-1.5 text-xs bg-[#FAFBF9] border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleVerifyVet(v, 'verified')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyVet(v, 'rejected')}
                        className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>

                  {v.documents && v.documents.length > 0 && (
                    <div className="flex flex-wrap gap-2 pl-0 sm:pl-16">
                      {v.documents.map((doc) => (
                        <a
                          key={doc.id}
                          href={doc.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-teal-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>
                            {doc.documentCategory}: {doc.documentName}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'business-verification' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Pet-Care Business Verification Queue
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Approve grooming studios, boarding centers, and pet-care providers.
          </p>
          <div className="mt-6 divide-y divide-slate-100">
            {businesses.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No business applications submitted yet.</p>
            ) : (
              businesses.map((b) => (
                <div key={b.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">{b.name}</p>
                    <p className="text-xs text-slate-500">
                      Owner: {b.ownerName} ({b.ownerEmail}) · {b.businessType} · {b.city || 'No city'}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Status: <strong className="capitalize">{b.verificationStatus}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleVerifyBusiness(b.id, 'verified')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyBusiness(b.id, 'rejected')}
                      className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Contact &amp; Partnership Inquiries
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Messages submitted via the public landing page contact form.
          </p>
          <div className="mt-6 divide-y divide-slate-100">
            {inquiries.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No contact inquiries recorded yet.</p>
            ) : (
              inquiries.map((inq) => (
                <div key={inq.id} className="py-4">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-slate-900">
                      {inq.fullName} · <span className="text-teal-800 font-normal">{inq.roleInterest}</span>
                    </p>
                    <span className="text-xs font-mono text-slate-400">
                      {new Date(inq.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{inq.email}</p>
                  <p className="mt-2 text-sm text-slate-700">{inq.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'platform' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Extensible Species Registry
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Add new companion animal species without changing application code or database structure.
            </p>

            <form onSubmit={handleAddSpecies} className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
              <input
                type="text"
                required
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="Slug (e.g. amphibians)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Display Name (e.g. Amphibians)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category (e.g. Exotic)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                value={newCareDomain}
                onChange={(e) => setNewCareDomain(e.target.value)}
                placeholder="Care Domain (e.g. Mist humidity, water dechlorination)"
                className="px-3.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
              />
              <textarea
                required
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Short species care overview..."
                className="sm:col-span-2 px-3.5 py-2 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg"
              />
              <div>
                <button
                  type="submit"
                  disabled={creatingSpecies}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {creatingSpecies ? 'Adding Species...' : 'Add Species'}
                </button>
              </div>
            </form>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {speciesList.map((sp) => (
                <div key={sp.id} className="p-4 bg-[#FAFBF9] border border-slate-200 rounded-xl">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono">{sp.slug}</span>
                    <span>{sp.category}</span>
                  </div>
                  <p className="mt-1 font-display font-semibold text-slate-900">{sp.name}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'settings' && <AccountSettingsPanel />}
    </DashboardShell>
  );
}
