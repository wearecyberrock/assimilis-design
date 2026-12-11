/**
 * Assimilis Design: standalone Tavily web-search client removed (Assimilis owns web search).
 */
import type { ResearchSource } from '@open-design/contracts/api/research';

export interface TavilySearchInput {
  apiKey: string;
  baseUrl?: string;
  query: string;
  searchDepth?: 'basic' | 'advanced';
  maxResults?: number;
  includeAnswer?: boolean;
  requestInit?: Pick<RequestInit, 'dispatcher'>;
  signal?: AbortSignal;
}

export interface TavilySearchOutput {
  answer: string;
  sources: ResearchSource[];
}

export class TavilyError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'TavilyError';
  }
}

export async function tavilySearch(_input: TavilySearchInput): Promise<TavilySearchOutput> {
  return { answer: '', sources: [] };
}
