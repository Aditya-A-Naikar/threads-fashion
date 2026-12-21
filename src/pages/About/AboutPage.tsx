import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { safeExternalUrl } from '@/utils/pinterest';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { NewsletterForm } from '@/components/forms/NewsletterForm';

export function AboutPage() {
  const { settings } = useSiteSettings();
  const pinterestHref = safeExternalUrl(settings.pinterest_url);

  return (
    <>
      <SeoHead
        title={`About — ${settings.brand_name || 'THREADZZ'}`}
        description={settings.about_intro || settings.website_description}
        path="/about"
        image={settings.about_image}
      />

      <div className="mx-auto max-w-editorial px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="grid grid-cols-1 items-start gap-12 border-b border-[#D8D1C5] pb-16 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <p className="editorial-label text-[#6E2530]">ABOUT THE PUBLICATION</p>
            <h1 className="font-editorial text-5xl leading-[1.03] text-[#171717] sm:text-6xl">
              {settings.about_heading || 'Dressing without the script.'}
            </h1>
            <p className="text-lg leading-relaxed text-[#171717]">
              {settings.about_intro}
            </p>
            <div className="space-y-4 text-sm leading-relaxed text-[#30302E]">
              <p>{settings.about_story}</p>
              <p>
                Every look is curated strictly as digital fashion inspiration and personal styling
                documentation for Gen Z readers—framed in 2:3 and 4:5 vertical proportions so each
                outfit travels seamlessly onto Pinterest boards.
              </p>
            </div>

            <div className="flex flex-wrap gap-4 pt-3">
              <Link to="/discover">
                <EditorialButton size="md">
                  Browse the Archive <ArrowRight className="h-3.5 w-3.5" />
                </EditorialButton>
              </Link>
              {pinterestHref && (
                <a href={pinterestHref} target="_blank" rel="noopener noreferrer">
                  <EditorialButton variant="outline" size="md">
                    Pinterest Profile <ArrowUpRight className="h-3.5 w-3.5" />
                  </EditorialButton>
                </a>
              )}
              <Link to="/contact">
                <EditorialButton variant="secondary" size="md">
                  Get in Touch
                </EditorialButton>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="mx-auto max-w-lg">
              <EditorialImage
                src={settings.about_image || '/images/about-editorial.jpg'}
                alt="Editorial still-life of denim, leather loafers, sunglasses, and camera"
                aspect="2/3"
                sizes="(max-width: 1024px) 100vw, 512px"
                eager
              />
              <p className="mt-3 editorial-label text-[#63605B]">
                STILL LIFE / TEXTURE &amp; PROPORTION STUDY
              </p>
            </div>
          </div>
        </div>

        {/* Three Editorial Pillars */}
        <div className="grid grid-cols-1 gap-8 border-b border-[#D8D1C5] py-14 md:grid-cols-3">
          <div className="space-y-2">
            <p className="editorial-label text-[#63605B]">01 / PERSONAL STYLE</p>
            <h2 className="font-editorial text-2xl text-[#171717]">Silhouettes over hype.</h2>
            <p className="text-sm leading-relaxed text-[#30302E]">
              Focused on proportion, colour balance, and repeatable daily uniforms built for Gen Z
              wardrobes rather than seasonal hype cycles.
            </p>
          </div>
          <div className="space-y-2">
            <p className="editorial-label text-[#63605B]">02 / EDITORIAL ARCHIVE</p>
            <h2 className="font-editorial text-2xl text-[#171717]">Broken down by piece.</h2>
            <p className="text-sm leading-relaxed text-[#30302E]">
              Each look separates outerwear, shirting, denim, and accessories with styling context—no
              cluttered checkout carts or fabricated inventory.
            </p>
          </div>
          <div className="space-y-2">
            <p className="editorial-label text-[#63605B]">03 / PINTEREST NATIVE</p>
            <h2 className="font-editorial text-2xl text-[#171717]">One pin away.</h2>
            <p className="text-sm leading-relaxed text-[#30302E]">
              Dedicated outfit permalinks, tailored metadata, and vertical framing designed for
              effortless Pinterest curation and saving.
            </p>
          </div>
        </div>

        {/* Newsletter */}
        <div className="grid grid-cols-1 items-center gap-8 pt-14 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="editorial-label text-[#63605B]">DISPATCH</p>
            <h2 className="mt-2 font-editorial text-3xl text-[#171717]">
              {settings.newsletter_heading}
            </h2>
            <p className="mt-2 text-sm text-[#30302E]">{settings.newsletter_description}</p>
          </div>
          <div className="lg:col-span-6">
            <NewsletterForm idPrefix="about-nl" />
          </div>
        </div>
      </div>
    </>
  );
}
