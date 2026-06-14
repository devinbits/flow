export interface TrafficEvent {
  id: string;
  timestamp: string;
  request: {
    method: string;
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
    truncated?: boolean;
  };
  response: {
    status: number;
    headers?: Record<string, string>;
    body?: unknown;
    truncated?: boolean;
  };
  outcome: 'mock' | 'passthrough' | 'error';
  matchedRuleId?: string;
  endpointId?: string;
  durationMs: number;
}
