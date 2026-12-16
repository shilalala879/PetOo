import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  ExternalLink,
  FileText,
  HeartPulse,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  deleteOwnerPetFs,
  getOwnerPetByIdFs,
  removePetDocumentFs,
  removePetPhotoFs,
  setPrimaryPetPhotoFs,
  updateOwnerPetFs,
  uploadPetDocumentFs,
  uploadPetPhotoFs,
} from '../../lib/firestore-service';
import { PetAvatar } from '../SpeciesIllustration';
import {
  PET_STATUS_OPTIONS,
  type PetDetailResponse,
  type PetDocumentRecord,
  type PetPhotoRecord,
  type PetStatus,
} from '../../types/petoo';

interface PetProfileViewProps {
  petId: string;
  onBack: () => void;
  onEdit: (pet: PetDetailResponse['pet']) => void;
  onDeleted: () => void;
  onUpdated: () => void;
}

const DOCUMENT_TYPES = [
  'Vaccination Record',
  'Adoption / Ownership Paper',
  'Microchip Registration',
  'Lab / Diagnostic Report',
  'Care & Diet Plan',
  'Other Record',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getStatusAccent(status: string): string {
  switch (status) {
    case 'Active':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'In Treatment':
      return 'text-amber-700 dark:text-amber-300';
    case 'Recovering':
      return 'text-[#0E9AA7] dark:text-[#66D9E8]';
    case 'Rehomed':
      return 'text-[#77718B] dark:text-[#AAA5C1]';
    case 'Deceased':
      return 'text-[#77718B] dark:text-[#AAA5C1]';
    default:
      return 'text-[#29243D] dark:text-[#F6F3FF]';
  }
}

export function PetProfileView({
  petId,
  onBack,
  onEdit,
  onDeleted,
  onUpdated,
}: PetProfileViewProps) {
  const { profile } = useAuth();
  const uid = profile?.user.firebaseUid ?? '';
  const [detail, setDetail] = useState<PetDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);

  const [showDocUpload, setShowDocUpload] = useState(false);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('Vaccination Record');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docBusyId, setDocBusyId] = useState<string | null>(null);

  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingPet, setDeletingPet] = useState(false);

  const loadPetDetail = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getOwnerPetByIdFs(uid, petId);
      if (!data) {
        setDetail(null);
        setError('Pet profile could not be found.');
      } else {
        setDetail(data);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load pet profile.'));
    } finally {
      setLoading(false);
    }
  }, [uid, petId]);

  useEffect(() => {
    loadPetDetail();
  }, [loadPetDetail]);

  const handlePhotoUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    replacePrimary: boolean,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uid) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('Unsupported image format. Please choose a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photo must be 5 MB or smaller.');
      return;
    }

    setError(null);
    setFeedback(null);
    setUploadingPhoto(true);
    try {
      await uploadPetPhotoFs(uid, petId, file, replacePrimary);
      await loadPetDetail();
      onUpdated();
      setFeedback(replacePrimary ? 'Profile photo updated.' : 'Photo added to pet gallery.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not upload photo.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSetPrimaryPhoto = async (photo: PetPhotoRecord) => {
    setError(null);
    setFeedback(null);
    setPhotoBusyId(photo.id);
    try {
      await setPrimaryPetPhotoFs(petId, photo.id);
      await loadPetDetail();
      onUpdated();
      setFeedback('Primary profile photo updated.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update primary photo.'));
    } finally {
      setPhotoBusyId(null);
    }
  };

  const handleDeletePhoto = async (photo: PetPhotoRecord) => {
    setError(null);
    setFeedback(null);
    setPhotoBusyId(photo.id);
    try {
      await removePetPhotoFs(petId, photo.id);
      await loadPetDetail();
      onUpdated();
      setFeedback('Photo removed.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to remove photo.'));
    } finally {
      setPhotoBusyId(null);
    }
  };

  const handleStatusChange = async (newStatus: PetStatus) => {
    if (!detail || !uid || detail.pet.petStatus === newStatus) return;
    setError(null);
    setFeedback(null);
    setUpdatingStatus(true);
    try {
      const updated = await updateOwnerPetFs(uid, petId, { petStatus: newStatus });
      if (updated) {
        setDetail(updated);
      }
      onUpdated();
      setFeedback(`Pet status updated to ${newStatus}.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDocumentUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    if (!docFile) {
      setError('Please choose a PDF or image file to upload.');
      return;
    }
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(docFile.type)) {
      setError('Documents must be PDF, JPEG, PNG, or WebP files.');
      return;
    }
    if (docFile.size > 8 * 1024 * 1024) {
      setError('Document must be 8 MB or smaller.');
      return;
    }

    setError(null);
    setFeedback(null);
    setUploadingDoc(true);
    try {
      await uploadPetDocumentFs(
        uid,
        petId,
        docFile,
        docName.trim() || docFile.name,
        docType,
      );
      setDocFile(null);
      setDocName('');
      setShowDocUpload(false);
      await loadPetDetail();
      setFeedback('Document uploaded securely.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Document upload failed.'));
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDocument = async (doc: PetDocumentRecord) => {
    setError(null);
    setFeedback(null);
    setDocBusyId(doc.id);
    try {
      await removePetDocumentFs(petId, doc.id);
      await loadPetDetail();
      setFeedback('Document removed.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete document.'));
    } finally {
      setDocBusyId(null);
    }
  };

  const handleDeletePetConfirm = async () => {
    if (!uid) return;
    setDeletingPet(true);
    setError(null);
    try {
      await deleteOwnerPetFs(uid, petId);
      setConfirmDeleteOpen(false);
      onDeleted();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete pet profile.'));
      setDeletingPet(false);
    }
  };

  if (loading) {
    return (
      <div className="universe-surface rounded-2xl p-8 text-center">
        <p className="text-sm text-[#77718B] dark:text-[#AAA5C1]">Loading pet profile...</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="universe-surface rounded-2xl p-8 space-y-4">
        <p className="text-sm text-red-700 dark:text-red-300">
          {error || 'Pet profile could not be found.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#29243D] dark:text-[#F6F3FF] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Pets
        </button>
      </div>
    );
  }

  const { pet, photos, documents } = detail;
  const owner = profile?.user;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#77718B] dark:text-[#AAA5C1] hover:text-[#7151D9] dark:hover:text-[#66D9E8] self-start cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Pets
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF] universe-surface rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] transition-colors cursor-pointer whitespace-nowrap">
            <Camera className="w-3.5 h-3.5 text-[#7151D9] dark:text-[#66D9E8]" />
            <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={uploadingPhoto}
              onChange={(e) => handlePhotoUpload(e, false)}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={() => onEdit(pet)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Profile
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-white dark:bg-[#201C35] border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Pet
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-3 text-sm text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl px-4 py-3">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 dark:text-emerald-300 hover:opacity-80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Profile Summary Card */}
      <section className="universe-surface rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-start gap-6">
          <div className="shrink-0">
            <PetAvatar
              photoUrl={pet.primaryPhotoUrl}
              name={pet.name}
              category={pet.category}
              className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl border border-[#DDD6FE] dark:border-[#30294B]"
            />
            <label className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] cursor-pointer">
              <RefreshCw className="w-3 h-3" />
              <span>{pet.primaryPhotoUrl ? 'Replace Photo' : 'Add Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={uploadingPhoto}
                onChange={(e) => handlePhotoUpload(e, true)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
                  {pet.category} · {pet.species}
                  {pet.breed ? ` · ${pet.breed}` : ''}
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#29243D] dark:text-[#F6F3FF]">
                  {pet.name}
                </h2>
              </div>

              <div className="shrink-0">
                <label
                  htmlFor="profile-pet-status"
                  className="block text-[11px] font-medium text-[#77718B] dark:text-[#AAA5C1] mb-1"
                >
                  Pet Status
                </label>
                <select
                  id="profile-pet-status"
                  value={pet.petStatus}
                  disabled={updatingStatus}
                  onChange={(e) => handleStatusChange(e.target.value as PetStatus)}
                  className={`px-3 py-1.5 text-xs font-semibold bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8] ${getStatusAccent(pet.petStatus)}`}
                >
                  {PET_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {pet.description && (
              <p className="mt-3 text-sm text-[#77718B] dark:text-[#AAA5C1] leading-relaxed max-w-3xl">
                {pet.description}
              </p>
            )}

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[#DDD6FE]/70 dark:border-[#30294B]">
              <div>
                <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">Age</span>
                <span className="mt-0.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] block tabular-nums">
                  {pet.approximateAge || pet.dateOfBirth || 'Not specified'}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">Gender</span>
                <span className="mt-0.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] block">
                  {pet.gender || 'Not specified'}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">Weight / Size</span>
                <span className="mt-0.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] block font-mono tabular-nums">
                  {pet.weight || 'Not specified'}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">Color / Markings</span>
                <span className="mt-0.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] block">
                  {pet.color || 'Not specified'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Allergy Alert Banner if present */}
      {pet.allergies && (
        <section className="bg-[#FFF2E8] dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">Known Allergies</h3>
            <p className="mt-0.5 text-sm text-amber-900 dark:text-amber-200">{pet.allergies}</p>
          </div>
        </section>
      )}

      {/* Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Care & Nutrition */}
        <section className="universe-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-[#7151D9] dark:text-[#66D9E8]" />
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
              Care &amp; Nutrition
            </h3>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Food Preferences</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.foodPreferences || 'Not specified'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Dietary Restrictions</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.dietaryRestrictions || 'None logged'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Known Allergies</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.allergies || 'None reported'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Activity Level</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.activityLevel || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-[#77718B] dark:text-[#AAA5C1] mb-1">Special Care Requirements</dt>
              <dd className="text-[#29243D] dark:text-[#F6F3FF] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl p-3 text-xs leading-relaxed">
                {pet.specialCareRequirements || 'No special habitat or medical requirements recorded.'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Owner, Identification & Additional Details */}
        <section className="universe-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#7151D9] dark:text-[#66D9E8]" />
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
              Ownership &amp; Additional Details
            </h3>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Registered Owner</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {owner?.fullName} {owner?.email ? `(${owner.email})` : ''}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Date of Birth</dt>
              <dd className="font-mono font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right tabular-nums">
                {pet.dateOfBirth || 'Not recorded'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Microchip ID</dt>
              <dd className="font-mono text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right tabular-nums">
                {pet.microchipId || 'Not registered'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Sterilization Status</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.sterilizationStatus || 'Not specified'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Acquisition</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {[pet.acquisitionType, pet.acquisitionDate].filter(Boolean).join(' · ') || 'Not specified'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-2.5 border-b border-[#DDD6FE]/60 dark:border-[#30294B]">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Previous Owner / Source</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.previousOwnerInfo || 'Not specified'}
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-[#77718B] dark:text-[#AAA5C1]">Emergency Contact</dt>
              <dd className="font-medium text-[#29243D] dark:text-[#F6F3FF] sm:text-right">
                {pet.emergencyContact || 'Not specified'}
              </dd>
            </div>
          </dl>

          <div className="pt-3 border-t border-[#DDD6FE]/60 dark:border-[#30294B] flex flex-wrap items-center gap-4 text-xs text-[#77718B] dark:text-[#AAA5C1] font-mono tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              Added {new Date(pet.createdAt).toLocaleDateString()}
            </span>
            <span>Updated {new Date(pet.updatedAt).toLocaleDateString()}</span>
          </div>
        </section>
      </div>

      {/* Photo Gallery Section */}
      <section className="universe-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
              Pet Photo Gallery (<span className="font-mono tabular-nums">{photos.length}</span>)
            </h3>
            <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
              Private signed storage URLs accessible only to your authenticated account.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] cursor-pointer self-start sm:self-auto">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Photo</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={uploadingPhoto}
              onChange={(e) => handlePhotoUpload(e, false)}
              className="sr-only"
            />
          </label>
        </div>

        {photos.length === 0 ? (
          <p className="text-sm text-[#77718B] dark:text-[#AAA5C1] py-4">
            No photos uploaded yet. Use Upload Photo to add a profile picture for {pet.name}.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-square bg-[#E7DEFF]/40 dark:bg-[#30294B] overflow-hidden">
                  <img
                    src={photo.signedUrl}
                    alt={`${pet.name} photo`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                  {photo.isPrimary ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#7151D9] dark:text-[#66D9E8]">
                      <Star className="w-3 h-3 fill-current" />
                      Primary
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={photoBusyId === photo.id}
                      onClick={() => handleSetPrimaryPhoto(photo)}
                      className="font-medium text-[#77718B] dark:text-[#AAA5C1] hover:text-[#7151D9] dark:hover:text-[#66D9E8] disabled:opacity-50 cursor-pointer"
                    >
                      Set Primary
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={photoBusyId === photo.id}
                    onClick={() => handleDeletePhoto(photo)}
                    aria-label="Delete photo"
                    className="text-[#77718B] dark:text-[#AAA5C1] hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pet Documents Section */}
      <section className="universe-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#29243D] dark:text-[#F6F3FF]">
              Pet Documents &amp; Certificates (<span className="font-mono tabular-nums">{documents.length}</span>)
            </h3>
            <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
              Store adoption papers, microchip certificates, or care records (PDF, JPEG, PNG, WebP up to 8 MB).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDocUpload((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] self-start sm:self-auto cursor-pointer"
          >
            {showDocUpload ? <X className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
            {showDocUpload ? 'Cancel Upload' : 'Upload Document'}
          </button>
        </div>

        {showDocUpload && (
          <form
            onSubmit={handleDocumentUpload}
            className="p-4 bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="doc-name" className="block text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] mb-1">
                  Document Title
                </label>
                <input
                  id="doc-name"
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="e.g. Rabies Certificate 2026"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#201C35] text-[#29243D] dark:text-[#F6F3FF] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]"
                />
              </div>

              <div>
                <label htmlFor="doc-type" className="block text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] mb-1">
                  Document Type
                </label>
                <select
                  id="doc-type"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#201C35] text-[#29243D] dark:text-[#F6F3FF] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]"
                >
                  {DOCUMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="doc-file" className="block text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] mb-1">
                  Select File *
                </label>
                <input
                  id="doc-file"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-[#77718B] dark:text-[#AAA5C1] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#DDD6FE] dark:file:border-[#30294B] file:bg-white dark:file:bg-[#201C35] file:text-xs file:font-medium file:text-[#29243D] dark:file:text-[#F6F3FF]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploadingDoc}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {uploadingDoc ? 'Uploading Document...' : 'Save Document'}
              </button>
            </div>
          </form>
        )}

        {documents.length === 0 ? (
          <p className="text-sm text-[#77718B] dark:text-[#AAA5C1] py-3">
            No documents attached yet.
          </p>
        ) : (
          <div className="divide-y divide-[#DDD6FE]/60 dark:divide-[#30294B]">
            {documents.map((doc) => (
              <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-[#7151D9] dark:text-[#66D9E8] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#29243D] dark:text-[#F6F3FF] truncate">
                      {doc.documentName}
                    </p>
                    <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] font-mono tabular-nums">
                      {doc.documentType} · {formatBytes(doc.byteSize)} ·{' '}
                      {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <a
                    href={doc.signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline"
                  >
                    View
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    disabled={docBusyId === doc.id}
                    onClick={() => handleDeleteDocument(doc)}
                    className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Delete Pet Confirmation Dialog */}
      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-pet-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11101D]/65 backdrop-blur-sm"
        >
          <div className="universe-surface rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <h3 id="delete-pet-title" className="font-display text-lg font-bold text-[#29243D] dark:text-[#F6F3FF]">
                  Delete {pet.name}?
                </h3>
                <p className="mt-1 text-sm text-[#77718B] dark:text-[#AAA5C1]">
                  This permanently deletes {pet.name}’s profile along with all uploaded photos and attached
                  documents. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingPet}
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#29243D] dark:text-[#F6F3FF] universe-surface rounded-lg hover:border-[#7151D9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPet}
                onClick={handleDeletePetConfirm}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingPet ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
