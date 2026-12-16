import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PetOoWordmark } from '../components/BrandMark';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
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
    <div className="min-h-screen bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] universe-grid-bg transition-colors">
      <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-[#201C35]/85 backdrop-blur-xl border-b border-[#7151D9]/12 dark:border-[#A78BFA]/15 px-4 sm:px-8 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <div className="flex items-center gap-2.5">
          <ThemeToggleButton compact />
          {profile ? (
            <Link
              to="/dashboard/owner/services"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl hover:opacity-95"
            >
              Open Dashboard Marketplace
            </Link>
          ) : (
            <Link
              to="/login"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] rounded-xl hover:opacity-95"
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
