import type { ReactNode } from 'react';
import { getServerSession } from "@/lib/auth-session";
import { OnboardingRepository } from '@/lib/repositories/onboarding.repository';
import { OnboardingScreen } from './OnboardingScreen';

interface OnboardingWrapperProps {
  appId: string;
  appName: string;
  description?: string;
  children: ReactNode;
}

export async function OnboardingWrapper({ appId, appName, description, children }: OnboardingWrapperProps) {
  const session = await getServerSession();
  
  if (!session?.user?.id) {
    return <>{children}</>;
  }

  const hasOnboarded = await OnboardingRepository.hasOnboarded(session.user.id, appId);

  if (hasOnboarded) {
    return <>{children}</>;
  }

  return (
    <OnboardingScreen appId={appId} appName={appName} description={description} />
  );
}
