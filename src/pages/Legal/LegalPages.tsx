import { Link } from 'react-router-dom';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';

export function PrivacyPolicyPage() {
  const { settings } = useSiteSettings();
  const brand = settings.brand_name || 'THREADZZ';

  return (
    <>
      <SeoHead
        title={`Privacy Policy — ${brand}`}
        description={`Privacy practices for ${brand} digital fashion editorial platform.`}
        path="/privacy"
      />
      <article className="mx-auto max-w-3xl space-y-6 px-4 py-14 sm:px-6">
        <p className="editorial-label text-[#63605B]">LEGAL / PRIVACY POLICY</p>
        <h1 className="font-editorial text-5xl text-[#171717]">Privacy Policy</h1>
        <div className="space-y-4 text-sm leading-relaxed text-[#30302E]">
          <p>
            {brand} is a digital fashion editorial and outfit inspiration platform. Browsing the
            archive and saving outfits to your browser moodboard does not require registration.
          </p>
          <p>
            <strong>Saved Outfits:</strong> When you save an outfit without signing in, the
            outfit identifier is stored locally in your browser&apos;s <code className="font-mono text-xs">localStorage</code>.
          </p>
          <p>
            <strong>Newsletter &amp; Contact:</strong> Email addresses submitted to the dispatch form
            or contact inbox are stored securely for editorial communication and are never sold or
            exposed publicly.
          </p>
          <p>
            <strong>Aggregate Analytics:</strong> Anonymous outfit views, saves, and Pinterest share
            clicks are recorded without collecting sensitive personal identifiers.
          </p>
        </div>
        <Link to="/" className="inline-block font-mono text-xs uppercase tracking-[0.14em] underline">
          Return Home
        </Link>
      </article>
    </>
  );
}

export function TermsPage() {
  const { settings } = useSiteSettings();
  const brand = settings.brand_name || 'THREADZZ';

  return (
    <>
      <SeoHead
        title={`Terms of Use — ${brand}`}
        description={`Terms of use for ${brand} outfit editorial archive.`}
        path="/terms"
      />
      <article className="mx-auto max-w-3xl space-y-6 px-4 py-14 sm:px-6">
        <p className="editorial-label text-[#63605B]">LEGAL / TERMS OF USE</p>
        <h1 className="font-editorial text-5xl text-[#171717]">Terms of Use</h1>
        <div className="space-y-4 text-sm leading-relaxed text-[#30302E]">
          <p>
            {brand} operates solely as a digital fashion inspiration archive. The platform does
            not sell inventory, process payments, or operate retail storefronts.
          </p>
          <p>
            External reference links added by editors point to third-party sites governed by their
            own terms and policies.
          </p>
          <p>
            All curated editorial copy, visual arrangements, and branding remain the property of{' '}
            {brand} unless otherwise attributed.
          </p>
        </div>
        <Link to="/" className="inline-block font-mono text-xs uppercase tracking-[0.14em] underline">
          Return Home
        </Link>
      </article>
    </>
  );
}
