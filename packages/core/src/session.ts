import type { FlowSession } from '@devinbits/mock-lab-types';

export class FlowSessionImpl implements FlowSession {
  private store = new Map<string, unknown>();
  private _id: string;

  constructor() {
    this._id = generateSessionId();
  }

  get id(): string {
    return this._id;
  }

  get<T = unknown>(key: string): T | undefined {
    return this.store.get(key) as T | undefined;
  }

  set(key: string, value: unknown): void {
    this.store.set(key, value);
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this._id = generateSessionId();
  }

  toJSON(): Record<string, unknown> {
    return Object.fromEntries(this.store);
  }

  /** @internal - for bridge session sync */
  hydrate(data: Record<string, unknown>): void {
    this.store.clear();
    for (const [key, value] of Object.entries(data)) {
      this.store.set(key, value);
    }
  }
}

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sess_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `sess_${Math.random().toString(36).slice(2, 10)}`;
}
