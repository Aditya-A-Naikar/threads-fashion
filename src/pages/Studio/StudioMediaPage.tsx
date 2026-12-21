import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  deleteAdminMedia,
  fetchAdminMedia,
  updateAdminMediaAlt,
  uploadAdminImage,
} from '@/services/adminApi';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { PageLoader } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';
import type { MediaAsset } from '@/types';

const BUCKETS: MediaAsset['bucket_name'][] = [
  'outfit-covers',
  'outfit-gallery',
  'aesthetic-covers',
  'collection-covers',
  'supporting-media',
];

export function StudioMediaPage() {
  const qc = useQueryClient();
  const [bucket, setBucket] = useState<MediaAsset['bucket_name']>('outfit-covers');
  const [altText, setAltText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const { data: assets = [], isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['admin', 'media'],
    queryFn: fetchAdminMedia,
  });

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError('');
    setUploading(true);
    try {
      for (const file of files) {
        await uploadAdminImage({
          file,
          bucket,
          alt_text: altText.trim() || file.name,
        });
      }
      setAltText('');
      void qc.invalidateQueries({ queryKey: ['admin', 'media'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleReplace = async (asset: MediaAsset, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !window.confirm(
        'Replacing uploads a new URL and deletes the old file. Any outfits/collections referencing the old URL must be updated. Continue?'
      )
    ) {
      e.target.value = '';
      return;
    }
    setError('');
    setReplacingId(asset.id);
    try {
      await uploadAdminImage({
        file,
        bucket: asset.bucket_name,
        alt_text: asset.alt_text || file.name,
        associated_entity_type: asset.associated_entity_type,
        associated_entity_id: asset.associated_entity_id,
      });
      await deleteAdminMedia(asset);
      void qc.invalidateQueries({ queryKey: ['admin', 'media'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replace failed');
    } finally {
      setReplacingId(null);
      e.target.value = '';
    }
  };

  const handleCopy = async (asset: MediaAsset) => {
    try {
      await navigator.clipboard.writeText(asset.public_url);
      setCopiedId(asset.id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard denial
    }
  };

  const handleDelete = async (asset: MediaAsset) => {
    if (!window.confirm('Delete this image file permanently from storage?')) return;
    try {
      await deleteAdminMedia(asset);
      void qc.invalidateQueries({ queryKey: ['admin', 'media'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  if (isLoading) return <PageLoader label="Loading media storage…" />;

  if (isError) {
    return (
      <div className="border border-[#6E2530] bg-[#EAE5DC]/45 p-6 text-sm text-[#6E2530]">
        <p>Unable to load media library: {loadError instanceof Error ? loadError.message : 'Unknown error'}</p>
        <button type="button" onClick={() => void refetch()} className="mt-3 font-mono text-xs underline">
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      <SeoHead title="Media Library — THREADZZ Studio" description="Manage uploaded editorial images" noIndex />

      <div className="space-y-8">
        <div className="border-b border-[#D8D1C5] pb-6">
          <p className="editorial-label text-[#63605B]">STORAGE / MEDIA LIBRARY</p>
          <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Uploaded Fashion Assets</h1>
          <p className="mt-2 text-xs text-[#30302E]">
            Supports JPEG, PNG, and WebP up to 10 MB per file. Every upload is verified for type and signature.
          </p>
        </div>

        {/* Upload Bar */}
        <div className="grid grid-cols-1 gap-4 border border-[#D8D1C5] bg-[#EAE5DC]/40 p-5 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <label htmlFor="media-target-bucket" className="editorial-label block">Target Bucket</label>
            <select
              id="media-target-bucket"
              value={bucket}
              onChange={(e) => setBucket(e.target.value as MediaAsset['bucket_name'])}
              className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
            >
              {BUCKETS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="media-default-alt" className="editorial-label block">Default Alt Text</label>
            <input
              id="media-default-alt"
              type="text"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Descriptive garment & framing alt text"
              className="mt-1 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-end sm:col-span-4">
            <label className="flex w-full cursor-pointer items-center justify-center gap-2 bg-[#171717] px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#F5F2EC] hover:bg-[#30302E]">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : 'Upload Images'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => void handleUpload(e)}
                disabled={uploading}
              />
            </label>
          </div>
        </div>

        {error && <p className="border border-[#6E2530] p-3 font-mono text-xs text-[#6E2530]">{error}</p>}

        {assets.length === 0 ? (
          <EmptyState
            label="STORAGE EMPTY"
            title="No custom media uploaded yet."
            description="Upload outfit covers, gallery frames, or collection imagery above to manage them here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {assets.map((asset) => {
              const fileName = asset.storage_path.split('/').pop() || asset.storage_path;
              return (
                <div key={asset.id} className="space-y-3 border border-[#D8D1C5] bg-[#F5F2EC] p-3">
                  <EditorialImage src={asset.public_url} alt={asset.alt_text || 'Uploaded asset'} aspect="3/4" />
                  <div className="space-y-0.5 font-mono text-[10px] text-[#63605B]">
                    <p className="truncate text-[#171717]">{fileName}</p>
                    <div className="flex items-center justify-between">
                      <span>{asset.bucket_name} · {asset.associated_entity_type}</span>
                      <span>{Math.round(asset.file_size / 1024)} KB</span>
                    </div>
                    <p>Uploaded {new Date(asset.created_at).toLocaleDateString()}</p>
                  </div>
                  <input
                    type="text"
                    defaultValue={asset.alt_text}
                    onBlur={(e) => {
                      if (e.target.value !== asset.alt_text) {
                        setError('');
                        void updateAdminMediaAlt(asset.id, e.target.value)
                          .then(() => qc.invalidateQueries({ queryKey: ['admin', 'media'] }))
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : 'Unable to save alt text')
                          );
                      }
                    }}
                    aria-label="Edit image alt text"
                    placeholder="Edit alt text (saves on blur)"
                    className="w-full border border-[#D8D1C5] px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(asset)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#171717]"
                    >
                      {copiedId === asset.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedId === asset.id ? 'Copied' : 'Copy URL'}
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#30302E] hover:text-[#171717]">
                      <RefreshCw className="h-3 w-3" />
                      {replacingId === asset.id ? 'Replacing…' : 'Replace'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => void handleReplace(asset, e)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleDelete(asset)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#6E2530]"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
