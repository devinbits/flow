import { describe, it, expect } from 'vitest';
import { defineEndpoint, getRegisteredEndpoints } from '../define-endpoint';

describe('defineEndpoint', () => {
  it('returns a frozen object with correct properties', () => {
    const endpoint = defineEndpoint({
      id: 'TestEndpoint',
      method: 'POST',
      path: '/api/test',
      request: {} as { name: string },
      response: {} as { id: string },
      tags: ['test'],
      description: 'A test endpoint',
    });

    expect(endpoint.id).toBe('TestEndpoint');
    expect(endpoint.method).toBe('POST');
    expect(endpoint.path).toBe('/api/test');
    expect(endpoint.tags).toEqual(['test']);
    expect(endpoint.description).toBe('A test endpoint');
    expect(Object.isFrozen(endpoint)).toBe(true);
    expect(Object.isFrozen(endpoint.tags)).toBe(true);
  });

  it('defaults tags to empty array', () => {
    const endpoint = defineEndpoint({
      id: 'NoTags',
      method: 'GET',
      path: '/api/no-tags',
      request: {} as Record<string, never>,
      response: {} as Record<string, never>,
    });

    expect(endpoint.tags).toEqual([]);
  });

  it('registers in the internal registry', () => {
    const before = getRegisteredEndpoints().size;
    defineEndpoint({
      id: 'Registered',
      method: 'GET',
      path: '/api/registered',
      request: {} as Record<string, never>,
      response: {} as Record<string, never>,
    });
    expect(getRegisteredEndpoints().size).toBe(before + 1);
  });

  it('prevents mutation of returned object', () => {
    const endpoint = defineEndpoint({
      id: 'Immutable',
      method: 'GET',
      path: '/api/immutable',
      request: {} as Record<string, never>,
      response: {} as Record<string, never>,
    });

    expect(() => {
      (endpoint as { id: string }).id = 'Changed';
    }).toThrow();
  });
});
