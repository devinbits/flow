import type { FlowSession } from './session';
import type { FlowUtils } from './utils';
import type { NormalizedRequest } from './request';

export type FlowHandler<TRequest, TResponse> = (
  request: TRequest,
  ctx: FlowContext,
) => TResponse | Promise<TResponse> | FlowResult<TResponse>;

export type FlowResult<TResponse> =
  | { type: 'respond'; body: TResponse; status?: number; headers?: Record<string, string> }
  | { type: 'error'; status: number; body?: unknown }
  | { type: 'passthrough' };

export interface FlowContext {
  readonly session: FlowSession;
  readonly meta: EndpointMeta;
  readonly request: NormalizedRequest;
  readonly utils: FlowUtils;
  respond(body: unknown, init?: { status?: number; headers?: Record<string, string> }): FlowResult<never>;
  error(status: number, body?: unknown): FlowResult<never>;
  passthrough(): FlowResult<never>;
  log(level: 'debug' | 'info' | 'warn', message: string, data?: unknown): void;
}

export interface EndpointMeta {
  readonly id: string;
  readonly method: string;
  readonly path: string;
  readonly tags: readonly string[];
  readonly description?: string;
}
