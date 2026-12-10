import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bird,
  Building2,
  CalendarCheck,
  Cat,
  CheckCircle2,
  Dog,
  Fish,
  HeartPulse,
  Menu,
  Rabbit,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Turtle,
  X,
} from 'lucide-react';
import { ImageWithFallback, PetOoWordmark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import type { SpeciesItem } from '../types/petoo';

const HERO_IMG = '/src/assets/images/hero_petoo_care_1796891676850.jpg';
const EXOTIC_IMG = '/src/assets/images/species_exotic_aquatic_1796891677022.jpg';
const VET_IMG = '/src/assets/images/vet_clinic_care_1796891677429.jpg';
const GROOM_IMG = '/src/assets/images/business_pet_grooming_1796891677867.jpg';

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

function getSpeciesIcon(slug: string) {
  switch (slug) {
    case 'dogs':
      return Dog;
    case 'cats':
      return Cat;
    case 'birds':
      return Bird;
    case 'fish-aquatic':
      return Fish;
    case 'rabbits':
    case 'small-mammals':
      return Rabbit;
    case 'reptiles':
      return Turtle;
    default:
      return HeartPulse;
  }
}

export function LandingPage() {
  const { firebaseUser } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [speciesList, setSpeciesList] = useState<SpeciesItem[]>(FALLBACK_SPECIES);
  const [speciesFilter, setSpeciesFilter] = useState<'all' | 'mammals' | 'exotic' | 'aquatic'>('all');
  const [activePartnerTab, setActivePartnerTab] = useState<'owners' | 'vets' | 'businesses'>('owners');

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactRole, setContactRole] = useState<'pet_owner' | 'veterinarian' | 'business_owner' | 'partner'>('pet_owner');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/species')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.species?.length) {
          setSpeciesList(data.species);
        }
      })
      .catch(() => {
        // Keep bundled fallback list cleanly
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
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: contactName,
          email: contactEmail,
          roleInterest: contactRole,
          message: contactMessage,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not submit inquiry.');
      }
      setContactSuccess(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setContactSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFBF9] text-[#0F172A] flex flex-col">
      {/* Top Navigation: 3-zone contract */}
      <header className="sticky top-0 z-40 bg-[#FAFBF9]/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="shrink-0 focus-visible:outline-2 focus-visible:outline-teal-700 rounded-md">
            <PetOoWordmark />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#species" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              Species
            </a>
            <a href="#features" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#partners" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              Partners
            </a>
            <a href="#contact" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={firebaseUser ? '/dashboard' : '/register'}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              {firebaseUser ? 'Dashboard' : 'Get Started'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <a
              href="#species"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-teal-800"
            >
              Supported Species
            </a>
            <a
              href="#features"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-teal-800"
            >
              Platform Features
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-teal-800"
            >
              How It Works
            </a>
            <a
              href="#partners"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-teal-800"
            >
              Ecosystem Roles
            </a>
            <a
              href="#contact"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-teal-800"
            >
              Contact
            </a>
            <div className="pt-2 border-t border-slate-100 flex gap-3">
              <Link
                to="/login"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1 text-center py-2.5 text-sm font-medium border border-slate-200 rounded-lg text-slate-700"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1 text-center py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-wide text-teal-800 mb-4">
                Multi-Species Care Infrastructure · Owners · Clinics · Pet Businesses
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#0F172A] text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)', lineHeight: 1.08 }}
              >
                One Platform. Every Pet. Smarter Care.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                PetOo connects pet parents, veterinary clinics, and local pet-care providers in one
                calm, unified record system—engineered from day one for dogs, cats, birds, aquatic
                life, rabbits, reptiles, and small mammals.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={firebaseUser ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
                >
                  {firebaseUser ? 'Open My Workspace' : 'Create Free Account'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!firebaseUser && (
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </Link>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200/80 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>8+ Companion Species</span>
                <span aria-hidden="true">·</span>
                <span>Verified Role Workspaces</span>
                <span aria-hidden="true">·</span>
                <span>Clinical &amp; Daily Care Sync</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[430px] rounded-2xl overflow-hidden border border-slate-200/90 bg-stone-100">
                <ImageWithFallback
                  src={HERO_IMG}
                  alt="Golden retriever and tabby cat in a bright modern living space with lush greenery"
                  fallbackTitle="PetOo Companion Care"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Role Strip below Hero */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/register?role=pet_owner"
              className="group bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-600/50 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-slate-900">Pet Owners</span>
                <HeartPulse className="w-4 h-4 text-teal-700" />
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Unified profiles, care reminders, vaccination logs, and AI species guidance.
              </p>
            </Link>

            <Link
              to="/register?role=veterinarian"
              className="group bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-600/50 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-slate-900">Veterinarians</span>
                <Stethoscope className="w-4 h-4 text-teal-700" />
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Patient history, clinical notes, immunization schedules, and follow-ups.
              </p>
            </Link>

            <Link
              to="/register?role=business_owner"
              className="group bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-600/50 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-slate-900">
                  Pet-Care Businesses
                </span>
                <Building2 className="w-4 h-4 text-teal-700" />
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Service catalogs, grooming &amp; boarding bookings, staff, and client reviews.
              </p>
            </Link>

            <div className="bg-[#F2F6F3] border border-slate-200/80 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-slate-900">
                  Verified Trust Layer
                </span>
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Dedicated platform governance for clinic licensing and business verification.
              </p>
            </div>
          </div>
        </section>

        {/* Supported Animal Categories */}
        <section id="species" className="bg-white border-y border-slate-200/80 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-teal-800 mb-2">
                  Beyond Dogs &amp; Cats
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                  Built natively for every companion species in your home
                </h2>
                <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-2xl">
                  Most pet software assumes every animal is a dog or cat. PetOo models species as a
                  first-class extensible schema—tracking aquatic water chemistry, reptile UVB cycles,
                  avian nutrition, and small mammal weight curves alongside canine and feline care.
                </p>

                <div className="mt-6 inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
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
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        speciesFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200">
                  <ImageWithFallback
                    src={EXOTIC_IMG}
                    alt="Planted aquarium with tropical fish alongside a gentle lop-eared rabbit"
                    fallbackTitle="Multi-Species Habitats"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredSpecies.map((item) => {
                const Icon = getSpeciesIcon(item.slug);
                return (
                  <div
                    key={item.slug}
                    className="bg-[#FAFBF9] border border-slate-200/90 rounded-xl p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-teal-800">{item.category}</span>
                        <Icon className="w-4 h-4 text-slate-500" />
                      </div>
                      <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                        {item.name}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-200/70 text-xs text-slate-500">
                      {item.careDomain}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Main Platform Features & How It Works */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-teal-800 mb-2">Core Architecture</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
              Everything required to coordinate care, clinical records, and local services
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>01. Unified Health Passport</span>
                <HeartPulse className="w-4 h-4 text-teal-700" />
              </div>
              <h3 className="mt-3 font-display text-xl font-semibold text-slate-900">
                Continuous Medical &amp; Vaccination Records
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Owners and verified veterinarians work from the same structured timeline—eliminating
                lost paper certificates, missed boosters, and repeated intake forms across clinics.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>02. Species-Aware Care Planner</span>
                <CalendarCheck className="w-4 h-4 text-teal-700" />
              </div>
              <h3 className="mt-3 font-display text-xl font-semibold text-slate-900">
                Daily Routines Tailored by Animal Type
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Schedule feeding, medication, aquarium water changes, UVB lamp replacements, and
                grooming sessions in one calendar built around your household’s exact mix of pets.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>03. Verified Service Marketplace</span>
                <Building2 className="w-4 h-4 text-teal-700" />
              </div>
              <h3 className="mt-3 font-display text-xl font-semibold text-slate-900">
                Direct Clinic &amp; Care Provider Bookings
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Discover vetted veterinary clinics, groomers, boarders, and exotic sitters with
                transparent species support and instant booking confirmations.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>04. AI Pet Care Guidance</span>
                <Sparkles className="w-4 h-4 text-teal-700" />
              </div>
              <h3 className="mt-3 font-display text-xl font-semibold text-slate-900">
                Context-Rich Guidance Grounded in Your Pet’s Profile
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Coming in Phase 2: server-side Gemini AI assistance that respects species biology,
                age, and care logs while advising when to escalate to a licensed veterinarian.
              </p>
            </div>
          </div>

          {/* How PetOo Works */}
          <div id="how-it-works" className="mt-16 pt-14 border-t border-slate-200">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-medium text-teal-800 mb-2">How PetOo Works</p>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  From account setup to connected care in three steps
                </h3>
              </div>
              <Link
                to="/register"
                className="text-sm font-semibold text-teal-800 hover:text-teal-900 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                Start Phase 1 Onboarding
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#F2F6F3] rounded-xl p-6 border border-slate-200/80">
                <span className="font-mono text-xs font-semibold text-teal-800">STEP 01</span>
                <h4 className="mt-2 font-display text-lg font-semibold text-slate-900">
                  Create &amp; Verify Your Account
                </h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Register securely as a Pet Owner, Veterinarian, or Pet-Care Business using Firebase
                  Authentication and email verification.
                </p>
              </div>
              <div className="bg-[#F2F6F3] rounded-xl p-6 border border-slate-200/80">
                <span className="font-mono text-xs font-semibold text-teal-800">STEP 02</span>
                <h4 className="mt-2 font-display text-lg font-semibold text-slate-900">
                  Sync Role Profile &amp; Credentials
                </h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Your identity syncs automatically to our main relational PostgreSQL database with
                  strict role permissions and partner verification queues.
                </p>
              </div>
              <div className="bg-[#F2F6F3] rounded-xl p-6 border border-slate-200/80">
                <span className="font-mono text-xs font-semibold text-teal-800">STEP 03</span>
                <h4 className="mt-2 font-display text-lg font-semibold text-slate-900">
                  Access Your Dedicated Workspace
                </h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Route directly to your role-specific dashboard ready for pet profiles, clinical
                  records, service bookings, and AI care guidance.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Role Benefits Section */}
        <section id="partners" className="bg-white border-y border-slate-200/80 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-teal-800 mb-2">Designed For Every Stakeholder</p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
                  Tailored workspaces for owners, clinics, and businesses
                </h2>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setActivePartnerTab('owners')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePartnerTab === 'owners'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pet Owners
                </button>
                <button
                  type="button"
                  onClick={() => setActivePartnerTab('vets')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePartnerTab === 'vets'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Veterinarians
                </button>
                <button
                  type="button"
                  onClick={() => setActivePartnerTab('businesses')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePartnerTab === 'businesses'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pet-Care Businesses
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 bg-[#FAFBF9] border border-slate-200 rounded-2xl p-8 flex flex-col justify-between">
                {activePartnerTab === 'owners' && (
                  <div>
                    <span className="text-xs font-medium text-teal-800">For Pet Parents</span>
                    <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">
                      Never miss a vaccine, habitat check, or feeding detail
                    </h3>
                    <ul className="mt-6 space-y-3 text-sm text-slate-700">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Manage dogs, cats, birds, fish, rabbits, and reptiles from one login.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Keep verified immunization and clinical visit records ready anywhere.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Book vetted local groomers, sitters, and specialist vets smoothly.</span>
                      </li>
                    </ul>
                    <Link
                      to="/register?role=pet_owner"
                      className="mt-8 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                    >
                      Join as Pet Owner
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}

                {activePartnerTab === 'vets' && (
                  <div>
                    <span className="text-xs font-medium text-teal-800">For Clinics &amp; Doctors</span>
                    <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">
                      Structured clinical continuity across general and exotic patients
                    </h3>
                    <ul className="mt-6 space-y-3 text-sm text-slate-700">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Verified clinician badge backed by administrator credential review.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Centralized patient medical history, vaccination batches, and follow-ups.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Direct appointment queue and owner communication workspace.</span>
                      </li>
                    </ul>
                    <Link
                      to="/register?role=veterinarian"
                      className="mt-8 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                    >
                      Register as Veterinarian
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}

                {activePartnerTab === 'businesses' && (
                  <div>
                    <span className="text-xs font-medium text-teal-800">For Groomers, Boarding &amp; Sitters</span>
                    <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">
                      Grow recurring bookings with species-verified service listings
                    </h3>
                    <ul className="mt-6 space-y-3 text-sm text-slate-700">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Specify supported species, service durations, and care requirements clearly.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Manage bookings, staff assignments, customer profiles, and verified reviews.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <span>Stand out in local discovery after PetOo platform verification.</span>
                      </li>
                    </ul>
                    <Link
                      to="/register?role=business_owner"
                      className="mt-8 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                    >
                      Register Pet Business
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl overflow-hidden border border-slate-200 min-h-[260px]">
                  <ImageWithFallback
                    src={VET_IMG}
                    alt="Veterinarian examining a Welsh Corgi in a modern sunlit clinic"
                    fallbackTitle="Veterinary Clinics"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="rounded-2xl overflow-hidden border border-slate-200 min-h-[260px]">
                  <ImageWithFallback
                    src={GROOM_IMG}
                    alt="Boutique pet grooming and wellness counter with Australian Shepherd"
                    fallbackTitle="Pet-Care Studios"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* About & Contact Section */}
        <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-teal-800 mb-2">About PetOo</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                Built as durable care infrastructure, not another disposable pet app
              </h2>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                Whether a family shares their home with a senior Labrador, two rescue parakeets,
                or a freshwater reef tank, PetOo gives owners, veterinarians, and specialized care
                providers a trustworthy shared platform.
              </p>

              <div className="mt-8 space-y-4 border-t border-slate-200 pt-6 text-sm text-slate-600">
                <div>
                  <span className="font-semibold text-slate-900 block">Platform Architecture</span>
                  <span>Firebase Authentication identity + dedicated relational PostgreSQL database</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-900 block">Onboarding Support</span>
                  <span>Direct verification workflow for veterinary practices &amp; pet-care studios</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              <h3 className="font-display text-xl font-semibold text-slate-900">
                Get in touch with the PetOo team
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Questions about clinic onboarding, multi-species partnerships, or early access? Send us a note.
              </p>

              <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Dr. Maya Lin"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="maya@clinic.example"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                    I am inquiring as a
                  </label>
                  <select
                    id="contact-role"
                    value={contactRole}
                    onChange={(e) =>
                      setContactRole(
                        e.target.value as 'pet_owner' | 'veterinarian' | 'business_owner' | 'partner',
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  >
                    <option value="pet_owner">Pet Owner</option>
                    <option value="veterinarian">Veterinarian / Veterinary Clinic</option>
                    <option value="business_owner">Pet-Care Business Owner</option>
                    <option value="partner">Platform Partner</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Tell us about your pets, veterinary practice, or pet-care services..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>

                {contactError && (
                  <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {contactError}
                  </p>
                )}

                {contactSuccess && (
                  <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                    Thank you! Your inquiry has been recorded in our database and our team will respond shortly.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={contactSubmitting}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {contactSubmitting ? 'Sending Inquiry...' : 'Send Message'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <PetOoWordmark />
            <p className="mt-2 text-xs text-slate-500">
              One Platform. Every Pet. Smarter Care.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
            <a href="#species" className="hover:text-teal-800">
              Species
            </a>
            <a href="#features" className="hover:text-teal-800">
              Features
            </a>
            <a href="#partners" className="hover:text-teal-800">
              Partners
            </a>
            <Link to="/login" className="hover:text-teal-800">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-teal-800">
              Create Account
            </Link>
            <Link to="/forgot-password" className="hover:text-teal-800">
              Reset Password
            </Link>
          </div>

          <p className="text-xs text-slate-500">
            &copy; {new Date().getFullYear()} PetOo Platform.
          </p>
        </div>
      </footer>
    </div>
  );
}
