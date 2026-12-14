import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ImagePlus, PawPrint, Plus, Save } from 'lucide-react';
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

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3"
        >
          {success}
        </p>
      )}

      {/* Platform Species Categories + Supabase Storage Images */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Platform Species Registry &amp; Category Media
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage companion species categories across dogs, cats, birds, fish &amp; aquatic pets,
            rabbits, small mammals, reptiles, and custom companion categories with Supabase Storage
            thumbnails.
          </p>
        </div>

        <form
          onSubmit={handleAddPlatformSpecies}
          className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <p className="sm:col-span-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            Add New Platform Species Category
          </p>
          <input
            type="text"
            required
            value={newSlug}
            onChange={(e) => setNewSlug(e.target.value)}
            placeholder="Slug (e.g. amphibians)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
          />
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Display Name (e.g. Amphibians)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
          />
          <input
            type="text"
            required
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Category Group (e.g. Exotic)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
          />
          <input
            type="text"
            required
            value={newCareDomain}
            onChange={(e) => setNewCareDomain(e.target.value)}
            placeholder="Care Domain (e.g. Habitat humidity, water quality)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
          />
          <textarea
            required
            rows={2}
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Species care overview..."
            className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
          />
          <div>
            <button
              type="submit"
              disabled={creatingSpecies}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creatingSpecies ? 'Adding...' : 'Add Species Category'}</span>
            </button>
          </div>
        </form>

        {loading ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading species registry...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {speciesList.map((sp) => {
              const isEditing = editingSpeciesId === sp.id && editSpeciesDraft !== null;
              return (
                <div
                  key={sp.id}
                  className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
                >
                  <div className="flex items-start gap-3">
                    {sp.imageUrl ? (
                      <img
                        src={sp.imageUrl}
                        alt={sp.name}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
                        <PawPrint className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {sp.name}
                        </p>
                        <span
                          className={`text-[11px] font-medium ${
                            sp.isActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {sp.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{sp.slug}</span> · {sp.category} ·{' '}
                        <span className="tabular-nums">{sp.registeredPetsCount}</span> synced pets
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {sp.description}
                      </p>
                    </div>
                  </div>

                  {isEditing && editSpeciesDraft && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 gap-2">
                      <input
                        type="text"
                        value={editSpeciesDraft.name}
                        onChange={(e) =>
                          setEditSpeciesDraft({ ...editSpeciesDraft, name: e.target.value })
                        }
                        placeholder="Display name"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <input
                        type="text"
                        value={editSpeciesDraft.category}
                        onChange={(e) =>
                          setEditSpeciesDraft({ ...editSpeciesDraft, category: e.target.value })
                        }
                        placeholder="Category"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <input
                        type="text"
                        value={editSpeciesDraft.careDomain}
                        onChange={(e) =>
                          setEditSpeciesDraft({ ...editSpeciesDraft, careDomain: e.target.value })
                        }
                        placeholder="Care domain"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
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
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveSpeciesEdit(sp.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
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
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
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
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleSpeciesActive(sp)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {sp.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer">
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
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Pet Species &amp; Default Breeds Catalog
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Configure species, default breed lists, and species-specific care hints used across Pet
            Management and Care Planning.
          </p>
        </div>

        <form
          onSubmit={handleSaveCatalogEntry}
          className="p-4 bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <p className="sm:col-span-2 lg:col-span-3 text-xs font-semibold text-slate-800 dark:text-slate-200">
            {editingCatalogId ? 'Edit Species & Breeds Entry' : 'Add Species & Breeds Entry'}
          </p>
          <input
            type="text"
            required
            value={catCategory}
            onChange={(e) => setCatCategory(e.target.value)}
            placeholder="Animal Category (e.g. Birds)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            required
            value={catSpeciesName}
            onChange={(e) => setCatSpeciesName(e.target.value)}
            placeholder="Species Name (e.g. Macaw)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={catWeightUnit}
            onChange={(e) => setCatWeightUnit(e.target.value)}
            placeholder="Weight unit (kg, g, lb)"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={catBreedsCsv}
            onChange={(e) => setCatBreedsCsv(e.target.value)}
            placeholder="Default breeds (comma-separated)"
            className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={catActivityLabel}
            onChange={(e) => setCatActivityLabel(e.target.value)}
            placeholder="Activity field label"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={catHabitatHint}
            onChange={(e) => setCatHabitatHint(e.target.value)}
            placeholder="Habitat or care hint (optional)"
            className="sm:col-span-2 lg:col-span-3 px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={catMicrochip}
                onChange={(e) => setCatMicrochip(e.target.checked)}
              />
              <span>Supports Microchip</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={catSterilization}
                onChange={(e) => setCatSterilization(e.target.checked)}
              />
              <span>Supports Sterilization Tracking</span>
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={savingCatalog}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer disabled:opacity-50"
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
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3.5 font-medium">Category / Species</th>
                <th className="py-2.5 px-3.5 font-medium">Default Breeds</th>
                <th className="py-2.5 px-3.5 font-medium">Care Hints</th>
                <th className="py-2.5 px-3.5 font-medium">Status</th>
                <th className="py-2.5 px-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {catalogList.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2.5 px-3.5">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {entry.speciesName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {entry.category} ·{' '}
                      <span className="tabular-nums">{entry.registeredPetsCount}</span> pets
                      {entry.isCustom ? ' · Custom' : ''}
                    </p>
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-300 max-w-xs">
                    {entry.defaultBreeds.length > 0 ? entry.defaultBreeds.join(', ') : '—'}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-500 dark:text-slate-400">
                    Unit: {entry.careHints?.weightUnit || 'kg'} ·{' '}
                    {entry.careHints?.activityLabel || 'Activity'}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <span
                      className={
                        entry.isActive
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-slate-400 dark:text-slate-500'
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
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCatalogActive(entry)}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
