import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { fetchAdminCollections, saveAdminSettings, uploadAdminImage } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { EditorialImage } from '@/components/ui/EditorialImage';
import type { SiteSettings } from '@/types';

export function StudioSettingsPage() {
  const qc = useQueryClient();
  const { settings, refetch } = useSiteSettings();
  const [form, setForm] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<'hero_image' | 'about_image' | null>(null);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: collections = [] } = useQuery({
    queryKey: ['admin', 'collections'],
    queryFn: fetchAdminCollections,
  });

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    key: 'hero_image' | 'about_image'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingKey(key);
    try {
      const asset = await uploadAdminImage({
        file,
        bucket: 'supporting-media',
        alt_text: key === 'hero_image' ? 'Homepage hero photograph' : 'About page editorial image',
        associated_entity_type: 'site_settings',
      });
      setForm((prev) => ({ ...prev, [key]: asset.public_url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingKey(null);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedNotice('');
    setSaving(true);
    try {
      await saveAdminSettings(form);
      await qc.invalidateQueries({ queryKey: ['site-settings'] });
      refetch();
      setSavedNotice('Site settings saved and live across the storefront.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SeoHead title="Site Settings — THREADZZ Studio" description="Configure brand and Pinterest settings" noIndex />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-10">
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="editorial-label text-[#898680]">CONFIGURATION / BRAND &amp; PINTEREST</p>
            <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Website Settings</h1>
          </div>
          <EditorialButton type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save Settings'}
          </EditorialButton>
        </div>

        {error && <p className="border border-[#6E2530] p-3 font-mono text-xs text-[#6E2530]">{error}</p>}
        {savedNotice && <p className="border border-[#171717] p-3 font-mono text-xs text-[#171717]">{savedNotice}</p>}

        {/* Brand Identity */}
        <section className="space-y-4 border border-[#D8D1C5] bg-[#F5F2EC] p-6">
          <h2 className="font-editorial text-2xl text-[#171717]">Brand Identity &amp; Social Profiles</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="editorial-label block">Brand Name</label>
              <input
                type="text"
                value={form.brand_name || ''}
                onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="editorial-label block">Header Text Logo</label>
              <input
                type="text"
                value={form.logo_text || ''}
                onChange={(e) => setForm({ ...form, logo_text: e.target.value })}
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="editorial-label block">Tagline</label>
              <input
                type="text"
                value={form.tagline || ''}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="editorial-label block">Pinterest Profile URL</label>
              <input
                type="url"
                value={form.pinterest_url || ''}
                onChange={(e) => setForm({ ...form, pinterest_url: e.target.value })}
                placeholder="https://www.pinterest.com/yourhandle/"
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="editorial-label block">Instagram Profile URL (optional)</label>
              <input
                type="url"
                value={form.instagram_url || ''}
                onChange={(e) => setForm({ ...form, instagram_url: e.target.value })}
                placeholder="https://www.instagram.com/yourhandle/"
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="editorial-label block">Public Contact Email (optional)</label>
              <input
                type="email"
                value={form.contact_email || ''}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                placeholder="editorial@yourdomain.com"
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="editorial-label block">Website SEO Description</label>
            <textarea
              rows={2}
              value={form.website_description || ''}
              onChange={(e) => setForm({ ...form, website_description: e.target.value })}
              className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
            />
          </div>
        </section>

        {/* Homepage Hero & Featured Content */}
        <section className="space-y-4 border border-[#D8D1C5] bg-[#F5F2EC] p-6">
          <h2 className="font-editorial text-2xl text-[#171717]">Homepage Hero &amp; Featured Capsule</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-4 md:col-span-8">
              <div>
                <label className="editorial-label block">Hero Metadata Eyebrow</label>
                <input
                  type="text"
                  value={form.hero_metadata || ''}
                  onChange={(e) => setForm({ ...form, hero_metadata: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="editorial-label block">Hero Heading</label>
                <input
                  type="text"
                  value={form.hero_heading || ''}
                  onChange={(e) => setForm({ ...form, hero_heading: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="editorial-label block">Hero Supporting Copy</label>
                <textarea
                  rows={2}
                  value={form.hero_description || ''}
                  onChange={(e) => setForm({ ...form, hero_description: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="editorial-label block">Featured Homepage Collection</label>
                <select
                  value={form.featured_collection_slug || ''}
                  onChange={(e) => setForm({ ...form, featured_collection_slug: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
                >
                  <option value="">First published featured collection</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.slug}>{c.title}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 md:col-span-4">
              <label className="editorial-label block">Hero Portrait Image</label>
              <EditorialImage src={form.hero_image} alt="Hero image preview" aspect="2/3" />
              <label className="flex cursor-pointer items-center justify-center gap-2 border border-[#171717] px-3 py-2 font-mono text-[10px] uppercase">
                <Upload className="h-3.5 w-3.5" />
                {uploadingKey === 'hero_image' ? 'Uploading…' : 'Upload Hero Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleImageUpload(e, 'hero_image')}
                />
              </label>
            </div>
          </div>
        </section>

        {/* About Page Copy */}
        <section className="space-y-4 border border-[#D8D1C5] bg-[#F5F2EC] p-6">
          <h2 className="font-editorial text-2xl text-[#171717]">About Page Editorial Story</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-4 md:col-span-8">
              <div>
                <label className="editorial-label block">About Heading</label>
                <input
                  type="text"
                  value={form.about_heading || ''}
                  onChange={(e) => setForm({ ...form, about_heading: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="editorial-label block">About Intro</label>
                <textarea
                  rows={3}
                  value={form.about_intro || ''}
                  onChange={(e) => setForm({ ...form, about_intro: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="editorial-label block">About Body Story</label>
                <textarea
                  rows={4}
                  value={form.about_story || ''}
                  onChange={(e) => setForm({ ...form, about_story: e.target.value })}
                  className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="space-y-2 md:col-span-4">
              <label className="editorial-label block">About Page Photograph</label>
              <EditorialImage src={form.about_image} alt="About image preview" aspect="2/3" />
              <label className="flex cursor-pointer items-center justify-center gap-2 border border-[#171717] px-3 py-2 font-mono text-[10px] uppercase">
                <Upload className="h-3.5 w-3.5" />
                {uploadingKey === 'about_image' ? 'Uploading…' : 'Upload About Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleImageUpload(e, 'about_image')}
                />
              </label>
            </div>
          </div>
        </section>

        {/* Footer & Newsletter */}
        <section className="space-y-4 border border-[#D8D1C5] bg-[#F5F2EC] p-6">
          <h2 className="font-editorial text-2xl text-[#171717]">Footer &amp; Newsletter Dispatch</h2>
          <div>
            <label className="editorial-label block">Footer Brand Summary</label>
            <textarea
              rows={2}
              value={form.footer_description || ''}
              onChange={(e) => setForm({ ...form, footer_description: e.target.value })}
              className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="editorial-label block">Newsletter Heading</label>
              <input
                type="text"
                value={form.newsletter_heading || ''}
                onChange={(e) => setForm({ ...form, newsletter_heading: e.target.value })}
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="editorial-label block">Newsletter Description</label>
              <input
                type="text"
                value={form.newsletter_description || ''}
                onChange={(e) => setForm({ ...form, newsletter_description: e.target.value })}
                className="mt-1 w-full border border-[#D8D1C5] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <EditorialButton type="submit" size="lg" disabled={saving}>
            {saving ? 'Saving…' : 'Save All Settings'}
          </EditorialButton>
        </div>
      </form>
    </>
  );
}
