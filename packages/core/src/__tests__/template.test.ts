import { describe, it, expect, beforeEach } from 'vitest';
import { MockLabError } from '@devinbits/mock-lab-types';
import { FlowSessionImpl } from '../session';
import { FlowUtilsImpl } from '../utils';
import {
  parseTemplateString,
  renderTemplate,
  type TemplateContext,
} from '../template';

describe('template engine', () => {
  let session: FlowSessionImpl;
  let utils: FlowUtilsImpl;
  let context: TemplateContext;

  beforeEach(() => {
    session = new FlowSessionImpl();
    utils = new FlowUtilsImpl();
    context = {
      session,
      utils,
      body: { items: [{ name: 'Widget' }] },
      query: { page: '1' },
    };
  });

  describe('parsing', () => {
    it('parseTemplateString("{{ uuid() }}") returns 1 expression', () => {
      const expressions = parseTemplateString('{{ uuid() }}');
      expect(expressions).toHaveLength(1);
      expect(expressions[0].expression).toBe('uuid()');
    });

    it('parses multiple expressions in a string', () => {
      const expressions = parseTemplateString(
        'Hello {{ session.name }}, order {{ session.orderId }}',
      );
      expect(expressions).toHaveLength(2);
      expect(expressions[0].expression).toBe('session.name');
      expect(expressions[1].expression).toBe('session.orderId');
    });
  });

  describe('rendering', () => {
    it('uuid() returns a string of UUID format', () => {
      const result = renderTemplate('{{ uuid() }}', context);
      expect(typeof result).toBe('string');
      expect(result).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });

    it('now() returns ISO timestamp', () => {
      const result = renderTemplate('{{ now() }}', context);
      expect(typeof result).toBe('string');
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    it('randomInt(1, 100) returns number in range', () => {
      const result = renderTemplate('{{ randomInt(1, 100) }}', context);
      expect(typeof result).toBe('number');
      expect(result as number).toBeGreaterThanOrEqual(1);
      expect(result as number).toBeLessThanOrEqual(100);
    });

    it('session.<key> returns session value', () => {
      session.set('orderId', 'ord_789');
      expect(renderTemplate('{{ session.orderId }}', context)).toBe('ord_789');
    });

    it('single-expression randomInt returns a number, not a string', () => {
      const result = renderTemplate('{{ randomInt(1, 100) }}', context);
      expect(typeof result).toBe('number');
    });

    it('mixed template interpolates into string', () => {
      session.set('orderId', 'ord_999');
      expect(renderTemplate('Order {{ session.orderId }} created', context)).toBe(
        'Order ord_999 created',
      );
    });

    it('object recursion resolves nested templates', () => {
      const result = renderTemplate({ a: { b: '{{ uuid() }}' } }, context);
      expect(typeof (result as { a: { b: string } }).a.b).toBe('string');
    });

    it('array recursion resolves all items', () => {
      const result = renderTemplate(['{{ uuid() }}', '{{ now() }}'], context);
      expect(Array.isArray(result)).toBe(true);
      expect((result as string[])[0]).toMatch(/^[0-9a-f-]{36}$/i);
      expect((result as string[])[1]).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('no-template passthrough returns unchanged string', () => {
      expect(renderTemplate('plain string', context)).toBe('plain string');
    });

    it('non-string passthrough returns unchanged primitives', () => {
      expect(renderTemplate(42, context)).toBe(42);
      expect(renderTemplate(true, context)).toBe(true);
      expect(renderTemplate(null, context)).toBe(null);
    });

    it('body path resolution works', () => {
      expect(renderTemplate('{{ body.items[0].name }}', context)).toBe('Widget');
    });

    it('query path resolution works', () => {
      expect(renderTemplate('{{ query.page }}', context)).toBe('1');
    });
  });

  describe('security', () => {
    it('blocks __proto__ access', () => {
      expect(() => renderTemplate('{{ body.__proto__ }}', context)).toThrow(MockLabError);
      try {
        renderTemplate('{{ body.__proto__ }}', context);
      } catch (error) {
        expect(error).toBeInstanceOf(MockLabError);
        expect((error as MockLabError).code).toBe('TEMPLATE_ERROR');
      }
    });

    it('blocks constructor access', () => {
      expect(() => renderTemplate('{{ body.constructor.name }}', context)).toThrow(MockLabError);
      try {
        renderTemplate('{{ body.constructor.name }}', context);
      } catch (error) {
        expect(error).toBeInstanceOf(MockLabError);
        expect((error as MockLabError).code).toBe('TEMPLATE_ERROR');
      }
    });

    it('throws when recursion depth exceeds 10', () => {
      let nested: Record<string, unknown> = { value: '{{ uuid() }}' };
      for (let i = 0; i < 14; i++) {
        nested = { nested };
      }
      expect(() => renderTemplate(nested, context)).toThrow(MockLabError);
      try {
        renderTemplate(nested, context);
      } catch (error) {
        expect((error as MockLabError).code).toBe('TEMPLATE_ERROR');
        expect((error as MockLabError).message).toContain('recursion depth');
      }
    });

    it('throws when expansions exceed 1000', () => {
      const templates = Array.from({ length: 1001 }, () => '{{ uuid() }}');
      expect(() => renderTemplate(templates, context)).toThrow(MockLabError);
      try {
        renderTemplate(templates, context);
      } catch (error) {
        expect((error as MockLabError).code).toBe('TEMPLATE_ERROR');
        expect((error as MockLabError).message).toContain('expansions');
      }
    });
  });

  describe('edge cases', () => {
    it('undefined session key resolves to empty string in interpolation', () => {
      expect(renderTemplate('Hello {{ session.missing }}!', context)).toBe('Hello !');
    });

    it('undefined session key as standalone returns undefined', () => {
      expect(renderTemplate('{{ session.missing }}', context)).toBeUndefined();
    });

    it('unknown expression throws TEMPLATE_ERROR', () => {
      expect(() => renderTemplate('{{ foo() }}', context)).toThrow(MockLabError);
      try {
        renderTemplate('{{ foo() }}', context);
      } catch (error) {
        expect((error as MockLabError).code).toBe('TEMPLATE_ERROR');
      }
    });
  });
});
