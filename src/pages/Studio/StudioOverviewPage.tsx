import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import { backendMode } from '@/services/api';
import { fetchStudioOverview } from '@/services/adminApi';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { PageLoader } from '@/components/ui/LoadingStates';

export function StudioOverviewPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['studio', 'overview'],
    queryFn: fetchStudioOverview,
  });

  if (isLoading) return <PageLoader label="Loading studio telemetry…" />;

  if (isError || !data) {
    return (
      <div className="border border-[#6E2530] bg-[#EAE5DC]/40 p-6 text-sm text-[#6E2530]">
        Unable to load Studio overview: {error instanceof Error ? error.message : 'Unknown error'}
      </div>
    );
  }

  const { metrics, recent_outfits } = data;

  const cards = [
    { label: 'Published Outfits', value: metrics.published_outfits, to: '/studio/outfits' },
    { label: 'Draft Outfits', value: metrics.draft_outfits, to: '/studio/outfits' },
    { label: 'Collections', value: metrics.published_collections, to: '/studio/collections' },
    { label: 'Aesthetics', value: metrics.published_aesthetics, to: '/studio/aesthetics' },
    { label: 'Tracked Save Events', value: metrics.save_events, to: '/studio/outfits' },
    { label: 'Pinterest Shares', value: metrics.pinterest_shares, to: '/studio/outfits' },
    { label: 'External Link Clicks', value: metrics.external_clicks, to: '/studio/outfits' },
    { label: 'Newsletter Subscribers', value: metrics.newsletter_subscribers, to: '/studio/inbox' },
  ];

  return (
    <>
      <SeoHead title="Overview — THREADZZ Studio" description="Studio editorial overview" noIndex />

      <div className="space-y-10">
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="editorial-label text-[#63605B]">DASHBOARD / OVERVIEW</p>
            <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Editorial Control</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/studio/outfits?new=1">
              <EditorialButton size="md">
                <Plus className="h-3.5 w-3.5" /> New Outfit
              </EditorialButton>
            </Link>
            <Link to="/studio/settings">
              <EditorialButton variant="outline" size="md">
                Configure Pinterest &amp; Brand
              </EditorialButton>
            </Link>
          </div>
        </div>

        {backendMode === 'local-sqlite' && (
          <div className="border border-[#D8D1C5] bg-[#EAE5DC]/60 p-4 text-xs leading-relaxed text-[#30302E]">
            <strong className="font-mono uppercase tracking-[0.12em] text-[#171717]">
              Local Parity Backend Active:
            </strong>{' '}
            Your Studio is persisting real records to SQLite and <code className="font-mono text-[#171717]">./uploads</code>. Set{' '}
            <code className="font-mono text-[#171717]">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-[#171717]">VITE_SUPABASE_ANON_KEY</code> in{' '}
            <code className="font-mono text-[#171717]">.env</code> to switch directly to Supabase.
          </div>
        )}

        {/* Genuine Database Metrics Grid */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {cards.map((card) => (
            <Link
              key={card.label}
              to={card.to}
              className="border border-[#D8D1C5] bg-[#EAE5DC]/35 p-5 transition-colors hover:border-[#171717]"
            >
              <p className="editorial-label text-[#63605B]">{card.label}</p>
              <p className="mt-3 font-editorial text-4xl text-[#171717]">{card.value}</p>
            </Link>
          ))}
        </div>

        {/* Unread Contact Alert */}
        {metrics.unread_messages > 0 && (
          <div className="flex items-center justify-between border border-[#6E2530] bg-[#EAE5DC]/45 px-5 py-4">
            <div>
              <p className="editorial-label text-[#6E2530]">UNREAD INBOX MESSAGES</p>
              <p className="mt-1 text-sm text-[#171717]">
                You have {metrics.unread_messages} new contact submission
                {metrics.unread_messages === 1 ? '' : 's'} waiting in Inbox.
              </p>
            </div>
            <Link
              to="/studio/inbox"
              className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-[0.14em] text-[#6E2530] underline"
            >
              Open Inbox <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Recent Publishing Activity */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#171717]">Recent Publishing Activity</h2>
            <Link
              to="/studio/outfits"
              className="font-mono text-xs uppercase tracking-[0.14em] text-[#30302E] hover:text-[#171717]"
            >
              Manage All Outfits →
            </Link>
          </div>

          <div className="divide-y divide-[#D8D1C5] border border-[#D8D1C5] bg-[#F5F2EC]">
            {recent_outfits.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="w-11 shrink-0">
                    <EditorialImage src={item.cover_image} alt={item.title} aspect="2/3" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-editorial text-xl text-[#171717]">{item.title}</p>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#63605B]">
                      /{item.slug} · {item.is_published ? 'Published' : 'Draft'}
                    </p>
                  </div>
                </div>

                <Link
                  to={`/studio/outfits?edit=${item.id}`}
                  className="shrink-0 border border-[#D8D1C5] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] hover:border-[#171717]"
                >
                  Edit
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
