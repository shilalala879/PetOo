import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  CalendarDays,
  HeartPulse,
  Menu,
  MessageCircleHeart,
  X,
} from 'lucide-react';
import { ImageWithFallback, PetOoWordmark } from '../components/BrandMark';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { extractErrorMessage } from '../lib/firebase';
import { listPlatformSpeciesFs, submitContactInquiryFs } from '../lib/firestore-service';
import type { SpeciesItem } from '../types/petoo';

import heroRetrieverKittenImg from '../assets/images/cinema_hero_retriever_kitten_1798050186483.jpg';
import catRestingImg from '../assets/images/cinema_cat_resting_1798050187355.jpg';
import ownerPetBondImg from '../assets/images/cinema_owner_pet_bond_1798050185965.jpg';
import vetWarmCareImg from '../assets/images/cinema_vet_warm_care_1798050188147.jpg';
import meadowRunTogetherImg from '../assets/images/cinema_meadow_run_together_1798050189636.jpg';

import dogPortraitImg from '../assets/images/species_dog_golden_1797430208581.jpg';
import catPortraitImg from '../assets/images/species_cat_tabby_1797430208448.jpg';
import birdPortraitImg from '../assets/images/species_bird_cockatiel_1797430208691.jpg';
import fishPortraitImg from '../assets/images/species_fish_aquatic_1797529136722.jpg';
import rabbitPortraitImg from '../assets/images/species_rabbit_lop_1797430208786.jpg';
import turtlePortraitImg from '../assets/images/cinema_species_turtle_1798050188073.jpg';
import reptilePortraitImg from '../assets/images/species_reptile_aquatic_1797430209263.jpg';
import otherPetsPortraitImg from '../assets/images/species_other_companion_1797529136302.jpg';

interface SpeciesShowcaseItem {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  careFocus: string;
  photo: string;
  alt: string;
  imageClassName?: string;
}

const SPECIES_SHOWCASE: SpeciesShowcaseItem[] = [
  {
    slug: 'dogs',
    name: 'Dogs',
    tagline: 'Wellness & motion',
    description: 'Daily exercise notes, dental hygiene, vaccination schedules, and breed-aware care plans.',
    careFocus: 'Nutrition · Vaccinations · Joint & Coat Health',
    photo: dogPortraitImg,
    alt: 'Golden retriever portrait in warm natural daylight',
    imageClassName: 'object-cover object-[center_25%]',
  },
  {
    slug: 'cats',
    name: 'Cats',
    tagline: 'Calm indoor care',
    description: 'Hydration monitoring, quiet enrichment routines, grooming logs, and feline checkup records.',
    careFocus: 'Hydration · Litter Logs · Feline Wellness',
    photo: catPortraitImg,
    alt: 'Tabby cat portrait in soft sunlit warmth',
    imageClassName: 'object-cover object-[center_25%]',
  },
  {
    slug: 'birds',
    name: 'Birds',
    tagline: 'Avian harmony',
    description: 'Feather health tracking, cage microclimate logs, varied pellet diets, and avian vet access.',
    careFocus: 'Humidity · Nutrition · Quiet Rest Cycles',
    photo: birdPortraitImg,
    alt: 'Cockatiel perched gently beside natural light',
    imageClassName: 'object-cover object-[center_25%]',
  },
  {
    slug: 'fish',
    name: 'Fish',
    tagline: 'Aquatic balance',
    description: 'Tank pH, temperature, ammonia, and nitrate tracking with dependable water-change schedules.',
    careFocus: 'Water pH · Filtration · Temperature Logs',
    photo: fishPortraitImg,
    alt: 'Serene freshwater planted aquarium with glowing fish',
    imageClassName: 'object-cover object-center',
  },
  {
    slug: 'rabbits',
    name: 'Rabbits',
    tagline: 'Gentle daily rhythm',
    description: 'Hay-first diet routines, gut-motility notes, dental wear checks, and rabbit-savvy care.',
    careFocus: 'Fiber Intake · Grooming · Weight Curves',
    photo: rabbitPortraitImg,
    alt: 'Lop-eared rabbit portrait in soft warm earthy setting',
    imageClassName: 'object-cover object-[center_35%]',
  },
  {
    slug: 'turtles',
    name: 'Turtles',
    tagline: 'Shell & habitat',
    description: 'Basking warmth, shell observation notes, water quality schedules, and seasonal care guidance.',
    careFocus: 'Basking Warmth · Shell Care · Habitat Cleanliness',
    photo: turtlePortraitImg,
    alt: 'Peaceful tortoise resting on mossy woodland earth in golden sunlight',
    imageClassName: 'object-cover object-center scale-[1.12]',
  },
  {
    slug: 'reptiles',
    name: 'Reptiles',
    tagline: 'Thermal precision',
    description: 'UVB lighting replacement alerts, shedding logs, enclosure humidity, and specialist vet records.',
    careFocus: 'UVB Cycles · Humidity · Thermal Gradients',
    photo: reptilePortraitImg,
    alt: 'Calm reptile portrait in natural warm foliage',
    imageClassName: 'object-cover object-center',
  },
  {
    slug: 'other-pets',
    name: 'Other Pets',
    tagline: 'Every companion',
    description: 'Flexible profiles built for hamsters, guinea pigs, amphibians, and unique companion animals.',
    careFocus: 'Custom Profiles · Feeding · Health Timelines',
    photo: otherPetsPortraitImg,
    alt: 'Small companion pet resting calmly in warm natural light',
    imageClassName: 'object-cover object-center',
  },
];

const SMART_CARE_PILLARS = [
  {
    id: 'track-health',
    title: 'Track Health',
    description: 'Keep checkups, weight changes, vaccinations, and daily notes calmly organised over time.',
    icon: HeartPulse,
    authPath: '/dashboard/owner/pets',
  },
  {
    id: 'plan-care',
    title: 'Plan Care',
    description: 'Shape dependable feeding, grooming, medication, and habitat routines tailored to each pet.',
    icon: CalendarDays,
    authPath: '/dashboard/owner/care',
  },
  {
    id: 'ask-ai',
    title: 'Ask AI Assistant',
    description: 'Receive thoughtful, species-aware care guidance grounded in your pet’s age and history.',
    icon: MessageCircleHeart,
    authPath: '/dashboard/owner/assistant',
  },
];

const HEALTH_COMPANION_ITEMS = [
  {
    number: '01',
    title: 'AI-powered pet assistant',
    description: 'Species-aware guidance shaped by your pet’s profile, age, and recent daily logs.',
  },
  {
    number: '02',
    title: 'Health tracking',
    description: 'Structured history of weights, clinic notes, prescriptions, and wellbeing milestones.',
  },
  {
    number: '03',
    title: 'Vaccination reminders',
    description: 'Quiet, timely nudges before boosters and annual preventative screenings come due.',
  },
  {
    number: '04',
    title: 'Feeding schedules',
    description: 'Balanced meal times, dietary notes, and supplement tracking across every pet at home.',
  },
  {
    number: '05',
    title: 'Grooming schedules',
    description: 'Calm routines for brushing, bathing, nail care, feather care, and habitat refreshes.',
  },
  {
    number: '06',
    title: 'Personalised care planning',
    description: 'Daily checklists adapted naturally for furred, feathered, aquatic, and scaled companions.',
  },
];

type FooterDialogType = 'contact' | 'privacy' | 'terms' | null;

function RevealBlock({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.72, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function LandingPage() {
  const { firebaseUser } = useAuth();
  const { isDark } = useTheme();
  const reduceMotion = useReducedMotion();

  const [scrolled, setScrolled] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedSpeciesSlug, setSelectedSpeciesSlug] = useState<string>('dogs');
  const [platformSpeciesMap, setPlatformSpeciesMap] = useState<Record<string, SpeciesItem>>({});
  const [activeDialog, setActiveDialog] = useState<FooterDialogType>(null);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactRole, setContactRole] = useState<'pet_owner' | 'veterinarian' | 'business_owner' | 'partner'>('pet_owner');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState(false);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const meadowSectionRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const heroBgY = useTransform(heroScroll, [0, 1], ['0%', '14%']);
  const heroTextOpacity = useTransform(heroScroll, [0, 0.85], [1, 0.15]);

  const { scrollYProgress: meadowScroll } = useScroll({
    target: meadowSectionRef,
    offset: ['start end', 'end start'],
  });
  const meadowBgY = useTransform(meadowScroll, [0, 1], ['-6%', '6%']);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    listPlatformSpeciesFs()
      .then((list) => {
        if (!active || list.length === 0) return;
        const map: Record<string, SpeciesItem> = {};
        for (const item of list) {
          map[item.slug.toLowerCase()] = item;
        }
        setPlatformSpeciesMap(map);
      })
      .catch(() => {
        // Keep curated editorial copy
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activeDialog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveDialog(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeDialog]);

  const selectedSpecies =
    SPECIES_SHOWCASE.find((s) => s.slug === selectedSpeciesSlug) || SPECIES_SHOWCASE[0];

  const liveSpeciesRecord =
    platformSpeciesMap[selectedSpecies.slug] ||
    (selectedSpecies.slug === 'fish' ? platformSpeciesMap['fish-aquatic'] : undefined) ||
    (selectedSpecies.slug === 'other-pets' ? platformSpeciesMap['other-companions'] : undefined);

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
      setContactError(extractErrorMessage(err, 'Submission failed. Please try again.'));
    } finally {
      setContactSubmitting(false);
    }
  };

  const useDarkHeaderChrome = !scrolled && !mobileNavOpen ? true : isDark;

  return (
    <div className="cinema-editorial-page min-h-screen overflow-x-clip bg-[#F1DEC6] dark:bg-[#28180F] text-[#493020] dark:text-[#F7EDE1] selection:bg-[#A9542C]/25 dark:selection:bg-[#D77B42]/30 selection:text-[#493020] dark:selection:text-[#F7EDE1]">
      {/* Fixed 3-Zone Editorial Navigation */}
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
          scrolled || mobileNavOpen
            ? 'bg-[#FFF9F1]/92 dark:bg-[#352116]/92 backdrop-blur-md border-b border-[#E5D2BB] dark:border-[#59402F]'
            : 'bg-gradient-to-b from-[#28180F]/74 via-[#28180F]/34 to-transparent border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A9542C] dark:focus-visible:outline-[#D77B42]"
          >
            <PetOoWordmark variant={useDarkHeaderChrome ? 'cinemaLight' : 'cinemaDark'} />
          </Link>

          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-8 text-[13px] font-medium tracking-[0.04em] transition-colors ${
              useDarkHeaderChrome ? 'text-[#F7EDE1]/88' : 'text-[#493020]/88'
            }`}
          >
            <a
              href="#smart-care"
              className={`transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline ${
                useDarkHeaderChrome
                  ? 'hover:text-[#D77B42] decoration-[#D77B42]/60'
                  : 'hover:text-[#A9542C] decoration-[#A9542C]/60'
              }`}
            >
              Features
            </a>
            <a
              href="#species"
              className={`transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline ${
                useDarkHeaderChrome
                  ? 'hover:text-[#D77B42] decoration-[#D77B42]/60'
                  : 'hover:text-[#A9542C] decoration-[#A9542C]/60'
              }`}
            >
              Species
            </a>
            <a
              href="#health-companion"
              className={`transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline ${
                useDarkHeaderChrome
                  ? 'hover:text-[#D77B42] decoration-[#D77B42]/60'
                  : 'hover:text-[#A9542C] decoration-[#A9542C]/60'
              }`}
            >
              Health
            </a>
            <a
              href="#veterinary"
              className={`transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline ${
                useDarkHeaderChrome
                  ? 'hover:text-[#D77B42] decoration-[#D77B42]/60'
                  : 'hover:text-[#A9542C] decoration-[#A9542C]/60'
              }`}
            >
              Veterinary
            </a>
          </nav>

          <div className="flex items-center gap-3.5 shrink-0">
            <ThemeToggleButton
              compact
              className={
                !scrolled && !mobileNavOpen
                  ? '!rounded-full !border-[#E5D2BB]/35 !bg-[#28180F]/45 !text-[#F7EDE1] hover:!bg-[#28180F]/70'
                  : '!rounded-full !border-[#E5D2BB] !bg-[#F8EBDD] !text-[#493020] hover:!bg-[#F7EBDD] dark:!border-[#59402F] dark:!bg-[#40291D] dark:!text-[#F7EDE1] dark:hover:!bg-[#21140E]'
              }
            />
            {!firebaseUser && (
              <Link
                to="/login"
                className={`hidden sm:inline-flex text-[13px] font-medium tracking-[0.03em] transition-colors whitespace-nowrap shrink-0 ${
                  useDarkHeaderChrome
                    ? 'text-[#F7EDE1]/90 hover:text-[#D77B42]'
                    : 'text-[#493020] hover:text-[#A9542C]'
                }`}
              >
                Sign In
              </Link>
            )}
            <Link
              to={firebaseUser ? '/dashboard' : '/register'}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-[13px] font-medium tracking-[0.03em] text-[#FFF9F1] dark:text-[#21140E] bg-[#A9542C] hover:bg-[#8E4422] dark:bg-[#D77B42] dark:hover:bg-[#E48A53] rounded-full transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A9542C] dark:focus-visible:outline-[#D77B42]"
            >
              {firebaseUser ? 'Dashboard' : 'Get Started'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileNavOpen}
              className={`md:hidden p-2 -mr-2 transition-colors cursor-pointer ${
                useDarkHeaderChrome
                  ? 'text-[#F7EDE1] hover:text-[#D77B42]'
                  : 'text-[#493020] hover:text-[#A9542C]'
              }`}
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden bg-[#FFF9F1]/96 dark:bg-[#352116]/96 backdrop-blur-lg border-t border-[#E5D2BB] dark:border-[#59402F] px-5 py-6 space-y-4"
            >
              <nav className="flex flex-col space-y-3 text-base text-[#493020] dark:text-[#F7EDE1]">
                <a href="#smart-care" onClick={() => setMobileNavOpen(false)} className="py-1.5 hover:text-[#A9542C] dark:hover:text-[#D77B42]">
                  Features
                </a>
                <a href="#species" onClick={() => setMobileNavOpen(false)} className="py-1.5 hover:text-[#A9542C] dark:hover:text-[#D77B42]">
                  Species
                </a>
                <a href="#health-companion" onClick={() => setMobileNavOpen(false)} className="py-1.5 hover:text-[#A9542C] dark:hover:text-[#D77B42]">
                  Health Companion
                </a>
                <a href="#veterinary" onClick={() => setMobileNavOpen(false)} className="py-1.5 hover:text-[#A9542C] dark:hover:text-[#D77B42]">
                  Veterinary Care
                </a>
              </nav>
              <div className="pt-4 border-t border-[#E5D2BB] dark:border-[#59402F] flex items-center gap-3">
                {!firebaseUser && (
                  <Link
                    to="/login"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex-1 text-center py-2.5 text-sm font-medium text-[#493020] dark:text-[#F7EDE1] border border-[#E5D2BB] dark:border-[#59402F] rounded-full hover:bg-[#F7EBDD] dark:hover:bg-[#40291D] transition-colors"
                  >
                    Sign In
                  </Link>
                )}
                <Link
                  to={firebaseUser ? '/dashboard' : '/register'}
                  onClick={() => setMobileNavOpen(false)}
                  className="flex-1 text-center py-2.5 text-sm font-medium text-[#FFF9F1] dark:text-[#21140E] bg-[#A9542C] hover:bg-[#8E4422] dark:bg-[#D77B42] dark:hover:bg-[#E48A53] rounded-full transition-colors"
                >
                  {firebaseUser ? 'Dashboard' : 'Get Started'}
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main>
        {/* SECTION 1: Cinematic Hero / Welcome Screen */}
        <section
          ref={heroSectionRef}
          className="relative min-h-[100svh] w-full overflow-hidden flex items-end sm:items-center bg-[#28180F]"
        >
          <motion.div
            style={reduceMotion ? undefined : { y: heroBgY }}
            className="absolute inset-0 scale-[1.03]"
          >
            <ImageWithFallback
              src={heroRetrieverKittenImg}
              alt="Golden retriever resting peacefully beside a ginger kitten in a sunlit mountain meadow at golden hour"
              fallbackTitle="Welcome to PetOo"
              className={`w-full h-full object-cover object-[68%_65%] sm:object-[center_62%] ${
                reduceMotion ? '' : 'cinema-ken-burns'
              }`}
            />
          </motion.div>

          {/* Warm chocolate cinematic scrims for crisp readability */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#28180F]/84 via-[#28180F]/46 to-[#28180F]/14"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#28180F]/92 via-[#28180F]/22 to-[#28180F]/38"
          />

          <motion.div
            style={reduceMotion ? undefined : { opacity: heroTextOpacity }}
            className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 pt-32 pb-20 sm:py-28"
          >
            <div className="max-w-2xl">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="mb-8"
              >
                <PetOoWordmark
                  variant="cinemaLight"
                  showTagline
                  taglineText="Care. Connect. Love."
                />
              </motion.div>

              <motion.h1
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.85, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="font-normal tracking-[-0.015em] text-[#F7EDE1] text-balance"
                style={{
                  fontSize: 'clamp(3rem, 6.2vw, 5.4rem)',
                  lineHeight: 1.03,
                }}
              >
                Welcome to PetOo
              </motion.h1>

              <motion.p
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.85, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 text-lg sm:text-xl font-normal text-[#F1DEC6] leading-relaxed max-w-xl"
              >
                Every pet deserves a happier, healthier life.
              </motion.p>

              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.85, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="mt-10"
              >
                <a
                  href="#smart-care"
                  className="group inline-flex items-center gap-3 px-7 py-3.5 text-sm font-medium tracking-[0.04em] text-[#FFF9F1] dark:text-[#21140E] bg-[#A9542C] hover:bg-[#8E4422] dark:bg-[#D77B42] dark:hover:bg-[#E48A53] border border-[#E5D2BB]/30 dark:border-[#F7EDE1]/20 rounded-full transition-all duration-300 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7EDE1]"
                >
                  <span>Explore PetOo</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </a>
              </motion.div>
            </div>
          </motion.div>

          {/* Subtle editorial scroll cue */}
          <a
            href="#smart-care"
            aria-label="Scroll to explore Smart Pet Care"
            className="hidden sm:flex absolute bottom-8 left-1/2 -translate-x-1/2 z-10 flex-col items-center gap-2 text-[#E5D2BB]/75 hover:text-[#F7EDE1] transition-colors"
          >
            <span className="text-[11px] tracking-[0.18em]">Scroll</span>
            <span className="block w-px h-8 bg-gradient-to-b from-[#E5D2BB]/75 to-transparent" />
          </a>
        </section>

        {/* SECTION 2: Smart Pet Care, Made Simple */}
        <section
          id="smart-care"
          className="relative min-h-[82vh] w-full flex items-center overflow-hidden bg-[#FFF9F1] dark:bg-[#28180F] transition-colors duration-300"
        >
          <div className="absolute inset-0">
            <ImageWithFallback
              src={catRestingImg}
              alt="Happy long-haired tabby cat resting comfortably in warm golden light on linen"
              fallbackTitle="Smart Pet Care"
              className="w-full h-full object-cover object-[72%_center]"
            />
          </div>

          {/* Theme-aware gradient scrims: warm cream wash in light mode, deep chocolate wash in dark mode */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#FFF9F1]/96 via-[#F7EBDD]/84 to-[#F7EBDD]/12 dark:from-[#28180F]/95 dark:via-[#28180F]/78 dark:to-[#28180F]/18 transition-colors duration-300"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#FFF9F1]/40 via-transparent to-[#F1DEC6]/65 dark:from-[#28180F]/65 dark:via-transparent dark:to-[#28180F]/72 transition-colors duration-300"
          />

          <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 py-24 lg:py-32">
            <div className="max-w-xl">
              <RevealBlock>
                <p className="text-xs font-medium tracking-[0.18em] text-[#A9542C] dark:text-[#D77B42]">
                  Daily care, quietly organised
                </p>
                <h2
                  className="mt-4 font-normal text-[#493020] dark:text-[#F7EDE1] text-balance"
                  style={{
                    fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)',
                    lineHeight: 1.08,
                  }}
                >
                  Smart Pet Care, Made Simple
                </h2>
                <p className="mt-5 text-base sm:text-lg text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                  Everything your pet needs, thoughtfully brought together in one place.
                </p>
              </RevealBlock>

              <div className="mt-12 divide-y divide-[#E5D2BB] dark:divide-[#59402F] border-t border-b border-[#E5D2BB] dark:border-[#59402F]">
                {SMART_CARE_PILLARS.map((pillar, index) => {
                  const Icon = pillar.icon;
                  return (
                    <RevealBlock key={pillar.id} delay={index * 0.08}>
                      <Link
                        to={firebaseUser ? pillar.authPath : '/register'}
                        className="group flex items-start gap-5 py-6 px-3 -mx-3 rounded-xl bg-transparent hover:bg-[#F8EBDD]/80 dark:hover:bg-[#352116]/70 backdrop-blur-[2px] transition-colors duration-300"
                      >
                        <div className="mt-0.5 w-10 h-10 rounded-full bg-[#F8EBDD] dark:bg-[#21140E] border border-[#E5D2BB] dark:border-[#59402F] flex items-center justify-center text-[#A9542C] dark:text-[#D77B42] shrink-0 transition-transform duration-300 group-hover:scale-105">
                          <Icon className="w-[18px] h-[18px] stroke-[1.6]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-4">
                            <h3 className="text-xl font-normal text-[#493020] dark:text-[#F7EDE1] tracking-[0.01em]">
                              {pillar.title}
                            </h3>
                            <ArrowRight className="w-4 h-4 text-[#A9542C]/70 dark:text-[#D77B42]/75 group-hover:text-[#A9542C] dark:group-hover:text-[#D77B42] group-hover:translate-x-1 transition-all shrink-0" />
                          </div>
                          <p className="mt-1.5 text-sm text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                            {pillar.description}
                          </p>
                        </div>
                      </Link>
                    </RevealBlock>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: For Every Furry, Feathery & Scaly Friend */}
        <section
          id="species"
          className="bg-[#F1DEC6] dark:bg-[#28180F] text-[#493020] dark:text-[#F7EDE1] py-24 sm:py-28 lg:py-36 transition-colors duration-300"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
            <RevealBlock className="max-w-3xl mx-auto text-center">
              <p className="text-xs font-medium tracking-[0.18em] text-[#A9542C] dark:text-[#D77B42]">
                All companions welcome
              </p>
              <h2
                className="mt-4 font-normal text-[#493020] dark:text-[#F7EDE1] text-balance"
                style={{
                  fontSize: 'clamp(2.2rem, 4.2vw, 3.6rem)',
                  lineHeight: 1.09,
                }}
              >
                For Every Furry, Feathery &amp; Scaly Friend
              </h2>
              <p className="mt-5 text-base sm:text-lg text-[#806B59] dark:text-[#C5A991] leading-relaxed max-w-2xl mx-auto">
                Whether your home is filled with paws, wings, fins, or scales, PetOo adapts its health
                logs, routines, and guidance to every species you love.
              </p>
            </RevealBlock>

            <div className="mt-16 sm:mt-20 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 sm:gap-x-10 gap-y-12 sm:gap-y-14">
              {SPECIES_SHOWCASE.map((species, idx) => {
                const isSelected = selectedSpeciesSlug === species.slug;
                return (
                  <RevealBlock key={species.slug} delay={(idx % 4) * 0.05}>
                    <button
                      type="button"
                      onClick={() => setSelectedSpeciesSlug(species.slug)}
                      className="group w-full flex flex-col items-center text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[#A9542C] dark:focus-visible:outline-[#D77B42] rounded-2xl"
                    >
                      <div
                        className={`relative w-full max-w-[216px] aspect-square rounded-full overflow-hidden transition-all duration-500 ${
                          isSelected
                            ? 'ring-2 ring-[#A9542C] dark:ring-[#D77B42] ring-offset-4 ring-offset-[#F1DEC6] dark:ring-offset-[#28180F]'
                            : 'ring-1 ring-[#E5D2BB] dark:ring-[#59402F] group-hover:ring-[#A9542C]/65 dark:group-hover:ring-[#D77B42]/65 ring-offset-0'
                        }`}
                      >
                        <ImageWithFallback
                          src={species.photo}
                          alt={species.alt}
                          fallbackTitle={species.name}
                          className={`w-full h-full transition-transform duration-700 ease-out group-hover:scale-105 ${
                            species.imageClassName || 'object-cover'
                          }`}
                        />
                      </div>

                      <h3 className="mt-5 text-xl sm:text-[1.35rem] font-medium text-[#493020] dark:text-[#F7EDE1] group-hover:text-[#A9542C] dark:group-hover:text-[#D77B42] transition-colors">
                        {species.name}
                      </h3>
                      <p className="mt-1 text-xs font-medium tracking-[0.06em] text-[#806B59] dark:text-[#C5A991]">
                        {species.tagline}
                      </p>
                    </button>
                  </RevealBlock>
                );
              })}
            </div>

            {/* Quiet selected species detail strip */}
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedSpecies.slug}
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="mt-16 pt-10 border-t border-[#E5D2BB] dark:border-[#59402F] max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-6"
              >
                <div className="max-w-xl">
                  <p className="text-xs font-medium tracking-[0.14em] text-[#A9542C] dark:text-[#D77B42]">
                    {liveSpeciesRecord?.careDomain || selectedSpecies.careFocus}
                  </p>
                  <h3 className="mt-2 text-2xl sm:text-3xl font-normal text-[#493020] dark:text-[#F7EDE1]">
                    Thoughtful care for {selectedSpecies.name.toLowerCase()}
                  </h3>
                  <p className="mt-2.5 text-sm sm:text-base text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                    {liveSpeciesRecord?.description || selectedSpecies.description}
                  </p>
                </div>

                <Link
                  to={firebaseUser ? '/dashboard/owner/pets' : '/register?role=pet_owner'}
                  className="group inline-flex items-center gap-2.5 pb-1 border-b border-[#A9542C]/55 dark:border-[#D77B42]/55 hover:border-[#A9542C] dark:hover:border-[#D77B42] text-sm font-medium text-[#A9542C] dark:text-[#D77B42] whitespace-nowrap shrink-0 self-start sm:self-end transition-colors"
                >
                  <span>Add your pet</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* SECTION 4: Care That Understands Your Pet */}
        <section
          id="health-companion"
          className="bg-[#FFF9F1] dark:bg-[#352116] text-[#493020] dark:text-[#F7EDE1] border-y border-[#E5D2BB] dark:border-[#59402F] py-24 sm:py-28 lg:py-36 overflow-hidden transition-colors duration-300"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
              <RevealBlock className="lg:col-span-5">
                <div className="group relative h-full min-h-[420px] sm:min-h-[520px] lg:min-h-[640px] rounded-2xl overflow-hidden bg-[#F7EBDD] dark:bg-[#21140E] border border-[#E5D2BB] dark:border-[#59402F]">
                  <ImageWithFallback
                    src={ownerPetBondImg}
                    alt="Pet owner smiling warmly while holding her golden dog near sunlit foliage"
                    fallbackTitle="Your Pet's Health Companion"
                    className="w-full h-full object-cover object-[center_22%] transition-transform duration-1000 ease-out group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#28180F]/28 via-transparent to-transparent"
                  />
                </div>
              </RevealBlock>

              <div className="lg:col-span-7 flex flex-col justify-center">
                <RevealBlock>
                  <p className="text-xs font-medium tracking-[0.18em] text-[#A9542C] dark:text-[#D77B42]">
                    Your pet’s health companion
                  </p>
                  <h2
                    className="mt-4 font-normal text-[#493020] dark:text-[#F7EDE1] text-balance"
                    style={{
                      fontSize: 'clamp(2.25rem, 4.1vw, 3.6rem)',
                      lineHeight: 1.08,
                    }}
                  >
                    Care That Understands Your Pet
                  </h2>
                  <p className="mt-5 text-base sm:text-lg text-[#806B59] dark:text-[#C5A991] leading-relaxed max-w-xl">
                    Built around the quiet daily habits and clinical milestones that keep your companion
                    feeling safe, nourished, and deeply cared for.
                  </p>
                </RevealBlock>

                <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-0">
                  {HEALTH_COMPANION_ITEMS.map((item, idx) => (
                    <RevealBlock
                      key={item.title}
                      delay={idx * 0.05}
                      className="py-6 border-t border-[#E5D2BB] dark:border-[#59402F]"
                    >
                      <span className="text-xs tracking-[0.14em] text-[#A9542C] dark:text-[#D77B42] tabular-nums">
                        {item.number}
                      </span>
                      <h3 className="mt-2 text-lg sm:text-xl font-normal text-[#493020] dark:text-[#F7EDE1]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                        {item.description}
                      </p>
                    </RevealBlock>
                  ))}
                </div>

                <RevealBlock delay={0.2} className="mt-8 pt-6 border-t border-[#E5D2BB] dark:border-[#59402F] flex flex-wrap items-center gap-6">
                  <Link
                    to={firebaseUser ? '/dashboard/owner' : '/register?role=pet_owner'}
                    className="group inline-flex items-center gap-2.5 text-sm font-medium tracking-[0.03em] text-[#A9542C] dark:text-[#D77B42] hover:text-[#493020] dark:hover:text-[#F7EDE1] transition-colors"
                  >
                    <span>{firebaseUser ? 'Open your companion workspace' : 'Start your pet profile'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </Link>
                </RevealBlock>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: Trusted Veterinary Care */}
        <section
          id="veterinary"
          className="relative min-h-[78vh] w-full flex items-center overflow-hidden bg-[#F7EBDD] dark:bg-[#28180F] transition-colors duration-300"
        >
          <div className="absolute inset-0">
            <ImageWithFallback
              src={vetWarmCareImg}
              alt="Veterinarian gently examining a calm dog on a warm wooden table inside a sunlit clinic"
              fallbackTitle="Trusted Veterinary Care"
              className="w-full h-full object-cover object-[74%_35%]"
            />
          </div>

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#F7EBDD]/96 via-[#F7EBDD]/84 to-[#F7EBDD]/14 dark:from-[#28180F]/94 dark:via-[#28180F]/74 dark:to-[#28180F]/18 transition-colors duration-300"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#FFF9F1]/30 via-transparent to-[#F1DEC6]/45 dark:from-[#28180F]/45 dark:via-transparent dark:to-[#28180F]/65 transition-colors duration-300"
          />

          <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 py-24 lg:py-32">
            <RevealBlock className="max-w-xl">
              <p className="text-xs font-medium tracking-[0.18em] text-[#A9542C] dark:text-[#D77B42]">
                Trusted veterinary care
              </p>
              <h2
                className="mt-4 font-normal text-[#493020] dark:text-[#F7EDE1] text-balance"
                style={{
                  fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)',
                  lineHeight: 1.08,
                }}
              >
                Expert Care, When You Need It
              </h2>
              <p className="mt-5 text-base sm:text-lg text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                Connect with veterinary professionals, manage appointments and keep your pet’s
                healthcare organised.
              </p>

              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
                <Link
                  to={firebaseUser ? '/dashboard/owner/discovery' : '/register?role=pet_owner'}
                  className="group inline-flex items-center gap-3 px-7 py-3.5 text-sm font-medium tracking-[0.03em] text-[#FFF9F1] dark:text-[#21140E] bg-[#A9542C] hover:bg-[#8E4422] dark:bg-[#D77B42] dark:hover:bg-[#E48A53] rounded-full transition-all duration-300 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A9542C] dark:focus-visible:outline-[#D77B42]"
                >
                  <span>Find Veterinary Care</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </div>

              <div className="mt-10 pt-6 border-t border-[#E5D2BB] dark:border-[#59402F] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tracking-[0.04em] text-[#806B59] dark:text-[#C5A991]">
                <Link
                  to="/register?role=veterinarian"
                  className="hover:text-[#A9542C] dark:hover:text-[#F7EDE1] underline underline-offset-4 decoration-[#A9542C]/35 dark:decoration-[#C5A991]/35 hover:decoration-[#A9542C] dark:hover:decoration-[#F7EDE1] transition-colors whitespace-nowrap"
                >
                  Join as a Veterinarian
                </Link>
                <span aria-hidden="true" className="text-[#E5D2BB] dark:text-[#59402F]">·</span>
                <Link
                  to="/register?role=business_owner"
                  className="hover:text-[#A9542C] dark:hover:text-[#F7EDE1] underline underline-offset-4 decoration-[#A9542C]/35 dark:decoration-[#C5A991]/35 hover:decoration-[#A9542C] dark:hover:decoration-[#F7EDE1] transition-colors whitespace-nowrap"
                >
                  Partner as a Pet Business
                </Link>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* SECTION 6: A Healthier, Happier Life Together */}
        <section
          ref={meadowSectionRef}
          id="community"
          className="relative min-h-[82vh] w-full flex items-end sm:items-center overflow-hidden bg-[#28180F]"
        >
          <motion.div
            style={reduceMotion ? undefined : { y: meadowBgY }}
            className="absolute inset-0 scale-[1.12]"
          >
            <ImageWithFallback
              src={meadowRunTogetherImg}
              alt="Joyful golden retriever running through a green forest meadow with its owner at golden hour"
              fallbackTitle="A Healthier, Happier Life Together"
              className="w-full h-full object-cover object-center"
            />
          </motion.div>

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#28180F]/88 via-[#28180F]/44 to-[#28180F]/28"
          />

          <div className="relative z-10 max-w-4xl mx-auto w-full px-5 sm:px-8 lg:px-12 py-24 sm:py-32 text-center">
            <RevealBlock>
              <p className="text-xs font-medium tracking-[0.18em] text-[#E5D2BB]">
                Care. Connect. Love.
              </p>
              <h2
                className="mt-4 font-normal text-[#F7EDE1] text-balance"
                style={{
                  fontSize: 'clamp(2.5rem, 5.2vw, 4.4rem)',
                  lineHeight: 1.05,
                }}
              >
                A Healthier, Happier Life Together
              </h2>
              <p className="mt-5 text-base sm:text-xl text-[#F1DEC6] leading-relaxed max-w-xl mx-auto">
                Join a community that puts your pet’s happiness first.
              </p>

              <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to={firebaseUser ? '/dashboard' : '/register'}
                  className="group inline-flex items-center gap-3 px-8 py-4 text-sm font-medium tracking-[0.03em] text-[#FFF9F1] dark:text-[#21140E] bg-[#A9542C] hover:bg-[#8E4422] dark:bg-[#D77B42] dark:hover:bg-[#E48A53] rounded-full transition-colors duration-300 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7EDE1]"
                >
                  <span>{firebaseUser ? 'Go to Dashboard' : 'Get Started with PetOo'}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </div>
            </RevealBlock>
          </div>
        </section>
      </main>

      {/* SECTION 7: Minimal Premium Footer */}
      <footer className="bg-[#F7EBDD] dark:bg-[#21140E] border-t border-[#E5D2BB] dark:border-[#59402F] text-[#806B59] dark:text-[#C5A991] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-16">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-10">
            <div>
              <Link to="/" className="inline-flex">
                <PetOoWordmark
                  variant={isDark ? 'cinemaLight' : 'cinemaDark'}
                  showTagline
                  taglineText="Care. Connect. Love."
                />
              </Link>
            </div>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-[#493020]/85 dark:text-[#C5A991]"
            >
              <a href="#health-companion" className="hover:text-[#A9542C] dark:hover:text-[#D77B42] transition-colors whitespace-nowrap">
                About
              </a>
              <a href="#smart-care" className="hover:text-[#A9542C] dark:hover:text-[#D77B42] transition-colors whitespace-nowrap">
                Features
              </a>
              <button
                type="button"
                onClick={() => {
                  setContactError(null);
                  setContactSuccess(false);
                  setActiveDialog('contact');
                }}
                className="hover:text-[#A9542C] dark:hover:text-[#D77B42] transition-colors whitespace-nowrap cursor-pointer"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => setActiveDialog('privacy')}
                className="hover:text-[#A9542C] dark:hover:text-[#D77B42] transition-colors whitespace-nowrap cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setActiveDialog('terms')}
                className="hover:text-[#A9542C] dark:hover:text-[#D77B42] transition-colors whitespace-nowrap cursor-pointer"
              >
                Terms and Conditions
              </button>
            </nav>
          </div>

          <div className="mt-10 pt-8 border-t border-[#E5D2BB] dark:border-[#59402F] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#806B59] dark:text-[#C5A991]/75">
            <p>
              &copy; {new Date().getFullYear()} PetOo. All rights reserved.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link to="/login" className="hover:text-[#A9542C] dark:hover:text-[#F7EDE1] transition-colors whitespace-nowrap">
                Sign In
              </Link>
              <span aria-hidden="true" className="text-[#E5D2BB] dark:text-[#59402F]">·</span>
              <Link to="/register?role=veterinarian" className="hover:text-[#A9542C] dark:hover:text-[#F7EDE1] transition-colors whitespace-nowrap">
                Veterinarians
              </Link>
              <span aria-hidden="true" className="text-[#E5D2BB] dark:text-[#59402F]">·</span>
              <Link to="/register?role=business_owner" className="hover:text-[#A9542C] dark:hover:text-[#F7EDE1] transition-colors whitespace-nowrap">
                Pet Businesses
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Minimal Editorial Dialogs for Contact, Privacy Policy & Terms */}
      <AnimatePresence>
        {activeDialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-[#28180F]/72 backdrop-blur-sm"
            onClick={() => setActiveDialog(null)}
            role="dialog"
            aria-modal="true"
            aria-label={
              activeDialog === 'contact'
                ? 'Contact PetOo'
                : activeDialog === 'privacy'
                ? 'Privacy Policy'
                : 'Terms and Conditions'
            }
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl bg-[#F8EBDD] dark:bg-[#21140E] text-[#493020] dark:text-[#F7EDE1] border border-[#E5D2BB] dark:border-[#59402F] p-7 sm:p-9 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium tracking-[0.16em] text-[#A9542C] dark:text-[#D77B42]">
                    PetOo
                  </p>
                  <h2 className="cinema-serif mt-1.5 text-2xl sm:text-3xl font-normal text-[#493020] dark:text-[#F7EDE1]">
                    {activeDialog === 'contact' && 'Get in Touch'}
                    {activeDialog === 'privacy' && 'Privacy Policy'}
                    {activeDialog === 'terms' && 'Terms and Conditions'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDialog(null)}
                  aria-label="Close dialog"
                  className="p-2 -mr-2 -mt-1 text-[#806B59] dark:text-[#C5A991] hover:text-[#493020] dark:hover:text-[#F7EDE1] rounded-full hover:bg-[#F1DEC6] dark:hover:bg-[#40291D] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activeDialog === 'contact' && (
                <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                  <p className="text-sm text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                    Questions about multi-species pet care, veterinary onboarding, or clinic partnerships?
                    Send a message to our team.
                  </p>
                  <div>
                    <label htmlFor="cinema-contact-name" className="block text-xs font-medium text-[#493020] dark:text-[#F7EDE1] mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="cinema-contact-name"
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-4 py-2.5 text-sm bg-[#FFF9F1] dark:bg-[#352116] text-[#493020] dark:text-[#F7EDE1] placeholder:text-[#806B59]/70 dark:placeholder:text-[#C5A991]/60 border border-[#E5D2BB] dark:border-[#59402F] rounded-xl focus:outline-none focus:border-[#A9542C] dark:focus:border-[#D77B42]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cinema-contact-email" className="block text-xs font-medium text-[#493020] dark:text-[#F7EDE1] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="cinema-contact-email"
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-2.5 text-sm bg-[#FFF9F1] dark:bg-[#352116] text-[#493020] dark:text-[#F7EDE1] placeholder:text-[#806B59]/70 dark:placeholder:text-[#C5A991]/60 border border-[#E5D2BB] dark:border-[#59402F] rounded-xl focus:outline-none focus:border-[#A9542C] dark:focus:border-[#D77B42]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cinema-contact-role" className="block text-xs font-medium text-[#493020] dark:text-[#F7EDE1] mb-1.5">
                      I am reaching out as a
                    </label>
                    <select
                      id="cinema-contact-role"
                      value={contactRole}
                      onChange={(e) =>
                        setContactRole(
                          e.target.value as 'pet_owner' | 'veterinarian' | 'business_owner' | 'partner'
                        )
                      }
                      className="w-full px-4 py-2.5 text-sm bg-[#FFF9F1] dark:bg-[#352116] text-[#493020] dark:text-[#F7EDE1] border border-[#E5D2BB] dark:border-[#59402F] rounded-xl focus:outline-none focus:border-[#A9542C] dark:focus:border-[#D77B42]"
                    >
                      <option value="pet_owner">Pet Owner</option>
                      <option value="veterinarian">Veterinarian</option>
                      <option value="business_owner">Pet-Care Business</option>
                      <option value="partner">Partner</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cinema-contact-message" className="block text-xs font-medium text-[#493020] dark:text-[#F7EDE1] mb-1.5">
                      Message
                    </label>
                    <textarea
                      id="cinema-contact-message"
                      rows={3}
                      required
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="How can we help?"
                      className="w-full px-4 py-2.5 text-sm bg-[#FFF9F1] dark:bg-[#352116] text-[#493020] dark:text-[#F7EDE1] placeholder:text-[#806B59]/70 dark:placeholder:text-[#C5A991]/60 border border-[#E5D2BB] dark:border-[#59402F] rounded-xl focus:outline-none focus:border-[#A9542C] dark:focus:border-[#D77B42]"
                    />
                  </div>

                  {contactError && (
                    <p role="alert" className="text-sm text-[#8E2B1E] dark:text-[#F5A89D] bg-[#8E2B1E]/10 dark:bg-[#8E2B1E]/25 border border-[#8E2B1E]/20 dark:border-[#F5A89D]/25 rounded-xl px-3.5 py-2.5">
                      {contactError}
                    </p>
                  )}

                  {contactSuccess && (
                    <p role="status" className="text-sm text-[#493020] dark:text-[#F7EDE1] bg-[#A9542C]/12 dark:bg-[#D77B42]/20 border border-[#A9542C]/25 dark:border-[#D77B42]/35 rounded-xl px-3.5 py-2.5">
                      Thank you — your message has been received and our team will reply soon.
                    </p>
                  )}

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveDialog(null)}
                      className="px-5 py-2.5 text-sm font-medium text-[#806B59] dark:text-[#C5A991] hover:text-[#493020] dark:hover:text-[#F7EDE1] cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={contactSubmitting}
                      className="px-6 py-2.5 text-sm font-medium text-[#FFF9F1] dark:text-[#21140E] bg-[#A9542C] hover:bg-[#8E4422] dark:bg-[#D77B42] dark:hover:bg-[#E48A53] rounded-full disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {contactSubmitting ? 'Sending...' : 'Send Message'}
                    </button>
                  </div>
                </form>
              )}

              {activeDialog === 'privacy' && (
                <div className="mt-6 space-y-4 text-sm text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                  <p>
                    PetOo collects only the information needed to manage your account, pet profiles,
                    care schedules, veterinary records, and service bookings securely.
                  </p>
                  <p>
                    Authentication is handled via Firebase Authentication. Application records,
                    health logs, and uploaded pet media are stored privately and protected by
                    role-based access controls so only you and authorized care providers can view them.
                  </p>
                  <p>
                    PetOo does not sell your personal information or your pets’ health histories. You
                    may update or delete your account details anytime from Account Settings.
                  </p>
                </div>
              )}

              {activeDialog === 'terms' && (
                <div className="mt-6 space-y-4 text-sm text-[#806B59] dark:text-[#C5A991] leading-relaxed">
                  <p>
                    By using PetOo, you agree to provide accurate account and pet-care information and
                    to keep your login credentials secure.
                  </p>
                  <p>
                    The PetOo AI Assistant offers general species-aware care guidance and does not
                    replace in-person veterinary diagnosis, emergency triage, or medical treatment.
                  </p>
                  <p>
                    Veterinarian accounts and pet-care businesses undergo verification review before
                    clinical or storefront privileges are enabled.
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
