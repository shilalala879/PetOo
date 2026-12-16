import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  HeartPulse,
  Menu,
  MessageSquareHeart,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { ImageWithFallback, PetOoWordmark } from '../components/BrandMark';
import { getCategoryIcon, getSpeciesPhotoUrl } from '../components/SpeciesIllustration';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../lib/firebase';
import { listPlatformSpeciesFs, submitContactInquiryFs } from '../lib/firestore-service';
import type { SpeciesItem } from '../types/petoo';
import earthyHeroImg from '../assets/images/earthy_hero_companions_1797430208459.jpg';
import cockatielPhoto from '../assets/images/species_bird_cockatiel_1797430208691.jpg';
import vetClinicImg from '../assets/images/vet_clinic_care_1796891677429.jpg';
import businessGroomingImg from '../assets/images/business_pet_grooming_1796891677867.jpg';

const FALLBACK_SPECIES: SpeciesItem[] = [
  {
    id: 1,
    slug: 'dogs',
    name: 'Dogs',
    category: 'Canine',
    careDomain: 'Exercise, dental hygiene, preventative vaccinations, nutrition',
    description: 'Wellness tracking, breed-tailored activity plans, and clinic vaccination sync for dogs.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 2,
    slug: 'cats',
    name: 'Cats',
    category: 'Feline',
    careDomain: 'Indoor enrichment, hydration, renal & dental monitoring',
    description: 'Calm home care tracking, hydration logs, and feline specialist checkup coordination.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 3,
    slug: 'birds',
    name: 'Birds',
    category: 'Avian',
    careDomain: 'Feather health, cage microclimate, avian nutrition',
    description: 'Specialized avian dietary schedules, humidity tracking, and exotic-certified vet access.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 4,
    slug: 'fish-aquatic',
    name: 'Fish & Aquatic',
    category: 'Aquatic',
    careDomain: 'Water pH, ammonia/nitrate cycles, filtration, temperature',
    description: 'Tank water chemistry logs, filter maintenance reminders, and aquatic habitat diagnostics.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 5,
    slug: 'rabbits',
    name: 'Rabbits',
    category: 'Lagomorph',
    careDomain: 'Hay-first gut motility, dental wear, grooming',
    description: 'Daily fiber intake tracking, GI stasis warning cues, and rabbit-savvy veterinary records.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 6,
    slug: 'small-mammals',
    name: 'Hamsters & Small Mammals',
    category: 'Small Mammal',
    careDomain: 'Bedding hygiene, wheel enrichment, weight curves',
    description: 'Gentle weight monitoring and habitat schedules for hamsters, guinea pigs, and ferrets.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 7,
    slug: 'reptiles',
    name: 'Reptiles',
    category: 'Herpetological',
    careDomain: 'UVB lighting cycles, thermal gradients, shedding & humidity',
    description: 'Enclosure thermal gradient logs, UVB bulb alerts, and reptile specialist records.',
    isActive: true,
    metadataSchema: {},
  },
  {
    id: 8,
    slug: 'other-companions',
    name: 'Other Companion Animals',
    category: 'Extensible',
    careDomain: 'Custom species profiles, habitat & nutrition rules',
    description: 'Flexible database model ready for amphibians, invertebrates, and emerging companion species.',
    isActive: true,
    metadataSchema: {},
  },
];

const FAQ_ITEMS = [
  {
    q: 'Does PetOo support exotic pets, birds, reptiles, and aquatic habitats?',
    a: 'Yes. Every animal category has species-native tracking fields—including tank pH and temperature cycles for aquatic life, UVB lighting alerts for reptiles, avian microclimate schedules, and weight curves for small mammals.',
  },
  {
    q: 'How does veterinarian verification protect clinical records?',
    a: 'Veterinarians register with their professional qualification, clinic affiliation, and registration/license credentials. Clinical tools, prescriptions, and patient record authoring remain locked until an Administrator completes credential review.',
  },
  {
    q: 'Can an existing Pet Owner apply to become a Veterinarian without losing pets?',
    a: 'Yes. Verified Pet Owners can submit a Veterinarian Onboarding Request from Account Settings. Once approved, both workspaces stay accessible from your role switcher while your pet profiles and care logs remain completely intact.',
  },
  {
    q: 'What does the PetOo AI Assistant do?',
    a: 'PetOo AI uses your selected pet’s species, breed, age, and recent care history to give tailored daily care, nutrition, enrichment, and safety guidance while clearly indicating when an in-person veterinary visit is recommended.',
  },
];

const AI_SHOWCASE_PROMPTS = [
  {
    title: 'Golden Retriever · 4 yrs',
    prompt: 'What preventative routine keeps joints healthy for an active 4-year-old Golden Retriever?',
    reply:
      'Focus on low-impact daily swimming or steady-pace walks, omega-rich nutrition, lean body-condition checks every month, and annual orthopedic wellness screening with your clinic.',
  },
  {
    title: 'Planted Freshwater Reef · 75L',
    prompt: 'How often should I verify water parameters after adding new aquatic plants?',
    reply:
      'Log pH, ammonia, nitrite, and nitrate every 48 hours for the first 10 days, keep temperature steady within ±0.5°C, and schedule a 20% conditioned water change weekly in your Smart Care Planner.',
  },
  {
    title: 'Cockatiel · Avian Habitat',
    prompt: 'Which overnight room conditions help prevent night frights in cockatiels?',
    reply:
      'Maintain a quiet, draft-free 20–24°C enclosure with a soft ambient night-light, secure horizontal roosting perches, and consistent 10–12 hour dark rest windows.',
  },
];

function RevealSection({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function LandingPage() {
  const { firebaseUser } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [speciesList, setSpeciesList] = useState<SpeciesItem[]>(FALLBACK_SPECIES);
  const [speciesFilter, setSpeciesFilter] = useState<'all' | 'mammals' | 'exotic' | 'aquatic'>('all');
  const [activeAiPreview, setActiveAiPreview] = useState(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [plannerPreviewTasks, setPlannerPreviewTasks] = useState([
    { id: 't1', pet: 'Luna · Golden Retriever', task: 'Morning omega supplement & joint walk', time: '07:30 AM', done: true },
    { id: 't2', pet: 'Coral Tank · Freshwater', task: 'Log water pH (7.0) & ammonia test', time: '01:00 PM', done: false },
    { id: 't3', pet: 'Kiwi · Sun Conure', task: 'Fresh misting & pellet rotation', time: '05:30 PM', done: false },
  ]);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactRole, setContactRole] = useState<'pet_owner' | 'veterinarian' | 'business_owner' | 'partner'>('pet_owner');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    listPlatformSpeciesFs()
      .then((list) => {
        if (active && list.length > 0) {
          setSpeciesList(list);
        }
      })
      .catch(() => {
        // Keep fallback species list
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredSpecies = useMemo(() => {
    if (speciesFilter === 'all') return speciesList;
    if (speciesFilter === 'mammals') {
      return speciesList.filter((s) => ['dogs', 'cats', 'rabbits', 'small-mammals'].includes(s.slug));
    }
    if (speciesFilter === 'exotic') {
      return speciesList.filter((s) => ['birds', 'reptiles', 'other-companions'].includes(s.slug));
    }
    return speciesList.filter((s) => s.slug === 'fish-aquatic');
  }, [speciesFilter, speciesList]);

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(false);

    if (contactName.trim().length < 2) {
      setContactError('Please enter your full name.');
      return;
    }
    if (!contactEmail.includes('@')) {
      setContactError('Please enter a valid email address.');
      return;
    }
    if (contactMessage.trim().length < 10) {
      setContactError('Please share at least a brief message (10+ characters).');
      return;
    }

    setContactSubmitting(true);
    try {
      await submitContactInquiryFs({
        fullName: contactName,
        email: contactEmail,
        roleInterest: contactRole,
        message: contactMessage,
      });
      setContactSuccess(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(extractErrorMessage(err, 'Submission failed.'));
    } finally {
      setContactSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] flex flex-col earthy-grid-bg transition-colors">
      {/* 1. Sticky 3-Zone Header */}
      <header className="sticky top-0 z-40 bg-[#FFF9F2]/90 dark:bg-[#302016]/90 backdrop-blur-md border-b border-[#E8D3BF] dark:border-[#57402F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <Link to="/" className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[#A95025]">
            <PetOoWordmark />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#876A55] dark:text-[#C5A58C]">
            <a href="#species" className="hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors whitespace-nowrap">
              Species
            </a>
            <a href="#features" className="hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#ai-care" className="hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors whitespace-nowrap">
              AI &amp; Care
            </a>
            <a href="#ecosystem" className="hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors whitespace-nowrap">
              Ecosystem
            </a>
            <a href="#faq" className="hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors whitespace-nowrap">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton compact />
            {!firebaseUser && (
              <Link
                to="/login"
                className="hidden sm:inline-flex px-3.5 py-2 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] hover:text-[#A95025] dark:hover:text-[#E9B78F] transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
            )}
            <Link
              to={firebaseUser ? '/dashboard' : '/register'}
              className="px-4 py-2 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              {firebaseUser ? 'Dashboard' : 'Get Started'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="lg:hidden border-t border-[#E8D3BF] dark:border-[#57402F] bg-[#FFF9F2] dark:bg-[#302016] px-4 py-4 space-y-2.5">
            <a href="#species" onClick={() => setMobileNavOpen(false)} className="block py-2 text-sm font-medium">
              Supported Species
            </a>
            <a href="#features" onClick={() => setMobileNavOpen(false)} className="block py-2 text-sm font-medium">
              Owner Features
            </a>
            <a href="#ai-care" onClick={() => setMobileNavOpen(false)} className="block py-2 text-sm font-medium">
              AI &amp; Care Planner
            </a>
            <a href="#ecosystem" onClick={() => setMobileNavOpen(false)} className="block py-2 text-sm font-medium">
              Vets &amp; Businesses
            </a>
            <a href="#faq" onClick={() => setMobileNavOpen(false)} className="block py-2 text-sm font-medium">
              FAQ &amp; Contact
            </a>
            <div className="pt-2 border-t border-[#E8D3BF] dark:border-[#57402F] flex gap-3">
              <Link
                to="/login"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1 text-center py-2.5 text-sm font-semibold border border-[#E8D3BF] dark:border-[#57402F] rounded-xl"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1 text-center py-2.5 text-sm font-semibold bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] rounded-xl"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 2. Warm Earthy Bento Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-14 lg:pb-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A95025] dark:text-[#E9B78F] mb-3">
                PETOO · One Platform. Every Pet. Smarter Care.
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#60351F] dark:text-[#FFF1E3] text-balance"
                style={{ fontSize: 'clamp(2.35rem, 4.1vw, 3.65rem)', lineHeight: 1.07 }}
              >
                A happier, healthier world for every pet.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                Unify daily routines, medical passports, verified veterinarians, local pet businesses, and
                species-aware AI guidance across dogs, cats, birds, aquatic habitats, rabbits, and reptiles.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <a
                  href="#species"
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-2xl shadow-sm transition-colors whitespace-nowrap"
                >
                  Explore PetOo
                  <ArrowRight className="w-4 h-4" />
                </a>
                <Link
                  to={firebaseUser ? '/dashboard' : '/register'}
                  className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl hover:border-[#A95025]/55 transition-colors whitespace-nowrap"
                >
                  {firebaseUser ? 'Open My Workspace' : 'Get Started Free'}
                </Link>
              </div>

              <div className="mt-8 pt-6 border-t border-[#E8D3BF] dark:border-[#57402F] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
                <span>8+ Companion Species</span>
                <span aria-hidden="true">·</span>
                <span>Verified Veterinary Network</span>
                <span aria-hidden="true">·</span>
                <span>AI Guidance &amp; Care Sync</span>
              </div>
            </div>

            {/* Warm Bento Photo Collage */}
            <div className="lg:col-span-7">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-12 earthy-card rounded-3xl overflow-hidden p-2.5">
                  <div className="aspect-[16/10] rounded-2xl overflow-hidden">
                    <ImageWithFallback
                      src={earthyHeroImg}
                      alt="Golden retriever and ginger tabby cat relaxing together in warm sunlit home"
                      fallbackTitle="PetOo Home Care"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>

                <div className="sm:col-span-7 earthy-card rounded-3xl p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#A95025] dark:text-[#E9B78F]">
                      Connected Health Passport
                    </span>
                    <HeartPulse className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
                  </div>
                  <p className="mt-2 font-display text-base font-bold">
                    Vaccines, prescriptions, and habitat notes synced cleanly with your clinic.
                  </p>
                  <div className="mt-4 pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between text-xs text-[#876A55] dark:text-[#C5A58C]">
                    <span>Daily Care · Medical History</span>
                    <span className="font-mono font-semibold text-[#788653] dark:text-[#A1AD75] tabular-nums">
                      100% Synced
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-5 earthy-card rounded-3xl overflow-hidden grid grid-cols-2 sm:grid-cols-1">
                  <div className="aspect-[4/3] sm:aspect-[16/9] overflow-hidden">
                    <ImageWithFallback
                      src={cockatielPhoto}
                      alt="Cockatiel perched peacefully near warm linen curtains"
                      fallbackTitle="Avian & Exotic Care"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex flex-col justify-center">
                    <p className="font-display text-xs font-bold">Multi-Species Native</p>
                    <p className="mt-1 text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                      Built for furred, feathered, aquatic &amp; scaled companions.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Role Ecosystem Cards */}
          <div id="platform" className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/register?role=pet_owner"
              className="group earthy-card rounded-2xl p-5 hover:border-[#A95025]/50 dark:hover:border-[#D77A42]/50 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold">Pet Owners</span>
                <HeartPulse className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
              </div>
              <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                Unified pet passports, smart care schedules, vaccination timelines, and Gemini AI guidance.
              </p>
            </Link>

            <Link
              to="/register?role=veterinarian"
              className="group earthy-card rounded-2xl p-5 hover:border-[#788653]/60 dark:hover:border-[#A1AD75]/60 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold">Veterinarians</span>
                <Stethoscope className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
              </div>
              <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                Verified clinical suite for patient histories, prescriptions, diagnostics, and follow-up care.
              </p>
            </Link>

            <Link
              to="/register?role=business_owner"
              className="group earthy-card rounded-2xl p-5 hover:border-[#A95025]/50 dark:hover:border-[#D77A42]/50 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold">Pet Businesses</span>
                <Building2 className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
              </div>
              <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                Publish species-specific grooming, boarding, and training services with staff &amp; booking tools.
              </p>
            </Link>

            <div className="rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] p-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold">Verified Governance</span>
                <ShieldCheck className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
              </div>
              <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                Every clinical license and pet-care storefront is reviewed by administrators before unlocking trust gates.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Multi-Species Photo Bento Showcase */}
        <section id="species" className="bg-[#FFF9F2] dark:bg-[#302016] border-y border-[#E8D3BF] dark:border-[#57402F] py-16 lg:py-22">
          <RevealSection className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F] mb-2">
                  Explore Every Pet Species
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                  Designed thoughtfully for every companion at home
                </h2>
                <p className="mt-3 text-base text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                  From canine fitness and feline hydration to planted tank chemistry, avian care, and reptile lighting—PetOo tracks structured species needs natively.
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F5E6D5] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl self-start lg:self-auto">
                {(
                  [
                    { id: 'all', label: 'All Species' },
                    { id: 'mammals', label: 'Mammals' },
                    { id: 'exotic', label: 'Avian & Exotic' },
                    { id: 'aquatic', label: 'Aquatic' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSpeciesFilter(tab.id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                      speciesFilter === tab.id
                        ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] shadow-xs'
                        : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredSpecies.map((item) => {
                const Icon = getCategoryIcon(item.name);
                const photo = getSpeciesPhotoUrl(item.slug || item.name);
                return (
                  <div
                    key={item.slug}
                    className="rounded-3xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] overflow-hidden flex flex-col justify-between hover:border-[#A95025]/45 transition-all"
                  >
                    <div>
                      <div className="aspect-[4/3] overflow-hidden bg-[#F0DCC8] dark:bg-[#402B1E]">
                        <ImageWithFallback
                          src={photo}
                          alt={`${item.name} companion care`}
                          fallbackTitle={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-5 pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                            {item.category}
                          </span>
                          <Icon className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C]" />
                        </div>
                        <h3 className="mt-1.5 font-display text-lg font-bold">{item.name}</h3>
                        <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <div className="mx-5 mb-5 pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] text-xs text-[#876A55] dark:text-[#C5A58C]">
                      {item.careDomain}
                    </div>
                  </div>
                );
              })}
            </div>
          </RevealSection>
        </section>

        {/* 5. Pet Owner Features + 6. Smart Care Planner + 7. Dedicated Dark Espresso AI Companion */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-22 space-y-18">
          <RevealSection>
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F] mb-2">
                Pet Owner Features
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                Everything needed to keep every companion thriving
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  num: '01',
                  title: 'Digital Health Passport',
                  body: 'Structured vaccination records, clinic prescriptions, allergies, and growth curves always ready at every appointment.',
                  icon: HeartPulse,
                },
                {
                  num: '02',
                  title: 'Smart Care Planner',
                  body: 'Species-aware feeding, medication, aquarium testing, and UVB bulb maintenance with streak & compliance tracking.',
                  icon: CalendarCheck,
                },
                {
                  num: '03',
                  title: 'PetOo AI Companion',
                  body: 'Species-context Gemini AI guidance calibrated to your pet’s age, health records, and daily routine logs.',
                  icon: Sparkles,
                },
                {
                  num: '04',
                  title: 'Trusted Bookings & Chat',
                  body: 'Book verified veterinarians or local grooming and boarding studios with direct real-time messaging.',
                  icon: MessageSquareHeart,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.num} className="earthy-card rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs font-mono text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                        <span>{card.num}</span>
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="mt-3 font-display text-lg font-bold">{card.title}</h3>
                      <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                        {card.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </RevealSection>

          {/* 6. Interactive Smart Care Planner & 7. Dark Espresso AI Pet Assistant Showcase */}
          <RevealSection>
            <div id="ai-care" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Interactive Smart Care Planner Preview */}
              <div className="lg:col-span-6 earthy-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
                      Smart Care Planner Preview
                    </span>
                    <span className="font-mono text-xs text-[#788653] dark:text-[#A1AD75] font-semibold tabular-nums">
                      {plannerPreviewTasks.filter((t) => t.done).length}/{plannerPreviewTasks.length} Done
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-2xl font-bold">
                    Multi-species routines, orchestrated in one calm view
                  </h3>
                  <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C]">
                    Click any task below to preview PetOo’s instant completion tracking across dogs, aquatics, and birds.
                  </p>

                  <div className="mt-6 space-y-3">
                    {plannerPreviewTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setPlannerPreviewTasks((prev) =>
                            prev.map((item) => (item.id === t.id ? { ...item, done: !item.done } : item))
                          )
                        }
                        className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 cursor-pointer ${
                          t.done
                            ? 'bg-[#EEF1E7] dark:bg-[#2A2C22] border-[#788653]/40 dark:border-[#A1AD75]/45'
                            : 'bg-[#F5E6D5]/60 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]/45'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">{t.pet}</p>
                          <p
                            className={`mt-0.5 text-sm font-medium ${
                              t.done ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {t.task}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                            {t.time}
                          </span>
                          <CheckCircle2
                            className={`w-5 h-5 ${
                              t.done ? 'text-[#788653] dark:text-[#A1AD75]' : 'text-[#876A55]/45'
                            }`}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between">
                  <span className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                    Includes AI schedule suggestions &amp; calendar view
                  </span>
                  <Link
                    to={firebaseUser ? '/dashboard/owner/care' : '/register'}
                    className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] inline-flex items-center gap-1 hover:underline"
                  >
                    Open Care Planner <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Dedicated Dark Espresso AI Assistant Panel */}
              <div className="lg:col-span-6 rounded-3xl bg-[#21150F] text-[#FFF1E3] border border-[#57402F] p-6 sm:p-8 flex flex-col justify-between shadow-[0_24px_50px_-24px_rgba(33,21,15,0.7)]">
                <div>
                  <div className="flex items-center gap-4">
                    <div className="w-13 h-13 rounded-2xl bg-[#302016] border border-[#57402F] flex items-center justify-center text-[#E9B78F] shrink-0">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E9B78F]">
                        PetOo AI Companion
                      </span>
                      <h3 className="mt-1 font-display text-2xl font-bold text-[#FFF1E3]">
                        Species-aware guidance grounded in real profiles
                      </h3>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2">
                    {AI_SHOWCASE_PROMPTS.map((item, idx) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => setActiveAiPreview(idx)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                          activeAiPreview === idx
                            ? 'bg-[#D77A42] text-[#FFF9F2]'
                            : 'bg-[#302016] text-[#C5A58C] border border-[#57402F] hover:text-[#FFF1E3]'
                        }`}
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>

                  <div className="mt-5 space-y-3">
                    <div className="rounded-2xl bg-[#302016] border border-[#57402F] p-4">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#C5A58C]">
                        Pet Parent Question
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#FFF1E3]">
                        “{AI_SHOWCASE_PROMPTS[activeAiPreview].prompt}”
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#402B1E] border border-[#D77A42]/35 p-4">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#E9B78F]">
                        PetOo AI Response
                      </p>
                      <p className="mt-1.5 text-sm text-[#FFF1E3] leading-relaxed">
                        {AI_SHOWCASE_PROMPTS[activeAiPreview].reply}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-[#57402F] flex items-center justify-between text-xs">
                  <span className="text-[#C5A58C]">Powered by PetOo Species Intelligence</span>
                  <Link
                    to={firebaseUser ? '/dashboard/owner/assistant' : '/register'}
                    className="font-semibold text-[#E9B78F] inline-flex items-center gap-1 hover:underline"
                  >
                    Try AI Assistant <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </RevealSection>
        </section>

        {/* 8. Veterinarian Network & 9. Pet Business Marketplace */}
        <section id="ecosystem" className="bg-[#FFF9F2] dark:bg-[#302016] border-y border-[#E8D3BF] dark:border-[#57402F] py-16 lg:py-22">
          <RevealSection className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            {/* Veterinarians */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6">
                <div className="aspect-[16/10] rounded-3xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F] shadow-sm">
                  <ImageWithFallback
                    src={vetClinicImg}
                    alt="Veterinarian gently examining a companion dog inside a modern clinic"
                    fallbackTitle="Veterinarian Network"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              <div className="lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#788653] dark:text-[#A1AD75] mb-2">
                  Veterinarian Network
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-balance">
                  Clinical workspaces built for verified veterinary professionals
                </h2>
                <p className="mt-3 text-base text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                  Review shared patient histories, issue structured prescriptions and vaccination records, manage
                  appointment availability, and message pet parents directly from one clinical portal.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#788653] dark:text-[#A1AD75] mt-0.5 shrink-0" />
                    <span>Credential &amp; veterinary license verification audited by platform administrators</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#788653] dark:text-[#A1AD75] mt-0.5 shrink-0" />
                    <span>Species-aware consultations across small animals, avian, reptile, and aquatic patients</span>
                  </li>
                </ul>
                <Link
                  to="/register?role=veterinarian"
                  className="mt-7 inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#FFF9F2] bg-[#788653] hover:bg-[#667345] dark:bg-[#A1AD75] dark:hover:bg-[#8E9B63] dark:text-[#21150F] rounded-xl transition-colors"
                >
                  Join as Veterinarian <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Businesses */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 order-2 lg:order-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F] mb-2">
                  Pet Business Marketplace
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-balance">
                  Connect grooming studios, boarding sanctuaries &amp; trainers with local pet families
                </h2>
                <p className="mt-3 text-base text-[#876A55] dark:text-[#C5A58C] leading-relaxed">
                  Publish services with transparent INR pricing, manage team staff assignments, confirm incoming
                  bookings, and grow verified customer reviews.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] mt-0.5 shrink-0" />
                    <span>Dedicated storefront profile with species coverage, operating hours, and photo gallery</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] mt-0.5 shrink-0" />
                    <span>Real-time customer messaging and service performance insights</span>
                  </li>
                </ul>
                <Link
                  to="/register?role=business_owner"
                  className="mt-7 inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors"
                >
                  Register Pet Business <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="lg:col-span-6 order-1 lg:order-2">
                <div className="aspect-[16/10] rounded-3xl overflow-hidden border border-[#E8D3BF] dark:border-[#57402F] shadow-sm">
                  <ImageWithFallback
                    src={businessGroomingImg}
                    alt="Calm pet grooming and care studio environment"
                    fallbackTitle="Pet Business Marketplace"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </RevealSection>
        </section>

        {/* 10. How PetOo Works + Community Voices + FAQ */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-22 space-y-18">
          <RevealSection>
            <div className="text-center max-w-2xl mx-auto">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F]">
                How PetOo Works
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Three steps to calmer, smarter daily care
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: '01',
                  title: 'Create Your Role Account',
                  desc: 'Sign up as a Pet Owner, Veterinarian, or Pet-Care Business with email verification or Google sign-in.',
                },
                {
                  step: '02',
                  title: 'Build Species & Care Profiles',
                  desc: 'Add every pet’s species biology, habitat setup, care routines, or submit clinic/business credentials.',
                },
                {
                  step: '03',
                  title: 'Coordinate Smarter Care Daily',
                  desc: 'Access AI care insights, synchronized clinic medical records, and verified marketplace bookings.',
                },
              ].map((s) => (
                <div key={s.step} className="earthy-card rounded-3xl p-6">
                  <span className="font-mono text-xs font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                    STEP {s.step}
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </RevealSection>

          {/* Community Voices */}
          <RevealSection>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  quote:
                    'Having my rescue greyhound’s vaccinations and my 90L planted tank water chemistry in one calm planner changed my daily routine.',
                  author: 'Ananya Deshmukh',
                  role: 'Pet Owner · Dog & Aquatic Tanks',
                },
                {
                  quote:
                    'Seeing complete care logs before a patient walks into the exam room saves precious minutes—especially for avian and exotic visits.',
                  author: 'Dr. Rohan Kulkarni, MVSc',
                  role: 'Verified Veterinarian · Avian & Companion Care',
                },
                {
                  quote:
                    'Pet parents book our grooming suites knowing exactly which species and coat types our stylists support.',
                  author: 'Meera Krishnan',
                  role: 'Founder · Velvet Paws Sanctuary',
                },
              ].map((item) => (
                <blockquote
                  key={item.author}
                  className="rounded-3xl bg-[#F0DCC8]/65 dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] p-6 flex flex-col justify-between"
                >
                  <p className="text-sm leading-relaxed text-[#60351F] dark:text-[#FFF1E3]">
                    “{item.quote}”
                  </p>
                  <footer className="mt-5 pt-4 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <p className="font-display text-sm font-bold">{item.author}</p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">{item.role}</p>
                  </footer>
                </blockquote>
              ))}
            </div>
          </RevealSection>

          {/* FAQ Accordion */}
          <RevealSection>
            <div id="faq" className="max-w-3xl mx-auto">
              <div className="text-center mb-8">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A95025] dark:text-[#E9B78F]">
                  Frequently Asked Questions
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                  Answers for pet families, clinics &amp; studios
                </h2>
              </div>

              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div key={item.q} className="earthy-card rounded-2xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left font-display text-sm sm:text-base font-semibold cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-[#A95025] dark:text-[#E9B78F] transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-6 pb-5 text-sm text-[#876A55] dark:text-[#C5A58C] leading-relaxed border-t border-[#E8D3BF] dark:border-[#57402F] pt-3">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </RevealSection>

          {/* 11. Final CTA & Contact Inquiry Form */}
          <RevealSection>
            <div id="contact" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 rounded-3xl bg-[#A95025] dark:bg-[#402B1E] border border-[#8E411C] dark:border-[#57402F] text-[#FFF9F2] p-8 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F0DCC8]">
                  Ready to Begin?
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                  Bring calm to your pet care routine today
                </h2>
                <p className="mt-3 text-sm text-[#FFF1E3]/90 leading-relaxed">
                  Create your Pet Owner, Veterinarian, or Business workspace—or message our team for
                  clinic partnerships and multi-species onboarding questions.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link
                    to={firebaseUser ? '/dashboard' : '/register'}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#FFF9F2] text-[#60351F] rounded-xl hover:bg-[#F5E6D5] transition-colors"
                  >
                    {firebaseUser ? 'Go to Dashboard' : 'Create Free Account'}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 earthy-card rounded-3xl p-6 sm:p-8">
                <h3 className="font-display text-xl font-bold">Contact the PetOo team</h3>
                <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
                  Questions about veterinary onboarding, business listings, or species support? Send us a note.
                </p>

                <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Dr. Maya Lin"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="maya@clinic.example"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-role" className="block text-xs font-semibold mb-1.5">
                      I am inquiring as a
                    </label>
                    <select
                      id="contact-role"
                      value={contactRole}
                      onChange={(e) =>
                        setContactRole(
                          e.target.value as 'pet_owner' | 'veterinarian' | 'business_owner' | 'partner'
                        )
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35"
                    >
                      <option value="pet_owner">Pet Owner</option>
                      <option value="veterinarian">Veterinarian / Veterinary Clinic</option>
                      <option value="business_owner">Pet-Care Business Owner</option>
                      <option value="partner">Platform Partner</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold mb-1.5">
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={3}
                      required
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Tell us about your pets, veterinary practice, or pet-care studio..."
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#A95025]/35"
                    />
                  </div>

                  {contactError && (
                    <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5">
                      {contactError}
                    </p>
                  )}

                  {contactSuccess && (
                    <p role="status" className="text-sm text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/35 dark:border-[#A1AD75]/40 rounded-xl px-3.5 py-2.5">
                      Thank you! Your inquiry has been recorded and our team will respond shortly.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={contactSubmitting}
                    className="px-6 py-2.5 text-sm font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {contactSubmitting ? 'Sending Inquiry...' : 'Send Message'}
                  </button>
                </form>
              </div>
            </div>
          </RevealSection>
        </section>
      </main>

      {/* 12. Clean Footer */}
      <footer className="bg-[#FFF9F2] dark:bg-[#302016] border-t border-[#E8D3BF] dark:border-[#57402F] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <PetOoWordmark showTagline />
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#876A55] dark:text-[#C5A58C]">
            <a href="#species" className="hover:text-[#A95025] dark:hover:text-[#E9B78F]">
              Species
            </a>
            <a href="#features" className="hover:text-[#A95025] dark:hover:text-[#E9B78F]">
              Features
            </a>
            <a href="#ecosystem" className="hover:text-[#A95025] dark:hover:text-[#E9B78F]">
              Ecosystem
            </a>
            <a href="#faq" className="hover:text-[#A95025] dark:hover:text-[#E9B78F]">
              FAQ
            </a>
            <Link to="/login" className="hover:text-[#A95025] dark:hover:text-[#E9B78F]">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[#A95025] dark:hover:text-[#E9B78F]">
              Create Account
            </Link>
          </div>

          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
            &copy; {new Date().getFullYear()} PETOO. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
