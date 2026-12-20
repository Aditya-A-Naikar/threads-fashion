import { useNavigate } from 'react-router-dom';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EmptyState } from '@/components/ui/EmptyState';

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <>
      <SeoHead
        title="Page Not Found — THREADZZ"
        description="The requested page could not be located in the THREADZZ archive."
        noIndex
      />
      <div className="mx-auto max-w-editorial px-4 py-20 sm:px-6 lg:px-10">
        <EmptyState
          label="404 / NOT FOUND"
          title="This page isn’t in the issue."
          description="Check the URL or return to the main editorial archive."
          actionLabel="Return to Discover"
          onAction={() => navigate('/discover')}
        />
      </div>
    </>
  );
}
