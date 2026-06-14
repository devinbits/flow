export interface NormalizedRequest {
  id: string;
  method: string;
  url: string;
  path: string;
  pathParams: Record<string, string>;
  query: Record<string, string | string[]>;
  headers: Record<string, string>;
  body: unknown;
  client: 'fetch' | 'axios';
  timestamp: string;
}

export interface NormalizedResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}
