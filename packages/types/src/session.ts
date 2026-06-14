export interface FlowSession {
  readonly id: string;
  get<T = unknown>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  delete(key: string): boolean;
  clear(): void;
  toJSON(): Record<string, unknown>;
}
