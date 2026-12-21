import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload, X } from 'lucide-react';
import { clsx } from 'clsx';
import {
  deleteAdminAesthetic,
  fetchAdminAesthetics,
  patchAdminAestheticFlags,
  saveAdminAesthetic,
  uploadAdminImage,
} from '@/services/adminApi';
import { slugify } from '@/utils/slugify';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { PageLoader } from '@/components/ui/LoadingStates';
import type { Aesthetic } from '@/types';

interface AestheticForm {
  id?: string;
  name: string;
  slug: string;
  description: string;
  cover_image: string;
  tags_text: string;
  display_order: number;
  is_published: boolean;
}

export function StudioAestheticsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<AestheticForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const { data: aesthetics = [], isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['admin', 'aesthetics'],
    queryFn: fetchAdminAesthetics,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin'] });
    void qc.invalidateQueries({ queryKey: ['aesthetics'] });
    void qc.invalidateQueries({ queryKey: ['aesthetic'] });
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    setError('');
    try {
      const asset = await uploadAdminImage({
        file,
        bucket: 'aesthetic-covers',
        alt_text: editing.name || file.name,
        associated_entity_type: 'aesthetic',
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
    const cleanSlug = slugify(editing.slug || editing.name);
    if (!editing.name.trim() || !cleanSlug) {
      setError('Name and URL slug are required.');
      return;
    }
    if (aesthetics.some((a) => a.slug === cleanSlug && a.id !== editing.id)) {
      setError(`Slug "${cleanSlug}" already exists on another aesthetic.`);
      return;
    }
    if (editing.is_published && !editing.cover_image.trim()) {
      setError('A cover photograph is required before publishing an aesthetic.');
      return;
    }
    setSaving(true);
    try {
      await saveAdminAesthetic(
        {
          name: editing.name.trim(),
          slug: cleanSlug,
          description: editing.description.trim(),
          cover_image: editing.cover_image.trim(),
          tags: editing.tags_text
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
          display_order: editing.display_order,
          is_published: editing.is_published,
        },
        editing.id
      );
      setEditing(null);
      setNotice('Aesthetic saved.');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save aesthetic');
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= aesthetics.length) return;
    const current = aesthetics[index];
    const swapWith = aesthetics[target];
    try {
      await Promise.all([
        saveAdminAesthetic({ ...current, display_order: swapWith.display_order }, current.id),
        saveAdminAesthetic({ ...swapWith, display_order: current.display_order }, swapWith.id),
      ]);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed');
    }
  };

  const handleDelete = async (aes: Aesthetic) => {
    if (!window.confirm(`Delete aesthetic "${aes.name}"? Linked outfits will remain unassigned.`)) return;
    try {
      await deleteAdminAesthetic(aes.id);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  if (isLoading) return <PageLoader label="Loading aesthetics…" />;

  if (isError) {
    return (
      <div className="border border-[#6E2530] bg-[#EAE5DC]/45 p-6 text-sm text-[#6E2530]">
        <p>Unable to load aesthetics: {loadError instanceof Error ? loadError.message : 'Unknown error'}</p>
        <button type="button" onClick={() => void refetch()} className="mt-3 font-mono text-xs underline">
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      <SeoHead title="Aesthetics — THREADZZ Studio" description="Manage aesthetics" noIndex />

      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="editorial-label text-[#63605B]">CONTENT / AESTHETICS</p>
            <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Aesthetic Directory</h1>
          </div>
          <EditorialButton
            onClick={() =>
              setEditing({
                name: '',
                slug: '',
                description: '',
                cover_image: '',
                tags_text: '',
                display_order: aesthetics.length + 1,
                is_published: true,
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> New Aesthetic
          </EditorialButton>
        </div>

        {error && <p className="border border-[#6E2530] p-3 font-mono text-xs text-[#6E2530]">{error}</p>}
        {notice && <p className="border border-[#171717] p-3 font-mono text-xs text-[#171717]">{notice}</p>}

        {editing && (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5 border border-[#171717] bg-[#EAE5DC]/40 p-6">
            <div className="flex items-center justify-between border-b border-[#D8D1C5] pb-3">
              <h2 className="font-editorial text-2xl">{editing.id ? `Edit ${editing.name}` : 'Create Aesthetic'}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close aesthetic form">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="aesthetic-name" className="editorial-label block">Name *</label>
                    <input
                      id="aesthetic-name"
                      type="text"
                      required
                      value={editing.name}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          name: e.target.value,
                          slug: editing.id ? editing.slug : slugify(e.target.value),
                        })
                      }
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="aesthetic-slug" className="editorial-label block">Slug *</label>
                    <input
                      id="aesthetic-slug"
                      type="text"
                      required
                      value={editing.slug}
                      onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="aesthetic-description" className="editorial-label block">Editorial Description</label>
                  <textarea
                    id="aesthetic-description"
                    rows={3}
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="aesthetic-tags" className="editorial-label block">Tags (comma-separated)</label>
                    <input
                      id="aesthetic-tags"
                      type="text"
                      value={editing.tags_text}
                      onChange={(e) => setEditing({ ...editing, tags_text: e.target.value })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="aesthetic-order" className="editorial-label block">Display Order</label>
                    <input
                      id="aesthetic-order"
                      type="number"
                      value={editing.display_order}
                      onChange={(e) => setEditing({ ...editing, display_order: Number(e.target.value) || 0 })}
                      className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={editing.is_published}
                    onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })}
                    className="accent-[#6E2530]"
                  />
                  Published on public aesthetics directory
                </label>
              </div>

              <div className="space-y-3 md:col-span-4">
                <EditorialImage src={editing.cover_image} alt={editing.name} aspect="2/3" />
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
                  aria-label="Aesthetic cover image URL"
                  value={editing.cover_image}
                  onChange={(e) => setEditing({ ...editing, cover_image: e.target.value })}
                  placeholder="/images/..."
                  className="w-full border border-[#D8D1C5] bg-[#F5F2EC] px-2.5 py-1.5 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-[#D8D1C5] pt-4">
              <EditorialButton type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Aesthetic'}
              </EditorialButton>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#D8D1C5] border border-[#D8D1C5] bg-[#F5F2EC]">
          {aesthetics.map((aes, idx) => (
            <div key={aes.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-4">
                <span className="font-mono text-xs text-[#63605B] w-6">{String(idx + 1).padStart(2, '0')}</span>
                <div className="w-12 shrink-0">
                  <EditorialImage src={aes.cover_image} alt={aes.name} aspect="2/3" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-editorial text-xl text-[#171717]">{aes.name}</h3>
                    <span
                      className={clsx(
                        'px-2 py-0.5 font-mono text-[10px] uppercase',
                        aes.is_published ? 'bg-[#171717] text-[#F5F2EC]' : 'border border-[#D8D1C5] text-[#63605B]'
                      )}
                    >
                      {aes.is_published ? 'Published' : 'Hidden'}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#30302E]">{aes.description}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleReorder(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${aes.name} up`}
                  className="border border-[#D8D1C5] p-1.5 disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleReorder(idx, 1)}
                  disabled={idx === aesthetics.length - 1}
                  aria-label={`Move ${aes.name} down`}
                  className="border border-[#D8D1C5] p-1.5 disabled:opacity-35"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    if (!aes.is_published && !aes.cover_image.trim()) {
                      setError(`Add a cover photograph before publishing "${aes.name}".`);
                      return;
                    }
                    void patchAdminAestheticFlags(aes, { is_published: !aes.is_published })
                      .then(refresh)
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : 'Unable to update aesthetic status')
                      );
                  }}
                  className="border border-[#D8D1C5] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em]"
                >
                  {aes.is_published ? 'Unpublish' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: aes.id,
                      name: aes.name,
                      slug: aes.slug,
                      description: aes.description,
                      cover_image: aes.cover_image,
                      tags_text: aes.tags.join(', '),
                      display_order: aes.display_order,
                      is_published: aes.is_published,
                    })
                  }
                  className="border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(aes)}
                  aria-label={`Delete ${aes.name}`}
                  className="border border-[#D8D1C5] p-1.5 text-[#6E2530]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
