import type { FlowSession, FlowUtils } from '@devinbits/mock-lab-types';
import { MockLabError } from '@devinbits/mock-lab-types';
import { BLOCKED_PATH_SEGMENTS } from './safety';

export interface TemplateContext {
  session: FlowSession;
  utils: FlowUtils;
  body?: unknown;
  query?: Record<string, string | string[]>;
}

export function evaluateExpression(expression: string, context: TemplateContext): unknown {
  if (expression === 'uuid()') {
    return context.utils.uuid();
  }

  if (expression === 'now()') {
    return context.utils.now();
  }

  const randomIntMatch = expression.match(/^randomInt\((\d+),\s*(\d+)\)$/);
  if (randomIntMatch) {
    return context.utils.randomInt(
      parseInt(randomIntMatch[1], 10),
      parseInt(randomIntMatch[2], 10),
    );
  }

  if (expression.startsWith('session.')) {
    const key = expression.slice('session.'.length);
    validatePathSegments(key);
    return context.session.get(key);
  }

  if (expression.startsWith('body.')) {
    const path = expression.slice('body.'.length);
    validatePathSegments(path);
    return resolvePath(context.body, path);
  }

  if (expression.startsWith('query.')) {
    const key = expression.slice('query.'.length);
    validatePathSegments(key);
    return context.query?.[key];
  }

  throw new MockLabError('TEMPLATE_ERROR', `Unknown template expression: "${expression}"`);
}

function validatePathSegments(path: string): void {
  const segments = path.split('.');
  for (const seg of segments) {
    const cleanSeg = seg.replace(/\[\d+\]/g, '');
    if (BLOCKED_PATH_SEGMENTS.has(cleanSeg)) {
      throw new MockLabError('TEMPLATE_ERROR', `Blocked path segment: "${cleanSeg}"`);
    }
  }
}

export function resolvePath(obj: unknown, path: string): unknown {
  if (obj == null) return undefined;

  const segments = path.split('.').flatMap((seg) => {
    const parts: string[] = [];
    const arrayMatch = seg.match(/^([^[]+)(?:\[(\d+)\])?$/);
    if (arrayMatch) {
      parts.push(arrayMatch[1]);
      if (arrayMatch[2] !== undefined) {
        parts.push(arrayMatch[2]);
      }
    } else {
      parts.push(seg);
    }
    return parts;
  });

  let current: unknown = obj;
  for (const seg of segments) {
    if (current == null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[seg];
  }
  return current;
}
