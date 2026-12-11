/**
 * Assimilis Design: in-chat SaaS balance / upgrade card removed (Assimilis Brain Pool manages accounts).
 */
import type { ReactElement } from 'react';

export interface UpgradeCardProps {
  balanceUsd: number;
  concurrencyAudience?: 'owner' | 'member';
  onUpgrade?: () => void;
  pausedAudience?: 'owner' | 'member';
}

export function UpgradeCard(_props: UpgradeCardProps): ReactElement | null {
  return null;
}
