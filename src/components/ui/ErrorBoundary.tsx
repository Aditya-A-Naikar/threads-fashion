import { Component, type ErrorInfo, type ReactNode } from 'react';
import { EditorialButton } from './EditorialButton';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F5F2EC] px-6 py-16 text-center text-[#171717]">
          <div className="max-w-md border border-[#D8D1C5] bg-[#EAE5DC]/45 p-8">
            <p className="editorial-label text-[#6E2530]">UNEXPECTED ERROR</p>
            <h1 className="mt-3 font-editorial text-4xl">Something interrupted this issue.</h1>
            <p className="mt-3 text-sm leading-relaxed text-[#30302E]">
              Reload the page or return to the archive home to keep browsing.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <EditorialButton onClick={() => window.location.reload()}>Reload Page</EditorialButton>
              <EditorialButton
                variant="outline"
                onClick={() => {
                  window.location.href = '/';
                }}
              >
                Go Home
              </EditorialButton>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
