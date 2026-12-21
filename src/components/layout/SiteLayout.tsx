import type { ReactNode } from 'react';
import { Header } from '@/components/navigation/Header';
import { Footer } from '@/components/layout/Footer';

export function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F2EC] text-[#171717]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#171717] focus:px-4 focus:py-2 focus:text-xs focus:text-[#F5F2EC]"
      >
        Skip to content
      </a>
      <Header />
      <main id="main-content" className="min-h-screen flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}
