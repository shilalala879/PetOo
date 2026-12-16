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
    <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] earthy-grid-bg transition-colors">
      <header className="sticky top-0 z-30 h-16 bg-[#FFF9F2]/90 dark:bg-[#302016]/90 backdrop-blur-md border-b border-[#E8D3BF] dark:border-[#57402F] px-4 sm:px-8 flex items-center justify-between">
        <Link to="/" className="inline-flex">
          <PetOoWordmark />
        </Link>
        <div className="flex items-center gap-2.5">
          <ThemeToggleButton compact />
          {profile ? (
            <Link
              to="/dashboard/owner/services"
              className="px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors"
            >
              Open Dashboard Marketplace
            </Link>
          ) : (
            <Link
              to="/login"
              className="px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors"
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
