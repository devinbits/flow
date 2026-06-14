import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FlowUtilsImpl } from '../utils';

describe('FlowUtilsImpl', () => {
  let utils: FlowUtilsImpl;

  beforeEach(() => {
    utils = new FlowUtilsImpl();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uuid() returns a valid UUID-like string', () => {
    const id = utils.uuid();
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('now() returns a valid ISO 8601 string', () => {
    const timestamp = utils.now();
    expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });

  it('delay() resolves after specified time', async () => {
    const promise = utils.delay(500);
    vi.advanceTimersByTime(499);
    await Promise.resolve();
    let resolved = false;
    promise.then(() => {
      resolved = true;
    });
    await Promise.resolve();
    expect(resolved).toBe(false);

    vi.advanceTimersByTime(1);
    await promise;
    expect(resolved).toBe(true);
  });

  it('randomInt(1, 10) returns integer in range across many calls', () => {
    for (let i = 0; i < 100; i++) {
      const value = utils.randomInt(1, 10);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(10);
    }
  });
});
