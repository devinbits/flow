export type RuleSource = 'studio' | 'code' | 'scenario';

export interface Rule {
  id: string;
  endpointId: string;
  enabled: boolean;
  priority: number;
  source: RuleSource;
  description?: string;
  match?: Record<string, unknown>;
  respond?: {
    status?: number;
    headers?: Record<string, string>;
    body?: unknown;
  };
  capture?: Record<string, string>;
  delayMs?: number;
  error?: {
    status: number;
    body?: unknown;
  };
  chainWithCode?: boolean;
  createdAt: string;
  updatedAt: string;
}
