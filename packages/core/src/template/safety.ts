import { MockLabError } from '@devinbits/mock-lab-types';

export const BLOCKED_PATH_SEGMENTS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
]);

export const MAX_TEMPLATE_DEPTH = 10;
export const MAX_TEMPLATE_EXPANSIONS = 1000;

export function assertSafePath(path: string): void {
  const segments = path.split('.');
  for (const seg of segments) {
    const cleanSeg = seg.replace(/\[\d+\]/g, '');
    if (BLOCKED_PATH_SEGMENTS.has(cleanSeg)) {
      throw new MockLabError('TEMPLATE_ERROR', `Blocked path segment: "${cleanSeg}"`);
    }
  }
}
