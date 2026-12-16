import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ImagePlus, PawPrint, Plus, Save } from 'lucide-react';
import birdPhoto from '../../assets/images/species_bird_cockatiel_1797430208691.jpg';
import catPhoto from '../../assets/images/species_cat_tabby_1797430208448.jpg';
import dogPhoto from '../../assets/images/species_dog_golden_1797430208581.jpg';
import aquaticPhoto from '../../assets/images/species_exotic_aquatic_1796891677022.jpg';
import rabbitPhoto from '../../assets/images/species_rabbit_lop_1797430208786.jpg';
import reptilePhoto from '../../assets/images/species_reptile_aquatic_1797430209263.jpg';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchAdminSpeciesCatalog,
  saveAdminPetSpeciesCatalogEntry,
  updateAdminPlatformSpecies,
  uploadAdminSpeciesImage,
} from '../../lib/adminPlatformApi';
import { createAdminSpecies } from '../../lib/vetPortalApi';
import type {
  AdminPetSpeciesCatalogItem,
  AdminPlatformSpeciesItem,
  PetSpeciesCareHints,
} from '../../types/petoo';

function getFallbackSpeciesPhoto(sp: AdminPlatformSpeciesItem): string | null {
  const key = `${sp.slug} ${sp.name} ${sp.category}`.toLowerCase();
  if (key.includes('dog') || key.includes('canine')) return dogPhoto;
  if (key.includes('cat') || key.includes('feline')) return catPhoto;
  if (key.includes('bird') || key.includes('avian') || key.includes('parrot')) return birdPhoto;
  if (key.includes('rabbit') || key.includes('bunny') || key.includes('small')) return rabbitPhoto;
  if (key.includes('reptile') || key.includes('turtle') || key.includes('lizard'))
    return reptilePhoto;
  if (key.includes('fish') || key.includes('aquatic') || key.includes('exotic'))
    return aquaticPhoto;
  return null;
}

export function AdminSpeciesPanel({ onUpdated }: { onUpdated?: () => Promise<void> }) {
  const [speciesList, setSpeciesList] = useState<AdminPlatformSpeciesItem[]>([]);
  const [catalogList, setCatalogList] = useState<AdminPetSpeciesCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add platform species form
  const [newSlug, setNewSlug] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newCareDomain, setNewCareDomain] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creatingSpecies, setCreatingSpecies] = useState(false);

  // Edit species modal/inline draft
  const [editingSpeciesId, setEditingSpeciesId] = useState<number | null>(null);
  const [editSpeciesDraft, setEditSpeciesDraft] = useState<{
    name: string;
    category: string;
    careDomain: string;
    description: string;
  } | null>(null);
  const [uploadingSpeciesId, setUploadingSpeciesId] = useState<number | null>(null);

  // Pet species & breeds catalog editor
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);
  const [catCategory, setCatCategory] = useState('Dogs');
  const [catSpeciesName, setCatSpeciesName] = useState('');
  const [catBreedsCsv, setCatBreedsCsv] = useState('');
  const [catWeightUnit, setCatWeightUnit] = useState('kg');
  const [catActivityLabel, setCatActivityLabel] = useState('Daily Exercise Level');
  const [catHabitatHint, setCatHabitatHint] = useState('');
  const [catMicrochip, setCatMicrochip] = useState(true);
  const [catSterilization, setCatSterilization] = useState(true);
  const [savingCatalog, setSavingCatalog] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminSpeciesCatalog();
      setSpeciesList(res.species);
      setCatalogList(res.petSpeciesCatalog);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load species and breeds registry.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddPlatformSpecies = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreatingSpecies(true);
    try {
      await createAdminSpecies({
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
      setSuccess('Added new species category to the platform registry.');
      await loadData();
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add platform species.'));
    } finally {
      setCreatingSpecies(false);
    }
  };

  const handleToggleSpeciesActive = async (sp: AdminPlatformSpeciesItem) => {
    setError(null);
    setSuccess(null);
    try {
      await updateAdminPlatformSpecies(sp.id, { isActive: !sp.isActive });
      setSuccess(`${sp.name} ${sp.isActive ? 'deactivated' : 'activated'}.`);
      await loadData();
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update species status.'));
    }
  };

  const handleSaveSpeciesEdit = async (speciesId: number) => {
    if (!editSpeciesDraft) return;
    setError(null);
    setSuccess(null);
    try {
      await updateAdminPlatformSpecies(speciesId, editSpeciesDraft);
      setEditingSpeciesId(null);
      setEditSpeciesDraft(null);
      setSuccess('Updated platform species details.');
      await loadData();
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update species details.'));
    }
  };

  const handleSpeciesImageUpload = async (speciesId: number, file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploadingSpeciesId(speciesId);
    try {
      await uploadAdminSpeciesImage(speciesId, file);
      setSuccess('Uploaded species category image to private Supabase Storage.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to upload species image.'));
    } finally {
      setUploadingSpeciesId(null);
    }
  };

  const startEditCatalog = (entry: AdminPetSpeciesCatalogItem) => {
    setEditingCatalogId(entry.id);
    setCatCategory(entry.category);
    setCatSpeciesName(entry.speciesName);
    setCatBreedsCsv(entry.defaultBreeds.join(', '));
    setCatWeightUnit(entry.careHints?.weightUnit || 'kg');
    setCatActivityLabel(entry.careHints?.activityLabel || 'Activity Level');
    setCatHabitatHint(entry.careHints?.habitatHint || '');
    setCatMicrochip(Boolean(entry.careHints?.supportsMicrochip ?? true));
    setCatSterilization(Boolean(entry.careHints?.supportsSterilization ?? true));
  };

  const resetCatalogForm = () => {
    setEditingCatalogId(null);
    setCatCategory('Dogs');
    setCatSpeciesName('');
    setCatBreedsCsv('');
    setCatWeightUnit('kg');
    setCatActivityLabel('Daily Exercise Level');
    setCatHabitatHint('');
    setCatMicrochip(true);
    setCatSterilization(true);
  };

  const handleSaveCatalogEntry = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingCatalog(true);
    try {
      const breeds = catBreedsCsv
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean);
      const careHints: PetSpeciesCareHints = {
        supportsMicrochip: catMicrochip,
        supportsSterilization: catSterilization,
        weightUnit: catWeightUnit.trim() || 'kg',
        activityLabel: catActivityLabel.trim() || 'Activity Level',
        ...(catHabitatHint.trim() ? { habitatHint: catHabitatHint.trim() } : {}),
      };
      await saveAdminPetSpeciesCatalogEntry({
        id: editingCatalogId ?? undefined,
        category: catCategory,
        speciesName: catSpeciesName,
        defaultBreeds: breeds,
        careHints,
        isActive: true,
      });
      setSuccess(
        editingCatalogId
          ? `Updated breed catalog for ${catSpeciesName}.`
          : `Added ${catSpeciesName} to the multi-species catalog.`,
      );
      resetCatalogForm();
      await loadData();
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save species & breed catalog entry.'));
    } finally {
      setSavingCatalog(false);
    }
  };

  const handleToggleCatalogActive = async (entry: AdminPetSpeciesCatalogItem) => {
    setError(null);
    setSuccess(null);
    try {
      await saveAdminPetSpeciesCatalogEntry({
        id: entry.id,
        category: entry.category,
        speciesName: entry.speciesName,
        defaultBreeds: entry.defaultBreeds,
        careHints: entry.careHints,
        isActive: !entry.isActive,
      });
      setSuccess(`${entry.speciesName} ${entry.isActive ? 'disabled' : 'enabled'}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to toggle catalog entry status.'));
    }
  };

  const inputClass =
    'px-3 py-2 text-xs bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-xs text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-2xl px-4 py-3"
        >
          {success}
        </p>
      )}

      {/* Platform Species Categories + Supabase Storage Images */}
      <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
            Multi-Species Taxonomy
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Platform Species Registry &amp; Category Media
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Manage companion species categories across dogs, cats, birds, fish &amp; aquatic pets,
            rabbits, small mammals, reptiles, and custom companion categories with Supabase Storage
            thumbnails.
          </p>
        </div>

        <form
          onSubmit={handleAddPlatformSpecies}
          className="p-4 sm:p-5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <p className="sm:col-span-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Add New Platform Species Category
          </p>
          <input
            type="text"
            required
            value={newSlug}
            onChange={(e) => setNewSlug(e.target.value)}
            placeholder="Slug (e.g. amphibians)"
            className={inputClass}
          />
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Display Name (e.g. Amphibians)"
            className={inputClass}
          />
          <input
            type="text"
            required
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Category Group (e.g. Exotic)"
            className={inputClass}
          />
          <input
            type="text"
            required
            value={newCareDomain}
            onChange={(e) => setNewCareDomain(e.target.value)}
            placeholder="Care Domain (e.g. Habitat humidity, water quality)"
            className={inputClass}
          />
          <textarea
            required
            rows={2}
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Species care overview..."
            className={`sm:col-span-2 ${inputClass}`}
          />
          <div>
            <button
              type="submit"
              disabled={creatingSpecies}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creatingSpecies ? 'Adding...' : 'Add Species Category'}</span>
            </button>
          </div>
        </form>

        {loading ? (
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">Loading species registry...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {speciesList.map((sp) => {
              const isEditing = editingSpeciesId === sp.id && editSpeciesDraft !== null;
              const thumbSrc = sp.imageUrl || getFallbackSpeciesPhoto(sp);
              return (
                <div
                  key={sp.id}
                  className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-3"
                >
                  <div className="flex items-start gap-3">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={sp.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-[#A95025] dark:text-[#E9B78F] shrink-0">
                        <PawPrint className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                          {sp.name}
                        </p>
                        <span
                          className={`text-[11px] font-semibold ${
                            sp.isActive
                              ? 'text-[#788653] dark:text-[#A1AD75]'
                              : 'text-[#876A55] dark:text-[#C5A58C]'
                          }`}
                        >
                          {sp.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        <span className="font-mono">{sp.slug}</span> · {sp.category} ·{' '}
                        <span className="tabular-nums">{sp.registeredPetsCount}</span> synced pets
                      </p>
                      <p className="mt-1 text-xs text-[#60351F] dark:text-[#FFF1E3]/90">
                        {sp.description}
                      </p>
                    </div>
                  </div>

                  {isEditing && editSpeciesDraft && (
                    <div className="pt-2 border-t border-[#E8D3BF] dark:border-[#57402F] grid grid-cols-1 gap-2">
                      <input
                        type="text"
                        value={editSpeciesDraft.name}
                        onChange={(e) =>
                          setEditSpeciesDraft({ ...editSpeciesDraft, name: e.target.value })
                        }
                        placeholder="Display name"
                        className={inputClass}
                      />
                      <input
                        type="text"
                        value={editSpeciesDraft.category}
                        onChange={(e) =>
                          setEditSpeciesDraft({ ...editSpeciesDraft, category: e.target.value })
                        }
                        placeholder="Category"
                        className={inputClass}
                      />
                      <input
                        type="text"
                        value={editSpeciesDraft.careDomain}
                        onChange={(e) =>
                          setEditSpeciesDraft({ ...editSpeciesDraft, careDomain: e.target.value })
                        }
                        placeholder="Care domain"
                        className={inputClass}
                      />
                      <textarea
                        rows={2}
                        value={editSpeciesDraft.description}
                        onChange={(e) =>
                          setEditSpeciesDraft({
                            ...editSpeciesDraft,
                            description: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveSpeciesEdit(sp.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSpeciesId(null);
                            setEditSpeciesDraft(null);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSpeciesId(sp.id);
                          setEditSpeciesDraft({
                            name: sp.name,
                            category: sp.category,
                            careDomain: sp.careDomain,
                            description: sp.description,
                          });
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleSpeciesActive(sp)}
                        className="px-2.5 py-1 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
                      >
                        {sp.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#A95025] dark:text-[#E9B78F] border border-[#A95025]/35 dark:border-[#E9B78F]/35 rounded-xl hover:bg-[#A95025]/10 dark:hover:bg-[#E9B78F]/10 transition-colors cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {uploadingSpeciesId === sp.id ? 'Uploading...' : 'Upload Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="sr-only"
                        disabled={uploadingSpeciesId === sp.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleSpeciesImageUpload(sp.id, file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Multi-Species & Breeds Catalog (pet_species) */}
      <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Pet Species &amp; Default Breeds Catalog
          </h3>
          <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
            Configure species, default breed lists, and species-specific care hints used across Pet
            Management and Care Planning.
          </p>
        </div>

        <form
          onSubmit={handleSaveCatalogEntry}
          className="p-4 sm:p-5 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <p className="sm:col-span-2 lg:col-span-3 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            {editingCatalogId ? 'Edit Species & Breeds Entry' : 'Add Species & Breeds Entry'}
          </p>
          <input
            type="text"
            required
            value={catCategory}
            onChange={(e) => setCatCategory(e.target.value)}
            placeholder="Animal Category (e.g. Birds)"
            className={inputClass}
          />
          <input
            type="text"
            required
            value={catSpeciesName}
            onChange={(e) => setCatSpeciesName(e.target.value)}
            placeholder="Species Name (e.g. Macaw)"
            className={inputClass}
          />
          <input
            type="text"
            value={catWeightUnit}
            onChange={(e) => setCatWeightUnit(e.target.value)}
            placeholder="Weight unit (kg, g, lb)"
            className={inputClass}
          />
          <input
            type="text"
            value={catBreedsCsv}
            onChange={(e) => setCatBreedsCsv(e.target.value)}
            placeholder="Default breeds (comma-separated)"
            className={`sm:col-span-2 ${inputClass}`}
          />
          <input
            type="text"
            value={catActivityLabel}
            onChange={(e) => setCatActivityLabel(e.target.value)}
            placeholder="Activity field label"
            className={inputClass}
          />
          <input
            type="text"
            value={catHabitatHint}
            onChange={(e) => setCatHabitatHint(e.target.value)}
            placeholder="Habitat or care hint (optional)"
            className={`sm:col-span-2 lg:col-span-3 ${inputClass}`}
          />
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4 text-xs text-[#60351F] dark:text-[#FFF1E3]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={catMicrochip}
                onChange={(e) => setCatMicrochip(e.target.checked)}
                className="accent-[#A95025] dark:accent-[#D77A42]"
              />
              <span>Supports Microchip</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={catSterilization}
                onChange={(e) => setCatSterilization(e.target.checked)}
                className="accent-[#A95025] dark:accent-[#D77A42]"
              />
              <span>Supports Sterilization Tracking</span>
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={savingCatalog}
              className="px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingCatalog
                ? 'Saving...'
                : editingCatalogId
                  ? 'Save Catalog Changes'
                  : 'Add Catalog Entry'}
            </button>
            {editingCatalogId && (
              <button
                type="button"
                onClick={resetCatalogForm}
                className="px-3 py-2 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>

        <div className="overflow-x-auto border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F0DCC8]/65 dark:bg-[#402B1E]/65 text-[#876A55] dark:text-[#C5A58C] border-b border-[#E8D3BF] dark:border-[#57402F]">
              <tr>
                <th className="py-2.5 px-3.5 font-medium">Category / Species</th>
                <th className="py-2.5 px-3.5 font-medium">Default Breeds</th>
                <th className="py-2.5 px-3.5 font-medium">Care Hints</th>
                <th className="py-2.5 px-3.5 font-medium">Status</th>
                <th className="py-2.5 px-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
              {catalogList.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2.5 px-3.5">
                    <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {entry.speciesName}
                    </p>
                    <p className="text-[#876A55] dark:text-[#C5A58C]">
                      {entry.category} ·{' '}
                      <span className="tabular-nums">{entry.registeredPetsCount}</span> pets
                      {entry.isCustom ? ' · Custom' : ''}
                    </p>
                  </td>
                  <td className="py-2.5 px-3.5 text-[#876A55] dark:text-[#C5A58C] max-w-xs">
                    {entry.defaultBreeds.length > 0 ? entry.defaultBreeds.join(', ') : '—'}
                  </td>
                  <td className="py-2.5 px-3.5 text-[#876A55] dark:text-[#C5A58C]">
                    Unit: {entry.careHints?.weightUnit || 'kg'} ·{' '}
                    {entry.careHints?.activityLabel || 'Activity'}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <span
                      className={
                        entry.isActive
                          ? 'text-[#788653] dark:text-[#A1AD75] font-semibold'
                          : 'text-[#876A55] dark:text-[#C5A58C]'
                      }
                    >
                      {entry.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEditCatalog(entry)}
                        className="px-2.5 py-1 text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-lg hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCatalogActive(entry)}
                        className="px-2.5 py-1 text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-lg hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
                      >
                        {entry.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
