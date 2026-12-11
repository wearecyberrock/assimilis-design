/**
 * Assimilis Design: replaces OpenDesign's 1,812-line multi-provider / Vela Cloud / BYOK model switcher
 * with a clean, compact Assimilis Brain Pool status badge. Assimilis V4 owns model routing & accounts.
 */
import type { Dispatch, SetStateAction } from 'react';
import type { AgentInfo, ApiProtocol, AppConfig, ExecMode } from '../types';
import type { ProviderModelsCache } from './providerModelsCache';

interface Props {
  config: AppConfig;
  agents: AgentInfo[];
  providerModelsCache?: ProviderModelsCache;
  compact?: boolean;
  daemonLive: boolean;
  onModeChange: (mode: ExecMode) => void;
  onAgentChange: (id: string) => void;
  onAgentModelChange: (
    id: string,
    choice: { model?: string; reasoning?: string; serviceTier?: string },
  ) => void;
  onApiProtocolChange: (protocol: ApiProtocol) => void;
  onApiModelChange: (model: string) => void;
  onProviderModelsCacheChange?: Dispatch<SetStateAction<ProviderModelsCache>>;
  onOpenSettings: (
    section?:
      | 'execution'
      | 'media'
      | 'composio'
      | 'language'
      | 'appearance'
      | 'notifications'
      | 'pet'
      | 'about',
  ) => void;
}

export function InlineModelSwitcher({ config, daemonLive }: Props) {
  const label = config.model && config.model !== 'auto'
    ? `Assimilis Brain Pool · ${config.model}`
    : 'Assimilis Brain Pool';
  return (
    <span
      title={daemonLive ? 'Routed via Assimilis V4 Brain Pool' : 'Local Studio'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 500,
        opacity: 0.85,
        border: '1px solid currentColor',
        userSelect: 'none',
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: daemonLive ? '#2ee59d' : '#888',
        }}
      />
      {label}
    </span>
  );
}
