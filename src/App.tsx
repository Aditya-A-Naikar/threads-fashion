import { lazy, Suspense } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/hooks/useAuth';
import { SavedOutfitsProvider } from '@/hooks/useSavedOutfits';
import { SiteSettingsProvider } from '@/hooks/useSiteSettings';
import { SiteLayout } from '@/components/layout/SiteLayout';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { PageLoader } from '@/components/ui/LoadingStates';
import { HomePage } from '@/pages/Home/HomePage';

// Lazy-load secondary public routes so initial Home payload stays minimal
const DiscoverPage = lazy(() =>
  import('@/pages/Discover/DiscoverPage').then((m) => ({ default: m.DiscoverPage }))
);
const OutfitDetailPage = lazy(() =>
  import('@/pages/OutfitDetail/OutfitDetailPage').then((m) => ({ default: m.OutfitDetailPage }))
);
const AestheticsPage = lazy(() =>
  import('@/pages/Aesthetics/AestheticsPage').then((m) => ({ default: m.AestheticsPage }))
);
const AestheticDetailPage = lazy(() =>
  import('@/pages/AestheticDetail/AestheticDetailPage').then((m) => ({ default: m.AestheticDetailPage }))
);
const CollectionsPage = lazy(() =>
  import('@/pages/Collections/CollectionsPage').then((m) => ({ default: m.CollectionsPage }))
);
const CollectionDetailPage = lazy(() =>
  import('@/pages/CollectionDetail/CollectionDetailPage').then((m) => ({ default: m.CollectionDetailPage }))
);
const SavedPage = lazy(() =>
  import('@/pages/Saved/SavedPage').then((m) => ({ default: m.SavedPage }))
);
const AboutPage = lazy(() =>
  import('@/pages/About/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('@/pages/Contact/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('@/pages/Legal/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('@/pages/Legal/LegalPages').then((m) => ({ default: m.TermsPage }))
);
const NotFoundPage = lazy(() =>
  import('@/pages/NotFound/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

// Lazy-load private Studio admin bundle so public visitors never download admin code
const StudioLoginPage = lazy(() =>
  import('@/pages/Studio/StudioLoginPage').then((m) => ({ default: m.StudioLoginPage }))
);
const StudioLayout = lazy(() =>
  import('@/pages/Studio/StudioLayout').then((m) => ({ default: m.StudioLayout }))
);
const StudioOverviewPage = lazy(() =>
  import('@/pages/Studio/StudioOverviewPage').then((m) => ({ default: m.StudioOverviewPage }))
);
const StudioOutfitsPage = lazy(() =>
  import('@/pages/Studio/StudioOutfitsPage').then((m) => ({ default: m.StudioOutfitsPage }))
);
const StudioAestheticsPage = lazy(() =>
  import('@/pages/Studio/StudioAestheticsPage').then((m) => ({ default: m.StudioAestheticsPage }))
);
const StudioCollectionsPage = lazy(() =>
  import('@/pages/Studio/StudioCollectionsPage').then((m) => ({ default: m.StudioCollectionsPage }))
);
const StudioMediaPage = lazy(() =>
  import('@/pages/Studio/StudioMediaPage').then((m) => ({ default: m.StudioMediaPage }))
);
const StudioInboxPage = lazy(() =>
  import('@/pages/Studio/StudioInboxPage').then((m) => ({ default: m.StudioInboxPage }))
);
const StudioSettingsPage = lazy(() =>
  import('@/pages/Studio/StudioSettingsPage').then((m) => ({ default: m.StudioSettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PublicShell() {
  return (
    <SiteLayout>
      <Outlet />
    </SiteLayout>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SiteSettingsProvider>
            <SavedOutfitsProvider>
              <BrowserRouter>
                <Suspense fallback={<PageLoader label="Loading page…" />}>
                  <Routes>
                    <Route element={<PublicShell />}>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/discover" element={<DiscoverPage />} />
                      <Route path="/outfit/:slug" element={<OutfitDetailPage />} />
                      <Route path="/aesthetics" element={<AestheticsPage />} />
                      <Route path="/aesthetics/:slug" element={<AestheticDetailPage />} />
                      <Route path="/collections" element={<CollectionsPage />} />
                      <Route path="/collections/:slug" element={<CollectionDetailPage />} />
                      <Route path="/saved" element={<SavedPage />} />
                      <Route path="/about" element={<AboutPage />} />
                      <Route path="/contact" element={<ContactPage />} />
                      <Route path="/privacy" element={<PrivacyPolicyPage />} />
                      <Route path="/terms" element={<TermsPage />} />
                      <Route path="*" element={<NotFoundPage />} />
                    </Route>

                    <Route path="/studio/login" element={<StudioLoginPage />} />
                    <Route path="/studio" element={<StudioLayout />}>
                      <Route index element={<StudioOverviewPage />} />
                      <Route path="outfits" element={<StudioOutfitsPage />} />
                      <Route path="aesthetics" element={<StudioAestheticsPage />} />
                      <Route path="collections" element={<StudioCollectionsPage />} />
                      <Route path="media" element={<StudioMediaPage />} />
                      <Route path="inbox" element={<StudioInboxPage />} />
                      <Route path="settings" element={<StudioSettingsPage />} />
                    </Route>
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </SavedOutfitsProvider>
          </SiteSettingsProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
