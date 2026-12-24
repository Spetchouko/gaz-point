'use client';

import { usePathname } from "next/navigation";
import { ErrorBoundary } from '@/app/_components/ErrorBoundary';
import { ThemeProvider } from '@/app/_components/theme-provider';
import { AuthProvider } from '@/lib/auth-context';
import { ConsentBanner } from '@/app/_components/consent-banner';
import { Toaster } from 'sonner';
import { OnboardingProvider } from '@/app/_components/onboarding/onboarding-engine';
import { OnboardingWelcomePresenter } from '@/app/_components/onboarding/onboarding-welcome-presenter';
import { OnboardingFloatButton } from '@/app/_components/onboarding/onboarding-float-button';

export default function LayoutClient({ children, role }: { children: React.ReactNode; role?: string }) {
  void role;
  const pathname = usePathname();
  const isDashboard = pathname.startsWith('/dashboard');
  return (
    <ThemeProvider>
      <AuthProvider>
        <OnboardingProvider>
          <ErrorBoundary fallback={<div className="p-8 bg-red-50 border border-red-200 rounded-lg shadow-sm">Une erreur est survenue.</div>}>
            {children}
            {/* Collecte d'audience first-party : activée uniquement après consentement. */}
            <ConsentBanner />
            <Toaster position="bottom-right" />
            {/* Présentation de bienvenue de l'onboarding — public uniquement (les dashboards gèrent leur propre présentateur via DashboardShell) */}
            {!isDashboard && <OnboardingWelcomePresenter />}
            {/* Bouton flottant Guide GazPoints (site public uniquement — les dashboards gèrent leur propre bouton via DashboardShell) */}
            {!isDashboard && <OnboardingFloatButton pathId="public" />}
          </ErrorBoundary>
        </OnboardingProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}