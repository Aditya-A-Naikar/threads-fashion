import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  deleteAdminOutfit,
  fetchAdminAesthetics,
  fetchAdminCollections,
  fetchAdminOutfits,
  patchAdminOutfitFlags,
  saveAdminOutfit,
  uploadAdminImage,
} from '@/services/adminApi';
import { slugify } from '@/utils/slugify';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { PageLoader } from '@/components/ui/LoadingStates';
import type {
  GenderPresentation,
  Outfit,
  OutfitItem,
  OutfitItemCategory,
  OutfitMedia,
  Season,
} from '@/types';

const SEASONS: Season[] = ['Spring', 'Summer', 'Autumn', 'Winter', 'All-Season'];
const GENDERS: GenderPresentation[] = ['Feminine', 'Masculine', 'Unisex'];
const ITEM_CATEGORIES: OutfitItemCategory[] = [
  'Top',
  'Bottom',
  'Outerwear',
  'Footwear',
  'Accessories',
  'Bags',
  'Jewellery',
  'Eyewear',
  'Headwear',
];

interface OutfitDraft {
  id?: string;
  title: string;
  slug: string;
  description: string;
  cover_image: string;
  aesthetic_id: string;
  clothing_style: string;
  silhouette: string;
  colour_palette_text: string;
  season: Season;
  occasion: string;
  gender_presentation: GenderPresentation;
  tags_text: string;
  collection_ids: string[];
  is_featured: boolean;
  is_published: boolean;
  seo_title: string;
  seo_description: string;
  media: OutfitMedia[];
  items: OutfitItem[];
}

const EMPTY_DRAFT: OutfitDraft = {
  title: '',
  slug: '',
  description: '',
  cover_image: '',
  aesthetic_id: '',
  clothing_style: 'Tailored Layers',
  silhouette: 'Longline & Relaxed',
  colour_palette_text: 'Charcoal, Ivory',
  season: 'Autumn',
  occasion: 'Everyday',
  gender_presentation: 'Unisex',
  tags_text: '',
  collection_ids: [],
  is_featured: false,
  is_published: false,
  seo_title: '',
  seo_description: '',
  media: [],
  items: [],
};

function outfitToDraft(o: Outfit): OutfitDraft {
  return {
    id: o.id,
    title: o.title,
    slug: o.slug,
    description: o.description,
    cover_image: o.cover_image,
    aesthetic_id: o.aesthetic_id || '',
    clothing_style: o.clothing_style || '',
    silhouette: o.silhouette || '',
    colour_palette_text: (o.colour_palette || []).join(', '),
    season: o.season,
    occasion: o.occasion,
    gender_presentation: o.gender_presentation,
    tags_text: (o.tags || []).join(', '),
    collection_ids: o.collection_ids || (o.collections || []).map((c) => c.id),
    is_featured: o.is_featured,
    is_published: o.is_published,
    seo_title: o.seo_title || '',
    seo_description: o.seo_description || '',
    media: o.media || [],
    items: o.items || [],
  };
}

export function StudioOutfitsPage() {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<OutfitDraft | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: outfits = [], isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['admin', 'outfits'],
    queryFn: fetchAdminOutfits,
  });

  const { data: aesthetics = [] } = useQuery({
    queryKey: ['admin', 'aesthetics'],
    queryFn: fetchAdminAesthetics,
  });

  const { data: collections = [] } = useQuery({
    queryKey: ['admin', 'collections'],
    queryFn: fetchAdminCollections,
  });

  useEffect(() => {
    if (!previewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewOpen]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditing({ ...EMPTY_DRAFT, aesthetic_id: aesthetics[0]?.id || '' });
      setSearchParams({});
    } else if (searchParams.get('edit') && outfits.length > 0) {
      const target = outfits.find((o) => o.id === searchParams.get('edit'));
      if (target) {
        setEditing(outfitToDraft(target));
        setSearchParams({});
      }
    }
  }, [searchParams, outfits, aesthetics, setSearchParams]);

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['admin'] });
    void qc.invalidateQueries({ queryKey: ['outfits'] });
    void qc.invalidateQueries({ queryKey: ['outfit'] });
    void qc.invalidateQueries({ queryKey: ['collections'] });
    void qc.invalidateQueries({ queryKey: ['collection'] });
    void qc.invalidateQueries({ queryKey: ['studio'] });
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setErrorMsg('');
    setUploadingCover(true);
    try {
      const asset = await uploadAdminImage({
        file,
        bucket: 'outfit-covers',
        alt_text: editing.title || file.name,
        associated_entity_type: 'outfit',
        associated_entity_id: editing.id || null,
      });
      setEditing((prev) => (prev ? { ...prev, cover_image: asset.public_url } : prev));
      setStatusMsg('Cover image uploaded cleanly.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cover upload failed');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleGalleryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !editing) return;
    setErrorMsg('');
    setUploadingGallery(true);
    try {
      const uploaded: OutfitMedia[] = [];
      for (const file of files) {
        const asset = await uploadAdminImage({
          file,
          bucket: 'outfit-gallery',
          alt_text: editing.title || file.name,
          associated_entity_type: 'outfit_media',
          associated_entity_id: editing.id || null,
        });
        uploaded.push({
          image_url: asset.public_url,
          alt_text: asset.alt_text || editing.title || '',
          display_order: editing.media.length + uploaded.length + 1,
        });
      }
      setEditing((prev) => (prev ? { ...prev, media: [...prev.media, ...uploaded] } : prev));
      setStatusMsg(`Uploaded ${uploaded.length} gallery image(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gallery upload failed');
    } finally {
      setUploadingGallery(false);
      e.target.value = '';
    }
  };

  const moveMedia = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const next = [...editing.media];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setEditing({ ...editing, media: next });
  };

  const toggleCollectionLink = (collectionId: string) => {
    if (!editing) return;
    const exists = editing.collection_ids.includes(collectionId);
    setEditing({
      ...editing,
      collection_ids: exists
        ? editing.collection_ids.filter((id) => id !== collectionId)
        : [...editing.collection_ids, collectionId],
    });
  };

  const handleSave = async (e: FormEvent, overridePublish?: boolean) => {
    e.preventDefault();
    if (!editing) return;
    setErrorMsg('');
    setStatusMsg('');

    const title = editing.title.trim();
    const slug = (editing.slug.trim() || slugify(title)).toLowerCase();
    const isPublished = overridePublish ?? editing.is_published;

    if (!title || !slug) {
      setErrorMsg('Title and URL slug are required.');
      return;
    }
    if (title.length < 2 || title.length > 140) {
      setErrorMsg('Title must be between 2 and 140 characters.');
      return;
    }

    const duplicateSlug = outfits.some((o) => o.slug === slug && o.id !== editing.id);
    if (duplicateSlug) {
      setErrorMsg(`Slug "${slug}" already exists on another outfit.`);
      return;
    }

    if (isPublished && !editing.cover_image.trim()) {
      setErrorMsg('A main photograph is required before publishing an outfit.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveAdminOutfit(
        {
          title,
          slug,
          description: editing.description,
          cover_image: editing.cover_image,
          aesthetic_id: editing.aesthetic_id || null,
          clothing_style: editing.clothing_style,
          silhouette: editing.silhouette,
          colour_palette: editing.colour_palette_text
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          season: editing.season,
          occasion: editing.occasion,
          gender_presentation: editing.gender_presentation,
          tags: editing.tags_text
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean),
          collection_ids: editing.collection_ids,
          is_featured: editing.is_featured,
          is_published: isPublished,
          seo_title: editing.seo_title,
          seo_description: editing.seo_description,
          media: editing.media,
          items: editing.items,
        },
        editing.id
      );

      setEditing(outfitToDraft(saved));
      setStatusMsg(isPublished ? 'Outfit published to live archive.' : 'Outfit saved as draft.');
      invalidateAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save outfit');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (outfit: Outfit, field: 'is_published' | 'is_featured') => {
    setErrorMsg('');
    if (field === 'is_published' && !outfit.is_published && !outfit.cover_image) {
      setErrorMsg(`Cannot publish "${outfit.title}" without a cover image.`);
      return;
    }
    try {
      await patchAdminOutfitFlags(outfit, { [field]: !outfit[field] });
      invalidateAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update outfit state');
    }
  };

  const handleDelete = async (outfit: Outfit) => {
    if (!window.confirm(`Delete "${outfit.title}" permanently?`)) return;
    try {
      await deleteAdminOutfit(outfit.id);
      if (editing?.id === outfit.id) setEditing(null);
      invalidateAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete outfit');
    }
  };

  if (isLoading) return <PageLoader label="Loading outfits catalog…" />;

  if (isError) {
    return (
      <div className="border border-[#6E2530] bg-[#EAE5DC]/45 p-6 text-sm text-[#6E2530]">
        <p>Unable to load outfits: {loadError instanceof Error ? loadError.message : 'Unknown error'}</p>
        <button type="button" onClick={() => void refetch()} className="mt-3 font-mono text-xs underline">
          Retry
        </button>
      </div>
    );
  }

  const filtered = outfits.filter((o) =>
    `${o.title} ${o.slug} ${o.aesthetic?.name || ''} ${o.silhouette || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const editingWarnings: string[] = [];
  if (editing) {
    if (!editing.cover_image.trim()) editingWarnings.push('Missing main cover photograph.');
    if (!editing.description.trim()) editingWarnings.push('Add an editorial description for Pinterest SEO.');
    if (editing.collection_ids.length === 0) editingWarnings.push('Not assigned to any curated collection yet.');
  }

  return (
    <>
      <SeoHead title="Outfits — THREADZZ Studio" description="Manage outfits" noIndex />

      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="editorial-label text-[#63605B]">CONTENT / OUTFITS</p>
            <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Outfit Management</h1>
          </div>
          <EditorialButton
            onClick={() => {
              setErrorMsg('');
              setStatusMsg('');
              setEditing({ ...EMPTY_DRAFT, aesthetic_id: aesthetics[0]?.id || '' });
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Create Outfit
          </EditorialButton>
        </div>

        {errorMsg && (
          <div role="alert" className="border border-[#6E2530] bg-[#EAE5DC]/50 p-3 font-mono text-xs text-[#6E2530]">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div role="status" className="border border-[#171717] bg-[#EAE5DC]/50 p-3 font-mono text-xs text-[#171717]">
            {statusMsg}
          </div>
        )}

        {/* Editor Panel */}
        {editing && (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="space-y-6 border border-[#171717] bg-[#EAE5DC]/35 p-5 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8D1C5] pb-4">
              <div>
                <p className="editorial-label text-[#6E2530]">
                  {editing.id ? 'EDITING OUTFIT' : 'NEW OUTFIT ENTRY'}
                </p>
                <h2 className="font-editorial text-3xl text-[#171717]">
                  {editing.title || 'Untitled Fit'}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <EditorialButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </EditorialButton>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  aria-label="Close outfit editor"
                  className="p-2 text-[#63605B] hover:text-[#171717]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {editingWarnings.length > 0 && (
              <div className="flex items-start gap-2.5 border border-[#D8D1C5] bg-[#F5F2EC] p-3 text-xs text-[#30302E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#6E2530]" />
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#6E2530]">
                    Quality Checklist
                  </p>
                  <ul className="mt-1 list-disc pl-4">
                    {editingWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="outfit-title" className="editorial-label block text-[#30302E]">Title *</label>
                    <input
                      id="outfit-title"
                      type="text"
                      required
                      value={editing.title}
                      onChange={(e) => {
                        const title = e.target.value;
                        setEditing({
                          ...editing,
                          title,
                          slug: editing.id ? editing.slug : slugify(title),
                        });
                      }}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="outfit-slug" className="editorial-label block text-[#30302E]">URL Slug *</label>
                    <input
                      id="outfit-slug"
                      type="text"
                      required
                      value={editing.slug}
                      onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="outfit-description" className="editorial-label block text-[#30302E]">Editorial Description</label>
                  <textarea
                    id="outfit-description"
                    rows={3}
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="outfit-aesthetic" className="editorial-label block text-[#30302E]">Aesthetic</label>
                    <select
                      id="outfit-aesthetic"
                      value={editing.aesthetic_id}
                      onChange={(e) => setEditing({ ...editing, aesthetic_id: e.target.value })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
                    >
                      <option value="">None</option>
                      {aesthetics.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="outfit-season" className="editorial-label block text-[#30302E]">Season</label>
                    <select
                      id="outfit-season"
                      value={editing.season}
                      onChange={(e) => setEditing({ ...editing, season: e.target.value as Season })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
                    >
                      {SEASONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="outfit-presentation" className="editorial-label block text-[#30302E]">Presentation</label>
                    <select
                      id="outfit-presentation"
                      value={editing.gender_presentation}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          gender_presentation: e.target.value as GenderPresentation,
                        })
                      }
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
                    >
                      {GENDERS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="outfit-style" className="editorial-label block text-[#30302E]">Clothing Style</label>
                    <input
                      id="outfit-style"
                      type="text"
                      value={editing.clothing_style}
                      onChange={(e) => setEditing({ ...editing, clothing_style: e.target.value })}
                      placeholder="Tailored Layers, Relaxed Street"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="outfit-silhouette" className="editorial-label block text-[#30302E]">Silhouette</label>
                    <input
                      id="outfit-silhouette"
                      type="text"
                      value={editing.silhouette}
                      onChange={(e) => setEditing({ ...editing, silhouette: e.target.value })}
                      placeholder="Longline & Relaxed, Boxy & Wide"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="outfit-occasion" className="editorial-label block text-[#30302E]">Occasion</label>
                    <input
                      id="outfit-occasion"
                      type="text"
                      value={editing.occasion}
                      onChange={(e) => setEditing({ ...editing, occasion: e.target.value })}
                      placeholder="City Walk, Campus, After Dark"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="outfit-palette" className="editorial-label block text-[#30302E]">
                      Colour Palette (comma-separated)
                    </label>
                    <input
                      id="outfit-palette"
                      type="text"
                      value={editing.colour_palette_text}
                      onChange={(e) => setEditing({ ...editing, colour_palette_text: e.target.value })}
                      placeholder="Navy, Black, Charcoal"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="outfit-tags" className="editorial-label block text-[#30302E]">
                      Tags (comma-separated)
                    </label>
                    <input
                      id="outfit-tags"
                      type="text"
                      value={editing.tags_text}
                      onChange={(e) => setEditing({ ...editing, tags_text: e.target.value })}
                      placeholder="overcoat, longline-outerwear, minimal-layering"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Assign to Collections */}
                <div className="border-t border-[#D8D1C5] pt-4">
                  <label className="editorial-label block text-[#30302E]">
                    Assigned Collections ({editing.collection_ids.length})
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2 border border-[#D8D1C5] bg-[#F5F2EC] p-3 sm:grid-cols-3">
                    {collections.map((col) => (
                      <label key={col.id} className="flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={editing.collection_ids.includes(col.id)}
                          onChange={() => toggleCollectionLink(col.id)}
                          className="accent-[#6E2530]"
                        />
                        <span className="truncate">{col.title}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* SEO Configuration */}
                <div className="grid grid-cols-1 gap-4 border-t border-[#D8D1C5] pt-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="outfit-seo-title" className="editorial-label block text-[#30302E]">SEO Title</label>
                    <input
                      id="outfit-seo-title"
                      type="text"
                      value={editing.seo_title}
                      onChange={(e) => setEditing({ ...editing, seo_title: e.target.value })}
                      placeholder="Optional custom meta title"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="outfit-seo-description" className="editorial-label block text-[#30302E]">SEO Description</label>
                    <input
                      id="outfit-seo-description"
                      type="text"
                      value={editing.seo_description}
                      onChange={(e) => setEditing({ ...editing, seo_description: e.target.value })}
                      placeholder="Optional Pinterest / OG snippet"
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Cover Image Upload */}
              <div className="space-y-4 lg:col-span-4">
                <label htmlFor="outfit-cover-url" className="editorial-label block text-[#30302E]">Cover Image (Portrait)</label>
                <div className="border border-[#D8D1C5] bg-[#F5F2EC] p-3">
                  <EditorialImage
                    src={editing.cover_image}
                    alt={editing.title || 'Outfit cover preview'}
                    aspect="2/3"
                  />
                  <div className="mt-3 space-y-2">
                    <label className="flex cursor-pointer items-center justify-center gap-2 border border-[#171717] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] hover:bg-[#171717] hover:text-[#F5F2EC]">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingCover ? 'Uploading…' : 'Upload Cover Photo'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => void handleCoverUpload(e)}
                        disabled={uploadingCover}
                      />
                    </label>
                    <input
                      id="outfit-cover-url"
                      type="text"
                      value={editing.cover_image}
                      onChange={(e) => setEditing({ ...editing, cover_image: e.target.value })}
                      placeholder="/images/... or uploaded URL"
                      className="w-full border border-[#D8D1C5] bg-[#F5F2EC] px-2.5 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#171717]">
                  <input
                    type="checkbox"
                    checked={editing.is_featured}
                    onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })}
                    className="accent-[#6E2530]"
                  />
                  Mark as Featured Outfit
                </label>
              </div>
            </div>

            {/* Additional Gallery Photos */}
            <div className="space-y-3 border-t border-[#D8D1C5] pt-5">
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl text-[#171717]">Gallery &amp; Detail Photographs</h3>
                <label className="inline-flex cursor-pointer items-center gap-2 border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] hover:bg-[#171717] hover:text-[#F5F2EC]">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingGallery ? 'Uploading…' : 'Add Gallery Photos'}
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleGalleryUpload(e)}
                    disabled={uploadingGallery}
                  />
                </label>
              </div>

              {editing.media.length > 0 && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {editing.media.map((m, idx) => (
                    <div key={`${m.image_url}-${idx}`} className="border border-[#D8D1C5] bg-[#F5F2EC] p-2">
                      <EditorialImage src={m.image_url} alt={m.alt_text || 'Gallery'} aspect="3/4" />
                      <input
                        type="text"
                        value={m.alt_text}
                        onChange={(e) => {
                          const copy = [...editing.media];
                          copy[idx] = { ...copy[idx], alt_text: e.target.value };
                          setEditing({ ...editing, media: copy });
                        }}
                        placeholder="Alt description"
                        className="mt-2 w-full border border-[#D8D1C5] px-2 py-1 text-[11px]"
                      />
                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex gap-1">
                          <button type="button" onClick={() => moveMedia(idx, -1)} className="p-1 hover:text-[#6E2530]" aria-label="Move earlier">
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => moveMedia(idx, 1)} className="p-1 hover:text-[#6E2530]" aria-label="Move later">
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              media: editing.media.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1 text-[#6E2530]"
                          aria-label="Remove gallery photo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Styling Breakdown Items */}
            <div className="space-y-3 border-t border-[#D8D1C5] pt-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-editorial text-2xl text-[#171717]">Outfit Breakdown Pieces</h3>
                  <p className="text-xs text-[#63605B]">
                    Add styling pieces and optional genuine external source URLs (no fake prices).
                  </p>
                </div>
                <EditorialButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      items: [
                        ...editing.items,
                        {
                          item_category: 'Outerwear',
                          item_name: '',
                          description: '',
                          image_url: '',
                          external_url: '',
                          display_order: editing.items.length + 1,
                        },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add Piece
                </EditorialButton>
              </div>

              <div className="space-y-3">
                {editing.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-3 border border-[#D8D1C5] bg-[#F5F2EC] p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-2">
                      <select
                        value={item.item_category}
                        onChange={(e) => {
                          const next = [...editing.items];
                          next[idx] = { ...next[idx], item_category: e.target.value as OutfitItemCategory };
                          setEditing({ ...editing, items: next });
                        }}
                        className="w-full border border-[#D8D1C5] bg-[#F5F2EC] px-2 py-1.5 text-xs"
                      >
                        {ITEM_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        placeholder="Item name *"
                        value={item.item_name}
                        onChange={(e) => {
                          const next = [...editing.items];
                          next[idx] = { ...next[idx], item_name: e.target.value };
                          setEditing({ ...editing, items: next });
                        }}
                        className="w-full border border-[#D8D1C5] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        placeholder="Styling note"
                        value={item.description}
                        onChange={(e) => {
                          const next = [...editing.items];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setEditing({ ...editing, items: next });
                        }}
                        className="w-full border border-[#D8D1C5] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-3">
                      <input
                        type="url"
                        placeholder="https:// external link (optional)"
                        value={item.external_url}
                        onChange={(e) => {
                          const next = [...editing.items];
                          next[idx] = { ...next[idx], external_url: e.target.value };
                          setEditing({ ...editing, items: next });
                        }}
                        className="w-full border border-[#D8D1C5] px-2 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            items: editing.items.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Remove styling piece"
                        className="p-1.5 text-[#6E2530]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#D8D1C5] pt-5">
              <EditorialButton
                type="button"
                variant="outline"
                disabled={saving}
                onClick={(e) => void handleSave(e, false)}
              >
                Save as Draft
              </EditorialButton>
              <EditorialButton
                type="button"
                variant="cherry"
                disabled={saving}
                onClick={(e) => void handleSave(e, true)}
              >
                {saving ? 'Saving…' : 'Publish Outfit'}
              </EditorialButton>
            </div>
          </form>
        )}

        {/* Search & Catalog Table */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter outfits by title, slug, silhouette, or aesthetic…"
              className="w-full max-w-md border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2 text-sm focus:border-[#171717] focus:outline-none"
            />
            <span className="font-mono text-xs text-[#63605B]">{filtered.length} outfits</span>
          </div>

          <div className="divide-y divide-[#D8D1C5] border border-[#D8D1C5] bg-[#F5F2EC]">
            {filtered.map((outfit) => (
              <div
                key={outfit.id}
                className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="w-12 shrink-0">
                    <EditorialImage src={outfit.cover_image} alt={outfit.title} aspect="2/3" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-editorial text-xl text-[#171717]">
                        {outfit.title}
                      </h3>
                      <span
                        className={clsx(
                          'px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]',
                          outfit.is_published
                            ? 'bg-[#171717] text-[#F5F2EC]'
                            : 'border border-[#D8D1C5] text-[#63605B]'
                        )}
                      >
                        {outfit.is_published ? 'Published' : 'Draft'}
                      </span>
                      {!outfit.cover_image && (
                        <span className="font-mono text-[10px] uppercase text-[#6E2530]">
                          No Cover
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#63605B]">
                      /outfit/{outfit.slug} · {outfit.aesthetic?.name || 'Unassigned'} · {outfit.season}
                      {outfit.silhouette ? ` · ${outfit.silhouette}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleQuickToggle(outfit, 'is_featured')}
                    title="Toggle Featured"
                    aria-label={`Toggle featured for ${outfit.title}`}
                    className={clsx(
                      'border p-2 transition-colors',
                      outfit.is_featured
                        ? 'border-[#6E2530] bg-[#6E2530] text-[#F5F2EC]'
                        : 'border-[#D8D1C5] text-[#63605B] hover:border-[#171717]'
                    )}
                  >
                    <Star className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickToggle(outfit, 'is_published')}
                    className="border border-[#D8D1C5] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] hover:border-[#171717]"
                  >
                    {outfit.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setStatusMsg('');
                      setEditing(outfitToDraft(outfit));
                    }}
                    className="border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] hover:bg-[#171717] hover:text-[#F5F2EC]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(outfit)}
                    aria-label={`Delete ${outfit.title}`}
                    className="border border-[#D8D1C5] p-2 text-[#6E2530] hover:border-[#6E2530]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Outfit Preview Modal */}
      {previewOpen && editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Outfit Editorial Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171717]/70 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-[#171717] bg-[#F5F2EC] p-6 sm:p-8">
            <div className="mb-6 flex items-center justify-between border-b border-[#D8D1C5] pb-4">
              <span className="editorial-label text-[#6E2530]">PRE-PUBLISH EDITORIAL PREVIEW</span>
              <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
              <EditorialImage src={editing.cover_image} alt={editing.title} aspect="2/3" />
              <div className="space-y-4">
                <p className="editorial-label text-[#63605B]">
                  {editing.season} · {editing.gender_presentation}
                  {editing.silhouette ? ` · ${editing.silhouette}` : ''}
                </p>
                <h2 className="font-editorial text-4xl text-[#171717]">
                  {editing.title || 'Untitled Outfit'}
                </h2>
                <p className="text-sm leading-relaxed text-[#30302E]">{editing.description}</p>
                {editing.items.length > 0 && (
                  <div className="space-y-2 border-t border-[#D8D1C5] pt-4">
                    <p className="editorial-label text-[#63605B]">STYLING BREAKDOWN</p>
                    {editing.items.map((it, idx) => (
                      <div key={idx} className="text-xs">
                        <span className="font-mono text-[#6E2530]">{it.item_category}:</span>{' '}
                        <span className="font-medium text-[#171717]">{it.item_name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
