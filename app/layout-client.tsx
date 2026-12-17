'use client';

import { ErrorBoundary } from '@/app/_components/ErrorBoundary';
import { ThemeProvider } from '@/app/_components/theme-provider';
import { AuthProvider } from '@/lib/auth-context';
import { ConsentBanner } from '@/app/_components/consent-banner';
import { Toaster } from 'sonner';
import { OnboardingProvider } from '@/app/_components/onboarding/onboarding-engine';
import { OnboardingContainer } from '@/app/_components/onboarding/onboarding-container';

export default function LayoutClient({ children, role }: { children: React.ReactNode; role?: string }) {
  void role;
  return (
    <ThemeProvider>
      <AuthProvider>
        <OnboardingProvider>
          <ErrorBoundary fallback={<div className="p-8 bg-red-50 border border-red-200 rounded-lg shadow-sm">Une erreur est survenue.</div>}>
            {children}
            {/* Collecte d'audience first-party : activée uniquement après consentement. */}
            <ConsentBanner />
            <Toaster position="bottom-right" />
            {/* Overlay du tutoriel d'onboarding interactif (spotlight + bulle) */}
            <OnboardingContainer />
          </ErrorBoundary>
        </OnboardingProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}