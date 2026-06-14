export interface FlowUtils {
  uuid(): string;
  now(): string;
  delay(ms: number): Promise<void>;
  randomInt(min: number, max: number): number;
}
