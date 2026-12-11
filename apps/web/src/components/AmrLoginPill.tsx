/**
 * Assimilis Design: standalone Vela/AMR cloud login is removed.
 * Assimilis V4 owns authentication and model accounts; Assimilis Design runs local-first with zero login wall.
 */
import type { VelaLoginStatus } from '../providers/daemon';
import type { IconName } from './Icon';

export type AmrAccountControlStatus =
  | 'signed-out'
  | 'signing-in'
  | 'canceled'
  | 'signed-in'
  | 'error';

export interface AmrAccountControlProps {
  workspaceId?: string | null;
  className?: string;
  hideSignedOutStatus?: boolean;
  hideSignedInStatus?: boolean;
  initialStatus?: VelaLoginStatus | null;
  skipInitialRefresh?: boolean;
  signInLabel?: string;
  signInIcon?: IconName;
  amrEntrySourceDetail?: unknown;
  metricsConsent?: boolean;
  installationId?: string | null;
  showActivationDetails?: boolean;
  revealPendingCancelAction?: boolean;
  showConsoleAction?: boolean;
  iconOnlySignOut?: boolean;
  onSignInStarted?: () => void;
  onStatusChange?: (status: VelaLoginStatus | null) => void;
  onSignedOut?: () => void | Promise<void>;
}

export function closeAmrActivationWindowBestEffort(): boolean {
  return false;
}

export function AmrAccountControl(_props: AmrAccountControlProps) {
  return null;
}

export function AmrLoginPill(_props: AmrAccountControlProps) {
  return null;
}
