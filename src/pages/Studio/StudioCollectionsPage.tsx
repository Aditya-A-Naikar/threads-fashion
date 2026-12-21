import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Eye,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import {
  deleteAdminCollection,
  fetchAdminCollections,
  fetchAdminOutfits,
  patchAdminCollectionFlags,
  saveAdminCollection,
  uploadAdminImage,
} from '@/services/adminApi';
import { slugify } from '@/utils/slugify';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { PageLoader } from '@/components/ui/LoadingStates';
import type { Collection } from '@/types';

interface CollectionForm {
  id?: string;
  title: string;
  slug: string;
  description: string;
  cover_image: string;
  chapter_number: number;
  season: string;
  colour_palette_text: string;
  is_featured: boolean;
  is_published: boolean;
  display_order: number;
  outfit_ids: string[];
}

export function StudioCollectionsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CollectionForm | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!previewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewOpen]);

  const { data: collections = [], isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['admin', 'collections'],
    queryFn: fetchAdminCollections,
  });

  const { data: allOutfits = [] } = useQuery({
    queryKey: ['admin', 'outfits'],
    queryFn: fetchAdminOutfits,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin'] });
    void qc.invalidateQueries({ queryKey: ['collections'] });
    void qc.invalidateQueries({ queryKey: ['collection'] });
    void qc.invalidateQueries({ queryKey: ['studio'] });
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    setError('');
    try {
      const asset = await uploadAdminImage({
        file,
        bucket: 'collection-covers',
        alt_text: editing.title || file.name,
        associated_entity_type: 'collection',
        associated_entity_id: editing.id || null,
      });
      setEditing((prev) => (prev ? { ...prev, cover_image: asset.public_url } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setNotice('');

    const title = editing.title.trim();
    const slug = slugify(editing.slug || title);
    const dupSlug = collections.some((c) => c.slug === slug && c.id !== editing.id);
    if (dupSlug) {
      setError(`Slug "${slug}" already belongs to another collection.`);
      return;
    }
    if (editing.is_published && !editing.cover_image.trim()) {
      setError('A cover photograph is required before publishing a collection.');
      return;
    }

    setSaving(true);
    try {
      await saveAdminCollection(
        {
          title,
          slug,
          description: editing.description.trim(),
          cover_image: editing.cover_image.trim(),
          chapter_number: Number(editing.chapter_number) || 1,
          season: editing.season.trim(),
          colour_palette: editing.colour_palette_text
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          is_featured: editing.is_featured,
          is_published: editing.is_published,
          display_order: editing.display_order,
          outfit_ids: editing.outfit_ids,
        },
        editing.id
      );
      setEditing(null);
      setNotice('Collection saved.');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save collection');
    } finally {
      setSaving(false);
    }
  };

  const moveOutfit = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const next = [...editing.outfit_ids];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setEditing({ ...editing, outfit_ids: next });
  };

  const toggleOutfitMembership = (outfitId: string) => {
    if (!editing) return;
    const exists = editing.outfit_ids.includes(outfitId);
    setEditing({
      ...editing,
      outfit_ids: exists
        ? editing.outfit_ids.filter((id) => id !== outfitId)
        : [...editing.outfit_ids, outfitId],
    });
  };

  const handleDelete = async (col: Collection) => {
    if (!window.confirm(`Delete collection "${col.title}"? Outfits inside will remain archived.`)) return;
    try {
      await deleteAdminCollection(col.id);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  if (isLoading) return <PageLoader label="Loading collections…" />;

  if (isError) {
    return (
      <div className="border border-[#6E2530] bg-[#EAE5DC]/45 p-6 text-sm text-[#6E2530]">
        <p>Unable to load collections: {loadError instanceof Error ? loadError.message : 'Unknown error'}</p>
        <button type="button" onClick={() => void refetch()} className="mt-3 font-mono text-xs underline">
          Retry
        </button>
      </div>
    );
  }

  const warnings: string[] = [];
  if (editing) {
    if (!editing.cover_image.trim()) warnings.push('Collection is missing a cover image.');
    if (editing.outfit_ids.length === 0) warnings.push('Collection currently has 0 associated outfits.');
    if (!editing.description.trim()) warnings.push('Editorial description is empty.');
  }

  return (
    <>
      <SeoHead title="Collections — THREADZZ Studio" description="Manage collections" noIndex />

      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="editorial-label text-[#63605B]">CONTENT / COLLECTIONS</p>
            <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Collection Capsules</h1>
          </div>
          <EditorialButton
            onClick={() =>
              setEditing({
                title: '',
                slug: '',
                description: '',
                cover_image: '',
                chapter_number: collections.length + 1,
                season: 'All-Season',
                colour_palette_text: 'Black, Charcoal, Cream',
                is_featured: false,
                is_published: true,
                display_order: collections.length + 1,
                outfit_ids: [],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> New Collection
          </EditorialButton>
        </div>

        {error && <p className="border border-[#6E2530] p-3 font-mono text-xs text-[#6E2530]">{error}</p>}
        {notice && <p className="border border-[#171717] p-3 font-mono text-xs text-[#171717]">{notice}</p>}

        {editing && (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-6 border border-[#171717] bg-[#EAE5DC]/40 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8D1C5] pb-3">
              <h2 className="font-editorial text-2xl">{editing.id ? `Edit ${editing.title}` : 'New Collection'}</h2>
              <div className="flex items-center gap-2">
                <EditorialButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </EditorialButton>
                <button type="button" onClick={() => setEditing(null)} aria-label="Close collection form">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {warnings.length > 0 && (
              <div className="flex items-start gap-2.5 border border-[#D8D1C5] bg-[#F5F2EC] p-3 text-xs text-[#30302E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#6E2530]" />
                <ul className="list-disc pl-4">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="collection-title" className="editorial-label block">Title *</label>
                    <input
                      id="collection-title"
                      type="text"
                      required
                      value={editing.title}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          title: e.target.value,
                          slug: editing.id ? editing.slug : slugify(e.target.value),
                        })
                      }
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="collection-slug" className="editorial-label block">Slug *</label>
                    <input
                      id="collection-slug"
                      type="text"
                      required
                      value={editing.slug}
                      onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="collection-description" className="editorial-label block">Editorial Description</label>
                  <textarea
                    id="collection-description"
                    rows={3}
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="collection-chapter" className="editorial-label block">Chapter Number</label>
                    <input
                      id="collection-chapter"
                      type="number"
                      min={1}
                      value={editing.chapter_number}
                      onChange={(e) => setEditing({ ...editing, chapter_number: Number(e.target.value) || 1 })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="collection-season" className="editorial-label block">Season / Theme</label>
                    <input
                      id="collection-season"
                      type="text"
                      value={editing.season}
                      onChange={(e) => setEditing({ ...editing, season: e.target.value })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="collection-order" className="editorial-label block">Display Order</label>
                    <input
                      id="collection-order"
                      type="number"
                      value={editing.display_order}
                      onChange={(e) => setEditing({ ...editing, display_order: Number(e.target.value) || 0 })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="collection-palette" className="editorial-label block">Colour Direction (comma-separated)</label>
                  <input
                    id="collection-palette"
                    type="text"
                    value={editing.colour_palette_text}
                    onChange={(e) => setEditing({ ...editing, colour_palette_text: e.target.value })}
                    placeholder="Navy, Charcoal, Black, Camel"
                    className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-6 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={editing.is_published}
                      onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })}
                      className="accent-[#6E2530]"
                    />
                    Published
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={editing.is_featured}
                      onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })}
                      className="accent-[#6E2530]"
                    />
                    Featured Collection
                  </label>
                </div>
              </div>

              <div className="space-y-3 md:col-span-4">
                <EditorialImage src={editing.cover_image} alt={editing.title} aspect="4/5" />
                <label className="flex cursor-pointer items-center justify-center gap-2 border border-[#171717] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] hover:bg-[#171717] hover:text-[#F5F2EC]">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading…' : 'Upload Cover'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleCoverUpload(e)}
                  />
                </label>
                <input
                  type="text"
                  aria-label="Collection cover image URL"
                  value={editing.cover_image}
                  onChange={(e) => setEditing({ ...editing, cover_image: e.target.value })}
                  placeholder="/images/..."
                  className="w-full border border-[#D8D1C5] bg-[#F5F2EC] px-2.5 py-1.5 font-mono text-[11px]"
                />
              </div>
            </div>

            {/* Selected Outfits & Ordering */}
            <div className="grid grid-cols-1 gap-6 border-t border-[#D8D1C5] pt-5 lg:grid-cols-2">
              <div>
                <p className="editorial-label mb-3 text-[#6E2530]">
                  Selected Outfits Order ({editing.outfit_ids.length})
                </p>
                <div className="max-h-72 space-y-2 overflow-y-auto border border-[#D8D1C5] bg-[#F5F2EC] p-3">
                  {editing.outfit_ids.length === 0 ? (
                    <p className="text-xs text-[#63605B]">Select outfits from the list to include them here.</p>
                  ) : (
                    editing.outfit_ids.map((oid, idx) => {
                      const o = allOutfits.find((x) => x.id === oid);
                      if (!o) return null;
                      return (
                        <div key={oid} className="flex items-center justify-between gap-2 border-b border-[#D8D1C5] pb-2 text-xs">
                          <span className="truncate font-medium">
                            {idx + 1}. {o.title}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <button type="button" onClick={() => moveOutfit(idx, -1)} className="p-1" aria-label="Move up">
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => moveOutfit(idx, 1)} className="p-1" aria-label="Move down">
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleOutfitMembership(oid)}
                              className="p-1 text-[#6E2530]"
                              aria-label="Remove outfit from collection"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <p className="editorial-label mb-3 text-[#63605B]">Available Archive Outfits</p>
                <div className="max-h-72 space-y-2 overflow-y-auto border border-[#D8D1C5] bg-[#F5F2EC] p-3">
                  {allOutfits.map((o) => {
                    const checked = editing.outfit_ids.includes(o.id);
                    return (
                      <label key={o.id} className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOutfitMembership(o.id)}
                            className="accent-[#6E2530]"
                          />
                          <span className="truncate">{o.title}</span>
                        </span>
                        <span className="font-mono text-[10px] text-[#63605B]">
                          {o.is_published ? 'PUB' : 'DRAFT'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#D8D1C5] pt-4">
              <EditorialButton type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Collection'}
              </EditorialButton>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#D8D1C5] border border-[#D8D1C5] bg-[#F5F2EC]">
          {collections.map((col) => (
            <div key={col.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-4">
                <div className="w-12 shrink-0">
                  <EditorialImage src={col.cover_image} alt={col.title} aspect="4/5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] text-[#63605B]">
                      CH {String(col.chapter_number || col.display_order || 1).padStart(2, '0')}
                    </span>
                    <h3 className="font-editorial text-xl text-[#171717]">{col.title}</h3>
                    <span
                      className={clsx(
                        'px-2 py-0.5 font-mono text-[10px] uppercase',
                        col.is_published ? 'bg-[#171717] text-[#F5F2EC]' : 'border border-[#D8D1C5] text-[#63605B]'
                      )}
                    >
                      {col.is_published ? 'Published' : 'Draft'}
                    </span>
                    {col.outfit_count === 0 && (
                      <span className="font-mono text-[10px] uppercase text-[#6E2530]">
                        Empty (0 outfits)
                      </span>
                    )}
                    {!col.cover_image && (
                      <span className="font-mono text-[10px] uppercase text-[#6E2530]">
                        No Cover
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-[#63605B]">
                    /collections/{col.slug} · {col.outfit_count} outfits · {col.season || 'All-Season'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    void patchAdminCollectionFlags(col, { is_featured: !col.is_featured })
                      .then(refresh)
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : 'Unable to update featured status')
                      );
                  }}
                  className={clsx(
                    'border p-2',
                    col.is_featured ? 'border-[#6E2530] bg-[#6E2530] text-[#F5F2EC]' : 'border-[#D8D1C5] text-[#63605B]'
                  )}
                  aria-label={`Toggle featured for ${col.title}`}
                >
                  <Star className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    if (!col.is_published && !col.cover_image.trim()) {
                      setError(`Add a cover photograph before publishing "${col.title}".`);
                      return;
                    }
                    void patchAdminCollectionFlags(col, { is_published: !col.is_published })
                      .then(refresh)
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : 'Unable to update collection status')
                      );
                  }}
                  className="border border-[#D8D1C5] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em]"
                >
                  {col.is_published ? 'Unpublish' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: col.id,
                      title: col.title,
                      slug: col.slug,
                      description: col.description,
                      cover_image: col.cover_image,
                      chapter_number: col.chapter_number || col.display_order || 1,
                      season: col.season,
                      colour_palette_text: (col.colour_palette || []).join(', '),
                      is_featured: col.is_featured,
                      is_published: col.is_published,
                      display_order: col.display_order,
                      outfit_ids: col.outfits.map((o) => o.id),
                    })
                  }
                  className="border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(col)}
                  aria-label={`Delete ${col.title}`}
                  className="border border-[#D8D1C5] p-1.5 text-[#6E2530]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collection Preview Modal */}
      {previewOpen && editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Collection Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171717]/70 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-[#171717] bg-[#F5F2EC] p-6 sm:p-8">
            <div className="mb-6 flex items-center justify-between border-b border-[#D8D1C5] pb-4">
              <span className="editorial-label text-[#6E2530]">COLLECTION EDITORIAL PREVIEW</span>
              <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 items-center gap-8 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <EditorialImage src={editing.cover_image} alt={editing.title} aspect="4/5" />
              </div>
              <div className="space-y-4 sm:col-span-6">
                <p className="editorial-label text-[#63605B]">
                  CHAPTER {String(editing.chapter_number || 1).padStart(2, '0')} · {editing.season} ·{' '}
                  {editing.outfit_ids.length} OUTFITS
                </p>
                <h2 className="font-editorial text-4xl text-[#171717]">
                  {editing.title || 'Untitled Collection'}
                </h2>
                <p className="text-sm text-[#30302E]">{editing.description}</p>
                <div className="grid grid-cols-3 gap-2 pt-2">
                  {editing.outfit_ids.slice(0, 3).map((oid) => {
                    const o = allOutfits.find((x) => x.id === oid);
                    if (!o) return null;
                    return <EditorialImage key={oid} src={o.cover_image} alt={o.title} aspect="2/3" />;
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
