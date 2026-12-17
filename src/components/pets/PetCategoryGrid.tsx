import { ArrowRight, Check } from 'lucide-react';
import {
  PET_WIZARD_CATEGORIES,
  type PetWizardCategoryId,
  type PetWizardCategoryMeta,
} from '../../lib/petoo-catalog';
import { getCategoryIcon, getSpeciesPhotoUrl } from '../SpeciesIllustration';

interface PetCategoryGridProps {
  selectedCategoryId: PetWizardCategoryId | null;
  onSelectCategory: (category: PetWizardCategoryMeta) => void;
  onContinue: (category: PetWizardCategoryMeta) => void;
  continueLabel?: string;
  compactHeader?: boolean;
}

export function PetCategoryGrid({
  selectedCategoryId,
  onSelectCategory,
  onContinue,
  continueLabel,
  compactHeader = false,
}: PetCategoryGridProps) {
  const selectedMeta =
    PET_WIZARD_CATEGORIES.find((c) => c.id === selectedCategoryId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
            Welcome to PetOo Companion Onboarding
          </p>
          <h2
            className={`mt-1 font-display font-bold text-[#60351F] dark:text-[#FFF1E3] text-balance ${
              compactHeader ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-4xl'
            }`}
          >
            Who is your companion?
          </h2>
          <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl">
            Choose the type of pet you’d like to add to your PetOo family.
          </p>
        </div>

        {selectedMeta && (
          <button
            type="button"
            onClick={() => onContinue(selectedMeta)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:text-[#21150F] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors duration-150 cursor-pointer whitespace-nowrap shadow-sm self-start md:self-auto"
          >
            <span>{continueLabel ?? `Continue with ${selectedMeta.label}`}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label="Pet category options"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {PET_WIZARD_CATEGORIES.map((category) => {
          const isSelected = category.id === selectedCategoryId;
          const Icon = getCategoryIcon(category.label);
          const photoUrl = getSpeciesPhotoUrl(category.id);

          return (
            <button
              key={category.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectCategory(category)}
              onDoubleClick={() => onContinue(category)}
              className={`group text-left rounded-[22px] overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A95025] dark:focus-visible:ring-[#D77A42] ${
                isSelected
                  ? 'bg-[#FFF9F2] dark:bg-[#3A271B] border-2 border-[#A95025] dark:border-[#D77A42] ring-2 ring-[#A95025]/20 dark:ring-[#D77A42]/25 shadow-[0_18px_38px_-18px_rgba(169,80,37,0.4)] -translate-y-0.5'
                  : 'earthy-card border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]/70 dark:hover:border-[#D77A42]/70 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-18px_rgba(96,53,31,0.3)]'
              }`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F0DCC8] dark:bg-[#402B1E]">
                <img
                  src={photoUrl}
                  alt={category.label}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#21150F]/35 via-transparent to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                {isSelected && (
                  <span
                    className="absolute top-3 right-3 w-7 h-7 rounded-xl bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] flex items-center justify-center shadow-sm"
                    aria-hidden="true"
                  >
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </span>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected
                            ? 'text-[#A95025] dark:text-[#E9B78F]'
                            : 'text-[#876A55] dark:text-[#C5A58C]'
                        }`}
                      />
                      <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3] truncate">
                        {category.label}
                      </h3>
                    </div>
                    <ArrowRight
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                        isSelected
                          ? 'text-[#A95025] dark:text-[#D77A42] translate-x-0.5'
                          : 'text-[#876A55]/70 dark:text-[#C5A58C]/70 group-hover:translate-x-0.5 group-hover:text-[#A95025] dark:group-hover:text-[#D77A42]'
                      }`}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[#876A55] dark:text-[#C5A58C] leading-relaxed line-clamp-2">
                    {category.shortDescription}
                  </p>
                </div>

                <p className="text-[11px] font-medium text-[#788653] dark:text-[#A1AD75] truncate pt-1 border-t border-[#E8D3BF]/70 dark:border-[#57402F]/70">
                  {category.popularExamples.slice(0, 3).join(' · ')}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Confirm Strip so mobile & keyboard users have an effortless Next action */}
      <div className="earthy-card rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {selectedMeta ? (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getSpeciesPhotoUrl(selectedMeta.id)}
                alt={selectedMeta.label}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                  Selected Category
                </p>
                <p className="font-display text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] truncate">
                  {selectedMeta.label}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onContinue(selectedMeta)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:text-[#21150F] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors duration-150 cursor-pointer whitespace-nowrap"
            >
              <span>{continueLabel ?? `Continue to Species & Breed`}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        ) : (
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
            Select any companion card above to tailor species, breed, and care fields for your pet.
          </p>
        )}
      </div>
    </div>
  );
}
