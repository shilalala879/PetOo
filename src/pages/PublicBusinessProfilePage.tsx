import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PetOoWordmark } from '../components/BrandMark';
import { BusinessPublicProfileView } from '../components/marketplace/BusinessPublicProfileView';
import { useAuth } from '../context/AuthContext';
import { listOwnerPetsFs } from '../lib/firestore-service';
import type { PetRecord } from '../types/petoo';

export function PublicBusinessProfilePage() {
  const { businessId } = useParams<{ businessId: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [pets, setPets] = useState<PetRecord[]>([]);

  const isOwner = profile?.user.role === 'pet_owner';
  const uid = profile?.user.firebaseUid;

  useEffect(() => {
    if (!isOwner || !uid) {
      setPets([]);
      return;
    }
    listOwnerPetsFs(uid)
      .then((res) => setPets(res.pets))
      .catch(() => setPets([]));
  }, [isOwner, uid]);

  if (!businessId) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100">
      <header className="h-16 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <div className="flex items-center gap-3">
          {profile ? (
            <Link
              to="/dashboard/owner/services"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl"
            >
              Open Dashboard Marketplace
            </Link>
          ) : (
            <Link
              to="/login"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-8">
        <BusinessPublicProfileView
          businessId={businessId}
          pets={pets}
          isAuthenticatedOwner={isOwner}
          onBack={() =>
            navigate(isOwner ? '/dashboard/owner/services' : '/')
          }
          onAddPetFirst={() => navigate('/dashboard/owner/pets/new')}
          onRequireSignIn={() => navigate('/login')}
          onBooked={() => navigate('/dashboard/owner/services?tab=bookings')}
          onOpenChat={(convoId) =>
            navigate(
              `/dashboard/owner/services?tab=messages&conversationId=${encodeURIComponent(convoId)}`,
            )
          }
        />
      </main>
    </div>
  );
}
