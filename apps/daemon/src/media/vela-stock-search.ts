/**
 * Assimilis Design: external Vela Cloud stock-search CLI removed (local-first; zero cloud login required).
 */
import type { StockProvider, StockSearchAttempt, StockSlot } from '@open-design/contracts';

export type StockSearchCandidate = {
  id: string;
  status: 'ok' | 'not_found' | 'error' | 'budget_exceeded';
  provider?: StockProvider;
  downloadUrl?: string;
  alt?: string;
  author?: string;
  authorUrl?: string;
  sourceUrl?: string;
  license?: string;
  error?: string;
  attempts: StockSearchAttempt[];
};
export type VelaStockSearchInput = {
  slots: StockSlot[];
  requestTimeoutMs: number;
  budgetMs: number;
  concurrency: number;
  workspaceId?: string;
};
export type StockSearchServiceReport = { providers: StockProvider[]; slots: StockSearchCandidate[] };

export async function searchVelaStockPhotos(
  input: VelaStockSearchInput,
): Promise<StockSearchServiceReport> {
  return {
    providers: [],
    slots: input.slots.map((slot) => ({
      id: slot.id,
      status: 'not_found',
      attempts: [],
    })),
  };
}
