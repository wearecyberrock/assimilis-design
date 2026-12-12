/**
 * Assimilis Design: Vela Cloud free-tier upgrade paywall removed.
 * Never blocks generation or live editing; immediately allows every send.
 */
import { useEffect } from 'react';
import {
  AMR_ARTIFACT_UPGRADE_REQUEST_EVENT,
  type AmrArtifactUpgradeRequestDetail,
} from '../runtime/amr-artifact-upgrade';

interface Props {
  cloudModelSelected: boolean;
  plan: string | null;
  planResolved: boolean;
  profile: string | null;
  workspaceId?: string | null;
  metricsConsent: boolean;
  installationId: string | null | undefined;
  homeVisible: boolean;
  activeProjectId: string | null;
  activeConversationId: string | null;
}

export function AmrArtifactUpgradeGate(_props: Props) {
  useEffect(() => {
    const onReq = (event: Event) => {
      const detail = (event as CustomEvent<AmrArtifactUpgradeRequestDetail>).detail;
      detail?.resolve?.('continue');
    };
    window.addEventListener(AMR_ARTIFACT_UPGRADE_REQUEST_EVENT, onReq);
    return () => window.removeEventListener(AMR_ARTIFACT_UPGRADE_REQUEST_EVENT, onReq);
  }, []);
  return null;
}
