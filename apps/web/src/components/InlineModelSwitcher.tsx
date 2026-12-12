/**
 * Assimilis Design: replaces OpenDesign's 1,812-line multi-provider / Vela Cloud / BYOK model switcher
 * with a compact badge that names what will really run the design: the local agent (Codex, Claude Code,
 * Antigravity...) and its model, or Assimilis models through OpenCode in API mode. Click it to change the route in
 * Settings.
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

export function InlineModelSwitcher({ config, agents, daemonLive, onOpenSettings }: Props) {
  let label: string;
  if (config.mode === 'daemon') {
    const agent = agents.find((a) => a.id === config.agentId);
    const model = config.agentId ? config.agentModels?.[config.agentId]?.model : undefined;
    label = agent ? `${agent.name}${model ? ` · ${model}` : ''}` : 'Pick an agent';
  } else {
    label = `Assimilis models${config.model ? ` · ${config.model}` : ''}`;
  }
  return (
    <button
      type="button"
      onClick={() => onOpenSettings('execution')}
      title={daemonLive ? `Runs on ${label}. Click to change it in Settings.` : 'The design daemon is not reachable'}
      style={{
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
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
    </button>
  );
}
